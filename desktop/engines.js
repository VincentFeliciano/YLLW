// Other browser engines for YLLW panes: Firefox (Gecko) and WebKit (the
// engine inside Safari), driven by Playwright. Each engine pane is a real page in
// that engine; the app shows it as a live picture and forwards mouse and keys.
// The same bridge script as the Chromium panes runs inside, so sync, picking,
// edits and checks work there too.
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { app } = require('electron');

const ENGINES = ['firefox', 'webkit'];
const NAMES = { firefox: 'Firefox', webkit: 'WebKit', chromium: 'Chromium' };
const SAMPLE_ORIGIN = 'http://fieldkit.demo';

let pw = null;
let send = () => {};
const browsers = {};        // engine -> Promise<Browser>
const panes = new Map();    // key -> pane record
let installing = null;

function enginesDir() {
  return path.join(app.getPath('userData'), 'engines');
}
function playwright() {
  if (!pw) {
    // Engines live in the user's app data folder, not inside the app.
    if (!process.env.PLAYWRIGHT_BROWSERS_PATH) process.env.PLAYWRIGHT_BROWSERS_PATH = enginesDir();
    pw = require('playwright-core');
  }
  return pw;
}
// Test hook: lets the test suite stand a local Chromium in for an engine.
function testExe(engine) {
  return engine === 'chromium' ? process.env.MC_TEST_CHROMIUM : null;
}
function installed(engine) {
  if (testExe(engine)) return true;
  try {
    return fs.existsSync(playwright()[engine].executablePath());
  } catch (e) {
    return false;
  }
}
function status() {
  const s = { dir: enginesDir(), installing: installing ? installing.which : null };
  ENGINES.forEach((e) => { s[e] = installed(e); });
  if (process.env.MC_TEST_CHROMIUM) s.chromium = true;
  return s;
}

// One-time download of the engines with Playwright's own installer.
function install(which) {
  if (installing) return installing.promise;
  const list = (which && which.length ? which : ENGINES).filter((e) => ENGINES.includes(e));
  playwright();
  const cli = path.join(path.dirname(require.resolve('playwright-core/package.json')), 'cli.js');
  const promise = new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, 'install', ...list], {
      env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1', PLAYWRIGHT_BROWSERS_PATH: enginesDir() }),
      windowsHide: true,
    });
    let tail = '';
    const onData = (d) => {
      const t = String(d);
      tail = (tail + t).slice(-2000);
      const m = t.match(/(\d{1,3})%/g);
      const name = /firefox/i.test(t) ? 'Firefox' : /webkit/i.test(t) ? 'WebKit' : null;
      if (m) send('mc:xb:install', { pct: parseInt(m[m.length - 1], 10), name });
      else if (name) send('mc:xb:install', { name });
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => { installing = null; resolve({ ok: false, error: String(err.message || err), status: status() }); });
    child.on('close', (code) => {
      installing = null;
      const st = status();
      const ok = code === 0 && list.every((e) => st[e]);
      resolve({ ok, error: ok ? null : tail.trim().split('\n').slice(-3).join(' '), status: st });
    });
  });
  installing = { which: list, promise };
  return promise;
}

function launch(engine) {
  if (!browsers[engine]) {
    const exe = testExe(engine);
    const type = playwright()[engine];
    browsers[engine] = type.launch(exe ? { headless: true, executablePath: exe } : { headless: true })
      .then((b) => { b.on('disconnected', () => { delete browsers[engine]; }); return b; })
      .catch((e) => { delete browsers[engine]; throw e; });
  }
  return browsers[engine];
}

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

function rec(key) {
  const r = panes.get(key);
  if (!r) throw new Error('Unknown engine pane');
  return r;
}

async function frame(r, force) {
  if (!r.page || r.closed || r.shooting) { if (r.page) r.dirty = true; return; }
  r.shooting = true;
  r.dirty = false;
  try {
    const buf = await r.page.screenshot({ type: 'jpeg', quality: 72, animations: 'allow', caret: 'initial', timeout: 8000 });
    const b64 = buf.toString('base64');
    if (force || b64 !== r.last) {
      r.last = b64;
      send('mc:xb:frame', { key: r.key, data: 'data:image/jpeg;base64,' + b64 });
    }
  } catch (e) {
    /* page busy or navigating: the next tick tries again */
  } finally {
    r.shooting = false;
  }
}
function tick(r) {
  if (r.closed) return;
  const idle = Date.now() - r.touched > 4000;
  frame(r).finally(() => {
    if (!r.closed) r.timer = setTimeout(() => tick(r), r.dirty ? 60 : idle ? 1200 : 250);
  });
}
function touch(r) {
  r.touched = Date.now();
  r.dirty = true;
}

async function open(key, o) {
  await close(key);
  const r = { key, engine: o.engine, closed: false, touched: Date.now(), dirty: true, html: {} };
  panes.set(key, r);
  send('mc:xb:state', { key, state: 'starting' });
  try {
    const browser = await launch(o.engine);
    if (r.closed) return { ok: false };
    const mobile = !!o.mobile;
    const ctxOpts = {
      viewport: { width: o.w, height: o.h },
      deviceScaleFactor: 1,
      colorScheme: o.scheme || 'no-preference',
      reducedMotion: o.motion ? 'reduce' : 'no-preference',
      ignoreHTTPSErrors: false,
    };
    // Firefox in Playwright has no mobile mode; WebKit pretends to be iOS Safari on phones and tablets.
    if (o.engine === 'webkit' && mobile) Object.assign(ctxOpts, { isMobile: true, hasTouch: true, userAgent: o.type === 'tablet' ? IPAD : IOS });
    const ctx = await browser.newContext(ctxOpts);
    r.ctx = ctx;
    await ctx.exposeBinding('__dbxSend', (src, m) => {
      if (!r.closed && src.frame === src.page.mainFrame() && m && m.dbx) send('mc:xb:msg', { key, m });
    });
    await ctx.addInitScript({ content: 'if(window.top===window){' + o.bridge + '\n}' });
    // The built-in sample and pasted HTML are served from a made-up origin.
    await ctx.route(SAMPLE_ORIGIN + '/**', (route) => {
      const u = new URL(route.request().url());
      const body = r.html[u.pathname] || r.html['*'];
      if (body == null) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not in the sample' });
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
    });
    if (o.net) await net(key, o.net);
    const page = await ctx.newPage();
    r.page = page;
    page.on('console', (msg) => {
      const t = msg.type();
      const level = t === 'error' ? 'error' : t === 'warning' ? 'warn' : t === 'info' ? 'info' : 'log';
      send('mc:xb:msg', { key, m: { dbx: 1, t: 'log', level, msg: String(msg.text()).slice(0, 2000) } });
      touch(r);
    });
    page.on('pageerror', (err) => {
      send('mc:xb:msg', { key, m: { dbx: 1, t: 'log', level: 'error', msg: String(err && err.message || err).slice(0, 2000) } });
    });
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) { send('mc:xb:nav', { key, url: f.url() }); touch(r); }
    });
    page.on('load', () => touch(r));
    send('mc:xb:state', { key, state: 'ready', name: NAMES[o.engine], version: browser.version() });
    tick(r);
    // don't hold the pane back while a slow page (or its web fonts) loads; frames already stream
    if (o.url || o.html) goto(key, o).catch(() => {});
    return { ok: true, version: browser.version() };
  } catch (e) {
    send('mc:xb:state', { key, state: 'error', error: String(e && e.message || e).split('\n')[0] });
    return { ok: false, error: String(e && e.message || e) };
  }
}

async function goto(key, o) {
  const r = rec(key);
  if (!r.page) return;
  let url = o.url;
  if (o.html != null) {
    const p = o.path && o.path.charAt(0) === '/' ? o.path : '/';
    r.html = { '*': o.html };
    r.html[p] = o.html;
    url = SAMPLE_ORIGIN + p;
  }
  if (!/^(https?|file):/i.test(url || '')) return;
  touch(r);
  try {
    await r.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (e) {
    if (!r.closed) send('mc:xb:msg', { key, m: { dbx: 1, t: 'log', level: 'error', msg: "Couldn't load " + url + ': ' + String(e.message || e).split('\n')[0] } });
  }
  touch(r);
}

async function cmd(key, m) {
  const r = panes.get(key);
  if (!r || !r.page) return;
  touch(r);
  try {
    await r.page.evaluate((x) => { if (window.__dbxRecv) window.__dbxRecv(x); }, m);
  } catch (e) { /* navigating */ }
  setTimeout(() => touch(r), 120);
}

function input(key, ev) {
  const r = panes.get(key);
  if (!r || !r.page) return;
  // one event at a time per pane, so a press never overtakes its release
  r.q = (r.q || Promise.resolve()).then(() => doInput(r, ev));
  return r.q;
}
async function doInput(r, ev) {
  const p = r.page;
  if (r.closed) return;
  touch(r);
  try {
    if (ev.type === 'move') await p.mouse.move(ev.x, ev.y);
    else if (ev.type === 'down') { await p.mouse.move(ev.x, ev.y); await p.mouse.down({ button: ev.button || 'left' }); }
    else if (ev.type === 'up') { await p.mouse.move(ev.x, ev.y); await p.mouse.up({ button: ev.button || 'left' }); }
    else if (ev.type === 'wheel') { await p.mouse.move(ev.x, ev.y); await p.mouse.wheel(ev.dx || 0, ev.dy || 0); }
    else if (ev.type === 'type') await p.keyboard.type(String(ev.text || '').slice(0, 200));
    else if (ev.type === 'press') await p.keyboard.press(String(ev.key || ''));
  } catch (e) { /* ignore a dropped event */ }
  setTimeout(() => touch(r), 80);
}

async function emulate(key, o) {
  const r = panes.get(key);
  if (!r || !r.page) return;
  touch(r);
  try {
    if (o.w && o.h) await r.page.setViewportSize({ width: o.w, height: o.h });
    await r.page.emulateMedia({ colorScheme: o.scheme || 'no-preference', reducedMotion: o.motion ? 'reduce' : 'no-preference' });
  } catch (e) { /* ignore */ }
  touch(r);
}

// Throttling for Firefox and WebKit: Playwright can take a page offline and we can hold each
// request back, but neither engine lets us cap the download speed.
async function net(key, o) {
  const r = panes.get(key);
  if (!r || !r.ctx) return;
  r.net = { offline: !!o.offline, latency: o.latency | 0 };
  try { await r.ctx.setOffline(r.net.offline); } catch (e) { /* ignore */ }
  if (r.net.latency && !r.delay) {
    r.delay = (route) => new Promise((ok) => setTimeout(ok, (r.net && r.net.latency) || 0)).then(() => route.fallback()).catch(() => {});
    try { await r.ctx.route('**/*', r.delay); } catch (e) { r.delay = null; }
  } else if (!r.net.latency && r.delay) {
    const d = r.delay; r.delay = null;
    try { await r.ctx.unroute('**/*', d); } catch (e) { /* ignore */ }
  }
}

async function capture(key) {
  const r = rec(key);
  const buf = await r.page.screenshot({ type: 'png', timeout: 15000 });
  return 'data:image/png;base64,' + buf.toString('base64');
}

async function close(key) {
  const r = panes.get(key);
  if (!r) return;
  r.closed = true;
  clearTimeout(r.timer);
  panes.delete(key);
  try { if (r.ctx) await r.ctx.close(); } catch (e) { /* already gone */ }
}

async function shutdown() {
  for (const k of [...panes.keys()]) await close(k);
  for (const e of Object.keys(browsers)) {
    try { (await browsers[e]).close(); } catch (x) { /* gone */ }
  }
}

module.exports = {
  init(fn) { send = fn; },
  status, install, open, goto, cmd, input, emulate, net, capture, close, shutdown,
};
