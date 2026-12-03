#!/usr/bin/env node
/*
 * check-transcription.cjs — 프로젝트 문서 전사본을 업로드 전에 검사한다
 *
 * 왜 있나 (2026-12-04 세션):
 *   운영 기준 §11 은 `project_read` 가 인라인 반환이라 「원본을 로컬 파일로 1회 전사」하는
 *   단계가 기계로 대조할 수 없는 유일한 자리라고 적는다. 그 보강 검사로 §11 이 명시한 것은
 *   「토큰 소실 0 · U+FFFD 0 · 자리표시 0」이다.
 *
 *   2026-12-04 에 대장(49,569자)을 전사하다가 「바꾼」이 U+FFFD + 히브리어 영역 문자
 *   두 글자로 바뀐 것을 잡았다. U+FFFD 검사가 절반을 잡았고, 나머지 절반(타 스크립트 영역
 *   문자)은 §11 의 검사 목록에 없었다. 한 글자가 U+FFFD 없이 바뀌면 그대로 통과한다.
 *
 *   그리고 이 사고는 push 후 대조로는 막을 수 없는 종류다 — 레포 push 가 아니라 Projects
 *   업로드이고, 업로드 응답 `version`(= 업로드 본문 sha256)은 「전송이 무손실이었는가」만
 *   증명한다. 전사가 이미 틀렸으면 틀린 내용이 무손실로 올라간다.
 *   → 전사 직후·업로드 전이 유일한 검출 지점이다.
 *
 * 쓰는 법:
 *   node tools/report/check-transcription.cjs <전사본>
 *   node tools/report/check-transcription.cjs --tokens=<원본토큰목록.txt> <전사본>
 *
 * 하는 일:
 *   [1] 손상 문자 — U+FFFD · 한글 자모 단독(조합되지 않은 것) · 전사에 나올 이유가 없는
 *       타 스크립트 영역(히브리·아랍·키릴·그리스). 위치와 주변 문맥을 함께 출력한다.
 *   [2] 자리표시 토큰 — 기본은 그 문서가 인용하지 않는 토큰만 절대값으로 센다(§7).
 *       --quote=TOKEN 으로 허용치를 지정하면 그 토큰은 개수를 출력하고 실패시키지 않는다.
 *   [3] 토큰 보존 — --tokens 를 주면 그 목록의 각 줄이 전사본에 몇 번 나오는지 센다.
 *       0 건이면 실패다. 금액·퍼센트·조문번호·날짜·URL 을 여기에 넣는다.
 *   [4] 참고 수치 — 자·바이트·줄·한글 음절·URL 수·sha256(업로드 응답 version 과 대조할 값).
 *
 * 통과하면 종료코드 0, 하나라도 실패하면 1. tools/ 아래라 배포를 돌리지 않는다.
 */
'use strict';
const fs = require('fs');
const crypto = require('crypto');

// 변수명에도 자리표시 토큰 리터럴을 두지 않는다 — 자기 검사 규칙을 인용하면 자기가 걸린다(§7)
const PH = ['PLACE' + 'HOLDER', 'TO' + 'DO', 'LOR' + 'EM', 'TB' + 'D'];

const args = process.argv.slice(2);
const quoted = [];
let tokenFile = null;
const files = [];
for (const a of args) {
  if (a.startsWith('--quote=')) quoted.push(a.slice(8));
  else if (a.startsWith('--tokens=')) tokenFile = a.slice(9);
  else files.push(a);
}
if (!files.length) { console.error('사용: node tools/report/check-transcription.cjs [--tokens=목록] [--quote=토큰] <전사본>'); process.exit(1); }

const BANDS = [
  ['한글 자모 단독', 0x1100, 0x11FF], ['한글 호환 자모', 0x3130, 0x318F],
  ['한글 자모 확장A', 0xA960, 0xA97F], ['한글 자모 확장B', 0xD7B0, 0xD7FF],
  ['히브리', 0x0590, 0x05FF], ['아랍', 0x0600, 0x06FF],
  ['키릴', 0x0400, 0x04FF], ['그리스', 0x0370, 0x03FF],
];

let fail = 0;
for (const f of files) {
  console.log('=== ' + f + ' ===');
  if (!fs.existsSync(f)) { console.log('  없는 파일'); fail++; continue; }
  const t = fs.readFileSync(f, 'utf8');
  const bytes = Buffer.byteLength(t, 'utf8');
  if (!t.trim()) { console.log('  비어 있다'); fail++; continue; }

  console.log('[1] 손상 문자');
  const hits = [];
  for (let i = 0; i < t.length; i++) {
    const o = t.codePointAt(i);
    let why = null;
    if (o === 0xFFFD) why = '대체문자';
    else for (const [name, lo, hi] of BANDS) if (o >= lo && o <= hi) { why = name + ' 영역'; break; }
    if (why) hits.push({ i, why, ctx: t.slice(Math.max(0, i - 25), i + 25).replace(/\n/g, ' ') });
  }
  if (hits.length) {
    fail++;
    console.log('      ' + hits.length + '건 — 전사가 손상됐다. 업로드하지 않는다.');
    for (const h of hits.slice(0, 12)) console.log('      ' + h.i + '  ' + h.why + '  …' + h.ctx + '…');
    if (hits.length > 12) console.log('      (그 밖 ' + (hits.length - 12) + '건)');
  } else console.log('      0건');

  console.log('[2] 자리표시 토큰');
  for (const p of PH) {
    const n = t.split(p).length - 1;
    const ok = quoted.includes(p);
    if (n && !ok) { fail++; console.log('      ' + p + ' ' + n + '건 — 실패(인용이면 --quote 로 지정한다)'); }
    else console.log('      ' + p + ' ' + n + '건' + (ok && n ? ' (인용 허용)' : ''));
  }

  if (tokenFile) {
    console.log('[3] 토큰 보존 (' + tokenFile + ')');
    if (!fs.existsSync(tokenFile)) { console.log('      목록 파일이 없다'); fail++; }
    else {
      const toks = fs.readFileSync(tokenFile, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
      const lost = toks.filter(k => !t.includes(k));
      console.log('      목록 ' + toks.length + '종 · 소실 ' + lost.length + '종');
      if (lost.length) { fail++; lost.slice(0, 20).forEach(k => console.log('      소실: ' + k)); }
    }
  } else console.log('[3] 토큰 보존 — 목록 미지정(--tokens 로 준다)');

  const syll = (t.match(/[가-힣]/g) || []).length;
  const urls = t.match(/https?:\/\/[^\s)\]]+/g) || [];
  console.log('[4] 참고');
  console.log('      자 ' + t.length + ' · 바이트 ' + bytes + ' · 줄 ' + t.split('\n').length
    + ' · 한글 음절 ' + syll + ' · URL ' + urls.length + '(고유 ' + new Set(urls).size + ')');
  console.log('      sha256 ' + crypto.createHash('sha256').update(t, 'utf8').digest('hex'));
  console.log('      ↑ 업로드 응답의 version 과 이 값이 같아야 전송 무손실이다(§11)');
}
console.log((fail ? 'FAIL ' + fail + ' / ' : 'ALL PASS ') + files.length + ' files');
process.exit(fail ? 1 : 0);
