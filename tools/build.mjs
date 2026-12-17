// Static "build": copies the playable game to dist/ (no bundling, no network). Run: npm run build
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true }); fs.mkdirSync(dist, { recursive: true });
const copy = (from, to) => { fs.mkdirSync(path.dirname(path.join(dist, to)), { recursive: true }); fs.copyFileSync(path.join(root, from), path.join(dist, to)); };
copy('play.html', 'index.html');                                  // the dev-only physics lab (index.html/lab.js in the source tree) is NOT shipped
const DEV_ONLY = new Set(['lab.js', 'labLevel.js']);
for (const f of fs.readdirSync(path.join(root, 'src'))) if (f.endsWith('.js') && !DEV_ONLY.has(f)) copy('src/' + f, 'src/' + f);
copy('data/frostfall.level.json', 'data/frostfall.level.json');
for (const f of fs.readdirSync(path.join(root, 'assets'))) { const p = path.join(root, 'assets', f); if (fs.statSync(p).isDirectory()) { for (const g of fs.readdirSync(p)) copy('assets/' + f + '/' + g, 'assets/' + f + '/' + g); } else copy('assets/' + f, 'assets/' + f); }
for (const f of ['ASSET_LICENSES.md']) copy(f, f);
// check every relative import resolves inside dist
const bad = []; for (const f of fs.readdirSync(path.join(dist, 'src'))) { const t = fs.readFileSync(path.join(dist, 'src', f), 'utf8'); for (const m of t.matchAll(/from '(\.[^']+)'/g)) if (!fs.existsSync(path.join(dist, 'src', m[1]))) bad.push(f + ' -> ' + m[1]); }
if (bad.length) { console.error('missing imports:', bad); process.exit(1); }
const size = (p) => fs.statSync(path.join(dist, p)).size, gz = (p) => zlib.gzipSync(fs.readFileSync(path.join(dist, p))).length;
const all = []; const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : all.push(path.relative(dist, p)); } }; walk(dist);
const total = all.reduce((a, f) => a + size(f), 0), mp3 = all.filter((f) => f.endsWith('.mp3')).reduce((a, f) => a + size(f), 0);
const initial = ['index.html', 'data/frostfall.level.json', 'assets/sprites.png', 'assets/sprites.json', 'assets/logo.png', 'assets/audio/title.ogg', 'assets/audio/frostfall.ogg', 'assets/audio/manifest.json', ...all.filter((f) => f.startsWith('src/') || /bg_.*\.png$/.test(f) || /sfx_.*\.ogg$/.test(f))];
const rawI = initial.reduce((a, f) => a + size(f), 0), gzI = initial.reduce((a, f) => a + gz(f), 0);
console.log('dist files:', all.length, '| total', (total / 1e6).toFixed(2), 'MB (of which MP3 fallbacks', (mp3 / 1e6).toFixed(2), 'MB)');
console.log('initial load (page, scripts, level, art, title+level music, sfx): raw', (rawI / 1e6).toFixed(2), 'MB, gzip', (gzI / 1e6).toFixed(2), 'MB');
console.log('code: ' + all.filter((f) => f.startsWith('src/')).reduce((a, f) => a + size(f), 0) + ' bytes raw (unminified, un-bundled)');
