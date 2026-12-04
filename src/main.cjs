const { app, BrowserWindow, clipboard, dialog, ipcMain, safeStorage, screen, shell } = require('electron');
const { execFile, spawn } = require('node:child_process');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { promisify } = require('node:util');
const sources = require('./sources.cjs');
const answers = require('./answers.cjs');

app.disableHardwareAcceleration();
app.setName('Prism');
app.setDesktopName('prism-alt-space.desktop');
const python = '/usr/bin/python3';
const helper = path.join(__dirname, '../scripts/desktop.py');
const voiceHelper = path.join(__dirname, '../scripts/voice.py');
const run = promisify(execFile);
const topPad = 20;
const bottomPad = 44;
const composerHeight = 64;
const compactHeight = composerHeight + topPad + bottomPad;
let win;
let area;
let displayScale = 1;
let expanded = false;
let ready = false;
let showing = false;
const codexEfforts = new Set(['low', 'medium', 'high', 'max']);
const geminiLevels = new Set(['low', 'medium', 'high', 'xhigh']);
let prefs = { provider: 'codex', codexEffort: 'max', geminiThinking: 'medium', projects: [], agentDirs: {} };
let prefsFile;
let notesFile;
let writeQueue = Promise.resolve();
let notesQueue = Promise.resolve();
let scope;
let sessionKey = '';
let apps = [];
let appCache = 0;
let running;
let conversation = [];
let nativeWindow;
let voiceWorker;
let voiceSeq = 0;
let voiceActiveId = null;
let inputShape = [];
let shapeTimer;
let focusTimer;
let focusGeneration = 0;
let focusPending = false;
let windowHeight = compactHeight;
let leaving = false;
let leaveTimer;
let pinTimer;
let activeWorkspace = -1;
let backdropTimer;
let backdropGeneration = 0;
let backdropPending = false;
let backdropStaticCount = 0;
let liveBackdropSupported = true;
let backdropMeta = null;
let liveBlurSupported = true;
let liveBlurCards = [];
let liveBlurGeneration = 0;
let liveBlurRequested = false;
let liveBlurTimer;
let liveBlurInFlight = false;
let liveBlurQueued = null;
let currentLiveCards = [];
let customPosition = null;
let moveBackdropTimer;
const leaveDuration = 150;

if (!app.requestSingleInstanceLock()) app.exit(0);
else if (process.argv.includes('--quit')) app.exit(0);
else {
  app.on('second-instance', (_event, argv) => {
    if (argv.includes('--quit')) app.quit();
    else if (argv.includes('--toggle') && win?.isVisible() && !leaving) dismiss();
    else if (ready) show();
  });
  app.whenReady().then(start);
  app.on('before-quit', () => {
    running?.abort();
    stopVoiceWorker();
  });
  app.on('window-all-closed', () => app.quit());
}

function defaultBounds(height) {
  const width = Math.min(500, area.width - 16);
  return {
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + Math.min(54, area.height * 0.055)),
    width,
    height: Math.min(height, Math.max(128, Math.round(area.height * 0.88))),
  };
}

function bounds(height) {
  const base = defaultBounds(height);
  if (customPosition) {
    return { ...base, x: customPosition.x, y: customPosition.y };
  }
  return base;
}

function sanitizeShapes(surfaces) {
  return (Array.isArray(surfaces) ? surfaces : []).slice(0, 2).filter(rect => rect &&
    ['x', 'y', 'width', 'height', 'radius'].every(key => Number.isInteger(rect[key]) && rect[key] >= 0 && rect[key] < 4000) && rect.radius <= 64)
    .map(({ x, y, width, height, radius }) => ({ x, y, width, height, radius }));
}

function layout(surfaces, liveCount = 0) {
  const box = bounds(windowHeight);
  const current = win.getBounds();
  const needResize = current.width !== box.width || current.height !== box.height;
  const needMove = !win.isVisible() && (current.x !== box.x || current.y !== box.y);
  if (needResize || needMove) {
    win.setBounds(win.isVisible() ? { x: current.x, y: current.y, width: box.width, height: box.height } : box);
  }
  const inset = box.width <= 440 ? 16 : 36;
  const cards = surfaces?.length
    ? surfaces
    : [{ x: inset, y: topPad, width: box.width - 2 * inset, height: composerHeight, radius: Math.round(composerHeight / 2) }];
  currentLiveCards = cards.slice(0, liveCount);
  const scale = displayScale || 1;
  const shape = [];
  for (const { x: dipX, y: dipTop, width: dipWidth, height: dipHeight, radius: dipRadius } of cards) {
    const x = Math.floor(dipX * scale);
    const top = Math.floor(dipTop * scale);
    const cardWidth = Math.ceil((dipX + dipWidth) * scale) - x;
    const cardHeight = Math.ceil((dipTop + dipHeight) * scale) - top;
    const rounded = Math.round(dipRadius * scale);
    const radius = Math.min(rounded, Math.floor(cardHeight / 2), Math.floor(cardWidth / 2));
    for (let y = 0; y < radius; y += 3) {
      const trim = Math.max(0, Math.floor(radius - Math.sqrt(radius ** 2 - (radius - y - .5) ** 2)) - 1);
      const width = cardWidth - 2 * trim;
      const strip = Math.min(3, radius - y);
      shape.push({ x: x + trim, y: top + y, width, height: strip });
      shape.push({ x: x + trim, y: top + cardHeight - y - strip, width, height: strip });
    }
    if (cardHeight > 2 * radius) shape.push({ x, y: top + radius, width: cardWidth, height: cardHeight - 2 * radius });
  }
  inputShape = shape.filter(rect => rect.width > 0 && rect.height > 0);
  applyInputShape();
  if (win.isVisible() && !leaving) syncLiveBlur(true);
}

function nativeSend(message) {
  if (nativeWindow?.stdin.writable) nativeWindow.stdin.write(`${JSON.stringify(message)}\n`);
}

function voicePython() {
  const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  const venvPython = path.join(dataHome, 'prism-alt-space', 'voice', 'venv', 'bin', 'python');
  return fsSync.existsSync(venvPython) ? venvPython : python;
}

function voiceSend(message) {
  if (voiceWorker?.stdin.writable) voiceWorker.stdin.write(`${JSON.stringify(message)}\n`);
}

function cancelActiveVoice() {
  if (voiceActiveId === null) return;
  const id = voiceActiveId;
  voiceActiveId = null;
  voiceSend({ action: 'cancel', id });
}

function stopVoiceWorker() {
  cancelActiveVoice();
  if (!voiceWorker) return;
  const child = voiceWorker;
  voiceWorker = null;
  try { child.stdin.end(); } catch { /* ignore */ }
  try { child.kill(); } catch { /* ignore */ }
}

function ensureVoiceWorker() {
  if (voiceWorker && !voiceWorker.killed && voiceWorker.stdin.writable) return voiceWorker;
  const child = spawn(voicePython(), [voiceHelper], { stdio: ['pipe', 'pipe', 'inherit'] });
  voiceWorker = child;
  const handleDisconnect = () => {
    if (voiceWorker !== child) return;
    voiceWorker = null;
    if (voiceActiveId !== null) {
      const id = voiceActiveId;
      voiceActiveId = null;
      if (win && !win.isDestroyed()) {
        win.webContents.send('voice', { type: 'error', id, error: '语音识别服务已断开，请重试。' });
      }
    }
  };
  child.on('error', handleDisconnect);
  child.on('exit', handleDisconnect);
  child.stdin.on('error', () => {});
  readline.createInterface({ input: child.stdout }).on('line', line => {
    let reply;
    try { reply = JSON.parse(line); } catch { return; }
    if (['result', 'cancelled', 'error'].includes(reply.type) && reply.id === voiceActiveId) {
      voiceActiveId = null;
    }
    if (win && !win.isDestroyed()) win.webContents.send('voice', reply);
  });
  return child;
}

function applyInputShape() {
  clearTimeout(shapeTimer);
  shapeTimer = setTimeout(() => {
    if (win.isDestroyed() || leaving) return;
    const window = win.getNativeWindowHandle().readUInt32LE();
    nativeSend({ action: 'shape', window, rects: inputShape });
  }, 24);
}

function pinAllWorkspaces() {
  if (!win || win.isDestroyed() || !win.isVisible()) return;
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  nativeSend({ action: 'sticky', window: win.getNativeWindowHandle().readUInt32LE() });
}

function schedulePinWorkspaces() {
  pinAllWorkspaces();
  clearTimeout(pinTimer);
  pinTimer = setTimeout(pinAllWorkspaces, 150);
}

function dismiss() {
  if (!win || win.isDestroyed() || !win.isVisible() || leaving) return;
  leaving = true;
  cancelActiveVoice();
  stopFocusCheck();
  stopLiveBackdrop();
  syncLiveBlur(false);
  clearTimeout(shapeTimer);
  clearTimeout(pinTimer);
  clearTimeout(liveBlurTimer);
  clearTimeout(moveBackdropTimer);
  nativeSend({ action: 'shape', window: win.getNativeWindowHandle().readUInt32LE(), rects: [] });
  win.webContents.send('dismiss');
  leaveTimer = setTimeout(() => {
    leaving = false;
    customPosition = null;
    if (!win.isDestroyed()) win.hide();
  }, leaveDuration);
}

function cancelDismiss() {
  if (!leaving) return false;
  clearTimeout(leaveTimer);
  leaving = false;
  applyInputShape();
  schedulePinWorkspaces();
  syncLiveBlur(true);
  if (!liveBlurCards.length) scheduleLiveBackdrop(90, true);
  return true;
}

function setLiveBlurCards(cards) {
  if (!liveBlurCards.length && !cards.length) return;
  if (cards.length && !liveBlurCards.length) stopLiveBackdrop();
  liveBlurCards = cards;
  if (win && !win.isDestroyed()) win.webContents.send('live-blur', cards);
}

function flushLiveBlur(payload) {
  liveBlurInFlight = true;
  nativeSend(payload);
}

function syncLiveBlur(visible) {
  if (!visible || !currentLiveCards.length) {
    clearTimeout(liveBlurTimer);
    liveBlurGeneration++;
    liveBlurQueued = null;
    setLiveBlurCards([]);
    if (liveBlurRequested) {
      liveBlurRequested = false;
      const offPayload = { action: 'live_blur', id: liveBlurGeneration, target: 'prism', spec: { visible: false } };
      if (liveBlurInFlight) liveBlurQueued = offPayload;
      else flushLiveBlur(offPayload);
    }
    return;
  }
  if (!nativeWindow || !liveBlurSupported || !win || win.isDestroyed() || !win.isVisible() || leaving) return;
  const box = win.getBounds();
  const surfaces = currentLiveCards.map((card, index) => {
    const x = Math.min(Math.max(0, card.x), Math.max(0, box.width - 2));
    const y = Math.min(Math.max(0, card.y), Math.max(0, box.height - 2));
    const width = Math.min(card.width, Math.max(2, box.width - x));
    const height = Math.min(card.height, Math.max(2, box.height - y));
    return {
      x,
      y,
      width,
      height,
      radius: Math.min(card.radius, Math.floor(Math.min(width, height) / 2)),
      blur: index === 0 ? (expanded ? 34 : 28) : 24,
    };
  });
  liveBlurRequested = true;
  const payload = {
    action: 'live_blur',
    id: ++liveBlurGeneration,
    target: 'prism',
    spec: {
      visible: true,
      winWidth: box.width,
      winHeight: box.height,
      surfaces,
    },
  };
  if (liveBlurInFlight) {
    // Coalesce rapid morph frames so we always send the newest rect with zero D-Bus queue backlog.
    liveBlurQueued = payload;
  } else {
    flushLiveBlur(payload);
  }
}

function stopLiveBackdrop() {
  clearTimeout(backdropTimer);
  backdropTimer = null;
  backdropGeneration++;
  backdropPending = false;
  backdropMeta = null;
}

function scheduleLiveBackdrop(delayMs, reset = false) {
  clearTimeout(backdropTimer);
  if (liveBlurCards.length || !liveBackdropSupported || !win || win.isDestroyed() || !win.isVisible() || leaving) return;
  backdropTimer = setTimeout(() => {
    backdropTimer = null;
    requestLiveBackdrop(reset);
  }, delayMs);
  backdropTimer.unref();
}

function requestLiveBackdrop(reset = false) {
  if (liveBlurCards.length || !liveBackdropSupported || !nativeWindow || backdropPending || !win || win.isDestroyed() || !win.isVisible() || leaving) return;
  if (!process.env.DBUS_SESSION_BUS_ADDRESS) return;
  const scale = displayScale || 1;
  const box = win.getBounds();
  const activeHeight = expanded ? windowHeight : compactHeight + 56;
  const winX = Math.round(box.x * scale);
  const winY = Math.round(box.y * scale);
  const winW = Math.round(box.width * scale);
  const winH = Math.round(activeHeight * scale);
  const areaRight = Math.round((area.x + area.width) * scale);
  const areaBottom = Math.round((area.y + area.height) * scale);
  const x = Math.max(0, winX - 18);
  const y = Math.max(0, winY - 12);
  const width = Math.min(winW + 36, areaRight - x);
  const height = Math.min(winH + 24, areaBottom - y);
  if (width < 1 || height < 1) return;
  const id = ++backdropGeneration;
  backdropPending = true;
  backdropMeta = {
    id,
    x: winX - x,
    y: winY - y,
    width,
    height,
    scale,
  };
  nativeSend({ action: 'backdrop_behind', id, x, y, width, height, exclude: 'prism', scale: 1.0, reset });
}

function startNativeWindow() {
  const child = spawn(python, [path.join(__dirname, '../scripts/window.py')], { stdio: ['pipe', 'pipe', 'inherit'] });
  nativeWindow = child;
  const handleDisconnect = () => {
    if (nativeWindow !== child) return;
    nativeWindow = null;
    liveBlurInFlight = false;
    liveBlurQueued = null;
    stopLiveBackdrop();
    syncLiveBlur(false);
  };
  child.on('error', handleDisconnect);
  child.on('exit', handleDisconnect);
  child.stdin.on('error', () => {});
  readline.createInterface({ input: child.stdout }).on('line', line => {
    const reply = JSON.parse(line);
    if (reply.type === 'drag_done') {
      if (win && !win.isDestroyed() && win.isVisible() && !leaving) {
        const scale = displayScale || 1;
        const dipX = Math.round(reply.x / scale);
        const dipY = Math.round(reply.y / scale);
        customPosition = { x: dipX, y: dipY };
        const [curX, curY] = win.getPosition();
        if (curX !== dipX || curY !== dipY) win.setPosition(dipX, dipY);
        const display = screen.getDisplayNearestPoint({ x: dipX + 200, y: dipY + 80 });
        if (display) {
          area = display.workArea;
          displayScale = display.scaleFactor || 1;
        }
        if (!liveBlurCards.length) {
          backdropStaticCount = 0;
          scheduleLiveBackdrop(20, true);
        }
      }
      return;
    }
    if (reply.type === 'live_blur') {
      liveBlurInFlight = false;
      if (liveBlurRequested && win && !win.isDestroyed() && win.isVisible() && !leaving) {
        liveBlurSupported = reply.supported === true;
        if (reply.active === true) {
          setLiveBlurCards(currentLiveCards);
        } else if (!liveBlurQueued && reply.id === liveBlurGeneration) {
          setLiveBlurCards([]);
          scheduleLiveBackdrop(60, true);
        }
      }
      if (liveBlurQueued) {
        const next = liveBlurQueued;
        liveBlurQueued = null;
        flushLiveBlur(next);
      }
      return;
    }
    if (reply.type === 'backdrop') {
      if (!backdropMeta || reply.id !== backdropMeta.id) return;
      const meta = backdropMeta;
      backdropPending = false;
      backdropMeta = null;
      if (reply.supported === false) {
        liveBackdropSupported = false;
        stopLiveBackdrop();
        return;
      }
      if (reply.changed && reply.data && win && !win.isDestroyed() && win.isVisible() && !leaving) {
        backdropStaticCount = 0;
        win.webContents.send('backdrop', {
          data: `data:image/png;base64,${reply.data}`,
          x: meta.x, y: meta.y, width: meta.width, height: meta.height, scale: meta.scale,
        });
      } else {
        backdropStaticCount = Math.min(backdropStaticCount + 1, 10);
      }
      scheduleLiveBackdrop(backdropStaticCount >= 6 ? 180 : 75);
      return;
    }
    if (reply.id !== focusGeneration) return;
    focusPending = false;
    if (typeof reply.workspace === 'number' && reply.workspace >= 0 && reply.workspace !== activeWorkspace) {
      activeWorkspace = reply.workspace;
      if (win.isVisible() && !leaving) {
        pinAllWorkspaces();
        backdropStaticCount = 0;
        scheduleLiveBackdrop(30, true);
      }
    }
    if (reply.fullscreen && win.isVisible() && !win.isFocused()) dismiss();
  });
}

function stopFocusCheck() {
  clearInterval(focusTimer);
  focusTimer = null;
  focusGeneration++;
  focusPending = false;
}

function checkFocus() {
  stopFocusCheck();
  const inspect = () => {
    if (!nativeWindow || focusPending || win.isFocused() || !win.isVisible()) return;
    focusPending = true;
    nativeSend({ action: 'fullscreen', id: focusGeneration });
  };
  inspect();
  focusTimer = setInterval(inspect, 380);
  focusTimer.unref();
}

async function background(box, maxHeight) {
  if (!process.env.DBUS_SESSION_BUS_ADDRESS) return null;
  const scale = displayScale || 1;
  const winX = Math.round(box.x * scale);
  const winY = Math.round(box.y * scale);
  const winW = Math.round(box.width * scale);
  const winH = Math.round((maxHeight + topPad + bottomPad) * scale);
  const areaRight = Math.round((area.x + area.width) * scale);
  const areaBottom = Math.round((area.y + area.height) * scale);
  const x = Math.max(0, winX - 18);
  const y = Math.max(0, winY - 12);
  const width = Math.min(winW + 36, areaRight - x);
  const height = Math.min(winH + 24, areaBottom - y);
  if (width < 1 || height < 1) return null;
  try {
    const { stdout } = await run(python, [helper, 'backdrop', x, y, width, height].map(String), { encoding: 'buffer', maxBuffer: 10 * 1024 ** 2, timeout: 210 });
    if (!stdout.length) return null;
    return { data: `data:image/png;base64,${stdout.toString('base64')}`, x: winX - x, y: winY - y, width, height, scale };
  } catch { return null; }
}

async function show() {
  if (showing) return;
  let reveal = cancelDismiss();
  if (!win.isVisible()) {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    area = display.workArea;
    displayScale = display.scaleFactor || 1;
    expanded = false;
    customPosition = null;
    const maxHeight = Math.max(200, Math.min(600, Math.floor(area.height * 0.80) - topPad - bottomPad));
    windowHeight = maxHeight + topPad + bottomPad;
    layout();
    showing = true;
    const sample = await background(bounds(compactHeight), maxHeight);
    showing = false;
    if (win.isDestroyed()) return;
    win.webContents.send('summon', maxHeight, sample);
    reveal = true;
  }
  win.show();
  if (!win.isFocused()) win.focus();
  if (reveal) win.webContents.send('reveal');
  liveBlurSupported = true;
  liveBackdropSupported = true;
  backdropStaticCount = 0;
  syncLiveBlur(true);
  clearTimeout(liveBlurTimer);
  liveBlurTimer = setTimeout(() => {
    if (win && !win.isDestroyed() && win.isVisible() && !leaving) syncLiveBlur(true);
  }, 70);
  if (!liveBlurCards.length) scheduleLiveBackdrop(180, true);
  void refreshApps();
}

function savePrefs() {
  const snapshot = JSON.stringify(prefs);
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const temp = `${prefsFile}.tmp`;
    await fs.writeFile(temp, snapshot, { mode: 0o600 });
    await fs.rename(temp, prefsFile);
  });
  return writeQueue;
}

async function encryptedStorage() {
  return await safeStorage.isAsyncEncryptionAvailable() && safeStorage.getSelectedStorageBackend() !== 'basic_text';
}

async function apiKey() {
  if (sessionKey) return sessionKey;
  if (prefs.deepseekKey && await encryptedStorage()) {
    try {
      const { result } = await safeStorage.decryptStringAsync(Buffer.from(prefs.deepseekKey, 'base64'));
      return result;
    } catch { /* Keyring unavailable. */ }
  }
  return process.env.DEEPSEEK_API_KEY || '';
}

async function settings() {
  const codexEffort = codexEfforts.has(prefs.codexEffort) ? prefs.codexEffort : 'max';
  const geminiThinking = geminiLevels.has(prefs.geminiThinking) ? prefs.geminiThinking : 'medium';
  return { provider: prefs.provider, codexEffort, geminiThinking, hasKey: Boolean(await apiKey()), keyring: await encryptedStorage() };
}

async function getScope() {
  scope ||= sources.roots(prefs.projects);
  return scope;
}

async function refreshApps() {
  if (Date.now() - appCache < 30_000) return;
  appCache = Date.now();
  try { apps = JSON.parse((await run(python, [helper, 'apps'], { timeout: 3000 })).stdout).apps; }
  catch { appCache = 0; }
}

function safeWeb(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

function projectItem(projectPath, known) {
  return known.projects.find(project => project.path === projectPath);
}

async function launchDesktopCandidates(desktopIds, fallbackUrl) {
  for (const id of desktopIds) {
    try {
      await run(python, [helper, 'launch', id], { timeout: 8000 });
      return true;
    } catch { /* Try next candidate. */ }
  }
  if (fallbackUrl && safeWeb(fallbackUrl)) {
    await shell.openExternal(safeWeb(fallbackUrl));
    return true;
  }
  return false;
}

async function start() {
  prefsFile = path.join(app.getPath('userData'), 'settings.json');
  notesFile = path.join(app.getPath('userData'), 'notes.md');
  await fs.mkdir(path.dirname(prefsFile), { recursive: true });
  try { prefs = { ...prefs, ...JSON.parse(await fs.readFile(prefsFile, 'utf8')) }; } catch { /* First launch. */ }
  startNativeWindow();
  const primary = screen.getPrimaryDisplay();
  area = primary.workArea;
  displayScale = primary.scaleFactor || 1;
  // type: 'toolbar' bypasses rounded-window-corners@fxgn & Mutter rectangular drop shadows cleanly.
  win = new BrowserWindow({
    ...bounds(compactHeight), show: false, title: 'Prism', frame: false, transparent: true, backgroundColor: '#00000000',
    type: 'toolbar', alwaysOnTop: true, resizable: false, fullscreenable: false, hasShadow: false,
    icon: path.join(__dirname, 'prism.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.setMenuBarVisibility(false);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.on('show', () => {
    const position = bounds(compactHeight);
    const [x, y] = win.getPosition();
    if (x !== position.x || y !== position.y) win.setPosition(position.x, position.y);
    applyInputShape();
    schedulePinWorkspaces();
  });
  win.on('move', () => {
    if (!win.isVisible() || leaving) return;
    const [x, y] = win.getPosition();
    customPosition = { x, y };
    const display = screen.getDisplayNearestPoint({ x: x + 250, y: y + 80 });
    if (display) {
      area = display.workArea;
      displayScale = display.scaleFactor || 1;
    }
    if (!liveBlurCards.length) {
      clearTimeout(moveBackdropTimer);
      moveBackdropTimer = setTimeout(() => {
        backdropStaticCount = 0;
        scheduleLiveBackdrop(20, true);
      }, 90);
    }
  });
  win.on('resize', applyInputShape);
  win.on('blur', () => {
    if (!win.isVisible() || leaving) return;
    if (!expanded) dismiss();
    else checkFocus();
  });
  win.on('focus', stopFocusCheck);
  win.on('hide', () => {
    cancelActiveVoice();
    stopFocusCheck();
    stopLiveBackdrop();
    syncLiveBlur(false);
    clearTimeout(leaveTimer);
    clearTimeout(pinTimer);
    clearTimeout(liveBlurTimer);
    clearTimeout(moveBackdropTimer);
    leaving = false;
    customPosition = null;
    if (!win.isDestroyed()) win.webContents.send('hidden');
  });
  win.on('closed', () => { stopVoiceWorker(); stopLiveBackdrop(); syncLiveBlur(false); clearTimeout(shapeTimer); clearTimeout(leaveTimer); clearTimeout(pinTimer); clearTimeout(liveBlurTimer); clearTimeout(moveBackdropTimer); nativeWindow?.stdin.end(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  win.webContents.session.setPermissionCheckHandler(() => false);

  const validSender = event => event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame;
  const on = (channel, handle) => ipcMain.handle(channel, (event, ...args) => {
    if (validSender(event)) return handle(...args);
  });

  // Direct 240Hz X11 XMoveWindow drag loop inside window.py (works cleanly on type: 'toolbar' with zero shadow).
  ipcMain.on('drag-start', event => {
    if (!validSender(event) || !win || win.isDestroyed() || !win.isVisible() || leaving) return;
    const window = win.getNativeWindowHandle().readUInt32LE();
    const scale = displayScale || 1;
    const primary = currentLiveCards[0] || { x: 36, y: topPad, width: 392, height: 320 };
    const minX = Math.round((area.x + 8 - primary.x) * scale);
    const maxX = Math.round((area.x + area.width - 8 - (primary.x + primary.width)) * scale);
    const minY = Math.round((area.y + 8 - primary.y) * scale);
    const maxY = Math.round((area.y + area.height - 8 - (primary.y + primary.height)) * scale);
    nativeSend({ action: 'start_move', window, minX, maxX: Math.max(minX, maxX), minY, maxY: Math.max(minY, maxY) });
  });

  // Lightweight live blur geometry stream during morph animations (zero XShape churn, backpressure-coalesced).
  ipcMain.on('live-rect', (event, surfaces) => {
    if (!validSender(event) || !win || win.isDestroyed() || !win.isVisible() || leaving) return;
    const shapes = sanitizeShapes(surfaces);
    if (!shapes.length) return;
    currentLiveCards = shapes;
    syncLiveBlur(true);
  });

  on('resize', (_height, nextExpanded, surfaces, liveCount) => {
    const wasExpanded = expanded;
    expanded = nextExpanded === true;
    const shapes = sanitizeShapes(surfaces);
    layout(shapes, Number.isInteger(liveCount) && liveCount >= 0 ? Math.min(liveCount, shapes.length) : 0);
    if (expanded !== wasExpanded && win.isVisible() && !leaving) {
      backdropStaticCount = 0;
      scheduleLiveBackdrop(40, true);
    }
  });
  on('hide', dismiss);
  on('settings', settings);
  on('save-settings', async (provider, key, options) => {
    if (['codex', 'gemini', 'deepseek'].includes(provider)) prefs.provider = provider;
    if (options && typeof options === 'object') {
      if (codexEfforts.has(options.codexEffort)) prefs.codexEffort = options.codexEffort;
      if (geminiLevels.has(options.geminiThinking)) prefs.geminiThinking = options.geminiThinking;
    }
    if (typeof key === 'string' && key.length < 512 && key.trim()) {
      sessionKey = key.trim();
      if (await encryptedStorage()) prefs.deepseekKey = (await safeStorage.encryptStringAsync(sessionKey)).toString('base64');
    }
    await savePrefs();
    return settings();
  });
  on('projects', async () => (await getScope()).projects);
  on('pick-folder', async (projectPath) => {
    const known = await getScope();
    if (projectPath && !projectItem(projectPath, known)) return null;
    const result = await dialog.showOpenDialog(win, { title: projectPath ? '选择 Agent 产出目录' : '选择项目目录', properties: ['openDirectory'] });
    if (result.canceled || !result.filePaths[0]) return null;
    const directory = await fs.realpath(result.filePaths[0]);
    if (projectPath) {
      const list = prefs.agentDirs[projectPath] ||= [];
      const folder = path.basename(directory);
      if (!list.some(item => item.directory === directory)) list.push({ name: ['outputs', 'notes'].includes(folder) ? path.basename(path.dirname(directory)) : folder, directory });
    } else if (!known.projects.some(project => project.path === directory)) {
      prefs.projects.push(directory);
      scope = null;
    }
    await savePrefs();
    return directory;
  });
  on('project-context', async projectPath => {
    const project = projectItem(projectPath, await getScope());
    return project ? sources.projectContext(project, prefs.agentDirs[projectPath] || []) : null;
  });
  on('search', async (query, mode, projectPath) => {
    if (typeof query !== 'string' || query.length > 240) return { files: [], apps: [] };
    const known = await getScope();
    const fileResults = await sources.search(query, mode, known, projectItem(projectPath, known));
    const needle = query.toLowerCase().trim();
    const appResults = mode === 'content' || !needle ? [] : apps.filter(item => (
      `${item.name} ${item.generic} ${item.id} ${item.keywords.join(' ')}`.toLowerCase().includes(needle)
    )).slice(0, 5);
    return { files: fileResults, apps: appResults };
  });
  on('read', async file => sources.loadText(sources.allowed.get(file)));
  on('open', async (kind, value) => {
    if (kind === 'app' && apps.some(item => item.id === value)) {
      await run(python, [helper, 'launch', value], { timeout: 8000 });
      dismiss();
      return;
    }
    if (kind === 'web' && safeWeb(value)) return shell.openExternal(safeWeb(value));
    if (!sources.allowed.has(value) || await fs.realpath(value).catch(() => null) !== value) throw new Error('找不到这个来源。');
    if (kind === 'reveal') return shell.showItemInFolder(value);
    if (kind === 'file') {
      const error = await shell.openPath(value);
      if (error) throw new Error(error);
    }
  });
  on('open-model-app', async () => {
    const launched = prefs.provider === 'deepseek'
      ? await launchDesktopCandidates(['dsh-desktop-next.desktop', 'dsh.desktop'], 'https://chat.deepseek.com')
      : prefs.provider === 'gemini'
        ? await launchDesktopCandidates(['gemini.desktop', 'google-gemini.desktop'], 'https://gemini.google.com')
        : await launchDesktopCandidates(['chatgpt.desktop'], 'https://chatgpt.com');
    if (launched) dismiss();
    return launched;
  });
  on('copy', value => { if (typeof value === 'string') clipboard.writeText(value.slice(0, 250_000)); });
  const readNotes = () => fs.readFile(notesFile, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  on('notes', async () => { await notesQueue.catch(() => {}); return readNotes(); });
  on('save-notes', (value, append) => {
    if (typeof value !== 'string' || value.length > 1_000_000) throw new Error('记事本已超过可保存的长度。');
    notesQueue = notesQueue.catch(() => {}).then(async () => {
      const notes = append ? `${(await readNotes()).trimEnd()}\n\n${value}`.trimStart() : value;
      if (notes.length > 1_000_000) throw new Error('记事本已超过可保存的长度。');
      await fs.writeFile(`${notesFile}.tmp`, notes, { mode: 0o600 });
      await fs.rename(`${notesFile}.tmp`, notesFile);
    });
    return notesQueue;
  });
  on('stop', () => running?.abort());
  on('reset-chat', () => { if (!running) conversation = []; });
  on('voice-start', () => {
    ensureVoiceWorker();
    const id = ++voiceSeq;
    voiceActiveId = id;
    voiceSend({ action: 'start', id });
    return { id };
  });
  on('voice-stop', id => {
    if (Number.isInteger(id)) voiceSend({ action: 'stop', id });
  });
  on('voice-cancel', id => {
    if (id === voiceActiveId) voiceActiveId = null;
    if (Number.isInteger(id)) voiceSend({ action: 'cancel', id });
  });
  on('ask', async ({ id, message, attachments, commits, projectPath }) => {
    if (typeof message !== 'string' || !message.trim() || message.length > 16000) throw new Error('请输入问题，长度上限为 16000 字符。');
    if (running) throw new Error('请等当前回复结束。');
    const controller = new AbortController();
    running = controller;
    const provider = prefs.provider;
    const timeout = AbortSignal.timeout(180_000);
    const signal = AbortSignal.any([controller.signal, timeout]);
    const current = { role: 'user', content: message };
    let partial = '';
    let recordedAnswer;
    try {
      let refs = (await Promise.all((attachments || []).slice(0, 8).map(async file => {
        const item = sources.allowed.get(file);
        const text = await sources.loadText(item, 7000);
        return text ? { item, name: item.agent ? `${item.agent} / ${item.name}` : item.name, ...text } : null;
      }))).filter(Boolean);
      if (!signal.aborted && typeof projectPath === 'string' && !refs.length && !commits?.length) {
        const project = projectItem(projectPath, await getScope());
        if (project) {
          const previous = conversation.at(-1);
          const followsPrevious = /这个|那个|刚才|上面|前面|上一|前述|继续|补全|续写|\b(?:this|that|continue)\b/i.test(message);
          const earlier = followsPrevious && previous?.projectPath === projectPath ? previous.question : '';
          refs = await sources.projectMatches(project, `${message.slice(0, 300)}\n${earlier.slice(0, 300)}`);
        }
      }
      if (commits?.length) refs.push({ name: '最近 Git 提交', content: commits.slice(0, 5).join('\n').slice(0, 3200) });
      current.content = answers.withReferences(message, refs);
      signal.throwIfAborted();
      const prior = [];
      let remaining = 115_000 - current.content.length;
      for (const { pair } of conversation.slice(-4).reverse()) {
        const length = pair.reduce((sum, turn) => sum + turn.content.length, 0);
        if (length > remaining) break;
        prior.unshift(...pair);
        remaining -= length;
      }
      const messages = [...prior, current];
      const emit = answer => {
        if (signal.aborted) return;
        partial = answer;
        if (!win.isDestroyed()) win.webContents.send('answer', id, answer);
      };
      const codexEffort = codexEfforts.has(prefs.codexEffort) ? prefs.codexEffort : 'max';
      const geminiThinking = geminiLevels.has(prefs.geminiThinking) ? prefs.geminiThinking : 'medium';
      const reply = provider === 'deepseek'
        ? await answers.deepseek(messages, await apiKey(), emit, signal)
        : provider === 'gemini'
          ? await answers.gemini(messages, emit, signal, geminiThinking)
          : await answers.codex(messages, emit, signal, codexEffort);
      signal.throwIfAborted();
      recordedAnswer = reply;
      return { reply, sources: refs.map(ref => ref.item).filter(Boolean) };
    } catch (error) {
      if (controller.signal.aborted) {
        recordedAnswer = partial ? `${partial}\n\n[生成已停止，回复未完成]` : '[生成已停止，未生成回复]';
        return null;
      }
      if (timeout.aborted) throw new Error('回复超时，可以重试。');
      throw error;
    } finally {
      if (recordedAnswer !== undefined) {
        const pair = [current, { role: 'assistant', content: recordedAnswer }];
        conversation = [...conversation.slice(-3), { question: message, projectPath, pair }];
      }
      running = null;
    }
  });
  await win.loadFile(path.join(__dirname, 'index.html'));
  ready = true;
  show();
}
