#!/usr/bin/env node
/* 계산기 법령 회귀 테스트 — tools/tax/calc-law-test.cjs (2026-11-24 신설)
   사용: node tools/tax/calc-law-test.cjs   (레포 루트에서)
   _parts/index.html.part* 를 조립해 계산 엔진(isAdj·temp2Months·calc)을 떼어 내 실행한다.
   FAIL 이 하나라도 있으면 exit 1 → 그날 자동화는 블로그보다 계산기 수정을 먼저 한다(운영 기준 §16).
   ★ 법이 바뀌면(공포·시행) 이 파일에 기대값을 먼저 추가하고, 테스트가 FAIL 하면 계산기를 고친다.
   기대값의 근거는 각 줄 주석에 적는다. 근거 없는 기대값을 넣지 않는다. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..', '..');
const dir = path.join(root, '_parts');
const files = fs.readdirSync(dir).filter(f => /^index\.html\.part\d+$/.test(f)).sort();
const s = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
function grab(start, end) { const i = s.indexOf(start); if (i < 0) throw new Error('marker not found: ' + start); const j = s.indexOf(end, i); return s.slice(i, j); }
const code = ['let A={};', 'const NOWY=2026,NOWM=11;',
  grab('const ymNum=', 'function fmtMan('),
  grab('function addMonths(', '\n') + '\n',
  grab('const RX_GG_1015', '/* ================= flow'),
  grab('const BR=', '/* ================= scenarios'),
  'this.E={isAdj,adjHistoryUnknown,temp2Months,calc,BR,setA:a=>{A=a}};'].join('\n');
const ctx = {}; vm.createContext(ctx); vm.runInContext(code, ctx); const E = ctx.E;

let fail = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
const base = o => Object.assign({ salePrice: 90000, acqPrice: 60000, acqExp: 1500, saleExp: 500, acqDate: { y: 2020, m: 6 }, saleDate: { y: 2026, m: 12 },
  currentlyLiving: false, resMonthsAtSale: 0, resMonthsNow: 0, ptype: 'apartment', offiUse: null, otherCount: 0, memberOtherHouse: false, otherAcq: null,
  address: { region: '서울 마포구' }, acqAdj: false, isResident: true, own: 'single', myShare: 100, members: [], resRatio: 100 }, o);
const run = a => { E.setA(JSON.parse(JSON.stringify(a))); return E.calc(); };

// [1] 조정대상지역 현행 — 서울 25개구 + 경기 12곳(10·15 대책, 2025-10-16 효력) + 3곳(2026-07-01 효력)
['서울 강남구', '서울 도봉구', '경기 과천시', '경기 광명시', '경기 의왕시', '경기 하남시', '경기 성남시 분당구', '경기 성남시 수정구', '경기 성남시 중원구',
 '경기 수원시 영통구', '경기 수원시 장안구', '경기 수원시 팔달구', '경기 안양시 동안구', '경기 용인시 수지구', '경기 화성시 동탄구', '경기 용인시 기흥구', '경기 구리시']
  .forEach(r => ok(E.isAdj(r, 2026, 11) === true, '현행 조정 ' + r));
['경기 수원시 권선구', '경기 안양시 만안구', '경기 고양시 일산동구', '인천 연수구', '부산 해운대구'].forEach(r => ok(E.isAdj(r, 2026, 11) === false, '현행 비조정 ' + r));
ok(E.isAdj('경기 수원시 영통구', 2025, 9) === false, '영통 2025-09 지정 전');
ok(E.isAdj('경기 용인시 기흥구', 2026, 6) === false, '기흥 2026-06 지정 전');
ok(E.isAdj('서울 마포구', 2024, 5) === false, '마포 2024-05 (2023-01-05 해제 ~ 2025-10-16 재지정 사이)');
ok(E.adjHistoryUnknown('경기 수원시 영통구', 2021, 6) === true, '2016-11~2022-12 이력 미반영 지역은 고지 대상');

// [2] 세율·중과 — 소득세법 §55·§104, 중과 유예 2026-05-09 종료
let r = run(base({ address: { region: '경기 수원시 영통구' }, otherCount: 1, otherAcq: { y: 2018, m: 1 } }));
ok(r.surcharge === 20 && Math.round(r.total) === 15511, '조정 2주택 중과 +20%p·장특공 배제 → 15,511만 (수기: (27,750×58%−1,994)×1.1)');
r = run(base({ address: { region: '부산 해운대구' }, otherCount: 1, otherAcq: { y: 2018, m: 1 } }));
ok(r.surcharge === 0 && r.ltdRate === 12, '비조정 2주택 중과 없음·장특공 표1 6년 12%');

// [3] 1세대1주택 비과세 거주요건 — 취득 당시 조정대상지역
const b = base({ acqDate: { y: 2025, m: 12 }, saleDate: { y: 2027, m: 12 }, address: { region: '경기 수원시 영통구' } });
b.acqAdj = E.isAdj('경기 수원시 영통구', 2025, 12);
r = run(b); ok(!r.exempt && Math.round(r.total) === 9406, '영통 2025-12 취득·무거주 → 비과세 아님 9,406만');

// [4] 일시적 2주택 — 소득세법 시행령 개정 2026-10-01 시행: 조정→조정, 신규 2026-08-04 이후 취득 + 2026-10-01 이후 양도 → 2년
const c = base({ acqDate: { y: 2015, m: 3 }, acqAdj: true, resMonthsNow: 60, resMonthsAtSale: 60, otherCount: 1, otherAcq: { y: 2026, m: 9 }, saleDate: { y: 2028, m: 12 } });
ok(!run(Object.assign({}, c, { otherAdj: true })).exempt, '조정→조정 27개월 → 비과세 아님');
ok(run(Object.assign({}, c, { otherAdj: true, saleDate: { y: 2028, m: 8 } })).exempt, '조정→조정 23개월 → 비과세');
ok(run(Object.assign({}, c, { otherAdj: false })).exempt, '신규주택 비조정 → 3년 유지');
ok(run(Object.assign({}, c, { otherAdj: true, otherAcq: { y: 2026, m: 7 } })).exempt, '신규 2026-07 취득 → 3년 유지');

// [5] 12억 비과세·고가주택 안분, 상가주택 12억 이하
r = run(base({ salePrice: 100000, acqDate: { y: 2015, m: 3 }, resMonthsNow: 60, resMonthsAtSale: 60 })); ok(Math.round(r.total) === 0, '1세대1주택 10억 비과세');
r = run(base({ ptype: 'mixed', resRatio: 70, salePrice: 100000, acqDate: { y: 2015, m: 3 }, resMonthsNow: 60, resMonthsAtSale: 60, address: { region: '경기 고양시 일산동구' } }));
ok(Math.round(r.total) === 0, '상가주택 12억 이하·주거 70% → 전부 주택, 비과세');

// [6] 2026 세법개정안 — 2026-12-02 국회 본회의 의결. 2026-12-04 에 고지 문면을 교체했다.
//     ★ 이 테스트는 「고지가 있는가」가 아니라 「고지 문면이 현재 국회 단계와 맞는가」를 검사한다.
//     12-03 기록이 적은 [C0] 설계 한계가 이 자리였다 — 존재만 검사하면 문면이 거짓이 돼도 통과한다.
//     엔진 수치 반영은 1차 자료 확보 후 별도 작업이고, 그때 이 줄을 다시 바꾼다.
ok(s.includes('data-reform="2026-passed"') && s.includes('ymNum(A.saleDate.y,A.saleDate.m)>=ymNum(2027,1)'),
  '2027년 이후 양도 — 개정 고지 존재(의결 반영 표식)');
ok(s.includes('2026년 12월 2일 국회 본회의에서 세법 개정안이 통과됐어요')
  && s.includes('이 계산기는 아직 그 개정 내용을 반영하지 않았어요'),
  '고지 문면이 의결 사실과 미반영 사실을 둘 다 말한다');
ok(!s.includes('국회에서 심사 중인 개정안') && !s.includes('data-reform="2026-pending"'),
  '낡은 심사 중 문면·표식 잔존 0');

// [6-2] 상생임대주택 특례 고지 — 엔진에 분기가 없다는 사실을 결과 화면이 말해야 한다(2026-12-04 오너 승인).
//     엔진 범위에 대한 사실만 적는다. 특례 요건 수치는 조문 원문 미확보라 화면에 넣지 않았다.
//     조문을 확보하면 §16.3 대로 기대값을 먼저 넣고 FAIL 을 확인한 뒤 엔진을 고친다.
ok(s.includes('상생임대주택 특례는 이 계산에 반영되지 않았어요'), '상생임대 미반영 고지 존재');
ok(s.includes('!R.exempt&&R.needRes&&R.resM<24&&R.holdMonths>=24&&(R.totalHouses===1||R.temp2)'),
  '상생임대 고지 조건 — 1주택·거주요건 미충족·보유 2년 이상일 때만');
ok(!/상생임대[^<]{0,80}5%/.test(s) && !s.includes('2029-12-31'),
  '상생임대 요건 수치는 화면에 넣지 않았다(조문 미확보)');

// [6-3] 결과 화면 배지 — §16.6 이 경고한 자리. 「최신 개정 자동 반영」은 2026-12-02 의결분을
//     반영하지 않는 동안 지킬 수 없는 약속이라 2026-12-04 에 「시행 중인 법 기준」으로 바꿨다.
ok(!s.includes('최신 개정 자동 반영') && s.includes('시행 중인 법 기준'),
  '결과 화면 배지가 지키지 못할 약속을 하지 않는다');

// [7] 기준선 감사 — 2026-12-04 월 첫 금요일(운영 기준 §16.4). 현행법 전체 대조.
//     2026-12-02 국회 본회의 의결분은 [R] 절차상 반영 대상이 아니다 — 아래 사례는 전부 2026년 양도분이라
//     2027년 이후 분기가 생겨도 기대값이 바뀌지 않는다. 감사 초안 28항이 전부 PASS 했고,
//     그중 1항(비조정 2주택 표1 12%)은 [2]에 이미 있어 빼고 27항을 올렸다.
// [7-1] 기본세율표 8구간 — 소득세법 §55① (2023-01-01 시행 현행)
;(() => {
  const want = [[1400,6,0],[5000,15,126],[8800,24,576],[15000,35,1544],[30000,38,1994],[50000,40,2594],[100000,42,3594],[Infinity,45,6594]];
  ok(E.BR.length === 8, '기본세율 구간 수 8 (실측 ' + E.BR.length + ')');
  want.forEach((w, i) => { const g = E.BR[i] || [];
    ok(g[0] === w[0] && g[1] === w[1] && g[2] === w[2], '기본세율 ' + w[1] + '% 한도 ' + w[0] + ' 누진공제 ' + w[2] + '만 (실측 ' + g.join('/') + ')'); });
})();
// [7-2] 단기보유세율 — 소득세법 §104①2·3호 (주택 1년 미만 70%·2년 미만 60% / 그 외 50%·40%), 일반세율과 비교과세
r = run(base({ acqDate: { y: 2026, m: 3 } }));
ok(r.shortRate === 70 && Math.round(r.total) === 21368, '주택 보유 9개월 → 70%·21,368만 (수기: max(27,750×70%, 27,750×38%−1,994) = 19,425 ×1.1)');
r = run(base({ acqDate: { y: 2025, m: 6 } }));
ok(r.shortRate === 60 && Math.round(r.total) === 18315, '주택 보유 18개월 → 60%·18,315만 (수기: 27,750×60% = 16,650 ×1.1)');
r = run(base({ acqDate: { y: 2024, m: 6 } }));
ok(r.shortRate === 0, '주택 보유 30개월 → 단기세율 없음');
r = run(base({ acqDate: { y: 2026, m: 3 }, ptype: 'officetel', offiUse: 'biz' }));
ok(r.shortRate === 50 && Math.round(r.total) === 15263, '업무용 오피스텔 보유 9개월 → 50%·15,263만 (수기: 27,750×50% = 13,875 ×1.1)');
r = run(base({ acqDate: { y: 2025, m: 6 }, ptype: 'officetel', offiUse: 'biz' }));
ok(r.shortRate === 40 && Math.round(r.total) === 12210, '업무용 오피스텔 보유 18개월 → 40%·12,210만 (수기: 27,750×40% = 11,100 ×1.1)');
// [7-3] 장기보유특별공제 — 소득세법 §95② 표2(보유 4%/년 + 거주 4%/년, 각 40% 한도) · 표1(보유 2%/년, 30% 한도)
const hi7 = base({ salePrice: 200000, acqDate: { y: 2011, m: 6 }, resMonthsNow: 180 });
r = run(hi7);
ok(r.ltdRate === 80, '1주택 20억·보유 15년·거주 15년 → 표2 80%');
ok(Math.round(r.total) === 2456, '같은 사례 2,456만 (수기: 안분 55,200 → 공제 80% → 11,040 − 250 = 10,790 ×35% − 1,544 = 2,232.5 ×1.1)');
r = run(base({ salePrice: 200000, acqDate: { y: 2011, m: 6 }, resMonthsNow: 60 }));
ok(r.ltdRate === 60, '보유 15년·거주 5년 → 40 + 20 = 60%');
r = run(base({ salePrice: 200000, acqDate: { y: 2021, m: 6 }, resMonthsNow: 60 }));
ok(r.ltdRate === 40, '보유 5년·거주 5년 → 20 + 20 = 40%');
r = run(base({ acqDate: { y: 2024, m: 1 }, otherCount: 1, otherAcq: { y: 2018, m: 1 }, address: { region: '부산 해운대구' } }));
ok(r.ltdRate === 0, '보유 2년 11개월 → 표1 미적용 (3년부터 시작)');
// [7-4] 12억 초과 고가주택 안분 — 소득세법 시행령 §160①
r = run(hi7);
ok(Math.abs(r.taxableGain - 55200) < 0.5, '20억·양도차익 138,000만 → 과세대상 55,200만 (수기: 138,000 × (200,000−120,000)/200,000)');
r = run(base({ salePrice: 130000, acqDate: { y: 2011, m: 6 }, resMonthsNow: 180 }));
ok(Math.abs(r.taxableGain - 68000 / 13) < 0.01, '13억 → 과세대상 68,000/13 = 5,230.8만');
// [7-5] 1세대1주택 비과세 기준금액 12억 — 소득세법 §89①3호·시행령 §154·§156
r = run(base({ salePrice: 120000, acqDate: { y: 2011, m: 6 }, resMonthsNow: 180 }));
ok(r.exemptType === 'full' && Math.round(r.total) === 0, '양도가액 정확히 12억 → 전액 비과세');
r = run(base({ salePrice: 120001, acqDate: { y: 2011, m: 6 }, resMonthsNow: 180 }));
ok(r.exemptType === 'partial', '12억 + 1만원 → 일부 과세');
// [7-6] 다주택 중과 — 소득세법 §104⑦(3주택 이상 +30%p) · 중과 유예 2026-05-09 종료
r = run(base({ otherCount: 2, otherAcq: { y: 2018, m: 1 } }));
ok(r.surcharge === 30 && Math.round(r.total) === 18564, '조정 3주택 → +30%p·18,564만 (수기: 27,750×68% − 1,994 = 16,876 ×1.1)');
ok(r.ltdRate === 0, '중과 대상은 장특공 배제');
r = run(base({ otherCount: 1, otherAcq: { y: 2018, m: 1 }, saleDate: { y: 2026, m: 4 }, acqDate: { y: 2015, m: 3 } }));
ok(r.surcharge === 0, '2026-04 양도(중과 유예 중) → 중과 0');
r = run(base({ otherCount: 1, otherAcq: { y: 2018, m: 1 }, saleDate: { y: 2026, m: 5 }, acqDate: { y: 2015, m: 3 } }));
ok(r.surcharge === 20, '2026-05 양도 → 중과 +20%p');

console.log((fail ? 'FAIL ' + fail + ' / ' : 'ALL PASS ') + n + ' tests');
process.exit(fail ? 1 : 0);
