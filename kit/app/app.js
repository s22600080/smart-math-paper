{
'use strict';
const P = globalThis.Paper, D = globalThis.Devices, $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(x => x !== null && x !== undefined)); return e; };
const btn = (text, onclick, main) => el('button', { type: 'button', textContent: text, onclick, className: main ? 'main' : '' });
const wait = ms => new Promise(r => setTimeout(r, ms));
const HOLD = 3000, STALE = 500, SMOOTH = 60;
const fmt = (x, d = 1) => (Object.is(+x.toFixed(d), -0) ? 0 : x).toFixed(d);
const radiusText = k => { const r = P.radiusOf(k); return r === Infinity || k < 0 ? '평평해요' : r > 100 ? '1 m 넘음' : fmt(r) + ' cm'; };
const today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

/* 저장. 연습 자료와 실제 자료는 절대 섞지 않는다. */
const load = (key, or) => { try { return JSON.parse(localStorage.getItem('smp.' + key)) ?? or; } catch { return or; } };
const save = (key, v) => { try { localStorage.setItem('smp.' + key, JSON.stringify(v)); return true; } catch { return false; } };
const mode = () => dev?.kind === 'sim' ? 'sim' : 'real';

let dev = null, link = 'off', last = null, lastAt = 0, smooth = null, now = null, page = 'pick', session = null, busy = false, rtts = [], cal = null;
let sizes = { ...{ 5: 5, 10: 10, 15: 15, 20: 20, t: 0 }, ...load('sizes', {}) };
let collect = null, simK = 0;
const view = new PaperView($('cv'));
const refK = r => P.kappaOf(r ? +sizes[r] : 0, +sizes.t);

/* ---------- 연결 ---------- */
const events = {
  sample(s) {
    const t = performance.now(), a = smooth && t - lastAt < STALE && !smooth.some(P.broken) ? 1 - Math.exp(-(t - lastAt) / SMOOTH) : 1;
    smooth = s.mv.map((v, i) => a === 1 || P.broken(v) ? v : smooth[i] + a * (v - smooth[i]));
    last = s; lastAt = t; collect?.push(s.mv);
    now = cal ? P.estimate(cal, smooth) : null;
    if (session && now?.state === 'ok' && t - session.tick >= 100 && session.series.length < 9000) { session.tick = t; session.series.push([Math.round(t - session.t0), +now.kappa.toFixed(2)]); session.dirty = true; }
    paint();
  },
  rtt(ms) { rtts.push(ms); if (rtts.length > 600) rtts.shift(); if (page === 'exam') showRtt(); },
  state(s) { link = s; if (s !== 'on') { smooth = now = null; collect = null; } if (s === 'off') dev = null; status(); paint(); },
};
async function connect(Kind) {
  if (busy) return; busy = true; notice('');
  const d = new Kind(events);
  try {
    dev = d; link = 'wait'; status(); await d.open();
    rtts = []; cal = load('cal.' + mode(), null);
    if (d.kind === 'sim') { d.bend(simK); if (!cal) { cal = P.calibrate([0, ...P.RADII].flatMap(r => Array.from({ length: 5 }, () => ({ kappa: refK(r), mv: d.quick(refK(r)) })))); d.bend(simK); save('cal.sim', cal); } }
    status();
    if (!cal) { go('cal'); notice('연결됐어요. 처음 쓰는 종이라서 보정을 먼저 해 주세요.'); }
  } catch (e) {
    dev = null; link = 'off'; status();
    if (e.name !== 'NotFoundError') notice(`연결하지 못했어요. 보드의 전원을 확인하고 다시 눌러 주세요. (${e.message || e.name})`);
  } finally { busy = false; }
}
function status() {
  const text = { on: dev ? dev.name + ' 연결됨' : '', wait: '연결하는 중', retry: '연결이 끊겨 다시 잇는 중', off: '연결 안 됨' }[link];
  $('link').textContent = text;
  $('connectText').textContent = link === 'on' ? `${dev.name}에 연결됐어요.` : link === 'retry' ? '연결이 끊겨 다시 잇고 있어요. 보드의 전원을 확인해 주세요.' : D.BlePaper.ok ? '보드에 전원을 켜고 눌러 주세요.' : '이 브라우저는 블루투스 연결을 지원하지 않아요. PC나 안드로이드의 Chrome, Edge에서 열어 주세요. 연습은 여기서도 할 수 있어요.';
  $('ble').hidden = $('usb').hidden = $('sim').hidden = link !== 'off'; $('cut').hidden = link === 'off';
  $('ble').disabled = !D.BlePaper.ok; if (!D.UsbPaper.ok) $('usb').hidden = true;
  $('bendbox').hidden = dev?.kind !== 'sim'; if (page === 'space') paint();
  if (link === 'retry') notice('연결이 끊겼어요. 다시 잇는 중이에요.'); else if (link === 'on' && $('notice').textContent.startsWith('연결이 끊')) notice('');
  else if (link === 'off' && session) notice('연결이 끊어졌어요. 활동 화면에서 다시 연결해 주세요. 지금까지의 기록은 남아 있어요.');
  if (page === 'cal') drawCal(); if (page === 'exam') drawExam();
}
function notice(t) { $('notice').textContent = t; $('notice').hidden = !t; }

/* 3초 동안 가만히 잡고 있는 값을 잰다. 움직였으면 받아들이지 않는다. */
async function capture(onLeft, needCal = true) {
  if (link !== 'on') throw new Error('연결이 끊겨 있어요.');
  collect = []; const mine = collect, t0 = performance.now();
  while (performance.now() - t0 < HOLD) { onLeft?.(Math.ceil((HOLD - (performance.now() - t0)) / 1000)); await wait(100); if (collect !== mine) throw new Error('재는 동안 연결이 끊겼어요. 다시 재 주세요.'); }
  collect = null;
  if (mine.length < 50) throw new Error('받은 값이 너무 적어요. 보드를 가까이 두고 다시 재 주세요.');
  const mv = [0, 1, 2].map(i => P.mean(mine.map(x => x[i]))), bad = mv.map((v, i) => P.broken(v) ? 'S' + (i + 1) : '').filter(Boolean);
  if (bad.length) throw new Error(`${bad.join(', ')} 센서가 끊겨 있어요. 배선을 확인해 주세요.`);
  const moved = [0, 1, 2].some(i => { const a = mine.map(x => P.ratio(x[i])), n = a.length / 3 | 0; return Math.abs(P.mean(a.slice(0, n)) - P.mean(a.slice(-n))) / P.mean(a) > 0.02; });
  if (moved) throw new Error('재는 동안 종이가 움직였어요. 3초만 가만히 잡아 주세요.');
  const est = cal ? P.estimate(cal, mv) : null;
  if (needCal && est?.state !== 'ok') throw new Error(STATE[est?.state] ?? '보정을 먼저 해 주세요.');
  return { mv, kappa: est?.kappa };
}
const STATE = { sensor: '센서가 끊겨 있어요. 배선을 확인해 주세요.', reverse: '반대로 구부렸어요. 센서가 바깥쪽에 오게 구부려 주세요.', uneven: '한쪽만 굽었어요. 한 방향으로 고르게 구부려 주세요.', range: '너무 많이 구부렸어요. 보정한 범위를 벗어났어요.' };

/* ---------- 그리기 ---------- */
let queued = false;
function paint() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } }
function bars(box) {
  if (box.children.length !== 3) box.replaceChildren(...[1, 2, 3].map(i => el('div', { className: 'one' }, 'S' + i, el('i', {}, el('u')), el('b'))));
  [...box.children].forEach((row, i) => { const v = smooth?.[i], bad = v !== undefined && P.broken(v); row.querySelector('u').style.width = (v === undefined || bad ? 0 : v / 33) + '%'; row.querySelector('b').textContent = v === undefined ? '-' : bad ? '끊김' : Math.round(v) + ' mV'; });
}
function render() {
  if (page === 'cal') { bars($('calSensors')); $('calState').textContent = link !== 'on' ? '종이가 연결되지 않았어요.' : smooth?.some(P.broken) ? STATE.sensor : cal ? '보정이 되어 있어요.' : '아직 보정하지 않았어요.'; return; }
  if (page === 'space') { Space.paper(now?.state === 'ok' ? now.kappa : null, link === 'on' && !!cal); return; }
  if (page !== 'live') return;
  bars($('sensors'));
  const ok = now?.state === 'ok', hide = session?.hide, k = ok ? now.kappa : 0;
  const why = now?.state === 'uneven' && Math.abs(now.each[0] - now.each[2]) > Math.abs(now.each[0] - now.each[1]) ? '종이가 비틀렸어요. 위아래를 같은 만큼 구부려 주세요.' : STATE[now?.state];
  $('state').textContent = link !== 'on' ? '연결이 끊겨서 값을 멈췄어요.' : !cal ? '보정을 먼저 해 주세요.' : ok ? '' : why ?? '값을 기다리는 중이에요.';
  $('k').textContent = !ok ? '-' : hide ? '?' : fmt(k) + ' /m'; $('kcm').textContent = !ok || hide ? '' : `= ${fmt(k / 100, 3)} /cm`;
  $('r').textContent = !ok ? '-' : hide ? '?' : radiusText(k); $('gauss').textContent = ok ? '0' : '-';
  if (ok) view.set(k, true); else if (view.live) view.set(view.k, false);
  if (session?.dirty) { session.dirty = false; chart($('chart'), session.series, session.marks); }
}
/* 값이 끊기면 마지막 값을 지금 값처럼 보여 주지 않는다 */
setInterval(() => { if (link === 'on' && smooth && performance.now() - lastAt > STALE) { smooth = now = null; paint(); } }, 200);

const NS = 'http://www.w3.org/2000/svg', s = (t, a, text) => { const e = document.createElementNS(NS, t); for (const x in a) e.setAttribute(x, a[x]); if (text !== undefined) e.textContent = text; return e; };
function chart(svg, series, marks = []) {
  const w = svg.clientWidth || 600, h = svg.clientHeight || 200, l = 44, r = 12, t = 14, b = 26, end = Math.max(5000, series.at(-1)?.[0] ?? 0), top = Math.max(12, ...series.map(p => p[1]), ...marks.map(m => m.ref)) * 1.1;
  const X = v => l + v / end * (w - l - r), Y = v => h - b - Math.max(0, v) / top * (h - t - b), step = top > 24 ? 10 : 5, sec = Math.max(1, Math.ceil(end / 5000));
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  for (let v = 0; v <= top; v += step) svg.append(s('line', { x1: l, x2: w - r, y1: Y(v), y2: Y(v), stroke: 'var(--line)' }), s('text', { x: l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v + (v + step > top ? ' /m' : '')));
  for (let v = 0; v <= end / 1000; v += sec) svg.append(s('text', { x: X(v * 1000), y: h - 6, 'text-anchor': 'middle' }, v + '초'));
  for (const m of marks) svg.append(s('line', { x1: X(m.t), x2: X(m.t), y1: t, y2: h - b, stroke: 'var(--blue)', 'stroke-dasharray': '4 4' }), s('circle', { cx: X(m.t), cy: Y(m.kappa), r: 5, fill: 'var(--blue)' }));
  // 끊긴 구간은 잇지 않는다
  let d = '', prev = null; const skip = Math.max(1, Math.floor(series.length / 1500));
  series.forEach((p, i) => { if (i % skip) return; d += `${prev !== null && p[0] - prev < 1000 + skip * 100 ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`; prev = p[0]; });
  if (d) svg.append(s('path', { d, fill: 'none', stroke: 'var(--hot)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
}

/* ---------- 활동 ---------- */
const ACTS = [
  { id: 'cylinder', name: '원통의 곡률 맞히기', text: '원통에 대 보기 전에 곡률을 예상하고, 재 본 값과 비교해요.' },
  { id: 'double', name: '반지름이 절반이면?', text: '20 cm와 10 cm 원통을 차례로 재고, 곡률이 몇 배가 되는지 알아봐요.' },
  { id: 'follow', name: '화면 모양 따라 하기', text: '화면에 나온 점선과 똑같아지게 종이를 구부려요. 숫자는 가려 둬요.' },
  { id: 'free', name: '자유롭게 구부리기', text: '마음대로 구부리면서 숫자와 모양이 어떻게 바뀌는지 봐요.' },
];
$('acts').append(...ACTS.map(a => el('button', { type: 'button', onclick: () => begin(a) }, el('b', { textContent: a.name }), a.text)));
function begin(act) {
  if (link !== 'on') { notice('먼저 종이를 연결해 주세요. 종이가 없으면 "종이 없이 연습하기"를 눌러도 돼요.'); $('connect').scrollIntoView({ block: 'center' }); return; }
  if (!cal) { go('cal'); notice('보정을 먼저 해 주세요.'); return; }
  const t = performance.now();
  session = { act, mode: mode(), start: new Date().toISOString(), t0: t, tick: 0, series: [], marks: [], hide: false, dirty: true };
  go('live'); $('taskTitle').textContent = act.name; $('taskText').textContent = act.text; $('taskOut').replaceChildren(); $('taskForm').replaceChildren();
  ({ cylinder, double, follow, free })[act.id]();
}
const field = (label, props) => { const input = el('input', { type: 'number', inputMode: 'decimal', step: 'any', ...props }); return [el('label', {}, label, input), input]; };
async function measure(ref, label) {
  const b = [...$('taskBtns').children]; b.forEach(x => { x.disabled = true; }); const out = $('taskOut');
  try {
    const m = await capture(n => { out.textContent = `가만히 잡고 있어요… ${n}`; });
    const mark = { t: Math.round(performance.now() - session.t0), kappa: m.kappa, ref, label }; session.marks.push(mark); session.dirty = true; out.replaceChildren(); return mark;
  } catch (e) { out.replaceChildren(el('p', { className: 'bad', textContent: e.message })); return null; } finally { b.forEach(x => { x.disabled = false; }); }
}
const finishBtn = () => btn('끝내고 저장하기', finish);
const errText = (k, ref) => `${fmt(P.errorPct(k, ref))}%`;
function table(head, rows) { return el('table', {}, el('thead', {}, el('tr', {}, ...head.map(h => el('th', { textContent: h })))), el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map(c => el('td', { textContent: c })))))); }

function cylinder() {
  const pick = el('select', { id: 'which' }, ...P.RADII.map(r => el('option', { value: r, textContent: `반지름 ${r} cm 원통`, selected: r === 10 })));
  const [kl, ki] = field('예상 곡률 (/m)', { id: 'guess', min: 0, max: 100 });
  $('taskForm').append(el('label', {}, '어느 원통에 댈까요?', pick), kl);
  $('taskText').textContent = '예상을 적은 다음, 종이를 원통에 꼭 붙이고 눌러 주세요. 곡률은 1 ÷ 반지름(m)이에요.';
  $('taskBtns').replaceChildren(btn('3초 동안 재기', async () => {
    const r = +pick.value, ref = refK(r), guess = ki.value === '' ? null : +ki.value, m = await measure(ref, `${r} cm`);
    if (!m) return; m.guess = guess;
    // 예상을 안 적었으면 비교 없이 잰 값만 보여 준다
    $('taskOut').replaceChildren(el('p', { className: 'big', textContent: `잰 곡률은 ${fmt(m.kappa)} /m, 반지름으로는 ${radiusText(m.kappa)}예요.` }),
      table(['', '곡률', '잰 값과의 차이'], [...(guess !== null ? [['내 예상', fmt(guess) + ' /m', guess ? errText(m.kappa, guess) : '-']] : []), ['계산한 값', fmt(ref) + ' /m', errText(m.kappa, ref)], ['잰 값', fmt(m.kappa) + ' /m', '']]),
      el('p', { className: 'sub', textContent: guess === null ? '다음에는 예상 곡률도 적어 보세요. 비교해 드릴게요.' : P.errorPct(guess, ref) < 5 ? '계산이 맞았어요.' : `다시 계산해 보세요. 반지름 ${r} cm는 ${r / 100} m예요.` }));
  }, true), finishBtn());
}
function double() {
  const [gl, gi] = field('곡률이 몇 배가 될까요?', { id: 'guess', min: 0, max: 100 }); $('taskForm').append(gl); let first = null;
  const step = () => {
    const r = first ? 10 : 20;
    $('taskText').textContent = first ? '이제 반지름 10 cm 원통에 대고 눌러 주세요.' : '예상을 적은 다음, 반지름 20 cm 원통에 대고 눌러 주세요.';
    $('taskBtns').replaceChildren(btn(`${r} cm 원통 재기`, async () => {
      const m = await measure(refK(r), `${r} cm`); if (!m) return;
      if (!first) { first = m; $('taskOut').replaceChildren(el('p', { textContent: `20 cm 원통의 곡률은 ${fmt(m.kappa)} /m예요.` })); step(); return; }
      const times = m.kappa / first.kappa, want = m.ref / first.ref, g = gi.value === '' ? null : +gi.value; session.times = { got: times, want, guess: g };
      $('taskOut').replaceChildren(el('p', { className: 'big', textContent: `잰 곡률이 ${fmt(times, 2)}배가 됐어요. 계산하면 ${fmt(want, 2)}배예요.` }), table(['원통', '계산한 값', '잰 값', '오차'], [first, m].map(x => [x.label, fmt(x.ref) + ' /m', fmt(x.kappa) + ' /m', errText(x.kappa, x.ref)])),
        el('p', { className: 'sub', textContent: g === null ? '반지름이 작을수록 곡률이 커져요.' : `내 예상은 ${g}배였어요.` }));
      first = null; step();
    }, true), finishBtn());
  };
  step();
}
function follow() {
  const next = () => {
    const goal = 5 + Math.floor(Math.random() * 25) / 2; session.hide = true; view.aim(goal); render();
    $('taskText').textContent = '노란 점선에 맞게 구부린 다음, 그대로 잡고 눌러 주세요.'; $('taskOut').replaceChildren();
    $('taskBtns').replaceChildren(btn('이 모양이에요', async () => {
      const m = await measure(goal, `목표 반지름 ${fmt(100 / goal)} cm`); if (!m) return; const e = P.errorPct(m.kappa, goal); session.hide = false; paint();
      $('taskOut').replaceChildren(el('p', { className: 'big', textContent: e <= 10 ? '거의 똑같아요!' : m.kappa > goal ? '조금 더 많이 구부렸어요.' : '조금 덜 구부렸어요.' }), el('p', { textContent: `목표는 ${fmt(goal)} /m, 만든 것은 ${fmt(m.kappa)} /m예요. ${fmt(e)}% 차이가 나요.` }));
      $('taskBtns').replaceChildren(btn('다른 모양 하기', next, true), finishBtn());
    }, true), finishBtn());
  };
  next();
}
function free() { $('taskBtns').replaceChildren(finishBtn()); }

function finish() {
  const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), start: session.start, act: session.act.name, mode: session.mode, series: session.series, marks: session.marks, times: session.times ?? null };
  session = null; store(rec);
}
function store(rec) {
  const ok = save('log', [rec, ...load('log', []).filter(x => x.id !== rec.id)].slice(0, 60)); go('done');
  const svg = s('svg', { role: 'img', 'aria-label': '곡률 변화 그래프' });
  $('done').replaceChildren(el('h1', { textContent: ok ? '기록을 저장했어요' : '저장하지 못했어요' }), el('p', { className: ok ? '' : 'bad', textContent: ok ? '기록 화면에서 다시 볼 수 있어요.' : '브라우저의 저장 공간이 꽉 찼거나 막혀 있어요. 기록 화면에서 오래된 것을 지운 뒤 다시 눌러 주세요.' }), ...detail(rec, svg),
    el('div', { className: 'btns' }, ok ? null : btn('다시 저장하기', () => store(rec), true), btn('CSV로 받기', () => sessionCsv(rec)), btn('다른 활동 하기', () => go('pick'), ok)));
  chart(svg, rec.series, rec.marks);
}
function detail(rec, svg) {
  return [rec.mode === 'sim' ? el('p', { className: 'sub', textContent: '연습용 가상 종이로 만든 기록이에요. 실제 측정이 아니에요.' }) : null, svg,
    rec.series.length ? el('p', { textContent: summary(rec) }) : null,
    rec.marks.length ? table(['원통', '내 예상', '계산한 값', '잰 값', '오차'], rec.marks.map(m => [m.label, m.guess === null || m.guess === undefined ? '-' : fmt(m.guess), fmt(m.ref), fmt(m.kappa), errText(m.kappa, m.ref)])) : null].filter(Boolean);
}
/* 과정 요약: 걸린 시간, 가장 많이 굽힌 곳, 시도할수록 가까워졌는지 */
function summary(rec) {
  const k = rec.series.map(p => p[1]), e = rec.marks.filter(m => m.ref).map(m => P.errorPct(m.kappa, m.ref));
  return `${Math.round(rec.series.at(-1)[0] / 1000)}초 동안 구부렸고, 곡률은 가장 클 때 ${fmt(Math.max(...k))} /m였어요.` + (e.length > 1 ? ` 오차는 처음 ${fmt(e[0])}%에서 마지막 ${fmt(e.at(-1))}%가 됐어요.` : '');
}
function download(name, text) { const url = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv' })), a = el('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); }
const sessionCsv = rec => download(`${rec.mode === 'sim' ? '연습_' : ''}곡률기록_${rec.start.slice(0, 10)}_${rec.id}.csv`, 'time_ms,kappa_per_m\n' + rec.series.map(p => p.join(',')).join('\n') + '\n');
function drawLogs() {
  const all = load('log', []); if (!all.length) { $('logs').replaceChildren(el('p', { textContent: '아직 기록이 없어요. 활동을 끝내면 여기에 쌓여요.' })); return; }
  $('logs').replaceChildren(...all.map(rec => {
    const body = el('div', { hidden: true, className: 'graph' }), svg = s('svg', { role: 'img', 'aria-label': '곡률 변화 그래프' }); body.append(...detail(rec, svg));
    const open = btn('열어 보기', () => { body.hidden = !body.hidden; open.textContent = body.hidden ? '열어 보기' : '접기'; if (!body.hidden) chart(svg, rec.series, rec.marks); });
    const del = btn('지우기', () => { if (del.dataset.sure) { save('log', load('log', []).filter(x => x.id !== rec.id)); drawLogs(); } else { del.dataset.sure = 1; del.textContent = '정말 지울까요?'; } });
    return el('div', { className: 'item' }, el('h2', { textContent: rec.act + (rec.mode === 'sim' ? ' (연습)' : '') }), el('p', { className: 'sub', textContent: `${new Date(rec.start).toLocaleString('ko-KR')} · 측정 ${rec.marks.length}번` }), el('div', { className: 'btns' }, open, btn('CSV로 받기', () => sessionCsv(rec)), del), body);
  }));
}

/* ---------- 보정과 정확도 시험: 둘 다 "틀을 대고 3초 재기"를 되풀이한다 ---------- */
const name = r => r ? `반지름 ${sizes[r]} cm 원통에 대고` : '평평하게 놓고';
const row = (r, m, set, order) => ({ date: today(), set, order, nominal: r, radius: r ? +sizes[r] : null, ref: refK(r), mv: m.mv, est: set === 'calibration' ? null : m.kappa, sim: mode() === 'sim' });
let run = null; // {set, order, rows, at, msg}
function runner(box, set, done) {
  const r = run.order[run.at], next = btn('3초 동안 재기', async () => {
    next.disabled = stop.disabled = true;
    const mine = run;
    try { const m = await capture(n => { msg.textContent = `가만히 잡고 있어요… ${n}`; }, set !== 'calibration'); if (run !== mine) return; run.rows.push(row(r, m, set, run.at + 1)); run.at++; run.msg = ''; }
    catch (e) { if (run !== mine) return; run.msg = e.message; }
    if (run.at >= run.order.length) done(); else runner(box, set, done);
  }, true), stop = btn('그만두기', () => { run = null; drawCal(); drawExam(); }), msg = el('p', { className: run.msg ? 'bad' : '', textContent: run.msg || '종이를 꼭 붙이고 3초만 가만히 있어 주세요.' });
  msg.setAttribute('role', 'status');
  const auto = mode() === 'sim' ? btn('가상 종이로 한꺼번에 재기', () => { for (; run.at < run.order.length; run.at++) { const q = run.order[run.at], mv = dev.quick(refK(q)), e = cal && P.estimate(cal, mv); run.rows.push(row(q, { mv, kappa: e?.kappa }, set, run.at + 1)); } dev.bend(simK); done(); }) : null;
  if (mode() === 'sim') dev.quick(refK(r)); // 가상 종이는 알아서 그 틀에 붙는다
  box.replaceChildren(el('p', { className: 'big', textContent: `${name(r)} 눌러 주세요` }), el('progress', { max: run.order.length, value: run.at }), el('p', { className: 'sub', textContent: `${run.order.length}번 중 ${run.at + 1}번째` }), msg, el('div', { className: 'btns' }, next, auto, stop));
}
function drawCal() {
  const box = $('calRun'); if (run?.set === 'calibration' && link === 'on') return runner(box, 'calibration', endCal); if (run?.set === 'calibration') run = null;
  const old = load('calinfo.' + mode(), null);
  box.replaceChildren(el('h2', { textContent: '원통으로 보정하기' }), el('p', { textContent: old ? `${old.date}에 ${old.n}번 재서 보정했어요. 센서를 다시 붙였거나 값이 이상하면 새로 해 주세요.` : '평평한 상태와 원통 네 개를 다섯 번씩, 모두 25번 재요. 10분쯤 걸려요.' }),
    el('div', { className: 'btns' }, Object.assign(btn(old ? '새로 보정하기' : '보정 시작', () => { if (!sizesOk()) return; run = { set: 'calibration', order: Array.from({ length: 5 }, () => [0, ...P.RADII]).flat(), rows: [], at: 0, msg: '' }; drawCal(); }, true), { disabled: link !== 'on' }), old && old.rows ? btn('보정 자료 CSV로 받기', () => download(`${mode() === 'sim' ? '연습_' : ''}보정_${old.date}.csv`, P.trialsCsv(old.rows))) : null));
  $('tare').disabled = link !== 'on' || !cal;
}
function endCal() {
  const rows = run.rows, made = P.calibrate(rows.map(x => ({ kappa: x.ref, mv: x.mv }))); run = null;
  if (made.error) { drawCal(); $('calRun').prepend(el('p', { className: 'bad', textContent: '보정하지 못했어요. ' + made.error })); return; }
  cal = made; const ok = save('cal.' + mode(), cal) && save('calinfo.' + mode(), { date: today(), n: rows.length, rows }); drawCal(); render();
  $('calRun').prepend(el('p', { className: 'big ' + (ok ? 'good' : 'bad'), textContent: ok ? '보정을 마쳤어요. 이제 활동이나 정확도 시험을 할 수 있어요.' : '보정했지만 저장하지 못했어요. 창을 닫으면 사라져요.' }));
}
$('tare').onclick = async () => {
  const t = $('tare'), text = t.textContent; t.disabled = true;
  try { if (mode() === 'sim') dev.quick(0); const m = await capture(n => { t.textContent = `평평하게 두세요… ${n}`; }, false), c = P.retare(cal, m.mv); if (c.error) throw new Error(c.error); cal = c; save('cal.' + mode(), cal); $('calState').textContent = ''; notice('영점을 다시 잡았어요.'); setTimeout(() => { if ($('notice').textContent.startsWith('영점')) notice(''); }, 4000); }
  catch (e) { notice(e.message); } finally { t.textContent = text; t.disabled = false; if (dev?.kind === 'sim') dev.bend(simK); }
};
function sizesOk() {
  const bad = P.RADII.some((r, i) => !(sizes[r] > 0) || (i && +sizes[r] <= +sizes[P.RADII[i - 1]])) || !(sizes.t >= 0);
  if (bad) notice('원통 크기를 확인해 주세요. 작은 것부터 차례로 커져야 해요.'); return !bad;
}
$('sizes').append(...[...P.RADII, 't'].map(r => { const [l, i] = field(r === 't' ? '종이 두께 (mm)' : `${r} cm 원통의 실제 반지름 (cm)`, { id: 'size-' + r, value: sizes[r], min: 0 }); i.onchange = () => { sizes = { ...sizes, [r]: +i.value }; if (sizesOk()) { save('sizes', sizes); notice(''); } }; return l; }));

let perRadius = 10;
function drawExam() {
  const box = $('examRun'); showRtt(); if (run?.set === 'evaluation' && link === 'on' && cal) return runner(box, 'evaluation', endExam); if (run?.set === 'evaluation') run = null;
  const pick = el('select', { onchange: e => { perRadius = +e.target.value; } }, ...[[10, '10번씩 (측정 계획서)'], [20, '20번씩 (설계 명세서)'], [3, '3번씩 (미리 해 보기)']].map(([v, t]) => el('option', { value: v, textContent: t, selected: v === perRadius })));
  box.replaceChildren(el('div', { className: 'form' }, el('label', {}, '틀마다 몇 번 잴까요?', pick)), el('p', { className: 'sub', textContent: link !== 'on' ? '종이를 먼저 연결해 주세요.' : !cal ? '보정을 먼저 해 주세요.' : '평평한 상태와 원통 네 개를 섞인 순서로 재요.' }),
    el('div', { className: 'btns' }, Object.assign(btn('시험 시작', () => { if (!sizesOk()) return; run = { set: 'evaluation', order: P.shuffled(perRadius), rows: [], at: 0, msg: '' }; $('examOut').replaceChildren(); drawExam(); }, true), { disabled: link !== 'on' || !cal })));
  const old = load('exam.' + mode(), null); if (old) result(old);
}
function endExam() { const rec = { date: today(), rows: run.rows, rtts: rtts.map(x => +x.toFixed(1)) }; run = null; const ok = save('exam.' + mode(), rec); drawExam(); result(rec); if (!ok) notice('결과를 저장하지 못했어요. CSV로 받아 두세요.'); }
function result(rec) {
  const r = P.summarize(rec.rows), sim = rec.rows[0].sim;
  const text = { pass: ['good', '기준을 모두 통과했어요.'], partial: ['bad', '일부가 기준을 넘었어요. 센서 위치를 바꾸거나 보정을 다시 한 뒤 재 보세요.'], fail: ['bad', '평균 오차가 10%를 넘었어요. 배선과 붙인 상태를 확인하고, 그대로면 다른 센서를 써야 해요.'], unfinished: ['', '아직 덜 쟀어요.'] }[r.verdict];
  $('examOut').replaceChildren(el('div', { className: 'graph' }, el('p', { className: 'big ' + text[0], textContent: (sim ? '[연습] ' : '') + text[1] }), sim ? el('p', { textContent: '가상 종이로 계산한 값이라서 실제 센서의 정확도가 아니에요.' }) : null,
    table(['원통', '횟수', '평균 오차', '가장 큰 오차'], [...r.groups.map(g => [g.radius + ' cm', g.n, g.mean === null ? '-' : fmt(g.mean) + '%', g.max === null ? '-' : fmt(g.max) + '%']), ['평평할 때', r.flat.n, r.flat.mean === null ? '-' : fmt(r.flat.mean, 2) + ' /m', ''], ['전체 평균', '', r.total === null ? '-' : fmt(r.total) + '%', '']]),
    el('div', { className: 'btns' }, btn('시험 자료 CSV로 받기', () => download(`${sim ? '연습_' : ''}정확도시험_${rec.date}.csv`, P.trialsCsv(rec.rows))))));
}
function showRtt() {
  $('rtt').textContent = rtts.length < 5 ? (mode() === 'sim' && dev ? '가상 종이는 전송 시간이 없어요.' : '연결하고 몇 초 지나면 화면과 보드 사이의 왕복 시간이 나와요.') : `화면과 보드 사이 왕복: 평균 ${fmt(P.mean(rtts), 0)} ms, 95%가 ${fmt(P.quantile(rtts, 0.95), 0)} ms 이내, 가장 길 때 ${fmt(Math.max(...rtts), 0)} ms (${rtts.length}번). 종이를 구부린 순간부터 화면이 바뀔 때까지의 시간은 측정 계획서대로 슬로모션으로 찍어 재야 해요.`;
}

/* ---------- 화면 이동 ---------- */
function go(id) {
  if (session && id !== 'live' && id !== 'done') { const rec = session; session = null; if (rec.marks.length) store({ id: Date.now().toString(36), start: rec.start, act: rec.act.name, mode: rec.mode, series: rec.series, marks: rec.marks, times: rec.times ?? null }); }
  page = id; run = null; for (const p of document.querySelectorAll('.page')) p.hidden = p.id !== id;
  for (const b of document.querySelectorAll('[data-go]')) { if (b.dataset.go === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (id === 'cal') drawCal(); if (id === 'exam') drawExam(); if (id === 'log') drawLogs(); if (id === 'space') Space.show(); if (id !== 'live') view.aim(null);
  if (dev?.kind === 'sim') dev.bend(simK);
  render(); scrollTo(0, 0);
}
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { notice(''); go(b.dataset.go); };
$('ble').onclick = () => connect(D.BlePaper); $('usb').onclick = () => connect(D.UsbPaper); $('sim').onclick = () => connect(D.PracticePaper); $('cut').onclick = () => { const d = dev; dev = null; d?.close(); };
$('bend').oninput = e => { simK = +e.target.value; dev?.bend?.(simK); };
addEventListener('beforeunload', e => { if (session?.marks.length || run?.rows.length) e.preventDefault(); });
status(); go('pick');
}
