// Exposes a few desktop-only calls to the YLLW UI.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('milkDesktop', {
  desktop: true,
  cdp: (id, method, params) => ipcRenderer.invoke('mc:cdp', id, method, params).catch(() => null),
  capture: (id) => ipcRenderer.invoke('mc:capture', id),
  devtools: (id) => ipcRenderer.invoke('mc:devtools', id).catch(() => null),
  fetchText: (url) => ipcRenderer.invoke('mc:fetchText', url),
  save: (name, text) => ipcRenderer.invoke('mc:save', name, text),
  prefs: () => ipcRenderer.invoke('mc:prefs').catch(() => null),
  pickFolder: () => ipcRenderer.invoke('mc:pickFolder').catch(() => null),
  resetFolder: () => ipcRenderer.invoke('mc:resetFolder').catch(() => null),
  clearData: (o) => ipcRenderer.invoke('mc:clearData', o),
  certAllow: (host) => ipcRenderer.invoke('mc:certAllow', host),
  certList: () => ipcRenderer.invoke('mc:certList').catch(() => []),
  proj: {
    info: () => ipcRenderer.invoke('mc:proj:info'),
    open: () => ipcRenderer.invoke('mc:proj:open'),
    openRecent: (p) => ipcRenderer.invoke('mc:proj:openRecent', p),
    close: () => ipcRenderer.invoke('mc:proj:close'),
    run: (name) => ipcRenderer.invoke('mc:proj:run', name),
    stop: () => ipcRenderer.invoke('mc:proj:stop'),
    list: () => ipcRenderer.invoke('mc:proj:list'),
    read: (rels) => ipcRenderer.invoke('mc:proj:read', rels),
    write: (items, opts) => ipcRenderer.invoke('mc:proj:write', items, opts),
    serve: () => ipcRenderer.invoke('mc:proj:serve'),
    unserve: () => ipcRenderer.invoke('mc:proj:unserve'),
    reveal: () => ipcRenderer.invoke('mc:proj:reveal'),
    on: (fn) => { ['mc:proj:out', 'mc:proj:state', 'mc:proj:exit'].forEach((ch) => ipcRenderer.on(ch, (_e, d) => fn(ch.slice(8), d))); },
  },
  update: {
    state: () => ipcRenderer.invoke('mc:upd:state').catch(() => null),
    check: () => ipcRenderer.invoke('mc:upd:check'),
    download: () => ipcRenderer.invoke('mc:upd:download'),
    install: () => ipcRenderer.invoke('mc:upd:install'),
    on: (fn) => ipcRenderer.on('mc:upd', (_e, d) => fn(d)),
  },
  xb: {
    status: () => ipcRenderer.invoke('mc:xb:status'),
    install: (which) => ipcRenderer.invoke('mc:xb:install', which),
    open: (k, o) => ipcRenderer.invoke('mc:xb:open', k, o),
    goto: (k, o) => ipcRenderer.invoke('mc:xb:goto', k, o).catch(() => null),
    cmd: (k, m) => ipcRenderer.invoke('mc:xb:cmd', k, m).catch(() => null),
    input: (k, ev) => ipcRenderer.invoke('mc:xb:input', k, ev).catch(() => null),
    emulate: (k, o) => ipcRenderer.invoke('mc:xb:emulate', k, o).catch(() => null),
    net: (k, o) => ipcRenderer.invoke('mc:xb:net', k, o).catch(() => null),
    capture: (k) => ipcRenderer.invoke('mc:xb:capture', k),
    close: (k) => ipcRenderer.invoke('mc:xb:close', k).catch(() => null),
    on: (fn) => {
      ['mc:xb:frame', 'mc:xb:msg', 'mc:xb:nav', 'mc:xb:state', 'mc:xb:install'].forEach((ch) => {
        ipcRenderer.on(ch, (_e, d) => fn(ch.slice(6), d));
      });
    },
  },
});
