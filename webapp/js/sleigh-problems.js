// 루돌프 썰매 — 문제 만들기 (화면·로봇과 무관한 순수 계산만. tests/sleigh-problems.mjs 가 수천 개씩 만들어 검사한다)
//
// 같은 문제가 자꾸 나온다는 현장 의견(2026-12)으로 다시 짰다:
//  · 유형을 돌려 가며 낸다: 가장 오래 안 나온 유형들 중에서 무작위 → 같은 유형이 금방 다시 안 나온다
//  · 숫자는 매번 새로 뽑는다(답은 코드가 계산 → 틀릴 수 없다)
//  · 2단계 '산타 문제'는 산타의 역사·유래(성 니콜라스, 1823년 시, 루돌프 1939년 …)를 한 줄 읽고 그 숫자로 푸는 문제가 중심
// 문제 모양: { q: 문제 글, a: 정답(0 이상 정수), sub?: 문제 위 작은 안내, fact?: 먼저 읽어 주는 역사 한 줄, kind: 유형 이름 }
(function (root) {
  'use strict';
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => { const r = arr.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const M = '−', X = '×', D = '÷';

  // ── 1단계: 식 문제 (난이도별) ─────────────────────────────────────
  // '?' 자리를 구한다. sub 가 없으면 화면에 '계산해 봐요'.
  const S1 = {
    1: {  // 1·2학년 — 덧셈·뺄셈 중심, 받아올림 조금
      add:      () => { const a = ri(2, 9), b = ri(2, 9); return { q: `${a} + ${b} = ?`, a: a + b }; },
      sub:      () => { const b = ri(1, 9), c = ri(1, 9); return { q: `${b + c} ${M} ${b} = ?`, a: c }; },
      missAdd:  () => { const a = ri(1, 8), b = ri(1, 9); return { q: `${a} + ? = ${a + b}`, a: b, sub: '? 에 들어갈 수는?' }; },
      make10:   () => { const a = ri(1, 9); return { q: `${a} + ? = 10`, a: 10 - a, sub: '10 을 만들어요' }; },
      tens:     () => { const a = ri(1, 6), b = ri(1, 9 - a); return { q: `${a * 10} + ${b * 10} = ?`, a: (a + b) * 10 }; },
      twoOne:   () => { const t = ri(1, 8), o = ri(0, 5), b = ri(1, 9 - o); return { q: `${t * 10 + o} + ${b} = ?`, a: t * 10 + o + b }; },
      three:    () => { const a = ri(1, 5), b = ri(1, 5), c = ri(1, 5); return { q: `${a} + ${b} + ${c} = ?`, a: a + b + c }; },
      double:   () => { const a = ri(3, 9); return { q: `${a} + ${a} = ?`, a: a + a }; },
      subTens:  () => { const a = ri(3, 9), b = ri(1, a - 1); return { q: `${a * 10} ${M} ${b * 10} = ?`, a: (a - b) * 10 }; },
      skip:     () => { const d = pick([2, 5, 10]), s = d * ri(0, 3); return { q: `${s}, ${s + d}, ${s + 2 * d}, ?`, a: s + 3 * d, sub: '뛰어 세기 — 다음 수는?' }; },
    },
    2: {  // 3·4학년 — 곱셈구구·나눗셈·두 자리 덧뺄셈
      mul:      () => { const a = ri(2, 9), b = ri(2, 9); return { q: `${a} ${X} ${b} = ?`, a: a * b }; },
      div:      () => { const b = ri(2, 9), c = ri(2, 9); return { q: `${b * c} ${D} ${b} = ?`, a: c }; },
      missMul:  () => { const a = ri(2, 9), b = ri(2, 9); return { q: `? ${X} ${b} = ${a * b}`, a: a, sub: '? 에 들어갈 수는?' }; },
      addCarry: () => { const a = ri(15, 59), b = ri(15, 39); return { q: `${a} + ${b} = ?`, a: a + b }; },
      subBorrow:() => { const a = ri(41, 95), b = ri(12, a - 10); return { q: `${a} ${M} ${b} = ?`, a: a - b }; },
      tensMul:  () => { const a = ri(2, 9), b = ri(2, 5); return { q: `${a * 10} ${X} ${b} = ?`, a: a * 10 * b }; },
      twoMul:   () => { const a = ri(11, 24), b = ri(2, 4); return { q: `${a} ${X} ${b} = ?`, a: a * b }; },
      skip:     () => { const d = ri(3, 9), s = d * ri(1, 3); return { q: `${s}, ${s + d}, ${s + 2 * d}, ?`, a: s + 3 * d, sub: '규칙을 찾아요 — 다음 수는?' }; },
      hundred:  () => { const a = ri(1, 9) * 10; return { q: `${a} + ? = 100`, a: 100 - a, sub: '100 을 만들어요' }; },
    },
    3: {  // 5·6학년 — 섞어 계산·곱셈·나눗셈·규칙
      twoMul:   () => { const a = ri(12, 29), b = ri(3, 6); return { q: `${a} ${X} ${b} = ?`, a: a * b }; },
      div:      () => { const b = ri(3, 9), c = ri(6, 15); return { q: `${b * c} ${D} ${b} = ?`, a: c }; },
      paren:    () => { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 5); return { q: `(${a} + ${b}) ${X} ${c} = ?`, a: (a + b) * c }; },
      mulSub:   () => { const a = ri(3, 9), b = ri(3, 9), c = ri(1, 9); return { q: `${a} ${X} ${b} ${M} ${c} = ?`, a: a * b - c }; },
      order:    () => { const a = ri(2, 9), b = ri(2, 6), c = ri(2, 6); return { q: `${a} + ${b} ${X} ${c} = ?`, a: a + b * c, sub: '곱셈 먼저!' }; },
      missDiv:  () => { const b = ri(3, 9), c = ri(3, 9); return { q: `? ${D} ${b} = ${c}`, a: b * c, sub: '? 에 들어갈 수는?' }; },
      quarter:  () => { const k = pick([[25, 4], [25, 8], [50, 4], [125, 8], [20, 5], [50, 6]]); return { q: `${k[0]} ${X} ${k[1]} = ?`, a: k[0] * k[1] }; },
      squares:  () => { const s = ri(1, 4); return { q: `${s * s}, ${(s + 1) ** 2}, ${(s + 2) ** 2}, ?`, a: (s + 3) ** 2, sub: '규칙을 찾아요 — 다음 수는?' }; },
      grow:     () => { const s = ri(1, 5), d = ri(2, 4); return { q: `${s}, ${s + d}, ${s + 3 * d}, ${s + 6 * d}, ?`, a: s + 10 * d, sub: '차이가 커져요 — 다음 수는?' }; },
      divMix:   () => { const b = ri(2, 6), c = ri(2, 9), d = ri(1, 9); return { q: `${b * c} ${D} ${b} + ${d} = ?`, a: c + d }; },
    },
  };

  // ── 2단계: 산타 역사·유래 문제 ─────────────────────────────────────
  // fact = 먼저 읽어 주는 한 줄(실제 역사·전해지는 이야기), q = 그 숫자로 푸는 질문.
  // 사실은 널리 알려진 것만 썼다(2026-12 확인):
  //  · 성 니콜라스(산타의 유래): 전해지기로 270년에 태어나 343년 12월 6일에 세상을 떠남, 12월 6일이 '성 니콜라스의 날'
  //    가난한 집 세 딸에게 몰래 금 주머니를 주었다는 이야기, 난롯가에 말리던 양말에 금이 들어갔다는 이야기
  //  · 1823년 시 '성 니콜라스의 방문'에 썰매 순록 8마리 이름이 처음 나옴 / 루돌프는 1939년 이야기책에서 처음 나옴
  //  · 징글벨은 1857년에 처음 악보로 나옴 / NORAD 산타 추적은 1955년에 시작
  //  · 캐나다 우체국 산타 우편번호 H0H 0H0 / 순록은 암컷·수컷 모두 뿔이 남
  //  · '크리스마스의 12일' 노래: n째 날에는 그날까지의 선물을 다시 다 불러서 1+2+…+n 개 / 12월 25일~1월 5일이 12일
  const Y = Math.max(2026, new Date().getFullYear());
  const tri = (n) => n * (n + 1) / 2;
  const ORD = ['', '첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째'];
  const HISTORY = {
    easy: {
      ninth:   () => ({ fact: '1823년에 나온 옛날 시에 산타의 썰매를 끄는 순록 8마리가 처음 나와요.', q: '여기에 루돌프까지 합치면 순록은 몇 마리일까요?', a: 9 }),
      antler:  () => { const n = ri(2, 4); return { fact: '순록은 암컷도 수컷도 모두 뿔이 나요. 그래서 산타의 순록은 모두 뿔이 있어요.', q: `순록 ${n}마리의 뿔은 모두 몇 개일까요?`, a: 2 * n }; },
      zip:     () => ({ fact: '캐나다 우체국에는 산타에게 편지를 보내는 우편번호가 있어요: H0H 0H0', q: '이 우편번호에 숫자 0 은 몇 개일까요?', a: 3 }),
      nickDay: () => ({ fact: '산타의 유래가 된 성 니콜라스를 기리는 날은 12월 6일이에요.', q: '크리스마스(12월 25일)는 12월 6일보다 며칠 뒤일까요?', a: 19 }),
      gold:    () => { const n = ri(2, 3); return { fact: '성 니콜라스는 가난한 집 세 딸에게 몰래 금 주머니를 하나씩 주었다고 전해져요.', q: `주머니마다 금화가 ${n}개씩 들어 있었다면, 금화는 모두 몇 개일까요?`, a: 3 * n }; },
      stocking:() => { const n = ri(2, 4); return { fact: '성 니콜라스가 던진 금이 난롯가에 말리던 양말에 쏙 들어갔대요. 그래서 크리스마스에 양말을 걸게 되었다는 이야기가 있어요.', q: `양말 ${n}켤레를 걸면 양말은 모두 몇 짝일까요?`, a: 2 * n }; },
      twelve:  () => { const d = ri(2, 4), list = Array.from({ length: d }, (_, i) => d - i).join(' + ');
                       return { fact: "'크리스마스의 12일' 노래에서는 날마다 앞날의 선물까지 다시 받아요.", q: `${ORD[d]} 날에는 선물을 ${list} 개 받아요. 모두 몇 개일까요?`, a: tri(d) }; },
      rows:    () => ({ fact: '그림책 속 산타 썰매는 흔히 순록 8마리가 2마리씩 나란히 서서 끌어요.', q: '순록 8마리가 2마리씩 서면 몇 줄이 될까요?', a: 4 }),
    },
    hard: {
      life:    () => ({ fact: '산타의 유래인 성 니콜라스는 270년에 태어나 343년에 세상을 떠났다고 전해져요.', q: '성 니콜라스는 몇 년 동안 살았을까요?', a: 343 - 270 }),
      nickAgo: () => ({ fact: '산타의 유래인 성 니콜라스는 270년에 태어났다고 전해져요.', q: `올해(${Y}년)는 성 니콜라스가 태어난 지 몇 년 뒤일까요?`, a: Y - 270 }),
      rudolph: () => ({ fact: '빨간 코 루돌프는 1939년에 나온 이야기책에서 처음 태어났어요.', q: `올해(${Y}년)는 루돌프가 처음 나온 지 몇 년 뒤일까요?`, a: Y - 1939 }),
      poem:    () => ({ fact: '산타의 순록 8마리 이름은 1823년에 나온 시에서 처음 알려졌어요.', q: `올해(${Y}년)는 그 시가 나온 지 몇 년 뒤일까요?`, a: Y - 1823 }),
      jingle:  () => ({ fact: "노래 '징글벨'은 1857년에 처음 악보로 나왔어요.", q: `올해(${Y}년)는 징글벨이 나온 지 몇 년 뒤일까요?`, a: Y - 1857 }),
      norad:   () => ({ fact: '북미 항공우주방위사령부(NORAD)는 1955년부터 크리스마스이브마다 산타의 위치를 알려 줘요.', q: `올해(${Y}년)는 산타 추적을 시작한 지 몇 년 뒤일까요?`, a: Y - 1955 }),
      legs9:   () => ({ fact: '산타의 순록 8마리에 루돌프가 더해져 순록은 모두 9마리가 되었어요.', q: '순록 9마리의 다리는 모두 몇 개일까요?', a: 36 }),
      antler9: () => ({ fact: '순록은 암컷도 수컷도 모두 뿔이 나요. 산타의 순록은 루돌프까지 9마리예요.', q: '순록 9마리의 뿔은 모두 몇 개일까요?', a: 18 }),
      day12:   () => ({ fact: "'크리스마스의 12일' 노래에서는 n째 날에 선물을 1 + 2 + … + n 개 받아요.", q: '열두째 날에 받는 선물은 모두 몇 개일까요?', a: tri(12) }),
      upTo:    () => { const d = ri(3, 5); return { fact: "'크리스마스의 12일' 노래: 첫째 날 1개, 둘째 날 3개, 셋째 날 6개, … 선물을 받아요.", q: `첫째 날부터 ${ORD[d]} 날까지 받은 선물은 모두 몇 개일까요?`, a: Array.from({ length: d }, (_, i) => tri(i + 1)).reduce((x, y) => x + y, 0) }; },
      lastDay: () => ({ fact: "'크리스마스의 12일'은 크리스마스부터 12일 동안 이어지는 축제 기간이에요.", q: '12월 25일을 첫째 날로 세면, 열두째 날은 1월 며칠일까요?', a: 5 }),
      gold:    () => { const n = ri(12, 25); return { fact: '성 니콜라스는 가난한 집 세 딸에게 몰래 금 주머니를 하나씩 주었다고 전해져요.', q: `주머니마다 금화가 ${n}개씩 들어 있었다면, 금화는 모두 몇 개일까요?`, a: 3 * n }; },
      nickDay: () => ({ fact: '성 니콜라스를 기리는 날은 그가 세상을 떠났다고 전해지는 12월 6일이에요.', q: '크리스마스(12월 25일)는 12월 6일보다 며칠 뒤일까요?', a: 19 }),
    },
  };

  // ── 2단계: 산타·겨울 이야기 문제 ────────────────────────────────────
  // h = 어려운 쪽(3~6학년)이면 true → 숫자를 키운다
  const SANTA = {
    legs:     (h) => { const n = h ? ri(3, 7) : ri(2, 4); return { q: `루돌프 한 마리는 다리가 4개예요. 루돌프 ${n}마리의 다리는 모두 몇 개?`, a: 4 * n }; },
    antlers:  (h) => { const n = h ? ri(4, 9) : ri(2, 4); return { q: `루돌프 한 마리는 뿔이 2개예요. 루돌프 ${n}마리의 뿔은 모두 몇 개?`, a: 2 * n }; },
    deliver:  (h) => { const a = h ? ri(20, 40) : ri(5, 9), b = h ? ri(6, a - 5) : ri(1, a - 2); return { q: `썰매에 선물이 ${a}개 있었는데 ${b}개를 배달했어요. 남은 선물은 몇 개?`, a: a - b }; },
    houses:   (h) => { const n = h ? ri(4, 9) : ri(2, 3), m = h ? ri(3, 6) : ri(2, 3); return { q: `산타가 집 ${n}곳에 선물을 ${m}개씩 놓았어요. 선물은 모두 몇 개?`, a: n * m }; },
    share:    (h) => { const n = h ? ri(3, 6) : 2, c = h ? ri(3, 8) : ri(2, 4); return { q: `선물 ${n * c}개를 썰매 ${n}대에 똑같이 나눠 실으면 한 대에 몇 개?`, a: c }; },
    rows:     (h) => { const n = h ? ri(3, 6) : 2, m = h ? ri(4, 8) : ri(2, 4); return { q: `트리에 방울이 한 줄에 ${m}개씩 ${n}줄 있어요. 방울은 모두 몇 개?`, a: n * m }; },
    socks:    (h) => { const n = h ? ri(5, 12) : ri(2, 4); return { q: `양말 한 켤레는 2짝이에요. 양말 ${n}켤레는 모두 몇 짝?`, a: 2 * n }; },
    snowman:  (h) => { const k = h ? 3 : 2, n = h ? ri(3, 7) : ri(2, 4); return { q: `눈사람 1개에 눈덩이 ${k}개가 필요해요. 눈사람 ${n}개를 만들려면 눈덩이 몇 개?`, a: k * n }; },
    cookies:  (h) => { if (!h) { const a = ri(5, 9), b = ri(1, 3); return { q: `쿠키 ${a}개 중에 산타가 ${b}개를 먹었어요. 남은 쿠키는?`, a: a - b }; }
                       const a = ri(15, 30), b = ri(3, 7), c = ri(2, 6); return { q: `쿠키 ${a}개 중 산타가 ${b}개, 루돌프가 ${c}개를 먹었어요. 남은 쿠키는?`, a: a - b - c }; },
    sled:     (h) => { const n = h ? ri(3, 8) : ri(2, 3); return { q: `문제 하나를 맞히면 썰매가 15cm 가요. ${n}문제를 맞히면 몇 cm 갈까요?`, a: 15 * n }; },
    stars:    (h) => { const n = h ? ri(3, 8) : ri(2, 3); return { q: `별 모양 쿠키는 뾰족한 끝이 5개예요. 쿠키 ${n}개면 끝은 모두 몇 개?`, a: 5 * n }; },
    chimney:  (h) => { const a = h ? ri(12, 35) : ri(2, 6), b = h ? ri(8, 25) : ri(1, 3); return { q: `산타가 굴뚝 ${a}개를 지나고, ${b}개를 더 지났어요. 모두 몇 개?`, a: a + b }; },
    pairs:    (h) => { const n = (h ? ri(4, 9) : ri(2, 3)) * 2; return { q: `루돌프 ${n}마리가 2마리씩 짝을 지어 썰매를 끌어요. 모두 몇 짝?`, a: n / 2 }; },
    dday:     (h) => { const d = h ? ri(5, 20) : ri(20, 23); return { q: `오늘이 12월 ${d}일이라면, 크리스마스(12월 25일)까지 며칠 남았을까요?`, a: 25 - d }; },
    candy:    (h) => { const n = h ? ri(3, 6) : 2, c = h ? ri(3, 9) : ri(2, 4); return { q: `사탕 ${n * c}개를 친구 ${n}명이 똑같이 나눠 가지면 한 명이 몇 개?`, a: c }; },
    team:     (h) => { const m = h ? pick([4, 6, 8]) : 2, n = h ? ri(2, 5) : ri(2, 4); return { q: `썰매 한 대를 루돌프 ${m}마리가 끌어요. 썰매 ${n}대에는 루돌프가 모두 몇 마리?`, a: m * n }; },
    deco:     (h) => { const a = h ? ri(6, 15) : ri(1, 3), b = h ? ri(5, 12) : ri(1, 3); return { q: `트리에 별 1개, 방울 ${a}개, 리본 ${b}개를 달았어요. 장식은 모두 몇 개?`, a: 1 + a + b }; },
    clock:    (h) => { const s = h ? ri(7, 8) : ri(7, 9), n = h ? ri(2, 3) : ri(1, 2); return { q: `산타가 밤 ${s}시에 출발해서 ${n}시간 동안 배달했어요. 끝난 시각은 밤 몇 시?`, a: s + n }; },
    flakes:   (h) => { const n = h ? ri(3, 7) : ri(2, 3); return { q: `눈 결정 하나는 가지가 6개예요. 눈 결정 ${n}개의 가지는 모두 몇 개?`, a: 6 * n }; },
    bags:     (h) => { const n = h ? ri(3, 6) : 2, m = h ? ri(5, 9) : ri(2, 4), b = h ? ri(2, 9) : ri(1, 2); return { q: `선물 주머니 ${n}개에 ${m}개씩 들어 있고, 손에 ${b}개를 더 들었어요. 선물은 모두 몇 개?`, a: n * m + b }; },
    // 상식 — 숫자가 바뀌지 않으므로 하나의 유형으로 묶어 가끔만 나오게
    fact:     (h) => pick(h ? [
      { q: '크리스마스 이브는 12월 며칠일까요?', a: 24 }, { q: '12월은 며칠까지 있을까요?', a: 31 },
      { q: '1년은 몇 달일까요?', a: 12 }, { q: '눈 결정(눈송이)의 가지는 보통 몇 개일까요?', a: 6 },
    ] : [
      { q: '크리스마스는 12월 며칠일까요?', a: 25 }, { q: '일주일은 며칠일까요?', a: 7 },
      { q: '별 ⭐ 모양의 뾰족한 끝은 몇 개일까요?', a: 5 }, { q: '세모 모양 트리 🔺 의 꼭짓점은 몇 개일까요?', a: 3 },
    ]),
  };

  // 유형 고르기: 가장 오래 안 나온 유형 몇 개 중에서 무작위로 하나.
  //   → 한 번 나온 유형은 (유형 수 − 후보 수) 문제가 지나야 다시 나온다. 같은 문장도 그 사이엔 안 나온다.
  function makeDealer(table, arg) {
    const kinds = Object.keys(table);
    const pool = Math.max(1, Math.ceil(kinds.length / 3));
    const gap = kinds.length - pool;                      // 같은 유형 사이에 끼는 최소 문제 수
    const used = {}; kinds.forEach((k) => { used[k] = -1 - Math.random(); });
    const recent = []; let t = 0;
    const next = function () {
      const order = kinds.slice().sort((x, y) => used[x] - used[y]);
      const kind = pick(order.slice(0, pool));
      let p, guard = 0;
      do { p = table[kind](arg); } while (recent.includes(p.q) && guard++ < 20);
      used[kind] = t++;
      recent.push(p.q); if (recent.length > Math.max(1, gap)) recent.shift();
      return Object.assign({ kind }, p);
    };
    next.gap = gap;
    return next;
  }

  // 보기 3개: 정답 + 가까운 수 2개(min 이상, 겹치지 않게, 섞어서)
  function choicesFor(a, min) {
    const lo = min || 0;
    const steps = a >= 20 ? [1, 2, 10] : [1, 2];
    const set = new Set([a]);
    let guard = 0;
    while (set.size < 3 && guard++ < 50) {
      const d = pick(steps) * (Math.random() < 0.5 ? -1 : 1), v = a + d;
      if (v >= lo) set.add(v);
    }
    for (let v = a + 1; set.size < 3; v++) set.add(v);
    return shuffle(Array.from(set));
  }

  const dealers = {};
  const dealer = (k, table, arg) => dealers[k] || (dealers[k] = makeDealer(table, arg));
  root.SleighProblems = {
    S1, SANTA, HISTORY, choicesFor, makeDealer,
    // 난이도 1~3 의 1단계 문제 하나
    stage1(lv) { return dealer('s1-' + lv, S1[lv] || S1[1])(); },
    // 2단계 산타 문제 하나 — 역사·유래 문제 2번에 이야기 계산 문제 1번 꼴로 섞는다(1·2학년은 쉬운 쪽)
    santa(lv) {
      const h = lv >= 2, n = (dealers['n-' + h] = (dealers['n-' + h] || 0) + 1);
      if (n % 3 === 0) return Object.assign({ from: 'story' }, dealer('sa-' + h, SANTA, h)());
      return Object.assign({ from: 'history' }, dealer('hi-' + h, HISTORY[h ? 'hard' : 'easy'])());
    },
    dealer,
  };
})(typeof window !== 'undefined' ? window : globalThis);
