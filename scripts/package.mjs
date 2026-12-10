// 스토어 업로드용 ZIP 생성 (Chrome · Edge · 웨일 공통).
// 사용법: npm run package  (vite build 후 이 스크립트 실행)
//
// - 의존성 없이 Node 내장 zlib으로 ZIP을 만든다 (Node 22.2+ 필요: zlib.crc32).
// - ZIP 내부 경로는 항상 '/' 구분자로 기록한다.
// - manifest가 참조하는 파일이 빠져 있으면 ZIP을 만들지 않고 실패한다.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ZIP에 넣을 경로 (파일 또는 폴더)
const INCLUDE = ['manifest.json', 'background.js', 'content.js', 'content.css', 'js', 'images', 'dist'];

// INCLUDE 안에서도 뺄 파일: 아이콘 원본(1MB 이상)은 manifest가 참조하지 않는다.
const EXCLUDE = new Set(['images/logo.png', 'images/logo_without_text.png']);

const fail = (msg) => {
  console.error(`\n[package] 실패: ${msg}`);
  process.exit(1);
};

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

// ---------- 1. 사전 검사 ----------

const manifest = readJson('manifest.json');
const pkg = readJson('package.json');

if (manifest.version !== pkg.version) {
  fail(`버전 불일치: manifest.json ${manifest.version} / package.json ${pkg.version}`);
}
if ('update_url' in manifest) {
  fail('manifest에 update_url이 있습니다. Edge·웨일 스토어 제출 전에 제거해야 합니다.');
}

const referenced = [
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  manifest.action?.default_popup,
  manifest.background?.service_worker,
  ...(manifest.content_scripts ?? []).flatMap((cs) => [...(cs.js ?? []), ...(cs.css ?? [])]),
].filter(Boolean);

for (const rel of referenced) {
  if (EXCLUDE.has(rel)) fail(`manifest가 참조하는 ${rel}이 EXCLUDE 목록에 있습니다.`);
  if (!fs.existsSync(path.join(root, rel))) {
    const hint = rel.startsWith('dist/') ? ' (npm run build를 먼저 실행했는지 확인)' : '';
    fail(`manifest가 참조하는 파일이 없습니다: ${rel}${hint}`);
  }
}

// ---------- 2. 파일 수집 ----------

const files = [];
const walk = (rel) => {
  if (EXCLUDE.has(rel)) return;
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) fail(`포함 대상이 없습니다: ${rel}`);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(abs).sort()) walk(`${rel}/${name}`);
  } else {
    files.push(rel);
  }
};
INCLUDE.forEach(walk);

// web_accessible_resources 패턴이 실제 파일과 하나 이상 맞는지 확인
const globToRegExp = (glob) =>
  new RegExp('^' + glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
for (const war of manifest.web_accessible_resources ?? []) {
  for (const pattern of war.resources ?? []) {
    const re = globToRegExp(pattern);
    if (!files.some((f) => re.test(f))) fail(`web_accessible_resources 패턴과 맞는 파일이 없습니다: ${pattern}`);
  }
}

// ---------- 3. ZIP 작성 ----------

// 고정 시각(2000-01-01 00:00)으로 기록해서 같은 입력이면 같은 ZIP이 나오게 한다.
const DOS_TIME = 0;
const DOS_DATE = ((2000 - 1980) << 9) | (1 << 5) | 1;

const chunks = [];
const central = [];
let offset = 0;

for (const rel of files) {
  const data = fs.readFileSync(path.join(root, rel));
  const deflated = zlib.deflateRawSync(data, { level: 9 });
  const useDeflate = deflated.length < data.length;
  const body = useDeflate ? deflated : data;
  const method = useDeflate ? 8 : 0;
  const crc = zlib.crc32(data);
  const name = Buffer.from(rel, 'utf8');
  const FLAG_UTF8 = 0x0800;

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed
  local.writeUInt16LE(FLAG_UTF8, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(DOS_TIME, 10);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);

  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4); // version made by
  cd.writeUInt16LE(20, 6); // version needed
  cd.writeUInt16LE(FLAG_UTF8, 8);
  cd.writeUInt16LE(method, 10);
  cd.writeUInt16LE(DOS_TIME, 12);
  cd.writeUInt16LE(DOS_DATE, 14);
  cd.writeUInt32LE(crc, 16);
  cd.writeUInt32LE(body.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(name.length, 28);
  cd.writeUInt32LE(offset, 42); // 나머지 필드(extra, comment, disk, attrs)는 0

  chunks.push(local, name, body);
  central.push(cd, name);
  offset += local.length + name.length + body.length;
}

const cdBuf = Buffer.concat(central);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(cdBuf.length, 12);
eocd.writeUInt32LE(offset, 16);

const outDir = path.join(root, 'release');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `chzzk-riot-tier-tracker-v${manifest.version}.zip`);
fs.writeFileSync(outFile, Buffer.concat([...chunks, cdBuf, eocd]));

const kb = (fs.statSync(outFile).size / 1024).toFixed(0);
console.log(`[package] ${files.length}개 파일, ${kb} KB → ${path.relative(root, outFile)}`);
