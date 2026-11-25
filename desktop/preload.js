// Exposes a few desktop-only calls to the milk crate UI.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('milkDesktop', {
  desktop: true,
  cdp: (id, method, params) => ipcRenderer.invoke('mc:cdp', id, method, params).catch(() => null),
  capture: (id) => ipcRenderer.invoke('mc:capture', id),
  devtools: (id) => ipcRenderer.invoke('mc:devtools', id).catch(() => null),
  fetchText: (url) => ipcRenderer.invoke('mc:fetchText', url),
  save: (name, text) => ipcRenderer.invoke('mc:save', name, text),
  xb: {
    status: () => ipcRenderer.invoke('mc:xb:status'),
    install: (which) => ipcRenderer.invoke('mc:xb:install', which),
    open: (k, o) => ipcRenderer.invoke('mc:xb:open', k, o),
    goto: (k, o) => ipcRenderer.invoke('mc:xb:goto', k, o).catch(() => null),
    cmd: (k, m) => ipcRenderer.invoke('mc:xb:cmd', k, m).catch(() => null),
    input: (k, ev) => ipcRenderer.invoke('mc:xb:input', k, ev).catch(() => null),
    emulate: (k, o) => ipcRenderer.invoke('mc:xb:emulate', k, o).catch(() => null),
    capture: (k) => ipcRenderer.invoke('mc:xb:capture', k),
    close: (k) => ipcRenderer.invoke('mc:xb:close', k).catch(() => null),
    on: (fn) => {
      ['mc:xb:frame', 'mc:xb:msg', 'mc:xb:nav', 'mc:xb:state', 'mc:xb:install'].forEach((ch) => {
        ipcRenderer.on(ch, (_e, d) => fn(ch.slice(6), d));
      });
    },
  },
});
