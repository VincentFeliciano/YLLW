// YLLW desktop shell: hosts the YLLW UI and gives its panes real
// Chromium <webview>s, so live sites and localhost load with sync and editing.
const { app, BrowserWindow, ipcMain, webContents, Menu, shell, session, dialog, net } = require('electron');
const path = require('path');
const fs = require('fs');
const engines = require('./engines');
const updater = require('./updater');
const projects = require('./projects');

// The app was called milk crate before 0.5.0. Keep using that settings folder when it
// exists, so tabs, layouts, settings and downloaded engines carry over to YLLW.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const before = path.join(app.getPath('appData'), 'milk crate');
  if (fs.existsSync(before)) app.setPath('userData', before);
}

let win = null;
const CDP_ALLOWED = new Set([
  'Emulation.setEmulatedMedia',
  'Emulation.setTouchEmulationEnabled',
  'Emulation.setDeviceMetricsOverride',
  'Emulation.setPageScaleFactor',
  'Network.enable',
  'Network.emulateNetworkConditions',
  'Network.getCookies',
  'Network.setCookie',
  'Network.deleteCookies',
  'Network.clearBrowserCookies',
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
  // Panes are drawn scaled down to fit, so capturePage would return a thumbnail.
  // Ask Chromium to render the visible area at the device's own CSS size instead.
  const wc = pane(id);
  try {
    if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
    const vv = (await wc.debugger.sendCommand('Page.getLayoutMetrics')).cssVisualViewport;
    const shot = await wc.debugger.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: vv.pageX, y: vv.pageY, width: vv.clientWidth, height: vv.clientHeight, scale: vv.scale } });
    return 'data:image/png;base64,' + shot.data;
  } catch (err) {
    return (await wc.capturePage()).toDataURL();
  }
});
ipcMain.handle('mc:devtools', (e, id) => {
  fromHost(e);
  pane(id).openDevTools({ mode: 'detach' });
});

// ---------- other engines (Firefox, WebKit) ----------
engines.init((ch, payload) => { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); });
const okKey = (k) => typeof k === 'string' && /^p\d{1,6}$/.test(k);
const xb = (name, fn) => ipcMain.handle('mc:xb:' + name, async (e, ...a) => {
  fromHost(e);
  if (name !== 'status' && name !== 'install' && !okKey(a[0])) throw new Error('Bad pane');
  return fn(...a);
});
xb('status', () => engines.status());
xb('net', (k, o) => engines.net(k, {
  offline: !!(o && o.offline), latency: Math.max(0, Math.min(10000, (o && o.latency) | 0)),
}));
xb('install', (which) => engines.install(Array.isArray(which) ? which : null));
xb('open', (k, o) => {
  if (!o || !['firefox', 'webkit', 'chromium'].includes(o.engine)) throw new Error('Unknown engine');
  if (o.engine === 'chromium' && !process.env.MC_TEST_CHROMIUM) throw new Error('Unknown engine');
  return engines.open(k, {
    engine: o.engine, w: Math.max(200, Math.min(3840, o.w | 0)), h: Math.max(200, Math.min(3000, o.h | 0)),
    mobile: !!o.mobile, type: String(o.type || ''), scheme: o.scheme === 'dark' || o.scheme === 'light' ? o.scheme : null,
    motion: !!o.motion, bridge: String(o.bridge || ''), url: o.url, html: o.html, path: o.path,
    net: o.net ? { offline: !!o.net.offline, latency: Math.max(0, Math.min(10000, o.net.latency | 0)) } : null,
  });
});
xb('goto', (k, o) => engines.goto(k, o || {}));
xb('cmd', (k, m) => engines.cmd(k, m));
xb('input', (k, ev) => engines.input(k, ev || {}));
xb('emulate', (k, o) => engines.emulate(k, o || {}));
xb('capture', (k) => engines.capture(k));
xb('close', (k) => engines.close(k));

// ---------- updates ----------
updater.init((st) => { if (win && !win.isDestroyed()) win.webContents.send('mc:upd', st); });
ipcMain.handle('mc:upd:state', (e) => { fromHost(e); return updater.state(); });
ipcMain.handle('mc:upd:check', (e) => { fromHost(e); return updater.check(); });
ipcMain.handle('mc:upd:download', (e) => { fromHost(e); return updater.download(); });
ipcMain.handle('mc:upd:install', (e) => { fromHost(e); return updater.install(); });

// ---------- settings that need the main process ----------
const prefs = { downloads: '' };
const prefsFile = () => path.join(app.getPath('userData'), 'prefs.json');
function loadPrefs() {
  try { Object.assign(prefs, JSON.parse(fs.readFileSync(prefsFile(), 'utf8'))); } catch (e) {}
  if (prefs.downloads && !fs.existsSync(prefs.downloads)) prefs.downloads = '';
}
function savePrefs() { try { fs.writeFileSync(prefsFile(), JSON.stringify(prefs)); } catch (e) {} }
ipcMain.handle('mc:prefs', (e) => { fromHost(e); return { downloads: prefs.downloads, defaultDownloads: app.getPath('downloads'), version: app.getVersion() }; });
ipcMain.handle('mc:pickFolder', async (e) => {
  fromHost(e);
  const r = await dialog.showOpenDialog(win, { title: 'Downloads folder', defaultPath: prefs.downloads || app.getPath('downloads'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  prefs.downloads = r.filePaths[0];
  savePrefs();
  return prefs.downloads;
});
ipcMain.handle('mc:resetFolder', (e) => { fromHost(e); prefs.downloads = ''; savePrefs(); return ''; });
ipcMain.handle('mc:clearData', async (e, o) => {
  fromHost(e);
  o = o || {};
  const ses = session.fromPartition('persist:milkcrate');
  if (o.cookies) await ses.clearStorageData({ storages: ['cookies', 'localstorage', 'indexdb', 'serviceworkers', 'cachestorage', 'websql', 'filesystem', 'shadercache'] });
  if (o.cache) { await ses.clearCache(); await ses.clearHostResolverCache(); }
  return true;
});
const dlDir = () => prefs.downloads || app.getPath('downloads');
function watchDownloads(ses, direct) {
  ses.on('will-download', (_e, item) => {
    const name = item.getFilename().replace(/[\\/:*?"<>|]+/g, '_') || 'download';
    if (direct && prefs.downloads) {
      // files a site downloads go straight to the chosen folder, without overwriting
      let p = path.join(prefs.downloads, name), i = 1;
      const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
      while (fs.existsSync(p)) p = path.join(prefs.downloads, `${base} (${i++})${ext}`);
      item.setSavePath(p);
    } else {
      item.setSaveDialogOptions({ defaultPath: path.join(dlDir(), name) });
    }
  });
}

// Reads a stylesheet or source map for export (no page CORS rules here). Web only, capped.
ipcMain.handle('mc:fetchText', async (e, url) => {
  fromHost(e);
  if (!/^https?:\/\//i.test(String(url))) throw new Error('Only web addresses');
  const res = await net.fetch(String(url), { session: session.fromPartition('persist:milkcrate') });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const t = await res.text();
  return t.length > 6e6 ? t.slice(0, 6e6) : t;
});
// Saves exported CSS or SCSS where the user picks.
ipcMain.handle('mc:save', async (e, name, text) => {
  fromHost(e);
  const safe = String(name || 'styles.css').replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'styles.css';
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(dlDir(), safe), filters: [{ name: 'Stylesheets', extensions: ['css', 'scss', 'sass', 'txt'] }] });
  if (r.canceled || !r.filePath) return null;
  await fs.promises.writeFile(r.filePath, String(text), 'utf8');
  return r.filePath;
});

// ---------- local projects ----------
projects.init((ch, payload) => { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); },
  { get: () => prefs.projects || [], set: (l) => { prefs.projects = l; savePrefs(); } });
const ph = (name, fn) => ipcMain.handle('mc:proj:' + name, async (e, ...a) => { fromHost(e); return fn(...a); });
ph('info', () => projects.info());
ph('open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open a project folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return projects.info();
  return projects.setRoot(r.filePaths[0]);
});
ph('openRecent', (p) => projects.openRecent(String(p)));
ph('close', () => projects.close());
ph('run', (name) => projects.run(String(name)));
ph('stop', () => projects.stop());
ph('list', () => projects.list());
ph('read', (rels) => projects.read(rels));
ph('write', (items, opts) => projects.write(items, path.join(app.getPath('userData'), 'project-backups'), opts));
ph('serve', () => projects.serve());
ph('unserve', () => projects.unserve());
ph('reveal', () => { const r = projects.root(); if (r) shell.openPath(r); return true; });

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
    // target=_blank links load in the same pane instead of new windows. A real popup
    // (window.open with a size, like "Sign in with Google") opens as its own small
    // window that keeps its link to the page, so the sign-in can report back.
    wc.setWindowOpenHandler(({ url, disposition }) => {
      const web = /^https?:/i.test(url);
      if (disposition === 'new-window' && (web || url === 'about:blank')) {
        return { action: 'allow', overrideBrowserWindowOptions: popupOptions() };
      }
      if (web) wc.loadURL(url);
      return { action: 'deny' };
    });
    wc.on('did-create-window', (w) => {
      // A popup's own popups and new tabs stay inside that popup.
      const pw = w.webContents;
      pw.setWindowOpenHandler(({ url }) => {
        if (/^https?:/i.test(url)) pw.loadURL(url);
        return { action: 'deny' };
      });
      pw.on('will-navigate', (e, url) => { if (!/^(https?:|about:blank)/i.test(url)) e.preventDefault(); });
      pw.on('will-redirect', (e, url) => { if (!/^https?:/i.test(url)) e.preventDefault(); });
    });
  }
});

// Sites with a certificate the browser can't trust (a self-signed dev server, say) are refused
// until you press Open anyway on the warning page. That allows the one host and port, for
// panes and their popups only, until YLLW quits. Nothing is ever allowed globally.
const certOK = new Set();
app.on('certificate-error', (event, wc, url, _error, _cert, callback) => {
  let host = '';
  try { host = new URL(url).host.toLowerCase(); } catch (e) { /* not a web address */ }
  const pane = wc && !wc.isDestroyed() && (wc.getType() === 'webview' || (wc.getType() === 'window' && !(win && wc === win.webContents)));
  if (pane && host && certOK.has(host)) { event.preventDefault(); callback(true); return; }
  callback(false);
});
ipcMain.handle('mc:certAllow', (e, host) => {
  fromHost(e);
  host = String(host || '').toLowerCase();
  if (!host || host.length > 260 || !/^[a-z0-9.\-\[\]:]+$/.test(host)) throw new Error('Not a host');
  certOK.add(host);
  return true;
});
ipcMain.handle('mc:certList', (e) => { fromHost(e); return [...certOK]; });

// Sign-in popups opened from panes.
function popupOptions() {
  return {
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'build', 'icon.png'),
    minWidth: 320,
    minHeight: 400,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false },
  };
}

// Sites like Google refuse to sign in "embedded" browsers that name themselves in their
// user agent. Panes send the same user agent as the Chrome they are built on.
function plainUA(ua) {
  return String(ua || '').replace(/\s(Electron|YLLW|yllw|milk-crate|milk crate)\/\S+/g, '');
}
app.userAgentFallback = plainUA(app.userAgentFallback);

function lockSession(ses) {
  ses.setUserAgent(plainUA(ses.getUserAgent()));
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(PERMS_ALLOWED.has(perm)));
  ses.setPermissionCheckHandler((_wc, perm) => PERMS_ALLOWED.has(perm));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 720,
    minHeight: 500,
    title: 'YLLW',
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
  loadPrefs();
  watchDownloads(session.defaultSession, false);
  watchDownloads(session.fromPartition('persist:milkcrate'), true);
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
let quitting = false;
app.on('before-quit', (e) => {
  if (quitting) return;
  quitting = true;
  e.preventDefault();
  Promise.race([Promise.all([engines.shutdown(), projects.stop()]), new Promise((r) => setTimeout(r, 4000))]).finally(() => app.quit());
});
