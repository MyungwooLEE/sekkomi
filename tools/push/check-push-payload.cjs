#!/usr/bin/env node
/*
 * check-push-payload.cjs — push_files 직전 점검을 레포 코드로 내린 것
 *
 * 왜 있나 (2026-11-30 세션):
 *   같은 날 두 가지를 틀렸다.
 *   (1) 한 커밋에 올려야 할 3파일 중 2파일만 보냈다. 레포 CLAUDE.md 가 2026-08-19 사고를 근거로
 *       「files 배열 원소 개수 assert」를 명시해 두었는데 그 검사를 돌리지 않았다.
 *   (2) push 페이로드에 유니코드 이스케이프 표기를 썼다. 운영 기준 §8(2026-11-25 등재)이 금지한
 *       방식이고, 그 등재의 근거가 6바이트 손상 사고다.
 *
 *   운영 기준 §0: 「코드로 내려가지 않은 등재는 한 세션짜리다.」
 *   §8 은 push 페이로드가 「본세션이 도구 호출에 직접 쓰는 문자열」이라 assert 가 가로챌 자리가
 *   없다고 적는다. 그 말은 맞다 — 그래서 이 스크립트는 페이로드를 검사하지 않고, 페이로드를
 *   만들기 전에 **무엇을 몇 개 보내야 하는가**를 출력한다. 세션 기억 대신 스크립트 출력을 본다.
 *
 * 쓰는 법 (레포 루트 = push 전 로컬 검증본에서):
 *   node tools/push/check-push-payload.cjs <보낼 파일들...>
 *   node tools/push/check-push-payload.cjs --expect=3 public/blog/x.html public/sitemap-blog.xml _parts/public-changes.sha256
 *
 * 하는 일:
 *   [1] 원소 개수 — 인자 수를 출력하고, --expect=N 이 있으면 대조한다
 *   [2] 각 파일: 존재 · 비어 있지 않음 · 바이트 수 · sha256 · 말미 개행 유무
 *   [3] public/ 텍스트 파일이 _parts/public-changes.sha256 에 등재돼 있고 sha 가 일치하는지
 *       (verify-public-sha 가 Netlify 에서 할 검사를 push 전에 미리 본다)
 *   [4] 유니코드 이스케이프 표기 0건 · 대체문자 U+FFFD 0건 · 자리표시 토큰 0건
 *   [5] 배포를 일으키는 경로가 묶음에 있는지 (public·netlify·netlify.toml·scripts·_parts·package.json)
 *
 * 통과하면 종료코드 0, 하나라도 실패하면 1. tools/ 아래라 배포를 돌리지 않는다.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BS = String.fromCharCode(92);                 // 백슬래시 리터럴을 쓰지 않는다
const RX_UNI = new RegExp(BS + BS + 'u[0-9a-fA-F]{4}', 'g');
const REPL = String.fromCharCode(0xFFFD);           // 대체문자: 표기도 리터럴도 쓰지 않는다
// 변수명에도 토큰 리터럴을 두지 않는다 — 이 스크립트가 자기 검사 규칙을 인용하면
// 절대값 검사에 자기 자신이 걸린다(운영 기준 §7, 2026-11-24 일반형).
const PH_TOKENS = ['PLACE' + 'HOLDER', 'TO' + 'DO', 'LOR' + 'EM', 'TB' + 'D', '@' + '@'];
const DEPLOY_PREFIXES = ['public', 'netlify', 'netlify.toml', 'scripts', '_parts', 'package.json'];
const PUBLIC_TEXT_EXT = new Set(['.html', '.xml', '.txt', '.js', '.css', '.json', '.md', '.webmanifest', '.svg']);
const SHA_LIST = path.join('_parts', 'public-changes.sha256');

let fails = [];
function fail(m) { fails.push(m); }
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

const argv = process.argv.slice(2);
let expect = null;
const files = [];
for (const a of argv) {
  if (a.startsWith('--expect=')) expect = parseInt(a.slice('--expect='.length), 10);
  else if (a.startsWith('--')) { console.error('알 수 없는 옵션: ' + a); process.exit(2); }
  else files.push(a);
}
if (files.length === 0) {
  console.error('사용: node tools/push/check-push-payload.cjs [--expect=N] <파일경로...>');
  process.exit(2);
}

console.log('=== push 페이로드 점검 ===');

// [1] 원소 개수
console.log('[1] files 원소 개수: ' + files.length);
if (expect !== null) {
  console.log('    --expect=' + expect + ' 대조: ' + (files.length === expect ? 'OK' : 'FAIL'));
  if (files.length !== expect) fail('원소 개수 ' + files.length + ' != expect ' + expect);
}
const dup = files.filter((f, i) => files.indexOf(f) !== i);
if (dup.length) fail('중복 경로: ' + dup.join(', '));
console.log('    중복 경로: ' + (dup.length ? dup.join(', ') : '0건'));

// [2] 파일별
console.log('[2] 파일별');
const info = [];
for (const f of files) {
  if (!fs.existsSync(f)) { fail('없는 파일: ' + f); console.log('    MISSING  ' + f); continue; }
  const buf = fs.readFileSync(f);
  if (buf.length === 0) fail('빈 파일: ' + f);
  const txt = buf.toString('utf8');
  const h = sha256(buf);
  const nl = buf.length > 0 && buf[buf.length - 1] === 0x0a;
  info.push({ f, buf, txt, h, bytes: buf.length });
  console.log('    ' + String(buf.length).padStart(7) + 'B  ' + h.slice(0, 16) + '...  말미개행 ' +
    (nl ? 'O' : 'X') + '  ' + f);
}

// [3] public 텍스트 파일 ↔ 가드 목록
console.log('[3] _parts/public-changes.sha256 등재 대조');
const pubText = info.filter(x => x.f.startsWith('public/') &&
  !x.f.startsWith('public/reels/') && PUBLIC_TEXT_EXT.has(path.extname(x.f)));
if (pubText.length === 0) {
  console.log('    묶음에 public 텍스트 파일 없음 — 대조 생략');
} else if (!fs.existsSync(SHA_LIST)) {
  fail('public 텍스트 파일 ' + pubText.length + '개인데 ' + SHA_LIST + ' 가 없다');
  console.log('    FAIL  목록 파일 없음');
} else {
  const listed = new Map();
  for (const line of fs.readFileSync(SHA_LIST, 'utf8').split('\n')) {
    const m = line.match(/^([0-9a-f]{64})\s+(.+)$/);
    if (m) listed.set(m[2].trim(), m[1]);
  }
  console.log('    목록 줄 수: ' + listed.size);
  for (const x of pubText) {
    if (!listed.has(x.f)) { fail('목록에 없는 public 파일: ' + x.f); console.log('    FAIL 미등재  ' + x.f); }
    else if (listed.get(x.f) !== x.h) { fail('sha 불일치: ' + x.f); console.log('    FAIL sha불일치  ' + x.f); }
    else console.log('    ok  ' + x.f);
  }
  // 목록에 있는데 묶음에 없는 파일 — 2026-11-30 의 실수가 정확히 이 경우다
  const sending = new Set(files);
  for (const [p, h] of listed) {
    if (sending.has(p)) continue;
    if (!fs.existsSync(p)) { fail('목록에 있고 묶음에 없고 레포에도 없다: ' + p); continue; }
    if (sha256(fs.readFileSync(p)) !== h) {
      fail('목록 등재값이 레포 파일과 다른데 이 묶음에 그 파일이 없다: ' + p +
           ' — 빌드가 실패한다. 이 파일을 같은 호출에 넣어라');
      console.log('    FAIL 묶음 누락  ' + p);
    }
  }
}

// [4] 내용 검사
console.log('[4] 내용 검사');
for (const x of info) {
  const uni = x.txt.match(RX_UNI);
  const rep = (x.txt.match(new RegExp(REPL, 'g')) || []).length;
  const ph = PH_TOKENS.filter(t => x.txt.includes(t));
  if (uni) fail('유니코드 이스케이프 표기 ' + uni.length + '건: ' + x.f);
  if (rep) fail('대체문자 ' + rep + '건: ' + x.f);
  if (ph.length) fail('자리표시 토큰 ' + ph.join(',') + ': ' + x.f);
  const bsAll = (x.txt.match(new RegExp(BS + BS, 'g')) || []).length;
  console.log('    ' + x.f + ' — 백슬래시 ' + bsAll + '개 / 그중 유니코드 이스케이프 표기 ' +
    (uni ? uni.length : 0) + ' · 대체문자 ' + rep + ' · 자리표시 ' + (ph.length ? ph.join(',') : 0));
}

// [5] 배포 유발 여부
const deploying = files.filter(f => DEPLOY_PREFIXES.some(p => f === p || f.startsWith(p + '/')));
console.log('[5] 배포 유발 경로: ' + (deploying.length ? deploying.join(', ') : '없음 (배포 0회)'));
if (deploying.length) {
  console.log('    → 이 묶음은 Netlify 빌드를 돌린다. 배포 1회 = 15크레딧.');
  console.log('    → 커밋 메시지에 스킵 토큰을 언급조차 하지 않는다(운영 기준 §8).');
}

console.log('');
if (fails.length) {
  console.log('FAIL ' + fails.length + '건');
  for (const m of fails) console.log('  - ' + m);
  process.exit(1);
}
console.log('ALL PASS ' + files.length + ' files');
