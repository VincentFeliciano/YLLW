// Local projects: open a folder, run one of its package.json scripts, find the
// local address it serves, and read or write its style files for "Save to project".
// The renderer never passes a path of its own: the folder comes from a dialog
// (or the recent list this file keeps), and every file path is checked to sit inside it.
const { spawn, execFile } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const SKIP = new Set(['node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.output', '.cache', '.parcel-cache', '.turbo', '.vercel', 'coverage', '.angular', 'vendor', 'bower_components', '.idea', '.vscode']);
const EXT = new Set(['.css', '.scss', '.sass', '.less', '.pcss', '.postcss', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.tsx', '.html', '.htm', '.vue', '.svelte', '.astro']);
const MAX_FILES = 4000, MAX_SIZE = 768 * 1024, MAX_TOTAL = 40 * 1024 * 1024;
const SCRIPT_RE = /^[\w:.\-@/+]{1,80}$/;
const URL_RE = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]|[\w-]+\.localhost)(?::\d{2,5})?(?:\/[^\s'"<>)\]]*)?/i;
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g;

let send = () => {};
let store = null; // { get(), set(list) } for the recent folders
let cur = null; // { root, name }
let child = null, runInfo = null, outBuf = [];
let server = null, serveInfo = null; // built-in preview server for plain HTML folders

function init(sender, recentStore) { send = sender; store = recentStore; }

function readPkg(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch (e) { return null; }
}
function pm(root) {
  if (fs.existsSync(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(root, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(root, 'bun.lockb')) || fs.existsSync(path.join(root, 'bun.lock'))) return 'bun';
  return 'npm';
}
function info() {
  if (!cur) return { root: null, recent: recent() };
  const pkg = readPkg(cur.root);
  const scripts = pkg && pkg.scripts && typeof pkg.scripts === 'object' ? Object.entries(pkg.scripts).filter(([k, v]) => SCRIPT_RE.test(k) && typeof v === 'string').map(([k, v]) => ({ name: k, cmd: v.slice(0, 300) })) : [];
  return {
    root: cur.root, name: (pkg && typeof pkg.name === 'string' && pkg.name) || path.basename(cur.root),
    hasPkg: !!pkg, scripts, pm: pm(cur.root), installed: fs.existsSync(path.join(cur.root, 'node_modules')),
    run: runInfo, serve: serveInfo, out: outBuf.slice(-200), recent: recent(),
  };
}
function recent() { return (store.get() || []).filter((p) => typeof p === 'string' && fs.existsSync(p)).slice(0, 8); }
function remember(root) { store.set([root].concat(recent().filter((p) => p !== root)).slice(0, 8)); }

async function setRoot(root) {
  const real = await fs.promises.realpath(root);
  const st = await fs.promises.stat(real);
  if (!st.isDirectory()) throw new Error('Not a folder');
  await stop();
  await unserve();
  cur = { root: real };
  outBuf = [];
  remember(real);
  return info();
}
function openRecent(root) {
  if (!recent().includes(root)) throw new Error('Not a recent project');
  return setRoot(root);
}
function close() { stop(); unserve(); cur = null; outBuf = []; return null; }

// ---------- built-in preview server ----------
// Serves the open folder on 127.0.0.1 only, read-only, for sites that have no dev command.
// Every request is resolved inside the folder; nothing outside it is ever sent.
const MIME = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json', '.map': 'application/json' };
async function resolveReq(root, urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch (e) { return null; }
  if (rel.includes('\0')) return null;
  let abs = path.resolve(root, '.' + path.posix.normalize('/' + rel));
  if (abs !== root && !abs.startsWith(root + path.sep)) return null;
  try {
    let real = await fs.promises.realpath(abs);
    if (real !== root && !real.startsWith(root + path.sep)) return null;
    let st = await fs.promises.stat(real);
    if (st.isDirectory()) {
      real = path.join(real, 'index.html');
      st = await fs.promises.stat(real);
    }
    return st.isFile() ? { p: real, size: st.size } : null;
  } catch (e) {
    if (!path.extname(abs)) { try { const h = abs + '.html'; const st = await fs.promises.stat(h); if (st.isFile()) return { p: h, size: st.size }; } catch (e2) {} }
    return null;
  }
}
function serve() {
  if (!cur) throw new Error('Open a project first');
  if (server && serveInfo && serveInfo.root === cur.root) return Promise.resolve(info());
  return unserve().then(() => new Promise((res, rej) => {
    const root = cur.root;
    const s = http.createServer(async (req, resp) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') { resp.writeHead(405); return resp.end(); }
      const f = await resolveReq(root, req.url || '/');
      if (!f) { resp.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return resp.end('<!doctype html><title>Not found</title><p style="font:16px system-ui;padding:24px">This file isn\'t in the folder.</p>'); }
      resp.writeHead(200, { 'Content-Type': MIME[path.extname(f.p).toLowerCase()] || 'application/octet-stream', 'Content-Length': f.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return resp.end();
      fs.createReadStream(f.p).on('error', () => resp.destroy()).pipe(resp);
    });
    s.on('error', rej);
    s.listen(0, '127.0.0.1', () => {
      server = s;
      serveInfo = { root, url: 'http://127.0.0.1:' + s.address().port + '/' };
      send('mc:proj:state', info());
      res(info());
    });
  }));
}
function unserve() {
  const s = server;
  server = null; serveInfo = null;
  if (!s) return Promise.resolve(cur ? info() : null);
  return new Promise((res) => { s.close(() => res(cur ? info() : null)); if (s.closeAllConnections) s.closeAllConnections(); });
}

// ---------- running a script ----------
function push(kind, text) {
  const clean = String(text).replace(ANSI, '').replace(/\r(?!\n)/g, '\n');
  const lines = clean.split('\n');
  for (const l of lines) {
    if (!l.trim()) continue;
    outBuf.push({ k: kind, t: l.slice(0, 2000) });
    if (outBuf.length > 400) outBuf.shift();
  }
  send('mc:proj:out', { k: kind, t: clean });
  if (runInfo && !runInfo.url) {
    const m = clean.match(URL_RE);
    if (m) {
      runInfo.url = m[0].replace('0.0.0.0', 'localhost').replace(/[.,;]+$/, '');
      send('mc:proj:state', info());
    }
  }
}
function run(name) {
  if (!cur) throw new Error('Open a project first');
  const i = info();
  if (!SCRIPT_RE.test(String(name)) || !i.scripts.some((s) => s.name === name)) throw new Error('That script is not in package.json');
  if (child) throw new Error('A script is already running');
  const tool = i.pm, win = process.platform === 'win32';
  const env = Object.assign({}, process.env, { BROWSER: 'none', FORCE_COLOR: '0', NO_COLOR: '1' });
  outBuf = [];
  child = spawn(tool, ['run', name], { cwd: cur.root, env, shell: win, detached: !win, windowsHide: true });
  runInfo = { script: name, cmd: tool + ' run ' + name, pid: child.pid, url: null, at: Date.now() };
  child.stdout.on('data', (d) => push('out', d));
  child.stderr.on('data', (d) => push('err', d));
  const me = child;
  child.on('error', (e) => { push('err', e.code === 'ENOENT' ? tool + " wasn't found. Install Node.js (and " + tool + ') and try again.' : e.message); });
  child.on('exit', (code, sig) => {
    if (child !== me) return;
    child = null;
    const r = runInfo; runInfo = null;
    send('mc:proj:exit', { code, signal: sig, script: r && r.script });
    send('mc:proj:state', info());
  });
  send('mc:proj:state', info());
  return info();
}
function stop() {
  const c = child;
  if (!c) return Promise.resolve(info());
  return new Promise((res) => {
    const done = () => res(info());
    c.once('exit', done);
    try {
      if (process.platform === 'win32') execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], () => {});
      else { try { process.kill(-c.pid, 'SIGTERM'); } catch (e) { c.kill('SIGTERM'); } }
    } catch (e) {}
    setTimeout(() => {
      if (child === c) { try { if (process.platform !== 'win32') process.kill(-c.pid, 'SIGKILL'); else c.kill(); } catch (e) {} }
    }, 2500);
    setTimeout(done, 4000);
  });
}

// ---------- files ----------
function inside(rel) {
  if (!cur || typeof rel !== 'string' || !rel || rel.length > 600 || path.isAbsolute(rel) || rel.includes('\0')) throw new Error('Bad path');
  const abs = path.resolve(cur.root, rel);
  if (abs !== cur.root && !abs.startsWith(cur.root + path.sep)) throw new Error('Outside the project');
  return abs;
}
async function realInside(rel) {
  const abs = inside(rel);
  const real = await fs.promises.realpath(abs);
  if (!real.startsWith(cur.root + path.sep)) throw new Error('Outside the project');
  return real;
}
const toRel = (abs) => path.relative(cur.root, abs).split(path.sep).join('/');

async function list() {
  if (!cur) throw new Error('Open a project first');
  const out = [];
  async function walk(dir, depth) {
    if (out.length >= MAX_FILES || depth > 12) return;
    let ents;
    try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const d of ents) {
      if (out.length >= MAX_FILES) return;
      if (d.isSymbolicLink()) continue;
      const p = path.join(dir, d.name);
      if (d.isDirectory()) { if (!SKIP.has(d.name) && !d.name.startsWith('.')) await walk(p, depth + 1); continue; }
      if (!d.isFile() || !EXT.has(path.extname(d.name).toLowerCase())) continue;
      try { const st = await fs.promises.stat(p); if (st.size <= MAX_SIZE) out.push({ rel: toRel(p), size: st.size, mtime: st.mtimeMs }); } catch (e) {}
    }
  }
  await walk(cur.root, 0);
  return out;
}
async function read(rels) {
  if (!cur) throw new Error('Open a project first');
  const out = [];
  let total = 0;
  for (const rel of (Array.isArray(rels) ? rels : []).slice(0, MAX_FILES)) {
    try {
      const p = await realInside(rel);
      const st = await fs.promises.stat(p);
      if (!st.isFile() || st.size > MAX_SIZE || total + st.size > MAX_TOTAL) { out.push({ rel, error: 'too big' }); continue; }
      total += st.size;
      out.push({ rel, text: await fs.promises.readFile(p, 'utf8'), mtime: st.mtimeMs });
    } catch (e) { out.push({ rel, error: 'missing' }); }
  }
  return out;
}
// Writes only files that already exist in the project, and only if none changed
// on disk since they were read. Keeps a copy of each original in backupDir.
async function write(items, backupDir, opts) {
  if (!cur) throw new Error('Open a project first');
  if (!Array.isArray(items) || !items.length || items.length > 200) throw new Error('Nothing to write');
  const plan = [];
  for (const it of items) {
    if (!it || typeof it.text !== 'string' || it.text.length > 4 * MAX_SIZE) throw new Error('Bad file');
    const p = await realInside(it.rel);
    if (!EXT.has(path.extname(p).toLowerCase())) throw new Error("YLLW only writes style and source files");
    const st = await fs.promises.stat(p);
    if (!st.isFile()) throw new Error(it.rel + ' is not a file');
    if (typeof it.mtime === 'number' && Math.abs(st.mtimeMs - it.mtime) > 1) {
      const e = new Error(it.rel + ' changed on disk since YLLW read it'); e.changed = it.rel; throw e;
    }
    plan.push({ rel: it.rel, p, before: await fs.promises.readFile(p, 'utf8'), text: it.text });
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const bdir = path.join(backupDir, path.basename(cur.root).replace(/[^\w.-]+/g, '_') + '-' + stamp);
  const skip = new Set(opts && Array.isArray(opts.noBackup) ? opts.noBackup : []);
  for (const f of plan) {
    if (skip.has(f.rel)) continue;
    const b = path.join(bdir, f.rel);
    await fs.promises.mkdir(path.dirname(b), { recursive: true });
    await fs.promises.writeFile(b, f.before, 'utf8');
  }
  const done = [];
  for (const f of plan) {
    await fs.promises.writeFile(f.p, f.text, 'utf8');
    const st = await fs.promises.stat(f.p);
    done.push({ rel: f.rel, mtime: st.mtimeMs });
  }
  return { files: done, backup: plan.some((f) => !skip.has(f.rel)) ? bdir : null };
}

module.exports = { init, info, setRoot, openRecent, close, run, stop, list, read, write, serve, unserve, root: () => cur && cur.root };
