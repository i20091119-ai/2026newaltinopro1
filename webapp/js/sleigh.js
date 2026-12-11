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
  //   (2026-12-11 현장: 500ms 로는 10칸을 다 가도 경기장의 ⅔ 밖에 못 갔다 → 750ms → 현장 확인으로 850ms)
  const DEF = { ms15: 850, steps: 10, s1speed: 400, stopDist: 220, s2start: 650, s2step: 100, s2min: 350 };
  const LIM = { ms15: [100, 4000], steps: [2, 40], s1speed: [330, 600], stopDist: [60, 600], s2start: [330, 900], s2step: [10, 300], s2min: [330, 900] };
  const cfg = {};

  // 도트에 띄울 선물 그림 — 바이트=행(위→아래), 비트7=맨 왼쪽
  const GIFT = [0x24, 0x18, 0xFF, 0x99, 0xFF, 0x99, 0x99, 0xFF];

  // ── 문제 ─────────────────────────────────────────────────────────
  // 문제 만들기는 js/sleigh-problems.js (유형을 돌려 가며 내고, 숫자는 매번 새로 뽑는다)
  // 유치원 단계는 뺐다 — 별관 수학어드벤처관은 유치원생이 들어오지 않는다(2026-12 현장 확인)
  const P = window.SleighProblems;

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
  let pos = 0, cur = null, moving = false, pendingMove = false;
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
    const p = P.stage1(level); cur = p;
    $('qTag').textContent = p.sub ? '🎄 ' + p.sub : '🎄 계산해 봐요';
    $('qText').textContent = p.q;
    $('qMsg').textContent = '';
    renderChoices($('choices'), p.a, onAnswer1, 0);
  }
  function renderChoices(box, ans, cb, min) {
    box.innerHTML = '';
    P.choicesFor(ans, min).forEach((v) => {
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
  let mq = null;
  // 자동 시험(tests/sleigh.mjs)이 정답 단추를 찾을 때만 쓴다 — 화면에는 안 나온다
  window.__sleighAnswer = () => ({ s1: cur ? cur.a : null, s2: mq ? mq.a : null });
  $('askQ').addEventListener('click', () => {
    if (speed <= cfg.s2min) return;
    const p = P.santa(level); mq = p;
    $('mqFact').textContent = p.fact || ''; $('mqFact').classList.toggle('hidden', !p.fact);   // 산타 역사 한 줄
    $('mqText').textContent = p.q; $('mqMsg').textContent = '';
    renderChoices($('mChoices'), p.a, onAnswer2, 0);
    fwd = 0; steer = 0; kit.drive(0, 0);
    $('qModal').classList.remove('hidden');
    kit.signal('notice');
  });
  function onAnswer2(btn, right) {
    if (!right) { btn.classList.add('wrong'); btn.disabled = true; $('mqMsg').textContent = '아깝다! 다시 골라 봐요'; kit.signal('fail'); return; }
    btn.classList.add('right');
    document.querySelectorAll('#mChoices button').forEach((b) => { b.disabled = true; });
    const before = speed;
    speed = Math.max(cfg.s2min, speed - cfg.s2step);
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
  const FIELDS = { sMs: 'ms15', sSteps: 'steps', sSpeed: 's1speed', sStop: 'stopDist', s2Start: 's2start', s2Step: 's2step', s2Min: 's2min' };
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
    $('setModal').classList.remove('hidden'); $('msNow').textContent = cfg.ms15;
    $('calMsg').textContent = r === 'ok' ? '자로 재서 거리를 적어 주세요' : r === 'nocon' ? '로봇이 연결되지 않았어요' : '중간에 멈췄어요 — 다시 해 주세요';
  });
  $('applyCm').addEventListener('click', () => {
    const cm = Number($('measCm').value);
    if (!(cm > 0)) { $('calMsg').textContent = '간 거리(cm)를 적어 주세요'; return; }
    const ms = Math.round(Math.min(LIM.ms15[1], Math.max(LIM.ms15[0], cfg.ms15 * 15 / cm)));
    kit.store.set('ms15', ms); loadCfg();
    $('msNow').textContent = cfg.ms15; $('sMs').value = cfg.ms15; $('measCm').value = '';
    $('calMsg').textContent = `${cm}cm → ${ms}ms 로 맞췄어요. 한 번 더 시험해 보세요`;
  });
  // ±50ms — 경기장에서 바로 늘리고 줄이기(저장은 [시험 주행]·[저장하고 닫기] 때)
  const nudgeMs = (d) => { const v = Number($('sMs').value) || cfg.ms15; $('sMs').value = Math.min(LIM.ms15[1], Math.max(LIM.ms15[0], v + d)); };
  $('msDown').addEventListener('click', () => nudgeMs(-50));
  $('msUp').addEventListener('click', () => nudgeMs(50));
  $('dotCal').addEventListener('click', () => { $('setModal').classList.add('hidden'); kit.dot.calibrate(); });
  $('resetSet').addEventListener('click', async () => {
    if (!(await kit.confirm({ title: '설정을 처음값으로?', lines: ['15cm 맞춘 값도 처음값으로 돌아가요.'], okText: '처음값으로', danger: true }))) return;
    for (const k of Object.keys(DEF)) kit.store.remove(k);
    loadCfg(); openSet();
  });
  $('resetDone').addEventListener('click', () => { kit.store.set('done', 0); $('doneN').textContent = 0; });

  show('scrHome');
})();
