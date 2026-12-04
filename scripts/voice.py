"""Persistent local offline ASR worker for Prism (sherpa-onnx + SenseVoice-Small)."""
from array import array
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading
import time
import wave

SAMPLE_RATE = 16000
BYTES_PER_SAMPLE = 2
CHUNK_BYTES = 3200  # 100ms of 16kHz s16le mono
MAX_SECONDS = 60
MAX_BYTES = SAMPLE_RATE * BYTES_PER_SAMPLE * MAX_SECONDS
MIN_SECONDS = 0.20
TAIL_GRACE_SECONDS = 0.09

TAG_RE = re.compile(r'<\|[^|>]+\|>')
SPACE_RE = re.compile(r'\s+')

stdout_lock = threading.Lock()
state_lock = threading.Lock()
model_lock = threading.Lock()

recognizer = None
model_error = None
model_loading = False
model_ready = threading.Event()

active_id = None
active_proc = None
active_thread = None
active_chunks = []
active_stop_event = None
cancelled_ids = set()


def emit(payload):
    line = json.dumps(payload, ensure_ascii=False)
    with stdout_lock:
        sys.stdout.write(line + '\n')
        sys.stdout.flush()


def find_model_dir():
    override = os.environ.get('PRISM_VOICE_MODEL_DIR', '').strip()
    if override:
        candidate = Path(override).expanduser()
        if (candidate / 'tokens.txt').is_file():
            return candidate

    data_home = Path(os.environ.get('XDG_DATA_HOME', Path.home() / '.local' / 'share'))
    models_root = data_home / 'prism-alt-space' / 'voice' / 'models'
    if not models_root.is_dir():
        return None

    candidates = sorted(
        (p for p in models_root.iterdir() if p.is_dir() and 'sense-voice' in p.name.lower()),
        key=lambda p: p.name,
        reverse=True,
    )
    for candidate in candidates:
        has_model = (candidate / 'model.int8.onnx').is_file() or (candidate / 'model.onnx').is_file()
        if has_model and (candidate / 'tokens.txt').is_file():
            return candidate
    return None


def load_recognizer():
    global recognizer, model_error, model_loading
    try:
        try:
            import sherpa_onnx  # noqa: PLC0415
        except ImportError as exc:
            model_error = f'未安装 sherpa-onnx（请运行 ./scripts/voice-setup.sh）：{exc}'
            return

        model_dir = find_model_dir()
        if not model_dir:
            model_error = '未找到 SenseVoice 模型文件（请运行 ./scripts/voice-setup.sh）'
            return

        model_file = model_dir / 'model.int8.onnx'
        if not model_file.is_file():
            model_file = model_dir / 'model.onnx'
        tokens_file = model_dir / 'tokens.txt'

        threads = max(2, min(4, os.cpu_count() or 4))
        recognizer = sherpa_onnx.OfflineRecognizer.from_sense_voice(
            model=str(model_file),
            tokens=str(tokens_file),
            num_threads=threads,
            use_itn=True,
            language='auto',
            debug=False,
        )
        model_error = None
    except Exception as exc:  # noqa: BLE001
        model_error = f'加载语音模型失败：{exc}'
    finally:
        with model_lock:
            model_loading = False
        model_ready.set()


def ensure_recognizer_async():
    global model_loading
    with model_lock:
        if recognizer is not None or model_loading:
            return
        model_loading = True
        model_ready.clear()
    threading.Thread(target=load_recognizer, daemon=True).start()


def get_recognizer():
    ensure_recognizer_async()
    model_ready.wait()
    if model_error:
        raise RuntimeError(model_error)
    if recognizer is None:
        raise RuntimeError('语音模型尚未就绪')
    return recognizer


def recorder_command():
    if shutil.which('parecord'):
        return [
            'parecord', '--raw', '--format=s16le',
            f'--rate={SAMPLE_RATE}', '--channels=1',
            '--latency-msec=40', '--client-name=Prism',
        ]
    if shutil.which('arecord'):
        return [
            'arecord', '-q', '-f', 'S16_LE',
            '-r', str(SAMPLE_RATE), '-c', '1', '-t', 'raw', '-',
        ]
    return None


def pcm_to_samples(raw, sample_rate=SAMPLE_RATE):
    even = len(raw) - (len(raw) % BYTES_PER_SAMPLE)
    if even <= 0:
        return []
    raw = raw[:even]
    pad_len = int(sample_rate * 0.12)
    try:
        import numpy as np  # noqa: PLC0415
        audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
        pad = np.zeros(pad_len, dtype=np.float32)
        return np.concatenate((pad, audio, pad))
    except ImportError:
        vals = array('h')
        vals.frombytes(raw)
        if sys.byteorder != 'little':
            vals.byteswap()
        pad = [0.0] * pad_len
        return pad + [v / 32768.0 for v in vals] + pad


def chunk_rms(chunk):
    even = len(chunk) - (len(chunk) % BYTES_PER_SAMPLE)
    if even <= 0:
        return 0.0
    vals = array('h')
    vals.frombytes(chunk[:even])
    if sys.byteorder != 'little':
        vals.byteswap()
    if not vals:
        return 0.0
    mean_sq = sum(v * v for v in vals) / len(vals)
    return min(1.0, math.sqrt(mean_sq) / 10000.0)


def clean_text(text):
    if not text:
        return ''
    text = TAG_RE.sub('', text)
    text = SPACE_RE.sub(' ', text).strip()
    return text


def stop_active_process_unlocked():
    global active_id, active_proc, active_thread, active_chunks, active_stop_event
    proc = active_proc
    thread = active_thread
    chunks = active_chunks
    stop_event = active_stop_event
    active_id = None
    active_proc = None
    active_thread = None
    active_chunks = []
    active_stop_event = None
    return proc, thread, chunks, stop_event


def terminate_proc(proc):
    if proc is None:
        return
    try:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=0.5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=0.5)
    except OSError:
        pass


def reader_loop(req_id, proc, chunks, stop_event):
    total_bytes = 0
    try:
        while not stop_event.is_set():
            data = proc.stdout.read(CHUNK_BYTES)
            if not data:
                break
            if total_bytes < MAX_BYTES:
                remaining = MAX_BYTES - total_bytes
                piece = data[:remaining]
                chunks.append(piece)
                total_bytes += len(piece)
                emit({'type': 'level', 'id': req_id, 'rms': round(chunk_rms(piece), 3)})
            if total_bytes >= MAX_BYTES:
                break
    except OSError:
        pass


def handle_start(req_id):
    global active_id, active_proc, active_thread, active_chunks, active_stop_event

    # Warm up the model concurrently while the user speaks.
    ensure_recognizer_async()

    cmd = recorder_command()
    if not cmd:
        emit({'type': 'error', 'id': req_id, 'error': '未找到系统录音工具（parecord / arecord）。'})
        return

    with state_lock:
        old_proc, old_thread, _old_chunks, old_stop = stop_active_process_unlocked()
    if old_stop:
        old_stop.set()
    terminate_proc(old_proc)
    if old_thread and old_thread.is_alive():
        old_thread.join(timeout=0.5)

    try:
        proc = subprocess.Popen(
            cmd,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
    except OSError as exc:
        emit({'type': 'error', 'id': req_id, 'error': f'无法启动麦克风录音：{exc}'})
        return

    chunks = []
    stop_event = threading.Event()
    thread = threading.Thread(target=reader_loop, args=(req_id, proc, chunks, stop_event), daemon=True)
    with state_lock:
        cancelled_ids.discard(req_id)
        active_id = req_id
        active_proc = proc
        active_thread = thread
        active_chunks = chunks
        active_stop_event = stop_event
    thread.start()
    emit({'type': 'recording', 'id': req_id})


def decode_worker(req_id, raw):
    started = time.monotonic()
    duration_ms = int(round((len(raw) / (SAMPLE_RATE * BYTES_PER_SAMPLE)) * 1000))
    if duration_ms < int(MIN_SECONDS * 1000):
        emit({'type': 'result', 'id': req_id, 'text': '', 'tooShort': True, 'durationMs': duration_ms, 'elapsedMs': 0})
        return

    try:
        rec = get_recognizer()
        if req_id in cancelled_ids:
            return
        samples = pcm_to_samples(raw, SAMPLE_RATE)
        stream = rec.create_stream()
        stream.accept_waveform(SAMPLE_RATE, samples)
        rec.decode_stream(stream)
        text = clean_text(getattr(stream.result, 'text', ''))
        if req_id in cancelled_ids:
            return
        elapsed_ms = int(round((time.monotonic() - started) * 1000))
        emit({
            'type': 'result',
            'id': req_id,
            'text': text,
            'tooShort': False,
            'durationMs': duration_ms,
            'elapsedMs': elapsed_ms,
        })
    except Exception as exc:  # noqa: BLE001
        if req_id not in cancelled_ids:
            emit({'type': 'error', 'id': req_id, 'error': str(exc)})


def handle_stop(req_id):
    with state_lock:
        if active_id != req_id:
            return
    # Brief tail grace so the last syllable in the audio buffer is not clipped on key-up.
    time.sleep(TAIL_GRACE_SECONDS)
    with state_lock:
        if active_id != req_id:
            return
        proc, thread, chunks, stop_event = stop_active_process_unlocked()

    if stop_event:
        stop_event.set()
    terminate_proc(proc)
    if thread and thread.is_alive():
        thread.join(timeout=0.8)

    if proc and proc.returncode not in (0, -15, -9, None) and not chunks:
        err_msg = ''
        try:
            err_msg = (proc.stderr.read() or b'').decode('utf-8', errors='replace').strip()
        except OSError:
            pass
        emit({'type': 'error', 'id': req_id, 'error': err_msg or '麦克风录音失败，请检查系统输入设备。'})
        return

    raw = b''.join(chunks)
    threading.Thread(target=decode_worker, args=(req_id, raw), daemon=True).start()


def handle_cancel(req_id):
    with state_lock:
        if req_id is not None:
            cancelled_ids.add(req_id)
        if req_id is not None and active_id != req_id:
            emit({'type': 'cancelled', 'id': req_id})
            return
        proc, thread, _chunks, stop_event = stop_active_process_unlocked()
    if stop_event:
        stop_event.set()
    terminate_proc(proc)
    if thread and thread.is_alive():
        thread.join(timeout=0.5)
    emit({'type': 'cancelled', 'id': req_id})


def test_wav(wav_path):
    t0 = time.monotonic()
    rec = get_recognizer()
    load_ms = int(round((time.monotonic() - t0) * 1000))
    with wave.open(wav_path, 'rb') as wf:
        assert wf.getnchannels() == 1, 'Expected mono wav'
        assert wf.getsampwidth() == 2, 'Expected 16-bit wav'
        rate = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = pcm_to_samples(raw, rate)
    t1 = time.monotonic()
    stream = rec.create_stream()
    stream.accept_waveform(rate, samples)
    rec.decode_stream(stream)
    decode_ms = int(round((time.monotonic() - t1) * 1000))
    text = clean_text(getattr(stream.result, 'text', ''))
    print(json.dumps({'wav': wav_path, 'text': text, 'loadMs': load_ms, 'decodeMs': decode_ms}, ensure_ascii=False))


def main():
    if len(sys.argv) >= 3 and sys.argv[1] == '--test-wav':
        test_wav(sys.argv[2])
        return

    try:
        for line in sys.stdin:
            line = line.strip()
            if not line:
                continue
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            action = item.get('action')
            req_id = item.get('id')
            if action == 'preload':
                ensure_recognizer_async()
            elif action == 'start':
                handle_start(req_id)
            elif action == 'stop':
                handle_stop(req_id)
            elif action == 'cancel':
                handle_cancel(req_id)
    finally:
        handle_cancel(None)


if __name__ == '__main__':
    main()
