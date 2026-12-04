#!/usr/bin/env bash
set -euo pipefail

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
VOICE_DIR="$DATA_HOME/prism-alt-space/voice"
VENV_DIR="$VOICE_DIR/venv"
MODELS_DIR="$VOICE_DIR/models"
MODEL_NAME="sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17"
MODEL_DIR="$MODELS_DIR/$MODEL_NAME"
MODEL_URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${MODEL_NAME}.tar.bz2"

mkdir -p "$MODELS_DIR"

if [[ ! -x "$VENV_DIR/bin/python" ]]; then
  echo "[Prism Voice] Creating Python virtualenv at $VENV_DIR..."
  python3 -m venv "$VENV_DIR"
fi

if ! "$VENV_DIR/bin/python" -c "import sherpa_onnx" >/dev/null 2>&1; then
  echo "[Prism Voice] Installing sherpa-onnx..."
  "$VENV_DIR/bin/pip" install --upgrade pip
  "$VENV_DIR/bin/pip" install sherpa-onnx
fi

if [[ ! -f "$MODEL_DIR/model.int8.onnx" || ! -f "$MODEL_DIR/tokens.txt" ]]; then
  echo "[Prism Voice] Downloading $MODEL_NAME..."
  ARCHIVE="$MODELS_DIR/${MODEL_NAME}.tar.bz2"
  curl -fL --retry 3 --progress-bar -o "$ARCHIVE" "$MODEL_URL"
  echo "[Prism Voice] Extracting model..."
  tar -xjf "$ARCHIVE" -C "$MODELS_DIR"
  rm -f "$ARCHIVE"
fi

echo "[Prism Voice] Ready: $MODEL_DIR"
