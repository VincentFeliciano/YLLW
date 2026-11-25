// Checks a small public feed (latest.json) for a newer milk crate, downloads the
// matching Windows build, checks its SHA-512 and hands over to it.
// The feed and the files live in a public repo that holds builds only, so no token
// is needed and the source repo stays private.
const { app, net } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const pkg = require('./package.json');

const HOSTS = ['raw.githubusercontent.com', 'github.com', 'objects.githubusercontent.com', 'media.githubusercontent.com'];
let send = () => {};
let state = { state: 'idle' };
let feed = null;
let file = null;

const portable = () => !!process.env.PORTABLE_EXECUTABLE_FILE;
const feedURL = () => process.env.MC_UPDATE_FEED || pkg.updateFeed || '';
function set(s) {
  state = Object.assign({ current: app.getVersion(), portable: portable() }, s);
  send(state);
  return state;
}
function cmp(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  return 0;
}
// Only follow files on GitHub's own hosts (or the test feed's own server).
function okURL(u) {
  let x;
  try { x = new URL(u); } catch (e) { return false; }
  if (process.env.MC_UPDATE_FEED) {
    try { if (x.origin === new URL(process.env.MC_UPDATE_FEED).origin) return true; } catch (e) {}
  }
  return x.protocol === 'https:' && HOSTS.includes(x.hostname);
}
function asset() {
  if (!feed) return null;
  return portable() ? feed.portable : feed.setup;
}

async function check() {
  const url = feedURL();
  if (!url) return set({ state: 'error', error: 'No update address is set in this build' });
  // don't undo a download that is running or finished
  if (['downloading', 'ready', 'installing'].includes(state.state)) return state;
  set({ state: 'checking' });
  try {
    const res = await net.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (res.status === 404) return set({ state: 'none', checkedAt: Date.now(), note: 'No update has been published yet' });
    if (!res.ok) throw new Error('The update server answered ' + res.status);
    const m = JSON.parse((await res.text()).slice(0, 200000));
    if (!m || !/^\d+\.\d+\.\d+$/.test(String(m.version))) throw new Error('The update file is not valid');
    for (const k of ['setup', 'portable']) {
      const a = m[k];
      if (a && (!okURL(a.url) || !/^[A-Za-z0-9+/=]{80,100}$/.test(String(a.sha512)))) throw new Error('The update file is not valid');
    }
    feed = m;
    file = null;
    if (cmp(m.version, app.getVersion()) <= 0) return set({ state: 'none', checkedAt: Date.now(), latest: m.version });
    if (!asset()) return set({ state: 'none', checkedAt: Date.now(), latest: m.version, note: 'This update has no file for this kind of install' });
    return set({ state: 'available', checkedAt: Date.now(), version: m.version, notes: String(m.notes || '').slice(0, 2000), size: asset().size || 0 });
  } catch (e) {
    return set({ state: 'error', error: String(e.message || e) });
  }
}

async function download() {
  const a = asset();
  if (!a || ['downloading', 'ready', 'installing'].includes(state.state) || cmp(feed.version, app.getVersion()) <= 0) return state;
  if (process.platform !== 'win32' && !process.env.MC_UPDATE_FEED) return set({ state: 'error', error: 'Updates install on Windows only' });
  const name = path.basename(new URL(a.url).pathname).replace(/[^\w.\- ]+/g, '_');
  if (!/\.exe$/i.test(name)) return set({ state: 'error', error: 'The update file is not valid' });
  const dir = path.join(app.getPath('temp'), 'milkcrate-update');
  const dest = path.join(dir, name);
  const v = feed.version;
  set({ state: 'downloading', version: v, pct: 0 });
  try {
    await fs.promises.mkdir(dir, { recursive: true });
    const res = await net.fetch(a.url, { cache: 'no-store' });
    if (!res.ok || !res.body) throw new Error('The download failed (' + res.status + ')');
    const total = +res.headers.get('content-length') || a.size || 0;
    const hash = crypto.createHash('sha512');
    const out = fs.createWriteStream(dest);
    const reader = res.body.getReader();
    let got = 0, last = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
      if (total && Date.now() - last > 250) { last = Date.now(); set({ state: 'downloading', version: v, pct: Math.min(99, Math.round(got / total * 100)) }); }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
    if (a.size && got !== a.size) throw new Error('The download was incomplete');
    if (hash.digest('base64') !== a.sha512) {
      await fs.promises.unlink(dest).catch(() => {});
      throw new Error("The download didn't match its checksum, so it was thrown away");
    }
    file = dest;
    return set({ state: 'ready', version: v, notes: String(feed.notes || '').slice(0, 2000) });
  } catch (e) {
    file = null;
    return set({ state: 'error', error: String(e.message || e), version: v });
  }
}

// Installed copy: run the setup silently; it waits for us to close, updates in place
// and opens milk crate again. Portable copy: put the new .exe next to the old one and open it.
function install() {
  if (!file || state.state !== 'ready') return state;
  if (process.platform !== 'win32') return set({ state: 'error', error: 'Updates install on Windows only' });
  let exe = file;
  let args = ['/S', '/RELAUNCH'];
  if (portable()) {
    exe = path.join(path.dirname(process.env.PORTABLE_EXECUTABLE_FILE), path.basename(file));
    if (exe !== process.env.PORTABLE_EXECUTABLE_FILE) fs.copyFileSync(file, exe);
    args = [];
  }
  spawn(exe, args, { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 300);
  return set({ state: 'installing', version: state.version });
}

module.exports = {
  init(fn) { send = fn; },
  state: () => Object.assign({ current: app.getVersion(), portable: portable(), feed: !!feedURL() }, state),
  check, download, install, cmp,
};
