// 고! 스톱! 요괴장터 — 데스크톱 앱
// 설치본에 게임이 통째로 들어 있고, 켤 때마다 사이트의 패치 목록(manifest)과 비교해
// 바뀐 파일만 받아 덮어쓴다. 인터넷이 없으면 가진 그대로 실행한다.
const { app, BrowserWindow, protocol, net, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const DEV = !app.isPackaged;
const SITE = (DEV && process.env.GOSTOP_SITE) || 'https://gostop-roguelike.vercel.app/';
const SHELL_VERSION = 1; // 앱 껍데기 버전. manifest.minShell 이 이보다 크면 새 설치 파일이 필요하다
const RELEASES = 'https://github.com/seyunjung010204-gif/gostop-roguelike/releases/latest';

const BUNDLED = app.isPackaged ? path.join(process.resourcesPath, 'game') : (process.env.GOSTOP_BUNDLED || path.join(__dirname, '..', 'dist'));
const PATCH = () => path.join(app.getPath('userData'), 'patch');
const FILES = () => path.join(PATCH(), 'files');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

const readJSON = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32);
const bundledManifest = () => readJSON(path.join(BUNDLED, 'patch', 'manifest.json'));
// 받아 둔 패치가 설치본보다 옛것이면 (새 설치 파일로 다시 깐 경우) 버린다
const currentManifest = () => {
  const p = readJSON(path.join(PATCH(), 'manifest.json'));
  const b = bundledManifest();
  if (p && (!b || p.built > b.built)) return p;
  return b;
};

// 파일 하나의 실제 위치: 지금 버전 해시가 설치본과 같으면 설치본, 아니면 받아 둔 패치 파일
function resolveFile(rel) {
  const cur = currentManifest();
  const base = bundledManifest();
  const want = cur?.files?.[rel];
  if (want && base?.files?.[rel]?.h !== want.h) {
    const p = path.join(FILES(), rel);
    if (fs.existsSync(p)) return p;
  }
  return path.join(BUNDLED, rel);
}

async function fetchWithTimeout(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await net.fetch(url, { signal: ctl.signal, cache: 'no-store' }); } finally { clearTimeout(t); }
}

// 패치: 바뀐 파일만 받아 검사하고 넣는다. 다 받은 뒤에야 manifest 를 바꾸므로 중간에 끊겨도 안전하다.
async function patch(report) {
  report('패치 확인 중…');
  let remote;
  try {
    const r = await fetchWithTimeout(SITE + 'patch/manifest.json', 8000);
    if (!r.ok) throw new Error(r.status);
    remote = await r.json();
  } catch {
    report('오프라인: 가진 그대로 시작합니다');
    return { ok: true };
  }
  if ((remote.minShell || 1) > SHELL_VERSION) return { needShell: true };
  const cur = currentManifest();
  if (cur && cur.id === remote.id) { report('최신 버전입니다'); return { ok: true }; }
  const base = bundledManifest();
  const todo = Object.entries(remote.files).filter(([rel, f]) => {
    if (base?.files?.[rel]?.h === f.h) return false;
    const p = path.join(FILES(), rel);
    if (!fs.existsSync(p)) return true;
    try { return sha(fs.readFileSync(p)) !== f.h; } catch { return true; }
  });
  const total = todo.reduce((a, [, f]) => a + f.s, 0);
  let done = 0, n = 0;
  for (const [rel, f] of todo) {
    report(`패치 받는 중… ${++n}/${todo.length} (${(done / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB)`);
    const url = SITE + rel.split('/').map(encodeURIComponent).join('/');
    let buf;
    try {
      const r = await fetchWithTimeout(url, 60000);
      if (!r.ok) throw new Error(r.status);
      buf = Buffer.from(await r.arrayBuffer());
    } catch {
      report('패치를 받다가 끊겼습니다. 가진 그대로 시작합니다');
      return { ok: true };
    }
    if (sha(buf) !== f.h) continue; // 사이트가 그 사이 바뀌었으면 다음 실행 때 다시
    const p = path.join(FILES(), rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p + '.part', buf);
    fs.renameSync(p + '.part', p);
    done += f.s;
  }
  fs.mkdirSync(PATCH(), { recursive: true });
  fs.writeFileSync(path.join(PATCH(), 'manifest.json'), JSON.stringify(remote));
  // 이제 안 쓰는 옛 패치 파일 정리
  const keep = new Set(Object.keys(remote.files).filter((rel) => base?.files?.[rel]?.h !== remote.files[rel].h));
  const sweep = (d) => {
    if (!fs.existsSync(d)) return;
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) { sweep(p); continue; }
      const rel = path.relative(FILES(), p).split(path.sep).join('/');
      if (!keep.has(rel)) fs.rmSync(p, { force: true });
    }
  };
  sweep(FILES());
  report(todo.length ? `패치 완료 (${todo.length}개 파일)` : '최신 버전입니다');
  return { ok: true };
}

const SPLASH = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><body style="margin:0;background:#050202;color:#c8a878;font:16px serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh">
<div style="font-size:34px;color:#e8c8a0;margin-bottom:18px">고! 스톱! 요괴장터</div><div id="m">준비 중…</div></body></html>`)}`;

async function start() {
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    if (rel.includes('..')) return new Response('bad', { status: 400 });
    const p = resolveFile(rel);
    if (!fs.existsSync(p)) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(p).toString());
  });
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280, height: 760, minWidth: 960, minHeight: 540, backgroundColor: '#050202', title: '고! 스톱! 요괴장터',
    autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (_e, i) => {
    if (i.type === 'keyDown' && (i.key === 'F11' || (i.key === 'Enter' && i.alt))) win.setFullScreen(!win.isFullScreen());
  });
  if (DEV) win.webContents.on('console-message', (e) => console.log('CONSOLE', e.message));
  await win.loadURL(SPLASH);
  const report = (m) => win.webContents.executeJavaScript(`document.getElementById('m').textContent=${JSON.stringify(m)}`).catch(() => {});
  const r = await patch(report).catch(() => ({ ok: true }));
  if (r.needShell) {
    await report('새 설치 파일이 필요합니다. 다운로드 페이지를 엽니다');
    shell.openExternal(RELEASES);
  }
  await new Promise((res) => setTimeout(res, 400));
  win.loadURL('app://game/index.html');
  if (DEV && process.env.GOSTOP_SHOT) {
    setTimeout(async () => {
      fs.writeFileSync(process.env.GOSTOP_SHOT, (await win.webContents.capturePage()).toPNG());
      console.log('SHOT', await win.webContents.executeJavaScript('document.title'));
      app.quit();
    }, 20000);
  }
}

app.whenReady().then(start);
app.on('window-all-closed', () => app.quit());
