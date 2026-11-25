// Runs in every pane. Connects the page's bridge script to the milk crate UI.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('__dbxSend', (m) => {
  try { ipcRenderer.sendToHost('dbx', m); } catch (e) { /* pane closing */ }
});
ipcRenderer.on('dbxc', (_e, m) => {
  window.postMessage(Object.assign({}, m, { dbxc: 1 }), '*');
});
