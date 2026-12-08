#!/usr/bin/env node
/* 세꼼이 약속 문면 일관성 검사기 — tools/report/check-promise-consistency.cjs (2026-12-09 신설)

   용도: 계산기 화면이 하는 약속과, 그 화면으로 보내는 글이 하는 약속이 어긋나지
         않는지 센다. 운영 기준 §16.6 의 경고와 2026-12-07 실행 기록의 등재 후보
         「제품 화면의 약속 문면을 고치면 그 화면으로 보내는 글의 같은 문면을 함께
         센다」를 코드로 내린 자리다.

   왜 레포에 두는가: 운영 기준 §0 — 「코드로 내려가지 않은 등재는 한 세션짜리다.」
   실측 이력이 이 검사를 요구한다 —
     2026-12-04: 계산기 결과 화면 배지가 「최신 개정 자동 반영」이라고 말하는데
                 바로 아래 고지는 「아직 반영하지 않았어요」였다. 한 화면 안의 모순.
     2026-12-07: 그 배지를 고친 뒤에도 계산기로 보내는 글이 세 자리에서 같은 약속을
                 하고 있었다. 한 겹 바깥의 같은 모순.
     2026-12-09: 그 글 한 편을 고친 결과 레포에 두 관행이 생겼다 — CTA 문면이
                 29편에서 「2026년 최신 세법 기준」이고 1편에서 「시행 중인 세법 기준」
                 이다. §5 의 편수 분기를 적용하지 않고 한 편만 고친 자리다.
   tools/ 아래는 Netlify 빌드를 돌리지 않는다(운영 기준 §8).

   사용: node tools/report/check-promise-consistency.cjs [레포 루트]
   종료코드: 0 = 계산기 화면에 무범위 과대 약속 0건, 1 = 있음, 2 = 사용법·경로 오류

   ★ 설계 — 이 스크립트가 하는 일과 하지 않는 일을 가른다.
     (가) 게이트로 거는 것은 계산기 화면뿐이다. 계산기가 지킬 수 없는 약속을 하면
          실패한다. 결과 숫자를 보는 사람이 그 화면에서 바로 속기 때문이다.
     (나) 글 쪽은 세기만 하고 실패시키지 않는다. 글 문면 교체는 편수에 따라 판단이
          갈리고(운영 기준 §5), 29편 교체는 배포 1회가 걸린 안건이다. 스크립트가
          대신 결정하지 않는다. 대신 편수와 「두 관행이 공존하는가」를 출력해
          세션이 §5 분기를 적용할 수 있게 한다.
     (다) 「자동 반영」처럼 범위를 한정하면 참이 되는 문면은 과대 약속으로 세지
          않는다. 같은 창(앞뒤 WIN 자) 안에 한정어가 있으면 범위 한정으로 본다.
*/

'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[2] || process.cwd();

// 계산기 화면 — 게이트 대상
const CALC_FILES = [
  '_parts/index.html.part01', '_parts/index.html.part02', '_parts/index.html.part03',
  '_parts/index.html.part04', '_parts/index.html.part05', '_parts/index.html.part06',
  '_parts/index.html.part07', '_parts/index.html.part08',
  'public/jeungyeose-gyesangi.html',
];

// 과대 약속 문면 — 「최신」을 약속하거나 결과의 완결성을 약속하는 말
const PROMISE = [
  '최신 개정 자동 반영',
  '최신 세법 기준',
  '최신 세법을 반영',
  '정확한 금액이 나',
  '자동 반영',
];

/* ★ 토큰을 「약속 모양」으로 좁힌 근거 (2026-12-09 1차 실행에서 오탐 2건).
   「정확한 금액」만으로 걸면 계산기 문답이 사용자에게 되묻는 말까지 잡는다 —
   part03 의 「정확한 금액 아시면 알려주시고」·「정확한 금액 알려주세요」가 그것이다.
   둘은 약속이 아니라 질문이다. 그래서 결과를 약속하는 모양(「정확한 금액이 나옵니다」
   계열)으로 좁혔다. 운영 기준 §7 「개수 assert 는 그 개수가 무엇을 세는지 정의와
   함께 적는다」와 「측정 코드를 먼저 의심한다」가 둘 다 걸린 자리다. */

// 범위 한정어 — 같은 창 안에 있으면 그 자리는 과대 약속이 아니다
const SCOPED = [
  '시행 중인',
  '반영하지 않',      // 않는 · 않은 · 않았 를 어간으로 덮는다
  '담지 않은',
  '담은 것은 아니',
  '간이',
];

/* ★ 한정어는 어간으로 적는다 (2026-12-09 1차 실행에서 오탐 1건).
   처음에 「반영하지 않는」·「반영하지 않았」만 넣었더니 yangdose-gyesangi FAQ 의
   「반영하지 않은 항목은 결과 화면에 적어 드려요」를 한정어로 보지 못해 그 자리를
   과대 약속으로 잡았다. 12-07 세션의 교정은 실제로 들어가 있었고 검사가 틀렸다.
   한국어 활용형을 열거하면 반드시 하나를 빠뜨린다 — 어간으로 적는다. */

// 참인 대체 문면 — 두 관행 공존 여부를 보려고 함께 센다
const TRUE_FORM = ['시행 중인 법 기준', '시행 중인 세법 기준'];

function read(rel) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, 'utf8');
}

/* 창 단위로 센다. 줄 단위로 하면 FAQPage JSON-LD 가 한 줄에 전체 문답을 담고 있어
   다른 문답의 한정어가 이 자리의 한정어로 오인된다(2026-12-09 1차 실행에서 확인).
   창 폭 WIN 은 문장 한두 개 길이다. */
const WIN = 140;

function countLines(text, needle) {
  const out = [];
  const lineStarts = [];
  let acc = 0;
  for (const line of text.split('\n')) { lineStarts.push(acc); acc += line.length + 1; }
  let from = 0, at;
  while ((at = text.indexOf(needle, from)) !== -1) {
    let lineNo = 1;
    for (let i = 0; i < lineStarts.length; i++) { if (lineStarts[i] <= at) lineNo = i + 1; else break; }
    out.push({ lineNo, win: text.slice(Math.max(0, at - WIN), at + needle.length + WIN) });
    from = at + needle.length;
  }
  return out;
}

function isScoped(win) {
  return SCOPED.some(s => win.indexOf(s) !== -1);
}

function listBlogFiles() {
  const dir = path.join(ROOT, 'public/blog');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort()
    .map(f => 'public/blog/' + f);
}

let exitCode = 0;
console.log('=== 약속 문면 일관성 — ' + ROOT + ' ===\n');

// (가) 계산기 화면 — 게이트
console.log('[1] 계산기 화면 (게이트: 무범위 과대 약속 0건이어야 한다)');
let calcHits = 0, calcSeen = 0;
for (const rel of CALC_FILES) {
  const t = read(rel);
  if (t === null) continue;
  calcSeen++;
  for (const p of PROMISE) {
    for (const h of countLines(t, p)) {
      if (isScoped(h.win)) continue;
      calcHits++;
      console.log('      FAIL ' + rel + ':' + h.lineNo + '  [' + p + '] 범위 한정 없음');
    }
  }
}
console.log('      검사한 계산기 파일 ' + calcSeen + '개 · 무범위 과대 약속 ' + calcHits + '건');
if (calcHits > 0) exitCode = 1;

// (나) 글 쪽 — 세기만 한다
console.log('\n[2] 글 쪽 편수 (실패시키지 않는다 — 운영 기준 §5 편수 분기용)');
const blogs = listBlogFiles();
console.log('      대상 글 ' + blogs.length + '편');
for (const p of PROMISE) {
  const files = [];
  let total = 0, scoped = 0;
  for (const rel of blogs) {
    const t = read(rel);
    if (t === null) continue;
    const hits = countLines(t, p);
    if (!hits.length) continue;
    let unscoped = 0;
    for (const h of hits) { if (isScoped(h.win)) scoped++; else unscoped++; }
    total += unscoped;
    if (unscoped > 0) files.push(rel.replace('public/blog/', ''));
  }
  const verdict = files.length === 0 ? '해당 없음'
    : files.length === 1 ? '1편 → 그 글을 강화할 때 고친다(§5)'
    : files.length + '편 → 전역 교체 안건으로 올린다(§5). 한 편만 고치면 관행이 갈린다';
  console.log('      [' + p + '] 파일 ' + files.length + ' · 무범위 ' + total
    + ' · 범위 한정 ' + scoped + ' → ' + verdict);
  if (files.length > 0 && files.length <= 6) console.log('           ' + files.join(' · '));
}

// (다) 두 관행 공존 여부
console.log('\n[3] 두 관행 공존 — 같은 뜻을 서로 다른 말로 적는 글이 함께 있는가');
const oldForm = [], newForm = [];
for (const rel of blogs) {
  const t = read(rel);
  if (t === null) continue;
  const slug = rel.replace('public/blog/', '');
  const hasOld = countLines(t, '최신 세법 기준').some(h => !isScoped(h.win));
  const hasNew = TRUE_FORM.some(f => t.indexOf(f) !== -1);
  if (hasOld) oldForm.push(slug);
  if (hasNew) newForm.push(slug);
}
console.log('      옛 문면(최신 세법 기준) ' + oldForm.length + '편 · 참인 문면(시행 중인 ...) '
  + newForm.length + '편');
if (oldForm.length > 0 && newForm.length > 0) {
  console.log('      ⚠ 공존한다. 같은 CTA 자리가 글마다 다른 약속을 한다.');
  console.log('        참인 문면을 쓰는 글: ' + newForm.join(' · '));
  console.log('        이것은 실패가 아니라 안건이다 — 교체는 배포 1회가 걸린 전역 작업이다.');
} else {
  console.log('      공존하지 않는다.');
}

console.log('\n' + (exitCode === 0 ? 'PASS 계산기 화면 무범위 과대 약속 0건' : 'FAIL 계산기 화면에 무범위 과대 약속이 있다'));
process.exit(exitCode);
