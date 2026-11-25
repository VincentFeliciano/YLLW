// milk crate desktop shell: hosts the milk crate UI and gives its panes real
// Chromium <webview>s, so live sites and localhost load with sync and editing.
const { app, BrowserWindow, ipcMain, webContents, Menu, shell, session } = require('electron');
const path = require('path');

let win = null;
const CDP_ALLOWED = new Set([
  'Emulation.setEmulatedMedia',
  'Emulation.setTouchEmulationEnabled',
  'Emulation.setDeviceMetricsOverride',
]);
const PERMS_ALLOWED = new Set(['fullscreen', 'clipboard-sanitized-write']);

// Only act on panes that belong to our own window.
function pane(id) {
  const wc = webContents.fromId(id);
  if (!wc || wc.isDestroyed() || wc.getType() !== 'webview' || !win || wc.hostWebContents !== win.webContents) {
    throw new Error('Unknown pane');
  }
  return wc;
}
function fromHost(e) {
  if (!win || e.sender !== win.webContents) throw new Error('Not allowed');
}

ipcMain.handle('mc:cdp', async (e, id, method, params) => {
  fromHost(e);
  if (!CDP_ALLOWED.has(method)) throw new Error('Not allowed');
  const wc = pane(id);
  if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
  return wc.debugger.sendCommand(method, params || {});
});
ipcMain.handle('mc:capture', async (e, id) => {
  fromHost(e);
  const img = await pane(id).capturePage();
  return img.toDataURL();
});
ipcMain.handle('mc:devtools', (e, id) => {
  fromHost(e);
  pane(id).openDevTools({ mode: 'detach' });
});

app.on('web-contents-created', (_e, wc) => {
  // Every pane gets the same locked-down settings and the bridge preload.
  wc.on('will-attach-webview', (ev, prefs, params) => {
    delete prefs.preloadURL;
    prefs.preload = path.join(__dirname, 'wv-preload.js');
    prefs.contextIsolation = true;
    prefs.nodeIntegration = false;
    prefs.nodeIntegrationInSubFrames = false;
    prefs.sandbox = true;
    prefs.webSecurity = true;
    if (!/^(https?|file|data):/i.test(params.src || '')) ev.preventDefault();
  });
  if (wc.getType() === 'webview') {
    // target=_blank links and window.open load in the same pane instead of new windows.
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https?:/i.test(url)) wc.loadURL(url);
      return { action: 'deny' };
    });
  }
});

function lockSession(ses) {
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(PERMS_ALLOWED.has(perm)));
  ses.setPermissionCheckHandler((_wc, perm) => PERMS_ALLOWED.has(perm));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 720,
    minHeight: 500,
    title: 'milk crate',
    backgroundColor: '#f4f3ef',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('app.milkcrate.desktop');
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
  } else {
    Menu.setApplicationMenu(null);
  }
  lockSession(session.defaultSession);
  lockSession(session.fromPartition('persist:milkcrate'));
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
