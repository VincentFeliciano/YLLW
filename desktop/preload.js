// Exposes a few desktop-only calls to the milk crate UI.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('milkDesktop', {
  desktop: true,
  cdp: (id, method, params) => ipcRenderer.invoke('mc:cdp', id, method, params).catch(() => null),
  capture: (id) => ipcRenderer.invoke('mc:capture', id),
  devtools: (id) => ipcRenderer.invoke('mc:devtools', id).catch(() => null),
});
