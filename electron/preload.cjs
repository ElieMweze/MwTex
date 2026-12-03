// Safe bridge between the MwTex page and the desktop process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mwtexDesktop', {
  platform: process.platform,
  initialFile: () => ipcRenderer.invoke('file:initial'),
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (args) => ipcRenderer.invoke('file:save', args),
  saveBinary: (args) => ipcRenderer.invoke('file:saveBinary', args),
  reveal: (p) => ipcRenderer.invoke('file:reveal', p),
  latexCheck: () => ipcRenderer.invoke('latex:check'),
  compile: (args) => ipcRenderer.invoke('latex:compile', args),
  onOpenRequest: (fn) => ipcRenderer.on('file:open-request', (_e, f) => fn(f)),
});
