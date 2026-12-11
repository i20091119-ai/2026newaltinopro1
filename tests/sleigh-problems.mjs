// 루돌프 썰매 문제 만들기 검사 — 브라우저 없이 수천 개를 만들어 답을 따로 계산해 본다
//   node tests/sleigh-problems.mjs          검사
//   node tests/sleigh-problems.mjs --show   유형마다 보기 문제를 찍어 사람이 읽어 본다
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const box = {}; box.globalThis = box;
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'webapp/js/sleigh-problems.js'), 'utf8'), box);
const P = box.SleighProblems;
const SHOW = process.argv.includes('--show');

let pass = 0, fail = 0; const bad = [];
function ok(name, cond, info) { if (cond) pass++; else { fail++; bad.push(name + (info ? '  → ' + info : '')); } }
const N = 3000;

// ── 1단계: 식에 답을 넣어 양쪽을 따로 계산 ─────────────────────────────
const calc = (e) => Function('return (' + e.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/') + ')')();
const nums = (q) => (q.match(/\d+/g) || []).map(Number);
function checkS1(p) {
  if (/=/.test(p.q)) {
    const [l, r] = p.q.replace('?', String(p.a)).split('=');
    return calc(l) === calc(r);
  }
  const s = nums(p.q);            // 수열: 다음 수
  const d = s.slice(1).map((v, i) => v - s[i]);
  if (p.kind === 'squares') return [...s, p.a].every((v, i) => Number.isInteger(Math.sqrt(v)) && (i === 0 || Math.sqrt(v) === Math.sqrt(s[i - 1] ?? 0) + 1));
  if (p.kind === 'grow') return d.every((v, i) => v === d[0] * (i + 1)) && p.a - s[s.length - 1] === d[0] * (d.length + 1);
  return d.every((v) => v === d[0]) && p.a - s[s.length - 1] === d[0];
}
for (const lv of [1, 2, 3]) {
  for (const kind of Object.keys(P.S1[lv])) {
    let allOk = true, intOk = true, sample = '', divOk = true;
    for (let i = 0; i < N; i++) {
      const p = Object.assign({ kind }, P.S1[lv][kind]());
      if (!checkS1(p)) { allOk = false; sample = p.q + ' 답 ' + p.a; }
      if (!Number.isInteger(p.a) || p.a < 0 || /undefined|NaN/.test(p.q)) { intOk = false; sample = p.q + ' 답 ' + p.a; }
      // 나눗셈은 몫이 딱 떨어져야
      for (const m of p.q.replace('?', p.a).matchAll(/(\d+) ÷ (\d+)/g)) if (+m[1] % +m[2]) { divOk = false; sample = p.q; }
    }
    ok(`1단계 ${lv} · ${kind}: 답이 식에 맞음`, allOk, sample);
    ok(`1단계 ${lv} · ${kind}: 답은 0 이상 정수`, intOk, sample);
    ok(`1단계 ${lv} · ${kind}: 나눗셈이 딱 떨어짐`, divOk, sample);
  }
}

// ── 2단계: 문장 속 수로 답을 다시 계산 ──────────────────────────────
const prod = (s) => s.reduce((a, b) => a * b, 1), sum = (s) => s.reduce((a, b) => a + b, 0);
const RE = {
  legs: prod, antlers: prod, houses: prod, rows: prod, socks: prod, sled: prod, stars: prod, team: prod, flakes: prod,
  deliver: (s) => s[0] - s[1], share: (s) => s[0] / s[1], candy: (s) => s[0] / s[1], pairs: (s) => s[0] / s[1],
  snowman: (s) => s[1] * s[2], cookies: (s) => s[0] - sum(s.slice(1)), chimney: sum, deco: sum, clock: sum,
  dday: (s) => 25 - s[1], bags: (s) => s[0] * s[1] + s[2],
  fact: null,
};
ok('산타 문제 유형마다 검산식이 있음', Object.keys(P.SANTA).every((k) => k in RE), Object.keys(P.SANTA).filter((k) => !(k in RE)).join(','));
for (const h of [false, true]) {
  for (const kind of Object.keys(P.SANTA)) {
    let allOk = true, sample = '';
    for (let i = 0; i < N; i++) {
      const p = P.SANTA[kind](h);
      const good = Number.isInteger(p.a) && p.a >= 1 && !/undefined|NaN/.test(p.q) && (RE[kind] ? RE[kind](nums(p.q)) === p.a : true);
      if (!good) { allOk = false; sample = p.q + ' 답 ' + p.a; }
    }
    ok(`산타 ${h ? '3~6학년' : '1·2학년'} · ${kind}: 답이 맞고 1 이상 정수`, allOk, sample);
  }
}
ok('밤 시각은 12시를 넘지 않음', Array.from({ length: N }, () => P.SANTA.clock(true).a).every((v) => v <= 12));

// ── 산타 역사 문제 ───────────────────────────────────────────────
const Y = Math.max(2026, new Date().getFullYear());
for (const lvl of ['easy', 'hard']) {
  for (const [kind, f] of Object.entries(P.HISTORY[lvl])) {
    let good = true, sample = '';
    for (let i = 0; i < 500; i++) {
      const p = f();
      const yr = /올해\((\d+)년\)/.exec(p.q), past = /(\d{3,4})년/.exec(p.fact);
      const ck = Number.isInteger(p.a) && p.a >= 1 && p.fact && p.q && !/undefined|NaN|\d째/.test(p.fact + p.q)
        && (!yr || (+yr[1] === Y && p.a === Y - +past[1]));       // '몇 년 뒤' 는 올해 − 그 해
      if (!ck) { good = false; sample = p.fact + ' / ' + p.q + ' → ' + p.a; }
    }
    ok(`역사 ${lvl} · ${kind}: 답이 1 이상 정수, 글이 온전함`, good, sample);
  }
}
// 사람이 계산해 둔 답과 맞춰 보기(숫자가 바뀌지 않는 것)
const H = P.HISTORY;
ok('역사: 성 니콜라스 270~343년 → 73년', H.hard.life().a === 73);
ok('역사: 12월 6일 → 25일은 19일 뒤', H.easy.nickDay().a === 19 && H.hard.nickDay().a === 19);
ok('역사: 루돌프까지 순록 9마리, 다리 36, 뿔 18', H.easy.ninth().a === 9 && H.hard.legs9().a === 36 && H.hard.antler9().a === 18);
ok('역사: 크리스마스의 12일 — 열두째 날 78개, 마지막 날 1월 5일', H.hard.day12().a === 78 && H.hard.lastDay().a === 5);
ok('역사: H0H 0H0 의 0 은 3개', H.easy.zip().a === 3 && (H.easy.zip().fact.match(/0/g) || []).length === 3);
ok('역사: 첫째~셋째 날 선물 합 1+3+6=10', (() => { for (let i = 0; i < 200; i++) { const p = H.hard.upTo(); if (p.q.includes('셋째') && p.a !== 10) return false; if (p.q.includes('다섯째') && p.a !== 35) return false; } return true; })());

// ── 다양하게 나오는지 ────────────────────────────────────────────
// 유형 수 − 후보 수(gap) 만큼은 같은 유형·같은 문장이 다시 안 나와야 한다
const deal = [
  ['1·2학년', P.S1[1]], ['3·4학년', P.S1[2]], ['5·6학년', P.S1[3]],
  ['산타 이야기 1·2학년', P.SANTA, false], ['산타 이야기 3~6학년', P.SANTA, true],
  ['산타 역사 1·2학년', P.HISTORY.easy], ['산타 역사 3~6학년', P.HISTORY.hard],
];
for (const [name, table, arg] of deal) {
  const next = P.makeDealer(table, arg), gap = next.gap, kinds = Object.keys(table);
  const list = Array.from({ length: 1200 }, next);
  let minGap = Infinity; const last = {};
  list.forEach((p, i) => { if (p.kind in last) minGap = Math.min(minGap, i - last[p.kind] - 1); last[p.kind] = i; });
  ok(`${name}: 같은 유형 사이에 다른 문제가 ${gap}개 이상`, minGap >= gap, '최소 ' + minGap);
  let dupWin = '';
  for (let i = 0; i + gap + 1 <= list.length && !dupWin; i++) { const w = list.slice(i, i + gap + 1).map((p) => p.q); if (new Set(w).size !== w.length) dupWin = w.join(' / '); }
  ok(`${name}: 이어서 ${gap + 1}문제는 문장이 모두 다름`, !dupWin, dupWin);
  ok(`${name}: 모든 유형(${kinds.length}가지)이 나옴`, new Set(list.map((p) => p.kind)).size === kinds.length);
  if (SHOW) { console.log(`\n■ ${name}  (유형 ${kinds.length}, 간격 ${gap})`); list.slice(0, kinds.length).forEach((p) => console.log(`  [${p.kind}] ${p.fact ? '「' + p.fact + '」 ' : ''}${p.sub ? '(' + p.sub + ') ' : ''}${p.q}  → ${p.a}`)); }
}
// 2단계: 역사 2 : 이야기 1
const mix = Array.from({ length: 30 }, () => P.santa(3));
ok('산타 문제는 역사 2번에 이야기 1번 꼴', mix.filter((p) => p.from === 'history').length === 20, mix.map((p) => p.from[0]).join(''));
ok('한 아이가 받는 산타 문제(연달아 3개)는 모두 다름', (() => { for (let i = 0; i + 3 <= 300; i++) { const w = Array.from({ length: 3 }, () => P.santa(1).q); if (new Set(w).size !== 3) return false; } return true; })());

// ── 보기 ─────────────────────────────────────────────────────────
let chOk = true, chBad = '';
for (let i = 0; i < N; i++) {
  const a = Math.floor(Math.random() * 120), c = P.choicesFor(a, 0);
  if (c.length !== 3 || new Set(c).size !== 3 || !c.includes(a) || c.some((v) => v < 0 || !Number.isInteger(v))) { chOk = false; chBad = a + ' → ' + c; }
}
ok('보기는 정답 포함 서로 다른 0 이상 정수 3개', chOk, chBad);

bad.forEach((b) => console.log('✗ ' + b));
console.log('──────────────'); console.log(`썰매 문제 만들기 시험: ${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
