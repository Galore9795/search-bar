const { contextBridge, ipcRenderer } = require('electron');

const channels = ['resize', 'hide', 'settings', 'save-settings', 'projects', 'pick-folder', 'project-context', 'search', 'read', 'open', 'open-model-app', 'copy', 'stop', 'ask', 'reset-chat', 'notes', 'save-notes', 'voice-start', 'voice-stop', 'voice-cancel'];
const requests = Object.fromEntries(channels.map(name => [name, (...args) => ipcRenderer.invoke(name, ...args)]));
contextBridge.exposeInMainWorld('prism', {
  ...requests,
  dragStart: () => ipcRenderer.send('drag-start'),
  liveRect: surfaces => ipcRenderer.send('live-rect', surfaces),
  onSummon: handler => ipcRenderer.on('summon', (_event, height, backdrop) => handler(height, backdrop)),
  onBackdrop: handler => ipcRenderer.on('backdrop', (_event, backdrop) => handler(backdrop)),
  onLiveBlur: handler => ipcRenderer.on('live-blur', (_event, cards) => handler(cards)),
  onReveal: handler => ipcRenderer.on('reveal', () => handler()),
  onDismiss: handler => ipcRenderer.on('dismiss', () => handler()),
  onHidden: handler => ipcRenderer.on('hidden', () => handler()),
  onVoice: handler => ipcRenderer.on('voice', (_event, payload) => handler(payload)),
  onAnswer: handler => ipcRenderer.on('answer', (_event, id, answer) => handler(id, answer)),
});
