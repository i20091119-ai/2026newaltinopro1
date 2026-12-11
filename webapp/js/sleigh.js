// 루돌프 자율주행 썰매 — 2026 겨울수학왕국(별관 수학어드벤처관) 부스 앱
//
// 1단계: 수학 문제를 맞히면 썰매(알티노)가 15cm 앞으로 → 경기장 끝 선물 앞까지
// 2단계: 장애물 경기장에서 직접 조종. 산타 문제를 맞히면 속도가 줄어 조종이 쉬워진다
//
// ⚠ 알티노에는 바퀴 회전 센서가 없다(docs/dev-guide/03 §10). '15cm'는 시간으로만 만든다.
//   그래서 강사용 설정에 '15cm 맞추기'가 있다: 시험 주행 → 자로 잰 거리 입력 → 시간 자동 보정.
//   보정값은 이 태블릿에 저장된다(앱을 지우면 사라짐 — 업데이트는 덮어쓰기로).
// 로봇 제어·안전(S1~S8)은 js/kit.js 가 한다. 여기서는 kit 으로만 움직인다.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  // ── 설정 (강사용 화면에서 바꿈 · 이 태블릿에 저장) ────────────────────
  // ms15 는 실측 전 추정값이다. 행사 전에 로봇마다 '15cm 맞추기'를 해야 한다.
  const DEF = { ms15: 500, steps: 10, s1speed: 400, stopDist: 220, s2start: 650, s2step: 100, s2min: 350 };
  const LIM = { ms15: [100, 4000], steps: [2, 40], s1speed: [330, 600], stopDist: [60, 600], s2start: [330, 900], s2step: [10, 300], s2min: [330, 900] };
  const cfg = {};

  // 도트에 띄울 선물 그림 — 바이트=행(위→아래), 비트7=맨 왼쪽
  const GIFT = [0x24, 0x18, 0xFF, 0x99, 0xFF, 0x99, 0x99, 0xFF];

  // ── 문제 ─────────────────────────────────────────────────────────
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const MINUS = '−', TIMES = '×', DIV = '÷';

  // 1단계 — 난이도별로 그 자리에서 만든다(답은 코드가 계산하므로 틀릴 수 없다)
  function makeProblem(lv) {
    if (lv === 0) {
      const em = pick(['🎁', '⭐', '🦌', '🎄', '🍪', '🔔']);
      // 유아가 많이 온다 — 5 이하의 수만, 그림으로
      if (Math.random() < 0.6) { const n = ri(1, 5); return { q: em.repeat(n), sub: '몇 개일까요?', a: n, pic: true }; }
      const a = ri(1, 3), b = ri(1, 5 - a);
      return { q: em.repeat(a) + ' + ' + em.repeat(b), sub: '모두 몇 개일까요?', a: a + b, pic: true };
    }
    if (lv === 1) {
      if (Math.random() < 0.5) { const a = ri(2, 9), b = ri(2, 9); return { q: `${a} + ${b} = ?`, a: a + b }; }
      const b = ri(1, 9), c = ri(1, 9); return { q: `${b + c} ${MINUS} ${b} = ?`, a: c };
    }
    if (lv === 2) {
      const t = Math.random();
      if (t < 0.4) { const a = ri(2, 9), b = ri(2, 9); return { q: `${a} ${TIMES} ${b} = ?`, a: a * b }; }
      if (t < 0.7) { const b = ri(2, 9), c = ri(2, 9); return { q: `${b * c} ${DIV} ${b} = ?`, a: c }; }
      const a = ri(11, 49), b = ri(3, 9); return { q: `${a} + ${b} = ?`, a: a + b };
    }
    const t = Math.random();
    if (t < 0.3) { const a = ri(11, 25), b = ri(2, 5); return { q: `${a} ${TIMES} ${b} = ?`, a: a * b }; }
    if (t < 0.55) { const b = ri(3, 9), c = ri(6, 12); return { q: `${b * c} ${DIV} ${b} = ?`, a: c }; }
    if (t < 0.8) { const a = ri(1, 6), b = ri(1, 6), c = ri(2, 4); return { q: `(${a} + ${b}) ${TIMES} ${c} = ?`, a: (a + b) * c }; }
    const a = ri(2, 9), b = ri(2, 9), c = ri(1, 9); return { q: `${a} ${TIMES} ${b} ${MINUS} ${c} = ?`, a: a * b - c };
  }

  // 2단계 — 산타·겨울 상식 문제(쉽게). 답은 손으로 확인했다.
  // 유치원 — 글을 못 읽어도 보호자가 한 줄 읽어 주면 그림을 세어 답할 수 있게
  //   (2026-12 겨울수학왕국: 현장 요청으로 처음 화면에서 유치원 단추를 뺌. 다시 쓰려면 sleigh.html 에 data-lv="0" 단추만 되살리면 된다)
  const SANTA_KIDS = [
    { q: '🦌🦌🦌 루돌프는 몇 마리일까요?', a: 3 },
    { q: '🎁🎁🎁🎁 선물은 몇 개일까요?', a: 4 },
    { q: '🎅🎅 산타 할아버지는 몇 명일까요?', a: 2 },
    { q: '⛄ 눈사람은 몇 개일까요?', a: 1 },
    { q: '🔔🔔🔔🔔🔔 종은 몇 개일까요?', a: 5 },
    { q: '🎄🎄 트리는 몇 그루일까요?', a: 2 },
    { q: '🧦🧦🧦 양말은 몇 짝일까요?', a: 3 },
    { q: '🍪🍪🍪🍪 쿠키는 몇 개일까요?', a: 4 },
    { q: '🎁 + 🎁 선물은 모두 몇 개일까요?', a: 2 },
    { q: '🦌🦌 + 🦌 루돌프는 모두 몇 마리일까요?', a: 3 },
  ];
  const SANTA_EASY = [
    { q: '루돌프 한 마리는 다리가 4개예요. 루돌프 2마리의 다리는 모두 몇 개?', a: 8 },
    { q: '크리스마스는 12월 며칠일까요?', a: 25 },
    { q: '루돌프 3마리의 빨간 코는 모두 몇 개?', a: 3 },
    { q: '썰매에 선물이 5개 있었는데 2개를 배달했어요. 남은 선물은 몇 개?', a: 3 },
    { q: '트리에 별 1개와 방울 4개를 달았어요. 장식은 모두 몇 개?', a: 5 },
    { q: '눈사람 1개에 눈덩이 2개가 필요해요. 눈사람 3개를 만들려면 눈덩이 몇 개?', a: 6 },
    { q: '양말 한 켤레는 2짝이에요. 양말 2켤레는 모두 몇 짝?', a: 4 },
    { q: '산타 모자 1개에 방울이 1개 달려 있어요. 모자 6개의 방울은 모두 몇 개?', a: 6 },
    { q: '일주일은 며칠일까요?', a: 7 },
    { q: '쿠키 6개를 루돌프 2마리가 똑같이 나눠 먹으면 한 마리가 몇 개?', a: 3 },
    { q: '별 ⭐ 모양의 뾰족한 끝은 몇 개일까요?', a: 5 },
    { q: '세모 모양 트리 🔺 의 꼭짓점은 몇 개일까요?', a: 3 },
  ];
  const SANTA_HARD = [
    { q: '오늘은 12월 12일! 크리스마스(12월 25일)까지 며칠 남았을까요?', a: 13 },
    { q: '루돌프 4마리의 다리는 모두 몇 개?', a: 16 },
    { q: '산타가 집 6곳에 선물을 3개씩 놓았어요. 선물은 모두 몇 개?', a: 18 },
    { q: '선물 24개를 썰매 4대에 똑같이 나눠 실으면 한 대에 몇 개?', a: 6 },
    { q: '눈송이(눈 결정)의 가지는 보통 몇 개일까요?', a: 6 },
    { q: '1년은 몇 달일까요?', a: 12 },
    { q: '12월은 며칠까지 있을까요?', a: 31 },
    { q: '크리스마스 이브는 12월 며칠일까요?', a: 24 },
    { q: '루돌프 8마리가 2마리씩 짝을 지어 썰매를 끌어요. 모두 몇 짝?', a: 4 },
    { q: '쿠키 20개 중 산타가 7개, 루돌프가 5개를 먹었어요. 남은 쿠키는?', a: 8 },
    { q: '양말 5켤레는 모두 몇 짝일까요?', a: 10 },
    { q: '트리 방울이 한 줄에 5개씩 4줄 있어요. 방울은 모두 몇 개?', a: 20 },
    { q: '별 모양 쿠키는 뾰족한 끝이 5개예요. 쿠키 3개면 끝은 모두 몇 개?', a: 15 },
    { q: '문제 하나를 맞히면 썰매가 15cm 가요. 4문제를 맞히면 몇 cm 갈까요?', a: 60 },
  ];

  // 보기 3개: 정답 + 가까운 수 2개(min 이상, 겹치지 않게)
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
    return Array.from(set).sort(() => Math.random() - 0.5);
  }

  // ── kit ─────────────────────────────────────────────────────────
  let tickWaiters = [];
  const kit = AltinoKit.create({
    appId: 'sleigh',
    title: '루돌프 자율주행 썰매',
    onTick: () => { const w = tickWaiters; tickWaiters = []; w.forEach((f) => f()); },
  });
  const nextTick = () => new Promise((res) => tickWaiters.push(res));

  function loadCfg() {
    for (const k of Object.keys(DEF)) cfg[k] = Math.round(kit.store.num(k, DEF[k], LIM[k][0], LIM[k][1]));
    if (cfg.s2min > cfg.s2start) cfg.s2min = cfg.s2start;
  }
  loadCfg();

  // ── 15cm 한 칸 가기 ───────────────────────────────────────────────
  // 전송은 kit 이 100ms 마다 한다. 그대로 두면 출발이 최대 100ms 늦어 거리가 들쭉날쭉해진다.
  // → 움직임 프레임이 실제로 나간 순간(다음 틱)부터 시간을 재고, 끝은 kit.stop() 으로 즉시 정지 프레임.
  // 결과: 'ok' | 'blocked'(앞이 막힘) | 'stopped'(정지됨) | 'nocon'(연결 안 됨) | 'busy'
  function moveStep(opt) {
    const o = opt || {};
    return new Promise((resolve) => {
      if (!kit.connected) { resolve('nocon'); return; }
      const front = () => kit.sensor.ir2 != null && kit.sensor.ir2 > 0 && kit.sensor.ir2 < cfg.stopDist;
      const started = kit.run(async (r) => {
        let result = 'stopped';
        try {
          if (!o.ignoreFront && r.fresh() && front()) { result = 'blocked'; return; }
          r.drive(cfg.s1speed, 0);
          await nextTick();
          if (!r.alive()) return;
          const t0 = Date.now();
          while (Date.now() - t0 < cfg.ms15) {
            if (!o.ignoreFront && r.fresh() && front()) { result = 'blocked'; kit.stop(); return; }
            if (!await r.sleep(Math.max(1, Math.min(30, cfg.ms15 - (Date.now() - t0))))) return;
          }
          result = 'ok';
          kit.stop();                       // 정지 프레임을 바로 보낸다
        } finally { resolve(result); }
      });
      if (!started) resolve('busy');
    });
  }

  // ── 화면 전환 ───────────────────────────────────────────────────
  const SCREENS = ['scrHome', 'scrS1', 'scrLoad', 'scrS2', 'scrDone'];
  function show(id) {
    kit.stop();
    SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== id));
    const st = id === 'scrS1' || id === 'scrLoad' ? 1 : id === 'scrS2' ? 2 : 0;
    document.querySelectorAll('#stepBar span').forEach((el) => el.classList.toggle('on', +el.dataset.s === st));
    $('stepBar').style.visibility = st ? 'visible' : 'hidden';
  }

  // ── 처음 화면 ───────────────────────────────────────────────────
  let level = 1;
  document.querySelectorAll('.lv').forEach((b) => b.addEventListener('click', () => { level = +b.dataset.lv; startS1(); }));

  // ── 1단계 ───────────────────────────────────────────────────────
  let pos = 0, cur = null, moving = false, pendingMove = false, lastQ = '';
  function startS1() {
    pos = 0; pendingMove = false; moving = false;
    show('scrS1');
    drawTrack();
    nextProblem();
    kit.signal('start');
    setTimeout(() => kit.dot.number(cfg.steps), 500);
  }
  function drawTrack() {
    const cells = $('cells');
    if (cells.children.length !== cfg.steps) { cells.innerHTML = ''; for (let i = 0; i < cfg.steps; i++) cells.appendChild(document.createElement('i')); }
    Array.from(cells.children).forEach((c, i) => c.classList.toggle('done', i < pos));
    // 썰매 그림(약 140px)이 왼쪽 끝에서 출발해 오른쪽 선물 그림 바로 앞에서 멈추게
    const frac = Math.min(1, pos / cfg.steps);
    $('sled').style.left = `calc((100% - 230px) * ${frac.toFixed(4)} + 6px)`;
    $('leftN').textContent = Math.max(0, cfg.steps - pos);
  }
  function nextProblem() {
    let p, guard = 0;
    do { p = makeProblem(level); } while (p.q === lastQ && guard++ < 10);
    lastQ = p.q; cur = p;
    $('qTag').textContent = p.sub ? '🎄 ' + p.sub : '🎄 계산해 봐요';
    $('qText').textContent = p.q;
    $('qText').classList.toggle('pic', !!p.pic);
    $('qText').classList.toggle('small', !!p.pic && [...p.q].length > 9);
    $('qMsg').textContent = '';
    renderChoices($('choices'), p.a, onAnswer1, p.pic ? 1 : 0);   // 그림 세기에 '0개' 보기는 안 낸다
  }
  function renderChoices(box, ans, cb, min) {
    box.innerHTML = '';
    choicesFor(ans, min).forEach((v) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = v;
      b.addEventListener('click', () => cb(b, v === ans));
      box.appendChild(b);
    });
  }
  async function onAnswer1(btn, right) {
    if (moving || pendingMove) return;
    if (!right) {
      btn.classList.add('wrong'); btn.disabled = true;
      $('quizCard').classList.remove('shake'); void $('quizCard').offsetWidth; $('quizCard').classList.add('shake');
      $('qMsg').textContent = '아깝다! 다시 골라 봐요 💪';
      kit.signal('fail');
      return;
    }
    btn.classList.add('right');
    document.querySelectorAll('#choices button').forEach((b) => { b.disabled = true; });
    $('qMsg').textContent = '정답! 썰매가 앞으로 가요 🛷💨';
    kit.beep(49, 250);
    await go1();
  }
  async function go1() {
    moving = true; pendingMove = false; $('retryMove').classList.add('hidden');
    const r = await moveStep();
    moving = false;
    if (r === 'ok') {
      pos++; drawTrack();
      if (pos >= cfg.steps) { arrive1(); return; }
      kit.dot.number(cfg.steps - pos);
      setTimeout(() => { if (!$('scrS1').classList.contains('hidden')) nextProblem(); }, 500);
      return;
    }
    pendingMove = true; $('retryMove').classList.remove('hidden');
    if (r === 'blocked') $('qMsg').textContent = '앞에 무언가 있어요! 치우고 [다시 가기]를 눌러요';
    else if (r === 'nocon') { $('qMsg').textContent = '로봇이 연결되지 않았어요 — 위쪽 🔗 를 눌러요'; kit.openConnect(); }
    else $('qMsg').textContent = '멈췄어요. [다시 가기]를 누르면 한 칸 가요';
  }
  function arrive1() {
    kit.stop();
    kit.signal('success');
    setTimeout(() => kit.dot.bytes(GIFT), 700);
    show('scrLoad');
  }
  $('retryMove').addEventListener('click', () => { if (pendingMove && !moving) go1(); });
  $('arrived1').addEventListener('click', arrive1);
  $('stop1').addEventListener('click', () => { kit.stop(); });
  $('goS2').addEventListener('click', startS2);


  // ── 2단계 ───────────────────────────────────────────────────────
  let speed = 650, fwd = 0, steer = 0;
  function startS2() {
    speed = cfg.s2start; fwd = 0; steer = 0;
    show('scrS2');
    drawSpeed();
    kit.signal('start');
    setTimeout(() => kit.dot.number(Math.round(speed / 100)), 500);
  }
  // 앞바퀴로 방향을 트는 차라 제자리에서는 돌지 않는다. 어린아이는 두 손가락(▲+◀)이 어려우므로
  // ◀ ▶ 만 눌러도 그쪽으로 돌면서 앞으로 간다. ▼ 와 같이 누르면 뒤로 돌며 간다.
  function apply() {
    const f = fwd !== 0 ? fwd : steer !== 0 ? 1 : 0;
    kit.drive(f > 0 ? speed : f < 0 ? -Math.min(speed, 450) : 0, steer);
  }
  kit.hold($('d-up'),    () => { fwd = 1; apply(); },   () => { fwd = 0; apply(); });
  kit.hold($('d-down'),  () => { fwd = -1; apply(); },  () => { fwd = 0; apply(); });
  kit.hold($('d-left'),  () => { steer = -127; apply(); }, () => { steer = 0; apply(); });
  kit.hold($('d-right'), () => { steer = 127; apply(); },  () => { steer = 0; apply(); });

  function drawSpeed() {
    $('spdNum').textContent = speed;
    const span = Math.max(1, cfg.s2start - cfg.s2min);
    const ratio = cfg.s2start === cfg.s2min ? 0 : (speed - cfg.s2min) / span;
    $('spdBar').style.width = Math.round(25 + ratio * 75) + '%';
    const n = 1 + Math.round(ratio * 3);
    // 빠를수록 루돌프가 많이 달린다(1~4마리)
    $('deer').innerHTML = '<img src="assets/sleigh/reindeer.webp" alt="">'.repeat(n);
    $('deer').title = '루돌프 ' + n + '마리';
    const atMin = speed <= cfg.s2min;
    $('askQ').disabled = atMin;
    $('askQ').innerHTML = atMin ? '🐢 가장 느린 속도예요!' : '❄ 산타 문제 풀고<br>속도 줄이기';
    $('spdHint').textContent = atMin ? '이제 천천히 조심조심 가 봐요!' : ratio > 0.6 ? '엄청 빨라요! 조종이 어려워요 🔥' : '조금 느려졌어요. 빠를수록 조종이 어려워요!';
  }

  // 산타 문제 창 — 떠 있는 동안 kit 이 썰매를 멈춘다(S2)
  kit.block($('qModal'));
  let mq = null, lastMq = '';
  $('askQ').addEventListener('click', () => {
    if (speed <= cfg.s2min) return;
    const pool = level === 0 ? SANTA_KIDS : level === 1 ? SANTA_EASY : SANTA_EASY.concat(SANTA_HARD, SANTA_HARD);
    let p, guard = 0;
    do { p = pick(pool); } while (p.q === lastMq && guard++ < 10);
    mq = p; lastMq = p.q;
    $('mqText').textContent = p.q; $('mqMsg').textContent = '';
    renderChoices($('mChoices'), p.a, onAnswer2, level === 0 ? 1 : 0);
    fwd = 0; steer = 0; kit.drive(0, 0);
    $('qModal').classList.remove('hidden');
    kit.signal('notice');
  });
  function onAnswer2(btn, right) {
    if (!right) { btn.classList.add('wrong'); btn.disabled = true; $('mqMsg').textContent = '아깝다! 다시 골라 봐요'; kit.signal('fail'); return; }
    btn.classList.add('right');
    document.querySelectorAll('#mChoices button').forEach((b) => { b.disabled = true; });
    const before = speed;
    speed = Math.max(cfg.s2min, speed - cfg.s2step * (level === 0 ? 2 : 1));   // 유아는 두 칸씩 — 두 문제면 가장 느리게
    $('mqMsg').textContent = `정답! 속도 ${before} → ${speed} 🦌`;
    kit.signal('success');
    setTimeout(() => { $('qModal').classList.add('hidden'); drawSpeed(); kit.dot.number(Math.round(speed / 100)); }, 1100);
  }
  $('mqClose').addEventListener('click', () => $('qModal').classList.add('hidden'));
  $('arrived2').addEventListener('click', () => {
    kit.stop();
    kit.store.set('done', kit.store.num('done', 0, 0, 99999) + 1);
    kit.signal('success');
    setTimeout(() => kit.dot.icon('heart'), 700);
    show('scrDone');
  });
  $('stop2').addEventListener('click', () => { fwd = 0; steer = 0; kit.stop(); });

  // ── 처음으로 · 다음 친구 ─────────────────────────────────────────
  // 처음으로 = 전체 초기화(썰매 정지 · 칸 · 속도 · 문제 창 · 도트)
  async function goHome(ask) {
    if (ask && !(await kit.confirm({ title: '처음으로 갈까요?', lines: ['지금 하던 활동은 끝나요.'], okText: '처음으로', cancelText: '계속하기' }))) return;
    pos = 0; moving = false; pendingMove = false; fwd = 0; steer = 0; speed = cfg.s2start;
    $('qModal').classList.add('hidden'); $('retryMove').classList.add('hidden');
    kit.dot.clear(); show('scrHome');
  }
  $('home1').addEventListener('click', () => goHome(pos > 0));
  $('home2').addEventListener('click', () => goHome(true));
  $('next').addEventListener('click', () => goHome(false));   // 🎉 임무 완수! — 확인 없이 바로 처음으로

  // ── 강사용 설정 ─────────────────────────────────────────────────
  kit.block($('setModal'));
  let gearTimer = 0;
  kit.hold($('gear'), () => { gearTimer = setTimeout(openSet, 1500); }, () => clearTimeout(gearTimer));
  const FIELDS = { sSteps: 'steps', sSpeed: 's1speed', sStop: 'stopDist', s2Start: 's2start', s2Step: 's2step', s2Min: 's2min' };
  function openSet() {
    kit.stop();
    for (const [id, k] of Object.entries(FIELDS)) $(id).value = cfg[k];
    $('msNow').textContent = cfg.ms15;
    $('doneN').textContent = kit.store.num('done', 0, 0, 99999);
    $('calMsg').textContent = '';
    $('setModal').classList.remove('hidden');
  }
  function saveSet() {
    for (const [id, k] of Object.entries(FIELDS)) {
      const v = Number($(id).value);
      if (Number.isFinite(v) && $(id).value !== '') kit.store.set(k, Math.round(Math.min(LIM[k][1], Math.max(LIM[k][0], v))));
    }
    loadCfg();
  }
  $('setClose').addEventListener('click', () => {
    saveSet();
    $('setModal').classList.add('hidden');
    if (!$('scrS1').classList.contains('hidden')) drawTrack();
    if (!$('scrS2').classList.contains('hidden')) { speed = Math.min(cfg.s2start, Math.max(cfg.s2min, speed)); drawSpeed(); }
  });
  // 시험 주행: 창이 떠 있으면 kit 이 움직임을 막으므로, 잠깐 창을 내리고 달린다
  $('testMove').addEventListener('click', async () => {
    saveSet();
    $('setModal').classList.add('hidden');
    kit.toast(`시험 주행 — ${cfg.ms15}ms`);
    const r = await moveStep({ ignoreFront: true });
    $('setModal').classList.remove('hidden');
    $('calMsg').textContent = r === 'ok' ? '자로 재서 거리를 적어 주세요' : r === 'nocon' ? '로봇이 연결되지 않았어요' : '중간에 멈췄어요 — 다시 해 주세요';
  });
  $('applyCm').addEventListener('click', () => {
    const cm = Number($('measCm').value);
    if (!(cm > 0)) { $('calMsg').textContent = '간 거리(cm)를 적어 주세요'; return; }
    const ms = Math.round(Math.min(LIM.ms15[1], Math.max(LIM.ms15[0], cfg.ms15 * 15 / cm)));
    kit.store.set('ms15', ms); loadCfg();
    $('msNow').textContent = cfg.ms15; $('measCm').value = '';
    $('calMsg').textContent = `${cm}cm → ${ms}ms 로 맞췄어요. 한 번 더 시험해 보세요`;
  });
  $('dotCal').addEventListener('click', () => { $('setModal').classList.add('hidden'); kit.dot.calibrate(); });
  $('resetSet').addEventListener('click', async () => {
    if (!(await kit.confirm({ title: '설정을 처음값으로?', lines: ['15cm 맞춘 값도 처음값으로 돌아가요.'], okText: '처음값으로', danger: true }))) return;
    for (const k of Object.keys(DEF)) kit.store.remove(k);
    loadCfg(); openSet();
  });
  $('resetDone').addEventListener('click', () => { kit.store.set('done', 0); $('doneN').textContent = 0; });

  show('scrHome');
})();
