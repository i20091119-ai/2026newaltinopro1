// 루돌프 썰매 앱 시험 — 1단계 15cm 주행 · 막힘 · 도착, 2단계 조종 · 속도 줄이기 · 창 차단, 강사 보정
//   node tests/sleigh.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'webapp');
const STUB = fs.readFileSync(path.join(ROOT, 'tests', 'stub.js'), 'utf8');
let chromium;
try { ({ chromium } = await import('playwright')); }
catch (e) { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(WEB, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(WEB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = 'http://localhost:' + server.address().port;
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n + (x ? '  → ' + x : '')); } };
const br = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const ctx = await br.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
await ctx.addInitScript(STUB);
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
const W = (ms) => p.waitForTimeout(ms);
const feedOn = () => p.evaluate(() => { window.__front = 900; setInterval(() => window.__feed({ ir2: window.__front }), 80); });

await p.goto(BASE + '/sleigh.html'); await W(400);
// 보정값: 15cm = 700ms, 칸 3개
await p.evaluate(() => { localStorage.setItem('altino.sleigh.ms15', '700'); localStorage.setItem('altino.sleigh.steps', '3'); });
await p.reload(); await W(500);
await feedOn();          // 센서를 계속 넣는다(정면 900 = 텅 빔)

ok('처음 화면이 1280×800 안에 들어감', await p.evaluate(() => document.documentElement.scrollWidth <= 1280 && document.documentElement.scrollHeight <= 800));

const qOf = (box) => p.textContent(box === '#choices' ? '#qText' : '#mqText');
async function clickRight(box, a) {
  for (const b of await p.$$(box + ' button')) if ((await b.textContent()).trim() === String(a)) { await b.click(); return a; }
  return null;
}
// 화면에 뜬 식에 답을 넣어 양쪽을 따로 계산해 본다(수열 문제는 앱이 알려 준 답을 쓴다)
const calc = (e) => Function('return (' + e.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/') + ')')();
const ans = () => p.evaluate(() => window.__sleighAnswer());
async function solve1(q) {
  const a = (await ans()).s1;
  if (/=/.test(q)) { const [l, r] = q.replace('?', String(a)).split('='); if (calc(l) !== calc(r)) throw new Error('앱의 답이 식과 다름: ' + q + ' / ' + a); }
  return a;
}
const right1 = async () => clickRight('#choices', await solve1(await qOf('#choices')));

await p.click('.lv[data-lv="2"]'); await W(300);
ok('난이도를 고르면 1단계', await p.isVisible('#scrS1'));
ok('1단계 화면이 넘치지 않음', await p.evaluate(() => document.documentElement.scrollHeight <= 800));

// 오답 → 안 움직임
await p.evaluate(() => { window.__tx.length = 0; });
const q1 = await qOf('#choices'); const a1 = await solve1(q1);
for (const b of await p.$$('#choices button')) { if ((await b.textContent()).trim() !== String(a1)) { await b.click(); break; } }
await W(500);
ok('오답이면 썰매가 안 움직임', await p.evaluate(() => window.__tx.every(v => v === 0)));
ok('오답 보기는 꺼짐', await p.evaluate(() => !!document.querySelector('#choices button.wrong:disabled')));

// 정답 → 400 으로 약 700ms 후 정지
await p.evaluate(() => { window.__t = []; const o = window.AltinoNative.sendFrame; window.AltinoNative.sendFrame = (b) => { const r = o(b); window.__t.push([Date.now(), window.__tx[window.__tx.length - 1]]); return r; }; });
const got = await clickRight('#choices', a1);
ok(`정답 버튼을 찾음 (${q1} → ${a1})`, got === a1, got);
await W(1400);
const tl = await p.evaluate(() => window.__t);
const on = tl.filter(x => x[1] !== 0);
const firstOn = on[0], firstOff = tl.find(x => firstOn && x[0] >= firstOn[0] && x[1] === 0);
const dur = firstOn && firstOff ? firstOff[0] - firstOn[0] : -1;
ok('정답이면 속도 400 으로 전진', on.length > 0 && on.every(x => x[1] === 400), JSON.stringify(on.map(x => x[1])));
ok(`전진 시간이 보정값(700ms)과 맞음 ±60ms — 실제 ${dur}ms`, Math.abs(dur - 700) <= 60);
ok('전진 뒤 정지 프레임', tl.length > 0 && tl[tl.length - 1][1] === 0);
ok('남은 칸 3 → 2', (await p.textContent('#leftN')).trim() === '2');

// 정면이 막혀 있으면 → 안 가고 [다시 가기]
await W(600);
await p.evaluate(() => { window.__front = 150; }); await W(300);
await p.evaluate(() => { window.__tx.length = 0; });
await right1(); await W(500);
ok('앞이 막히면 출발 안 함', await p.evaluate(() => window.__tx.every(v => v === 0)));
ok('[다시 가기]가 나타남', await p.isVisible('#retryMove'));
ok('칸은 그대로 2', (await p.textContent('#leftN')).trim() === '2');
await p.evaluate(() => { window.__front = 900; }); await W(300);
await p.click('#retryMove'); await W(1300);
ok('치우고 다시 가기 → 한 칸 감', (await p.textContent('#leftN')).trim() === '1');

// 달리는 중 막히면 멈춤
await W(600);
await right1(); await W(250);
await p.evaluate(() => { window.__front = 100; }); await W(250);
const mid = await p.evaluate(() => window.__tx.slice(-2));
ok('달리다 앞이 막히면 바로 멈춤', mid.every(v => v === 0), JSON.stringify(mid));
await p.evaluate(() => { window.__front = 900; }); await W(200);
await p.click('#retryMove'); await W(1300);
ok('마지막 칸 → 선물 싣기 화면', await p.isVisible('#scrLoad'));

// 2단계
await p.click('#goS2'); await W(400);
ok('2단계 화면', await p.isVisible('#scrS2'));
ok('2단계 화면이 넘치지 않음', await p.evaluate(() => document.documentElement.scrollHeight <= 800));
ok('시작 속도 650', (await p.textContent('#spdNum')).trim() === '650');
const bb = await (await p.$('#d-up')).boundingBox();
const press = async (ms) => { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await W(ms); };
await p.evaluate(() => { window.__tx.length = 0; });
await press(400);
ok('▲ 누르는 동안 650 으로 전진', await p.evaluate(() => window.__tx.slice(-2).every(v => v === 650)));
await p.mouse.up(); await W(300);
ok('떼면 정지', await p.evaluate(() => window.__tx.slice(-2).every(v => v === 0)));
// ◀ 만 눌러도 왼쪽으로 돌며 전진(어린아이용)
const lb = await (await p.$('#d-left')).boundingBox();
await p.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2); await p.mouse.down(); await W(400);
const lf = await p.evaluate(() => { const f = window.__txFrames[window.__txFrames.length - 1]; return { m: window.__tx[window.__tx.length - 1], st: (f[5] << 24) >> 24 }; });
ok('◀ 만 눌러도 왼쪽으로 돌며 전진', lf.m === 650 && lf.st === -127, JSON.stringify(lf));
await p.mouse.up(); await W(300);
ok('◀ 떼면 정지', await p.evaluate(() => window.__tx.slice(-2).every(v => v === 0)));

const santaAns = async () => (await ans()).s2;
await p.click('#askQ'); await W(300);
ok('산타 문제 창이 뜸', await p.isVisible('#qModal'));
const mt = await qOf('#mChoices');
ok('산타 문제의 답이 보기에 있음', (await p.textContent('#mChoices')).includes(String(await santaAns())), mt);
await p.evaluate(() => { window.__tx.length = 0; });
await press(300);
ok('창이 떠 있으면 ▲ 를 눌러도 안 감(S2)', await p.evaluate(() => window.__tx.every(v => v === 0)));
await p.mouse.up();
await clickRight('#mChoices', await santaAns()); await W(1500);
ok('맞히면 속도 650 → 550', (await p.textContent('#spdNum')).trim() === '550');
ok('창이 닫힘', !(await p.isVisible('#qModal')));
await p.evaluate(() => { window.__tx.length = 0; });
await press(400);
ok('느려진 속도 550 으로 전진', await p.evaluate(() => window.__tx.slice(-2).every(v => v === 550)));
await p.mouse.up(); await W(200);

for (let i = 0; i < 5; i++) {
  if (await p.isDisabled('#askQ')) break;
  await p.click('#askQ'); await W(250);
  await clickRight('#mChoices', await santaAns()); await W(1400);
}
ok('최저 속도 350 에서 멈춤', (await p.textContent('#spdNum')).trim() === '350');
ok('최저 속도면 문제 버튼이 꺼짐', await p.isDisabled('#askQ'));

await p.click('#arrived2'); await W(400);
ok('도착 → 도장 화면', await p.isVisible('#scrDone'));
ok('배달 성공 횟수 저장', await p.evaluate(() => localStorage.getItem('altino.sleigh.done') === '1'));
ok('도장 화면에 [임무 완수!] 버튼', (await p.textContent('#next')).includes('임무 완수'));
await p.click('#next'); await W(300);
ok('[임무 완수!] → 확인 없이 바로 처음 화면', await p.isVisible('#scrHome') && !(await p.isVisible('#altinoConfirm')));
ok('처음 화면으로 오면 로봇 정지', await p.evaluate(() => window.__tx.slice(-2).every(v => v === 0)));
await p.click('.lv[data-lv="1"]'); await W(300);
ok('다음 친구는 처음부터(남은 칸 = 전체)', (await p.textContent('#leftN')).trim() === '3');
await p.click('#home1'); await W(300);

// 강사 설정: 길게 눌러야 열림, 15cm 맞추기 계산
const g = await (await p.$('#gear')).boundingBox();
await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await W(500); await p.mouse.up(); await W(200);
ok('⚙ 짧게 누르면 안 열림', !(await p.isVisible('#setModal')));
await p.mouse.down(); await W(1700); await p.mouse.up(); await W(200);
ok('⚙ 1.5초 누르면 설정 열림', await p.isVisible('#setModal'));
ok('설정 창이 화면 안에 들어감', await p.evaluate(() => { const r = document.querySelector('#setModal .sheet').getBoundingClientRect(); return r.top >= 0 && r.bottom <= 800; }));
await p.fill('#measCm', '10'); await p.click('#applyCm'); await W(200);
ok('10cm 갔으면 700ms → 1050ms', await p.evaluate(() => localStorage.getItem('altino.sleigh.ms15') === '1050'), await p.textContent('#msNow'));
await p.evaluate(() => { window.__tx.length = 0; });
await p.click('#testMove'); await W(1700);
const tm = await p.evaluate(() => window.__tx.filter(v => v !== 0).length);
ok('시험 주행이 실제로 움직임(창을 내리고)', tm >= 9 && tm <= 12, tm + ' 프레임');
ok('시험 주행 뒤 설정 창이 다시 뜸', await p.isVisible('#setModal'));
ok('맞추기 뒤 시간 칸에도 1050', (await p.inputValue('#sMs')) === '1050');
// 시간을 직접 넣고 ±50 → [시험 주행] 이 그 시간만큼 간다
await p.fill('#sMs', '400'); await p.click('#msUp'); await p.click('#msUp'); await p.click('#msDown');
ok('±50 단추로 400 → 450', (await p.inputValue('#sMs')) === '450');
await p.evaluate(() => { window.__tx.length = 0; window.__txFrames.length = 0; });
await p.click('#testMove'); await W(1200);
ok('직접 넣은 450ms 가 저장됨', await p.evaluate(() => localStorage.getItem('altino.sleigh.ms15') === '450'));
const tm2 = await p.evaluate(() => window.__tx.filter(v => v !== 0).length);
ok('450ms 시험 주행은 1050ms 보다 짧게 감(4~6 프레임)', tm2 >= 4 && tm2 <= 6, tm2 + ' 프레임');
await p.fill('#sMs', '1050');
await p.fill('#s2Start', '9999'); await p.click('#setClose'); await W(200);
ok('설정값은 범위로 잘림(9999 → 900)', await p.evaluate(() => localStorage.getItem('altino.sleigh.s2start') === '900'));

// 유치원 단추는 뺐다(현장 요청) — 1·2학년으로 진행 중 처음으로 확인
ok('처음 화면에 유치원 단추가 없음', (await p.$$('.lv[data-lv="0"]')).length === 0 && !(await p.textContent('#scrHome')).includes('유치원'));
ok('난이도 단추는 3개(1·2 / 3·4 / 5·6학년)', (await p.$$('.lv')).length === 3);
await p.click('.lv[data-lv="1"]'); await W(300);
await right1(); await W(1800);
await p.click('#home1'); await W(300);
ok('진행 중 처음으로는 확인을 거침', await p.isVisible('#altinoConfirm'));

// 저장값이 없으면 한 번 가는 시간은 750ms(⅔ 밖에 못 가던 500ms 의 1.5배)
await p.evaluate(() => localStorage.removeItem('altino.sleigh.ms15')); await p.reload(); await W(500);
await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await W(1700); await p.mouse.up(); await W(200);
ok('기본 한 번 가는 시간 = 750ms', (await p.inputValue('#sMs')) === '750' && (await p.textContent('#msNow')).trim() === '750');

ok('페이지 오류 없음', errs.length === 0, errs.join(' | '));
console.log('──────────────'); console.log(`sleigh 앱 시험: ${pass} 통과 / ${fail} 실패`);
await br.close(); server.close();
process.exit(fail ? 1 : 0);
