// Tiny dev server: serves the files and compiles src/styles/main.scss on request,
// with an inline source map that includes the SCSS sources.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
let sass = null;
try { sass = require('sass'); } catch (e) { console.warn('sass is not installed, so main.css is served as plain CSS. Run npm install for SCSS.'); }
const root = __dirname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.map': 'application/json' };
function mainCss() {
  const entry = path.join(root, 'src/styles/main.scss');
  if (!sass) return fs.readFileSync(path.join(root, 'src/styles/fallback.css'), 'utf8');
  const out = sass.compile(entry, { sourceMap: true, sourceMapIncludeSources: true, style: 'expanded' });
  const map = Buffer.from(JSON.stringify(out.sourceMap)).toString('base64');
  return out.css + '\n/*# sourceMappingURL=data:application/json;base64,' + map + ' */\n';
}
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  try {
    if (url === '/styles/main.css') { res.writeHead(200, { 'content-type': 'text/css', 'cache-control': 'no-store' }); return res.end(mainCss()); }
    const file = path.join(root, url === '/' ? 'index.html' : url);
    if (!file.startsWith(root) || file.includes('node_modules')) { res.writeHead(403); return res.end(); }
    const body = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(e.message);
    res.writeHead(e.code === 'ENOENT' ? 404 : 500); res.end(e.code === 'ENOENT' ? 'Not found' : 'Error');
  }
});
const want = +(process.argv[process.argv.indexOf('--port') + 1] || process.env.PORT) || 5173;
function listen(port) {
  server.once('error', (e) => { if (e.code === 'EADDRINUSE' && port < want + 20) listen(port + 1); else throw e; });
  server.listen(port, '127.0.0.1', () => {
    console.log('\n  Sample shop dev server ready\n');
    console.log('  ➜  Local:   http://localhost:' + port + '/\n');
  });
}
listen(want);
