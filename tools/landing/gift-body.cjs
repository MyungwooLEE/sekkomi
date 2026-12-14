#!/usr/bin/env node
/* 증여세 계산기 페이지 본문 생성기 — tools/landing/gift-body.cjs (2026-12-15, 베팅 2 과업 1·2)

   무엇: public/jeungyeose-gyesangi.html 의 랜딩 화면(#g1) 아래에 읽을 본문(무엇을 계산하는지 · 세율표 ·
   공제표 · 취득세율표 · 계산 예시 · FAQ · 다른 계산기 링크)을 넣고, <head>의 FAQPage 구조화 데이터를
   같은 FAQ 배열에서 다시 만든다.

   왜 생성기인가(landing 스킬):
   - 세율 · 공제 · 취득세율 · 예시 금액은 전부 tools/tax/gift-engine.cjs 가 내보낸 값이다. 손으로 적지 않는다.
   - 문장 속에 글자로 들어가는 수치(6억 · 5천만 · 12% · 3.5% · 3% 등)는 아래 assert 로 엔진 값과 대조한다.
     엔진이 바뀌면 이 스크립트가 멈춘다 — 그때 문장을 고친다.
   - 화면 FAQ 와 FAQPage JSON-LD 는 FAQ 배열 하나에서 나온다.
   - 부담부증여 예시의 「주시는 분 양도세」 두 값(0 · 10,407만)은 gift-law-test.cjs 의 T16 · T16b 가
     양도 엔진을 돌려 확인하는 값이다. 이 스크립트는 그 테스트를 실행해 두 줄이 ok 인지 확인한 뒤에만 쓴다.

   쓰는 법: 클론 루트에서 `node tools/landing/gift-body.cjs` (멱등 — 표식 사이를 다시 쓴다).
   그 뒤 `node scripts/verify-public-sha.cjs --reset|--add public/jeungyeose-gyesangi.html`. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), assert = require('assert');
const root = path.resolve(__dirname, '..', '..');
const G = require(path.join(root, 'tools', 'tax', 'gift-engine.cjs'));
const PAGE = path.join(root, 'public', 'jeungyeose-gyesangi.html');

/* ---------- 표기 ---------- */
const comma = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function won(man) { // 만원 단위 정수 → 「1억 6,000만원」
  assert(Number.isInteger(man) && man >= 0, '만원 정수가 아님: ' + man);
  const eok = Math.floor(man / 10000), rest = man % 10000;
  if (eok && rest) return eok + '억 ' + comma(rest) + '만원';
  if (eok) return eok + '억원';
  return comma(rest) + '만원';
}
const pct = x => { const r = Math.round(x * 10) / 10; assert(Math.abs(r - x) < 1e-9, '소수 둘째 자리 세율: ' + x); return (Number.isInteger(r) ? String(r) : r.toFixed(1)) + '%'; };
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-6, m + ' — 엔진 ' + a + ' ≠ 기대 ' + b);
const strip = h => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/* ---------- 엔진 값 ---------- */
const RATE = G.RATE;
const LIM = { spouse: G.groupLimit('spouse', false), asc: G.groupLimit('ascendant', false), ascMinor: G.groupLimit('ascendant', true),
  desc: G.groupLimit('descendant', false), kin: G.groupLimit('other_kin', false), none: G.groupLimit('none', false) };
const MB = G.giftTax({ rel: 'ascendant', value: 1000000, marriageBirth: { eligible: true } }).mbDeduct;
const SUR = G.giftTax({ rel: 'ascendant', skipGeneration: true, value: 30000 }).surRate;
const SUR_MINOR = G.giftTax({ rel: 'ascendant', skipGeneration: true, minor: true, value: 210000 }).surRate;
const t1 = G.giftTax({ rel: 'ascendant', value: 10000 });
const FILE_CREDIT = t1.fileCredit / (t1.giftTax + t1.fileCredit) * 100;
const acq = re => G.giftTax({ rel: 'ascendant', value: 80000, re }).acqGiftRate;
const ACQ = {
  normal: acq({ adj: false, stdPrice3eok: true, donorOneHouse: false, over85: false }),
  normal85: acq({ adj: false, stdPrice3eok: true, donorOneHouse: false, over85: true }),
  heavy: acq({ adj: true, stdPrice3eok: true, donorOneHouse: false, over85: false }),
  heavy85: acq({ adj: true, stdPrice3eok: true, donorOneHouse: false, over85: true }),
  exempt: acq({ adj: true, stdPrice3eok: true, donorOneHouse: true, over85: false }),
  nonHouse: acq({ isHouse: false, adj: true, stdPrice3eok: true, donorOneHouse: false }),
};

/* 문장에 글자로 들어가는 수치의 대조 — 엔진이 바뀌면 여기서 멈춘다 */
assert.strictEqual(LIM.spouse, 60000); assert.strictEqual(LIM.asc, 5000); assert.strictEqual(LIM.ascMinor, 2000);
assert.strictEqual(LIM.desc, 5000); assert.strictEqual(LIM.kin, 1000); assert.strictEqual(LIM.none, 0);
assert.strictEqual(MB, 10000); assert.strictEqual(SUR, 30); assert.strictEqual(SUR_MINOR, 40);
near(FILE_CREDIT, 3, '신고세액공제'); near(ACQ.normal, 3.5 + 0.3, '일반'); near(ACQ.normal85, 3.5 + 0.3 + 0.2, '일반 85 초과');
near(ACQ.heavy, 12 + 0.4, '중과'); near(ACQ.heavy85, 12 + 0.4 + 1.0, '중과 85 초과'); near(ACQ.exempt, 3.5 + 0.3, '중과 제외'); near(ACQ.nonHouse, 3.5 + 0.3 + 0.2, '주택 외');
assert(G.giftTax({ rel: 'other_kin', value: 1040 }).belowMin && !G.giftTax({ rel: 'other_kin', value: 1050 }).belowMin, '과세최저한 50만');
assert.strictEqual(G.giftTax({ rel: 'ascendant', value: 5000, priorSameDonor: { value: 999, calcTax: 0 } }).priorAdded, 0);
assert.strictEqual(G.giftTax({ rel: 'ascendant', value: 5000, priorSameDonor: { value: 1000, calcTax: 0 } }).priorAdded, 1000);
const dl = G.fileDeadline(2026, 12); assert(dl.y === 2027 && dl.m === 3 && dl.d === 31, '신고기한');

/* 예시 1 — 테스트 T1 */
const e1 = t1;
near(e1.giftTax, 485, 'T1');
/* 예시 2 — 테스트 T13(부담부증여) · T16(증여자 양도세) */
const E2 = { value: 80000, debt: 40000, donorAcq: 40000 };
const e2 = G.giftTax({ rel: 'ascendant', value: E2.value, debt: E2.debt, re: { adj: true, stdPrice3eok: true, donorOneHouse: true, over85: false } });
near(e2.giftTax, 5820, 'T13 증여세'); near(e2.acqTax, 1960, 'T13 취득세');
const bt = G.burdenTransfer(E2.value, E2.debt, E2.donorAcq);
assert(bt.salePrice === 40000 && bt.acqPrice === 20000, 'T14');
const e2b = G.giftTax({ rel: 'ascendant', value: E2.value, debt: E2.debt, re: { adj: true, stdPrice3eok: true, donorOneHouse: false, over85: false } });
const CGT_ONE = 0, CGT_TWO = 10407; // gift-law-test T16 · T16b 가 양도 엔진으로 확인하는 값
const testOut = cp.execSync('node ' + JSON.stringify(path.join(root, 'tools', 'tax', 'gift-law-test.cjs')), { encoding: 'utf8' });
assert(/^ok\s+T16 증여자 1세대1주택.*= 0$/m.test(testOut), 'T16 ok 줄 없음');
assert(/^ok\s+T16b .*= 10407$/m.test(testOut), 'T16b ok 줄 없음');
assert(/ALL PASS/.test(testOut), 'gift-law-test 실패');
const r0 = x => { const r = Math.round(x); near(x, r, '예시 금액이 만원 정수가 아님'); return r; };

/* ---------- FAQ (화면과 JSON-LD 가 같이 쓴다) ---------- */
const FAQ = [
  ['증여세 계산기는 무엇을 계산해 주나요?',
    '증여세와 증여 취득세를 계산하고, 대출이나 전세보증금을 함께 넘기는 부담부증여라면 주시는 분에게 생기는 양도소득세까지 더해 가족 전체 부담을 보여 줍니다. 간이 계산이므로 실제 신고 전에는 원문 자료로 다시 확인하셔야 합니다.'],
  ['증여재산공제는 얼마까지인가요?',
    '상속세 및 증여세법 제53조 기준으로 배우자 ' + won(LIM.spouse) + ', 직계존속에게서 받으면 성년 ' + won(LIM.asc) + '·미성년 ' + won(LIM.ascMinor) + ', 직계비속에게서 받으면 ' + won(LIM.desc) + ', 기타친족은 ' + won(LIM.kin) + '입니다. 10년 동안 같은 관계 그룹에서 통산합니다. 기타친족 범위는 2025년 3월 14일 개정으로 4촌 이내 혈족·3촌 이내 인척입니다.'],
  ['부담부증여가 항상 유리한가요?',
    '아닙니다. 인수한 채무만큼 증여세 과세가액은 줄지만 그 채무는 주시는 분의 양도로 보아 양도소득세가 생깁니다. 주시는 분이 다주택이고 조정대상지역이면 중과가 붙어 가족 전체 부담이 더 커질 수 있습니다. 이 계산기는 두 세금을 함께 더해 보여 줍니다.'],
  ['증여세 신고기한은 언제까지인가요?',
    '증여일이 속하는 달의 말일부터 3개월 이내입니다. 예를 들어 2026년 12월에 증여하면 ' + dl.y + '년 ' + dl.m + '월 ' + dl.d + '일까지입니다. 기한 안에 신고하면 신고세액공제 ' + pct(FILE_CREDIT) + '가 적용됩니다.'],
  ['증여 취득세가 12%가 되는 경우는 언제인가요?',
    '조정대상지역에 있고 시가표준액 3억원 이상인 주택을 증여받으면 지방세법 제13조의2에 따라 12%가 적용됩니다. 다만 1세대 1주택자가 배우자나 직계존비속에게 증여하는 경우에는 중과에서 제외되어 3.5%가 적용됩니다.'],
];

/* ---------- 본문 ---------- */
const rateRows = RATE.map((r, i) => {
  const lo = i ? RATE[i - 1][0] : 0, hi = r[0];
  const band = hi === Infinity ? won(lo) + ' 초과' : (lo ? won(lo) + ' 초과 ' : '') + won(hi) + ' 이하';
  return '<tr><td>' + band + '</td><td>' + pct(r[1]) + '</td><td>' + (r[2] ? won(r[2]) : '없음') + '</td></tr>';
}).join('\n');
const dedRows = [
  ['배우자', LIM.spouse], ['직계존속(부모·조부모 등)에게서 받는 성년자', LIM.asc], ['직계존속에게서 받는 미성년자', LIM.ascMinor],
  ['직계비속(자녀·손자녀 등)에게서 받을 때', LIM.desc], ['기타친족(4촌 이내 혈족·3촌 이내 인척)', LIM.kin],
].map(r => '<tr><td>' + r[0] + '</td><td>' + won(r[1]) + '</td></tr>').join('\n');
const acqRows = [
  ['주택 · 전용 85㎡ 이하', ACQ.normal, '취득세 3.5% + 지방교육세 0.3%'],
  ['주택 · 전용 85㎡ 초과', ACQ.normal85, '위에 농어촌특별세 0.2%'],
  ['조정대상지역 · 시가표준액 3억원 이상 주택 · 85㎡ 이하', ACQ.heavy, '취득세 12% + 지방교육세 0.4%'],
  ['같은 조건 · 85㎡ 초과', ACQ.heavy85, '위에 농어촌특별세 1.0%'],
  ['토지 · 상가 등 주택 외 부동산', ACQ.nonHouse, '취득세 3.5% + 지방교육세 0.3% + 농어촌특별세 0.2%'],
].map(r => '<tr><td>' + r[0] + '</td><td>' + (Math.round(r[1] * 10) / 10).toFixed(1) + '%</td><td>' + r[2] + '</td></tr>').join('\n');
const faqHtml = FAQ.map((f, i) => '<details class="gx-qa"' + (i === 0 ? ' open' : '') + '><summary><h3>' + f[0] + '</h3></summary><p>' + f[1] + '</p></details>').join('\n');
const e2Total = r0(e2.giftTax) + r0(e2.acqTax) + CGT_ONE;

const BODY = `<!-- gx:start (tools/landing/gift-body.cjs 가 만든다. 손으로 고치지 않는다) -->
      <div class="gx">
        <h2>증여세 계산기가 계산하는 것</h2>
        <p>세꼼이 증여세 계산기는 받는 분과의 관계, 재산 종류와 금액, 함께 넘기는 채무, 최근 10년 안에 같은 분에게 받은 증여를 물어 증여세를 계산합니다. 부동산이면 증여 취득세를 같이 계산하고, 대출이나 전세보증금을 함께 넘기는 부담부증여라면 주시는 분에게 생기는 양도소득세까지 더해 가족 전체가 내는 금액으로 보여 드립니다.</p>
        <p>계산에 반영한 법령 기준일은 ${G.ASOF}입니다. 간이 계산이라 실제 신고 세액과 다를 수 있고, 비거주자 · 비상장주식 · 저가 양도 · 창업자금과 가업승계 특례는 계산하지 않습니다.</p>
        <button class="gx-cta" type="button" onclick="document.getElementById('startBtn').click()">증여세 계산 시작하기 →</button>

        <h2>증여세 세율</h2>
        <p class="gx-src">상속세 및 증여세법 제56조 · 제26조. 과세표준 = 증여재산가액 − 인수 채무 + 10년 내 같은 분에게 받은 증여 − 증여재산공제.</p>
        <div class="gx-tw"><table>
<thead><tr><th>과세표준</th><th>세율</th><th>누진공제</th></tr></thead>
<tbody>
${rateRows}
</tbody></table></div>
        <ul>
          <li>과세표준이 50만원 미만이면 증여세를 매기지 않습니다(제55조).</li>
          <li>자녀를 건너뛰고 손자녀에게 증여하면 산출세액에 ${pct(SUR)}를 더합니다. 받는 분이 미성년자이고 증여재산가액이 20억원을 넘으면 ${pct(SUR_MINOR)}입니다(제57조).</li>
          <li>기한 안에 신고하면 세액의 ${pct(FILE_CREDIT)}를 빼 줍니다(제69조).</li>
        </ul>

        <h2>증여재산공제</h2>
        <p class="gx-src">상속세 및 증여세법 제53조. 받는 분 기준으로 10년 동안 같은 관계 그룹에서 통산합니다.</p>
        <div class="gx-tw"><table>
<thead><tr><th>주시는 분과의 관계</th><th>공제 한도</th></tr></thead>
<tbody>
${dedRows}
</tbody></table></div>
        <ul>
          <li>혼인 · 출산 공제(제53조의2): 직계존속에게서 받을 때 혼인신고일 전후 2년 또는 출생 · 입양 후 2년 안이면 위 공제와 별도로 ${won(MB)}까지. 혼인과 출산을 합쳐 평생 한도입니다.</li>
          <li>10년 안에 같은 분(부모님은 두 분을 한 분으로 봅니다)에게 받은 증여가 합쳐서 ${won(1000)} 이상이면 이번 증여에 더해 세율을 적용합니다(제47조).</li>
        </ul>

        <h2>증여 취득세율</h2>
        <p class="gx-src">지방세법 제11조 · 제13조의2. 아래 합계 세율은 취득세에 지방교육세 · 농어촌특별세를 더한 값입니다.</p>
        <div class="gx-tw"><table>
<thead><tr><th>받는 부동산</th><th>합계</th><th>구성</th></tr></thead>
<tbody>
${acqRows}
</tbody></table></div>
        <ul>
          <li>1세대 1주택자가 배우자나 직계존비속에게 증여하면 조정대상지역 · 3억원 이상이어도 12%가 아니라 3.5%가 적용됩니다(85㎡ 이하 합계 ${pct(ACQ.exempt)}).</li>
          <li>12% 구간의 농어촌특별세 1.0%는 조문 원문을 글자로 대조한 값이 아니라 2차 자료와 산식으로 확인한 값입니다.</li>
        </ul>

        <h2>계산 예시</h2>
        <h3>예시 1 · 부모님이 성년 자녀에게 현금 ${won(10000)}</h3>
        <ol>
          <li>증여재산공제 ${won(r0(e1.deduct))} → 과세표준 ${won(r0(e1.base))}</li>
          <li>산출세액 ${won(r0(e1.calcTax))} (세율 ${pct(RATE[0][1])})</li>
          <li>신고세액공제 ${won(r0(e1.fileCredit))} → <b>증여세 ${won(r0(e1.giftTax))}</b></li>
        </ol>
        <h3>예시 2 · 아파트 ${won(E2.value)}을 대출 ${won(E2.debt)}과 함께(부담부증여)</h3>
        <p>1세대 1주택자인 부모님이 조정대상지역의 전용 85㎡ 이하 아파트(시가표준액 3억원 이상)를 성년 자녀에게 넘기는 경우입니다.</p>
        <ol>
          <li>증여세: (${won(E2.value)} − 채무 ${won(E2.debt)} − 공제 ${won(r0(e2.deduct))}) = 과세표준 ${won(r0(e2.base))} → 산출세액 ${won(r0(e2.calcTax))} → 신고세액공제 후 <b>${won(r0(e2.giftTax))}</b></li>
          <li>취득세: 증여분 ${won(r0(e2.acqGift))} + 채무분 ${won(r0(e2.acqDebt))} = <b>${won(r0(e2.acqTax))}</b> (채무분은 받는 분이 무주택에서 1주택이 된다고 가정한 간이값)</li>
          <li>주시는 분 양도소득세: 채무 ${won(E2.debt)}이 양도가액, 취득가액은 원래 취득가 ${won(E2.donorAcq)}을 같은 비율로 나눈 ${won(bt.acqPrice)}. 2017년 1월에 취득해 계속 거주한 서울의 1세대 1주택을 2026년 12월에 넘긴다고 가정하면 <b>0원</b></li>
          <li>가족 전체 부담 <b>${won(e2Total)}</b></li>
        </ol>
        <p>같은 가정에서 부모님에게 다른 주택이 한 채 더 있으면, 채무분 양도소득세가 약 ${won(CGT_TWO)}(조정대상지역 2주택 중과)으로 계산되고 취득세도 12% 구간이 되어 ${won(r0(e2b.acqTax))}으로 늘어납니다. 주시는 분의 주택 수에 따라 결과가 크게 달라지는 이유입니다.</p>

        <h2>자주 묻는 질문</h2>
${faqHtml}

        <h2>다른 계산기</h2>
        <div class="gx-links">
          <a href="/">양도소득세 계산기 — 비과세 · 장기보유특별공제까지</a>
          <a href="/blog/jeungyeose-serul">증여세 세율 글</a>
          <a href="/blog/jeungyeose-myeonje-hando">증여세 면제 한도 글</a>
        </div>
        <div class="gx-foot">
          <div>세꼼이는 세무 자격이 없는 1인 운영 서비스입니다. 세무 자문이 아니라 정보 제공입니다.</div>
          <div style="margin-top:6px"><a href="/">세꼼이 홈</a> · <a href="/blog/">블로그</a></div>
        </div>
      </div>
      <!-- gx:end -->`;

const CSS = `/* gx:css:start */
.gx{background:var(--bg);color:var(--ink);padding:34px 22px calc(env(safe-area-inset-bottom) + 28px);word-break:keep-all}
.gx h2{font-size:21px;font-weight:800;letter-spacing:-.6px;line-height:1.35;margin:38px 0 10px}
.gx h2:first-child{margin-top:0}
.gx h3{font-size:16px;font-weight:800;line-height:1.45;margin:20px 0 8px}
.gx p{font-size:15.5px;line-height:1.7;color:#33382F;margin-bottom:10px}
.gx p.gx-src{font-size:13.5px;color:var(--sub);line-height:1.6}
.gx ul,.gx ol{margin:10px 0 0 19px}
.gx li{font-size:14.5px;line-height:1.65;color:#33382F;margin-bottom:6px}
.gx-tw{overflow-x:auto;border:1px solid var(--line);border-radius:14px;background:#fff;margin-top:8px}
.gx table{width:100%;border-collapse:collapse;font-size:14px}
.gx th,.gx td{padding:11px 12px;text-align:left;border-bottom:1px solid var(--line);line-height:1.45;vertical-align:top}
.gx th{background:#F4F2EC;font-size:13px;color:var(--sub);font-weight:700;white-space:nowrap}
.gx tr:last-child td{border-bottom:none}
.gx td:nth-child(2){font-weight:800;white-space:nowrap}
.gx-cta{display:block;width:100%;margin-top:14px;padding:16px;background:var(--brand);color:#fff;font-size:16.5px;font-weight:800;border-radius:14px}
.gx-qa{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-top:8px}
.gx-qa summary{cursor:pointer;list-style:none}
.gx-qa summary::-webkit-details-marker{display:none}
.gx-qa h3{display:inline;margin:0;font-size:15.5px}
.gx-qa p{margin:10px 0 0;font-size:14.5px}
.gx-links{background:#fff;border:1px solid var(--line);border-radius:14px;padding:4px 16px}
.gx-links a{display:block;padding:13px 0;border-bottom:1px solid var(--line);font-size:15px;color:var(--brand);font-weight:700;text-decoration:none}
.gx-links a:last-child{border-bottom:none}
.gx-links a::after{content:' \\2192';color:var(--sub2)}
.gx-foot{text-align:center;font-size:12.5px;color:var(--sub2);margin-top:28px;padding-top:16px;border-top:1px solid var(--line);line-height:1.9}
.gx-foot a{color:var(--sub);text-decoration:none}
/* gx:css:end */`;

/* ---------- 표현 가드 · 자체 검사 ---------- */
const plain = strip(BODY);
['판정', '상담', '검토', '절세', '세무사'].forEach(w => assert(!plain.includes(w), '표현 가드: ' + w));
assert(!/undefined|NaN|Infinity/.test(BODY), '본문에 undefined/NaN');
const usedCls = new Set(); BODY.replace(/class="([^"]+)"/g, (m, c) => { c.split(/\s+/).forEach(x => usedCls.add(x)); return m; });
usedCls.forEach(c => assert(CSS.includes('.' + c), 'CSS에 없는 클래스: ' + c));

/* ---------- 주입 ---------- */
let s = fs.readFileSync(PAGE, 'utf8');
const count = (h, n) => h.split(n).length - 1;
// 1) FAQPage JSON-LD — FAQ 배열에서 생성
const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', '@id': 'https://sekkomi.com/jeungyeose-gyesangi#faq',
  mainEntity: FAQ.map(f => ({ '@type': 'Question', name: f[0], acceptedAnswer: { '@type': 'Answer', text: strip(f[1]) } })) };
const LD_RE = /<script type="application\/ld\+json">\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[^\n]*<\/script>/g;
assert.strictEqual((s.match(LD_RE) || []).length, 1, 'FAQPage 스크립트가 1개가 아님');
s = s.replace(LD_RE, () => '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>');
// 2) CSS
if (s.includes('/* gx:css:start */')) s = s.replace(/\/\* gx:css:start \*\/[\s\S]*?\/\* gx:css:end \*\//, () => CSS);
else { assert.strictEqual(count(s, '</style>'), 1, '</style> 개수'); s = s.replace('</style>', () => CSS + '\n</style>'); }
// 3) 본문 — 랜딩 .lp 가 닫힌 바로 뒤, #g1 .scroll 안. 어두운 히어로 안의 푸터는 본문 끝(.gx-foot)으로 옮긴다
if (s.includes('<!-- gx:start')) s = s.replace(/<!-- gx:start[\s\S]*?<!-- gx:end -->/, () => BODY);
else {
  const FOOT_RE = /\n {8}<div class="lp-foot">[\s\S]*?\n {8}<\/div>(?=\n {6}<\/div>\n {4}<\/div>\n {2}<\/section>)/;
  assert(FOOT_RE.test(s), '.lp-foot 자리를 못 찾음');
  s = s.replace(FOOT_RE, '');
  const ANCHOR = '\n      </div>\n    </div>\n  </section>\n\n  <!-- ===== 채팅 ===== -->';
  assert.strictEqual(count(s, ANCHOR), 1, '랜딩 끝 자리를 못 찾음');
  s = s.replace(ANCHOR, () => '\n      </div>\n      ' + BODY + '\n    </div>\n  </section>\n\n  <!-- ===== 채팅 ===== -->');
}
assert.strictEqual(count(s, '<!-- gx:start'), 1); assert.strictEqual(count(s, 'class="lp-foot"'), 0);
assert.strictEqual(count(s, 'id="startBtn"'), 1); assert.strictEqual(count(s, '"@type":"FAQPage"'), 1);
// 화면 FAQ 와 JSON-LD 순서쌍 대조
const shown = []; s.replace(/<details class="gx-qa"[^>]*><summary><h3>([\s\S]*?)<\/h3><\/summary><p>([\s\S]*?)<\/p><\/details>/g, (m, q, a) => { shown.push([strip(q), strip(a)]); return m; });
const ldBack = JSON.parse(s.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[^\n]*)<\/script>/)[1]);
assert.deepStrictEqual(shown, ldBack.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), '화면 FAQ ≠ JSON-LD');
fs.writeFileSync(PAGE, s);
console.log('[gift-body] ok — 본문 ' + Buffer.byteLength(BODY) + ' bytes, FAQ ' + FAQ.length + '개, 페이지 ' + Buffer.byteLength(s) + ' bytes');
