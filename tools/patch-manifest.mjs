// dist 안 모든 파일의 해시 목록을 만든다. 데스크톱 앱은 이걸 보고 바뀐 파일만 받아 패치한다.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = 'dist';
const files = {};
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) { if (relative(root, p) !== 'patch') walk(p); continue; }
    const rel = relative(root, p).split(sep).join('/');
    files[rel] = { h: createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 32), s: statSync(p).size };
  }
};
walk(root);
const id = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
mkdirSync(join(root, 'patch'), { recursive: true });
// minShell: 이 값보다 낮은 설치본은 새 설치 파일을 받아야 한다 (앱 껍데기 자체가 바뀔 때만 올린다)
writeFileSync(join(root, 'patch', 'manifest.json'), JSON.stringify({ id, minShell: 1, built: new Date().toISOString(), files }));
console.log(`patch manifest ${id}: ${Object.keys(files).length} files`);
