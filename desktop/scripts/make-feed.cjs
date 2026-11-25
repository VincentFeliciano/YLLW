// Writes dist/update-feed/latest.json for the builds in dist/, for the public
// milk-crate-updates repo. Usage: npm run feed [-- <base url for the files>]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pkg = require('../package.json');
const v = pkg.version;
const base = (process.argv[2] || pkg.updateFeed.replace(/[^/]+$/, '')).replace(/\/?$/, '/');
const dist = path.join(__dirname, '..', 'dist');
const out = path.join(dist, 'update-feed');
fs.mkdirSync(out, { recursive: true });
const entry = (name) => {
  const p = path.join(dist, name);
  if (!fs.existsSync(p)) return undefined;
  const buf = fs.readFileSync(p);
  fs.copyFileSync(p, path.join(out, name));
  return { url: base + encodeURIComponent(name), sha512: crypto.createHash('sha512').update(buf).digest('base64'), size: buf.length };
};
const notesFile = path.join(__dirname, '..', 'release-notes.md');
const feed = {
  version: v,
  date: new Date().toISOString().slice(0, 10),
  notes: fs.existsSync(notesFile) ? fs.readFileSync(notesFile, 'utf8').trim() : '',
  setup: entry(`milk-crate-setup-${v}.exe`),
  portable: entry(`milk-crate-portable-${v}.exe`),
};
fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify(feed, null, 2) + '\n');
console.log('wrote', path.join(out, 'latest.json'), JSON.stringify({ version: v, setup: !!feed.setup, portable: !!feed.portable }));
