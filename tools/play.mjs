// Plays the game on this computer, and keeps it up to date from GitHub: `npm run play`, then open
// http://127.0.0.1:5550/ (or the port given: `node tools/play.mjs 5551`).
//
// It serves dist/ as `npm run serve` does (building it first if it is not there), and answers the game's own
// updater (src/update.js), which shows in its menus:
//   GET  /__update/status   what is new on GitHub: the branch this copy follows is fetched, and how many commits
//                           it is behind is told, with their titles
//   POST /__update          those commits are pulled (fast-forward only: changes made here are never overwritten),
//                           the packages are installed again if they changed, and the game is built again. The
//                           page then reloads itself, and is the new game.
// Only this computer can reach it (it listens on 127.0.0.1), and an update must be asked for by the game's own page:
// a page from anywhere else cannot send the header it needs without being let, and it is never let.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(import.meta.url), '..', '..');
const root = resolve(here, 'dist');
const port = Number(process.argv[2] ?? 5550);
const types = { '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4' };
const windows = process.platform === 'win32';

/** Runs a command in the repository; gives back { ok, out }. */
function run(cmd, args) {
  return new Promise((done) => {
    let out = '';
    const p = spawn(cmd, args, { cwd: here, shell: windows, env: process.env });
    p.stdout.on('data', (d) => { out += d; process.stdout.write(d); });
    p.stderr.on('data', (d) => { out += d; process.stderr.write(d); });
    p.on('error', (e) => done({ ok: false, out: out + String(e.message) }));
    p.on('close', (code) => done({ ok: code === 0, out }));
  });
}
const git = async (...args) => { const r = await run('git', args); return { ...r, out: r.out.trim() }; };
const npm = (...args) => run('npm', args);

// ------------------------------------------------------------------------------------------------ what is new
let checked = null, checkedAt = 0, busy = false;
async function status(fresh = false) {
  if (!fresh && checked && Date.now() - checkedAt < 30000) return checked;
  const inGit = await git('rev-parse', '--is-inside-work-tree');
  if (!inGit.ok) return (checked = { can: false, why: 'This copy was not cloned with git, so it cannot update itself' });
  const branch = (await git('rev-parse', '--abbrev-ref', 'HEAD')).out;
  const upstream = await git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
  if (!upstream.ok) return (checked = { can: false, why: `The branch ${branch} follows nothing on GitHub` });
  const [remote, remoteBranch] = [upstream.out.split('/')[0], upstream.out.split('/').slice(1).join('/')];
  const fetched = await git('fetch', '--quiet', remote, remoteBranch);
  const local = (await git('rev-parse', '--short', 'HEAD')).out;
  const counts = (await git('rev-list', '--left-right', '--count', `HEAD...${upstream.out}`)).out.split(/\s+/).map(Number);
  const subjects = (await git('log', '--format=%s', '-n', '8', `HEAD..${upstream.out}`)).out.split('\n').filter(Boolean);
  const dirty = (await git('status', '--porcelain', '--untracked-files=no')).out.length > 0;
  checked = { can: true, branch, local, ahead: counts[0] || 0, behind: counts[1] || 0, subjects, dirty, offline: !fetched.ok };
  checkedAt = Date.now();
  return checked;
}

// ------------------------------------------------------------------------------------------------ updating
async function update() {
  const s = await status(true);
  if (!s.can) return { ok: false, why: s.why };
  if (s.offline) return { ok: false, why: 'Could not reach GitHub' };
  if (!s.behind) return { ok: true, updated: false, why: 'Already up to date' };
  const lock = (await git('rev-parse', 'HEAD:package-lock.json')).out, pkg = (await git('rev-parse', 'HEAD:package.json')).out;
  const pulled = await git('pull', '--ff-only');
  if (!pulled.ok) return { ok: false, why: s.dirty || s.ahead ? 'This copy has changes of its own: update it with git by hand' : 'git pull failed', log: pulled.out.slice(-2000) };
  if ((await git('rev-parse', 'HEAD:package-lock.json')).out !== lock || (await git('rev-parse', 'HEAD:package.json')).out !== pkg) {
    const installed = await npm('install');
    if (!installed.ok) return { ok: false, why: 'npm install failed', log: installed.out.slice(-2000) };
  }
  const built = await npm('run', 'build');
  if (!built.ok) return { ok: false, why: 'The new version did not build', log: built.out.slice(-2000) };
  checked = null;
  return { ok: true, updated: true, from: s.local, to: (await git('rev-parse', '--short', 'HEAD')).out, count: s.behind };
}

const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
  if (path === '/__update/status' && req.method === 'GET') return json(res, 200, { ...(await status(url.searchParams.has('fresh'))), busy });
  if (path === '/__update') {
    // (only the game's own page: a POST, from this server's own origin, with the header only a script that was let may send)
    const origin = req.headers.origin, host = req.headers.host;
    if (req.method !== 'POST' || req.headers['x-small-magic'] !== 'update' || (origin && origin !== `http://${host}`)) return json(res, 403, { ok: false, why: 'Not from the game' });
    if (busy) return json(res, 409, { ok: false, why: 'Already updating' });
    busy = true;
    try { return json(res, 200, await update()); } finally { busy = false; }
  }
  let file = normalize(join(root, path));
  if (!file.startsWith(root)) return void res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return void res.writeHead(404).end('not found');
  res.writeHead(200, { 'Content-Type': types[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', async () => {
  if (!existsSync(join(root, 'index.html'))) { console.log('Building the game first...'); await npm('run', 'build'); }
  console.log(`\nSmall Magic is on http://127.0.0.1:${port}/  (updates from GitHub in Settings)\n`);
});
