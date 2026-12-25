// 탐구 공간: 구성안의 교육 단계별 내용을 하나씩 만져 본다. 연결된 종이를 구부리면 "움직이기" 막대가 따라 움직인다.
{
const M = globalThis.Models, P = globalThis.Paper, $ = id => document.getElementById(id), DEG = Math.PI / 180;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const n2 = (x, d = 2) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
const load = (k, or) => { try { return JSON.parse(localStorage.getItem('smp.' + k)) ?? or; } catch { return or; } };
const save = (k, v) => { try { localStorage.setItem('smp.' + k, JSON.stringify(v)); return true; } catch { return false; } };

/* 각 주제: controls [이름, 최소, 최대, 처음, 단위] 또는 {pick}. dial은 0~1로 움직이는 막대다. */
const TOPICS = [
  { id: 'fold', level: '기초·중등', name: '접기와 대칭', dial: ['접는 각도', 0.45, t => Math.round(t * 180) + '도'], paper: k => Math.abs(k) * 0.297 / Math.PI,
    controls: [['접는 자리', 10, 90, 50, '%'], ['선 기울기', -45, 45, 0, '도']], ask: '완전히 접었을 때 두 부분이 똑같이 겹치려면 어디를 접어야 할까요?',
    make: (t, [a, b]) => ({ surf: M.sheet(M.fold(a / 100 - 0.5, b * DEG, t * Math.PI)) }),
    facts: (t, [a, b]) => { const s = M.foldShare(a / 100 - 0.5, b * DEG); return [['왼쪽 부분', n2(s * 100, 0) + '%'], ['오른쪽 부분', n2(100 - s * 100, 0) + '%'], ['설명', a === 50 && b === 0 ? '접는 선이 대칭축이에요. 두 부분은 합동이라 꼭 맞게 겹쳐요.' : Math.abs(s - 0.5) < 0.005 ? '넓이는 반반이지만 꼭 맞게 겹치지는 않아요. 넓이가 같다고 합동은 아니에요.' : '접는 선을 거울로 보면, 접힌 점은 모두 원래 점의 거울상이에요.']]; },
    paperNote: '종이로 움직일 때는 전체가 굽은 각도를 접는 각도로 봐요. 접는 선의 각도를 정확히 재는 것은 다음 단계 실험이에요.' },
  { id: 'surface', level: '대학 기초', name: '여러 곡면의 곡률', dial: ['휘는 정도', 0.6, t => Math.round(t * 100) + '%'], paper: k => Math.abs(k) / 20,
    controls: [{ pick: ['원통', '원뿔', '안장면', '볼록한 면'], start: 2 }], ask: '종이를 찢거나 늘리지 않고 만들 수 있는 곡면은 어느 것일까요?', color: true,
    make: (t, [s]) => ({ surf: M.sheet([M.rollX(5 * t + 1e-5), M.cone(1 - 0.65 * t), M.saddle(4 * t), M.dome(3 * t)][s]) }),
    facts: (t, v, S) => { const c = M.curvature(S, 0.5, 0.5), st = M.stretch(S); return [['가운데의 가우스 곡률 K', n2(c.K)], ['평균 곡률 |H|', n2(Math.abs(c.H))], ['설명', st < 0.01 ? 'K가 0이라서 종이로 만들 수 있어요.' : `K가 ${c.K < 0 ? '음수라 말안장처럼 한쪽은 위로, 다른 쪽은 아래로 휘어요' : '양수라 공처럼 모든 방향으로 휘어요'}. 종이가 최대 ${n2(st * 100, 0)}%쯤 늘어나야 해서 진짜 종이로는 못 만들어요.`]]; } },
  { id: 'matrix', level: '대학 기초', name: '선형변환', dial: ['변환 진행', 1, t => Math.round(t * 100) + '%'], paper: k => Math.abs(k) / 20, flat: true,
    controls: [['a', -2, 2, 1, '', 0.1], ['b', -2, 2, 0.5, '', 0.1], ['c', -2, 2, 0, '', 0.1], ['d', -2, 2, 1, '', 0.1]], ask: '넓이가 그대로인 변환은 행렬의 무엇이 1일까요?',
    make: (t, m) => { const q = [1 + (m[0] - 1) * t, m[1] * t, m[2] * t, 1 + (m[3] - 1) * t], z = 0.45; return { surf: M.sheet(p => { const r = M.matrix(q)(p); return [r[0] * z * 1.4, r[1] * z * 1.4, 0]; }), arrows: [[q[0], q[2]], [q[1], q[3]]].map(a => a.map(x => x * 0.2)), ghost: M.sheet(p => [p[0] * z * 1.4, p[1] * z * 1.4, 0]) }; },
    facts: (t, m) => { const a = M.analyze(m); return [['행렬', `${n2(m[0], 1)}   ${n2(m[1], 1)}\n${n2(m[2], 1)}   ${n2(m[3], 1)}`], ['행렬식 (넓이 배율)', n2(a.det)], ['고윳값', a.eigen.length ? a.eigen.map(x => n2(x)).join(', ') : '실수 고윳값 없음'], ['설명', Math.abs(a.det) < 0.005 ? '넓이가 0이 됐어요. 한 줄로 눌려서 되돌릴 수 없는 변환이에요.' : a.det < 0 ? '행렬식이 음수라서 종이가 뒤집혔어요.' : a.eigen.length ? '고윳값이 있는 방향의 화살표는 방향이 안 바뀌고 길이만 바뀌어요.' : '모든 방향이 돌아가서, 방향이 그대로인 화살표가 없어요.']]; } },
  { id: 'mobius', level: '고급', name: '뫼비우스 띠', dial: ['고리로 말기', 0.75, t => t > 0.995 ? '이어짐' : Math.round(t * 100) + '%'], paper: k => Math.abs(k) / 20,
    controls: [['반 바퀴 꼬기', 0, 4, 1, '번']], ask: '한 면에 색을 칠하기 시작하면 어디까지 칠해질까요?', wide: 0.2, zoom: 1.9,
    make: (t, [k]) => ({ surf: M.band(Math.max(0.001, t), k), grid: [48, 6], close: t > 0.995 }),
    facts: (t, [k]) => [['면의 수', k % 2 ? '1개' : '2개'], ['가장자리의 수', k % 2 ? '1개' : '2개'], ['설명', k % 2 ? '홀수 번 꼬면 앞뒤가 이어져 면이 하나뿐이에요. 그래서 방향을 정할 수 없어요.' : k ? '짝수 번 꼬면 안팎이 따로 있어요.' : '꼬지 않으면 평범한 고리예요.']],
    paperNote: '긴 종이띠를 오려 직접 꼬아 붙여 보세요. 가운데를 따라 자르면 어떻게 될까요?' },
  { id: 'klein', level: '고급', name: '클라인 병', dial: ['잘라서 보기', 1, t => t > 0.995 ? '전체' : Math.round(t * 100) + '%'], paper: k => 1 - Math.abs(k) / 25, controls: [], ask: '안과 밖을 구분할 수 있을까요?', glass: true,
    make: t => ({ surf: (u, v) => M.klein(u, 0.25 + v * Math.max(0.1, t)), grid: [56, 22] }),
    facts: () => [['면의 수', '1개'], ['가장자리의 수', '0개'], ['설명', '뫼비우스 띠 두 개를 가장자리끼리 붙인 것과 같아요. 3차원에서는 목이 몸통을 뚫고 지나가지만, 4차원에서는 부딪히지 않고 이어져요.']] },
  { id: 'four', level: '고급', name: '4차원 도형', dial: ['움직이기', 0.2, t => Math.round(t * 100) + '%'], paper: k => Math.abs(k) / 20,
    controls: [{ pick: ['정팔포체 (4차원 정육면체)', '정오포체', '정십육포체', '정이십사포체'], start: 0 }, { pick: ['투영하고 돌리기', '3차원 공간으로 자르기'], start: 0 }], ask: '4차원 정육면체를 3차원 공간으로 자르면 어떤 모양들이 나올까요?',
    make: (t, [k, mode]) => { const p = M.polytope(['cube', 'simplex', 'cross', 'c24'][k]); if (mode) { const v = p.v.map(x => M.rotate4(x, 0.62, 0.48)), z = 0.52; return { lines: M.slice4(v, p.faces, (t * 2 - 1) * 0.98).map(s => s.map(q => q.map(x => x * z))), solid: true }; }
      const v = p.v.map(x => M.rotate4(x, t * Math.PI, t * Math.PI / 2)), q = v.map(M.project4); return { lines: p.edges.map(([a, b]) => [q[a], q[b]]), depth: p.edges.map(([a, b]) => (v[a][3] + v[b][3]) / 2), dots: q }; },
    facts: (t, [k, mode], S, m) => { const p = M.polytope(['cube', 'simplex', 'cross', 'c24'][k]); return [['꼭짓점', p.v.length], ['모서리', p.edges.length], ['면', p.faces.length], ['설명', mode ? (m.lines.length ? `지금 단면은 모서리가 ${m.lines.length}개인 입체예요. 막대를 움직이면 4차원 도형이 우리 공간을 지나가는 것처럼 보여요.` : '이 자리에는 도형이 닿지 않아요.') : '굵고 진한 모서리가 네 번째 방향으로 더 가까워요. 크기가 변하는 것처럼 보여도 도형은 그대로고, 4차원에서 돌고 있을 뿐이에요.']]; },
    paperNote: '직접 접을 수 없는 도형이라서 계산한 모습을 보여 줘요. 종이는 돌리는 손잡이로 써요.' },
  { id: 'blocks', level: '만들기', name: '블록으로 만들기', dial: ['순서대로 진행', 1, t => Math.round(t * 100) + '%'], paper: k => Math.abs(k) / 20, controls: [], ask: '블록을 쌓아 나만의 모양을 만들어 보세요. 순서를 바꾸면 모양도 달라져요.', color: false,
    make: t => ({ surf: M.build(blocks, t) }),
    facts: (t, v, S) => { const st = M.stretch(M.build(blocks, 1)); return [['블록', blocks.length + '개'], ['설명', !blocks.length ? '아직 평평한 종이예요.' : M.makeable(blocks) ? '진짜 종이로 만들 수 있어요. 아래 안내를 따라 해 보세요.' : st < 0.02 ? '종이를 늘리지 않는 모양이에요. 다만 선이 겹치거나 동작이 섞여 있어서 만드는 순서는 안내하지 못해요.' : `종이가 ${n2(st * 100, 0)}% 넘게 늘어나야 해요. 화면에서만 만들 수 있는 모양이에요.`]]; } },
];
let topic = TOPICS[0], values = [], dial = 0, byPaper = false, blocks = load('blocks', null), model = null, yaw = -0.6, pitch = 0.6, seen = false;
blocks = M.readBlocks(JSON.stringify(blocks ?? '')) ?? [{ type: 'fold', args: [30, 0, 70] }, { type: 'fold', args: [60, 0, 70] }];

/* ---------- 그리기 ---------- */
const cv = $('scv'), c = cv.getContext('2d');
function draw() {
  const box = cv.getBoundingClientRect(), w = box.width, h = box.height; if (!w || !model) return;
  const dpr = Math.min(devicePixelRatio || 1, 2); if (cv.width !== Math.round(w * dpr)) cv.width = Math.round(w * dpr); if (cv.height !== Math.round(h * dpr)) cv.height = Math.round(h * dpr);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.lineJoin = c.lineCap = 'round';
  const cy = Math.cos(yaw), sy = Math.sin(yaw), pi = topic.flat ? 1.25 : pitch, cp = Math.cos(pi), sp = Math.sin(pi); let sc = Math.min(w / 1.2, h / 0.95) * (topic.zoom ?? 1);
  let mid = [0, 0, 0];
  if (model.surf && !topic.flat) { const a = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) a.push(model.surf(i / 8, j / 4)); mid = [0, 1, 2].map(k => (Math.max(...a.map(p => p[k])) + Math.min(...a.map(p => p[k]))) / 2); const far = Math.max(...a.map(p => Math.hypot(...p.map((x, k) => x - mid[k])))); sc = Math.min(sc, 0.46 * Math.min(w, h) / far); }
  const proj = p => { const x = p[0] - mid[0], y = p[1] - mid[1], z = p[2] - mid[2], X = x * cy - y * sy, Y = x * sy + y * cy, d = Y * cp - z * sp, f = 1 / (1 + d * 0.35); return [w / 2 + X * sc * f, h / 2 - (Y * sp + z * cp) * sc * f, d]; };
  const path = a => { c.beginPath(); a.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); };
  if (model.ghost) { path([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([u, v]) => proj(model.ghost(u, v)))); c.strokeStyle = '#9db4ff'; c.lineWidth = 2; c.setLineDash([6, 6]); c.stroke(); c.setLineDash([]); }
  if (model.surf) {
    const [N, R] = model.grid ?? [40, 28], g = []; for (let i = 0; i <= N; i++) { g.push([]); for (let j = 0; j <= R; j++) { const p = model.surf(i / N, j / R); g[i].push([p, proj(p)]); } }
    const q = []; for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = g[i][j], b = g[i + 1][j], d = g[i + 1][j + 1], e = g[i][j + 1]; q.push([(a[1][2] + b[1][2] + d[1][2] + e[1][2]) / 4, i, j, a, b, d, e]); }
    q.sort((a, b) => b[0] - a[0]);
    for (const [, i, j, a, b, d, e] of q) {
      const u = d[0].map((x, k) => x - a[0][k]), v = e[0].map((x, k) => x - b[0][k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
      const front = (d[1][0] - a[1][0]) * (e[1][1] - b[1][1]) - (d[1][1] - a[1][1]) * (e[1][0] - b[1][0]) < 0, lit = 0.66 + 0.34 * Math.abs((n[0] * -0.35 + n[1] * -0.35 + n[2] * 0.87) / l);
      let col = front || topic.glass ? [255, 255, 255] : [255, 196, 178];
      if (topic.color) { const K = Math.max(-1, Math.min(1, M.curvature(model.surf, Math.min(0.995, Math.max(0.005, (i + 0.5) / N)), Math.min(0.995, Math.max(0.005, (j + 0.5) / R))).K / 8)); col = K > 0.004 ? [255, 255 - 125 * Math.sqrt(K), 255 - 185 * Math.sqrt(K)] : K < -0.004 ? [255 - 150 * Math.sqrt(-K), 255 - 60 * Math.sqrt(-K), 255] : col; }
      path([a[1], b[1], d[1], e[1]]); c.closePath(); c.globalAlpha = topic.glass ? 0.72 : 1; c.fillStyle = c.strokeStyle = `rgb(${col.map(x => x * lit | 0)})`; c.lineWidth = 0.8; c.fill(); if (!topic.glass) c.stroke();
      c.strokeStyle = '#6f93ee'; c.globalAlpha = topic.glass ? 0.35 : 0.55; if (j % (R > 10 ? 2 : 1) === 0) { path([a[1], b[1]]); c.stroke(); } if (i % (N > 30 ? 2 : 1) === 0) { path([a[1], e[1]]); c.stroke(); } c.globalAlpha = 1;
    }
  }
  if (model.lines) { const z = model.lines.map((l, i) => [l.map(proj), model.depth?.[i] ?? 0]).sort((a, b) => a[1] - b[1]);
    for (const [l, d] of z) { path(l); c.strokeStyle = model.solid ? '#ffd23e' : `rgb(${[255, 255, 255].map((x, k) => x - [0, 70, 110][k] * Math.max(0, d) | 0)})`; c.globalAlpha = model.solid ? 1 : 0.45 + 0.55 * (d + 1) / 2; c.lineWidth = model.solid ? 3 : 1.5 + 2.2 * (d + 1) / 2; c.stroke(); } c.globalAlpha = 1;
    for (const p of model.dots ?? []) { const q = proj(p); c.beginPath(); c.arc(q[0], q[1], 4, 0, 7); c.fillStyle = '#ffd23e'; c.fill(); } }
  (model.arrows ?? []).forEach((a, i) => { const o = proj([0, 0, 0.001]), t = proj([...a, 0.001]), an = Math.atan2(t[1] - o[1], t[0] - o[0]); if (Math.hypot(t[0] - o[0], t[1] - o[1]) < 3) return; c.strokeStyle = c.fillStyle = ['#e23c10', '#0a7a50'][i]; c.lineWidth = 5; path([o, t]); c.stroke(); path([[t[0] + 9 * Math.cos(an), t[1] + 9 * Math.sin(an)], [t[0] + 10 * Math.cos(an + 2.3), t[1] + 10 * Math.sin(an + 2.3)], [t[0] + 10 * Math.cos(an - 2.3), t[1] + 10 * Math.sin(an - 2.3)]]); c.closePath(); c.fill(); });
}
let drag = null;
cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e => { if (!drag) return; yaw += (e.clientX - drag[0]) * 0.008; pitch = Math.max(-0.2, Math.min(1.5, pitch + (e.clientY - drag[1]) * 0.006)); drag = [e.clientX, e.clientY]; draw(); };
cv.onpointerup = cv.onpointercancel = () => { drag = null; };
cv.onkeydown = e => { const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key]; if (d) { e.preventDefault(); yaw += d[0]; pitch = Math.max(-0.2, Math.min(1.5, pitch + d[1])); draw(); } };
const ro = new ResizeObserver(draw); ro.observe(cv);

/* ---------- 조절 ---------- */
let queued = false;
const update = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; refresh(); }); } };
function refresh() {
  model = topic.make(dial, values); draw();
  $('sdial').value = dial; $('sdialText').textContent = topic.dial[2](dial);
  const f = topic.facts(dial, values, model.surf, model), say = f.pop();
  $('sfacts').replaceChildren(...f.map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))); $('ssay').textContent = say[1];
  globalThis.Space?.watch?.(topic.id, dial, values, model, blocks);
}
function open(t) {
  topic = t; dial = t.dial[1]; yaw = t.flat ? 0 : -0.6; pitch = 0.6;
  values = t.controls.map(x => x.pick ? x.start : x[3]);
  for (const b of $('stopics').children) b.setAttribute('aria-pressed', b.dataset.id === t.id);
  $('sname').textContent = t.name; $('sask').textContent = t.ask; $('snote').textContent = t.paperNote ?? ''; $('sdialName').textContent = t.dial[0];
  $('sctl').replaceChildren(...t.controls.map((x, i) => {
    if (x.pick) return el('label', {}, i ? '보는 방법' : '모양', el('select', { onchange: e => { values[i] = +e.target.value; update(); } }, ...x.pick.map((p, k) => el('option', { value: k, textContent: p, selected: k === x.start }))));
    const out = el('span', { textContent: ` ${x[3]}${x[4]}` }); return el('label', {}, el('span', {}, x[0], out), el('input', { type: 'range', min: x[1], max: x[2], step: x[5] ?? 1, value: x[3], oninput: e => { values[i] = +e.target.value; out.textContent = ` ${values[i]}${x[4]}`; update(); } }));
  }));
  $('sbuild').hidden = t.id !== 'blocks'; if (t.id === 'blocks') drawBlocks(); refresh();
}
$('stopics').append(...TOPICS.map(t => Object.assign(el('button', { type: 'button', onclick: () => open(t) }, el('small', { textContent: t.level }), t.name))));
[...$('stopics').children].forEach((b, i) => { b.dataset.id = TOPICS[i].id; });
$('sdial').oninput = e => { dial = +e.target.value; if (byPaper) { byPaper = false; $('spaper').checked = false; } update(); };
$('spaper').onchange = e => { byPaper = e.target.checked; };

/* ---------- 블록 ---------- */
$('badd').append(...Object.entries(M.BLOCKS).map(([k, b]) => el('button', { type: 'button', textContent: '+ ' + b.name, onclick: () => { if (blocks.length >= 12) { say('블록은 12개까지 쌓을 수 있어요.'); return; } blocks.push({ type: k, args: b.args.map(a => a[3]) }); changed(); } })));
const say = t => { $('bmsg').textContent = t; };
function changed() { if (!save('blocks', blocks)) say('이 브라우저에 저장하지 못했어요. 글자로 복사해 두세요.'); drawBlocks(); update(); }
function drawBlocks() {
  $('blist').replaceChildren(...blocks.map((b, i) => {
    const def = M.BLOCKS[b.type], move = d => { const [x] = blocks.splice(i, 1); blocks.splice(i + d, 0, x); changed(); }, small = (text, label, onclick, disabled = false) => { const e = el('button', { type: 'button', textContent: text, onclick, disabled }); e.setAttribute('aria-label', `${i + 1}번 ${def.name} ${label}`); return e; };
    return el('li', {}, el('div', { className: 'bhead' }, el('b', { textContent: `${i + 1}. ${def.name}` }), small('↑', '위로', () => move(-1), !i), small('↓', '아래로', () => move(1), i === blocks.length - 1), small('빼기', '빼기', () => { blocks.splice(i, 1); changed(); })),
      ...def.args.map((a, k) => { const out = el('span', { textContent: ' ' + b.args[k] }); return el('label', {}, el('span', {}, a[0], out), el('input', { type: 'range', min: a[1], max: a[2], step: a[2] - a[1] < 10 ? 0.1 : 1, value: b.args[k], oninput: e => { b.args[k] = +e.target.value; out.textContent = ' ' + b.args[k]; save('blocks', blocks); guide(); update(); } })); }));
  })); guide();
}
/* 화면에서 만든 모양을 종이로 옮기는 안내 */
function guide() {
  const can = M.makeable(blocks);
  $('bguide').hidden = !can; if (!can) return;
  $('bsteps').replaceChildren(...blocks.map(b => el('li', { textContent: M.BLOCKS[b.type].say(b.args) }))); $('bprint').hidden = !blocks.some(b => b.type === 'fold');
}
$('bprint').onclick = () => { const url = URL.createObjectURL(new Blob([M.creaseSvg(blocks)], { type: 'image/svg+xml' })), a = el('a', { href: url, download: '접는선_A4.svg' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); };
$('bcopy').onclick = async () => { const t = JSON.stringify(blocks); $('btext').value = t; try { await navigator.clipboard.writeText(t); say('복사했어요. 친구에게 보내면 똑같은 모양을 열 수 있어요.'); } catch { say('아래 글자를 직접 복사해 주세요.'); } };
$('bopen').onclick = () => { const b = M.readBlocks($('btext').value); if (!b) { say('이 글자는 읽을 수 없어요. 복사한 것을 그대로 붙여 넣어 주세요.'); return; } blocks = b; changed(); say('열었어요.'); };

/* 측정 화면이 새 곡률을 알려 줄 때마다 부른다. 값이 없으면 null */
globalThis.Space = {
  open(id) { seen = true; open(TOPICS.find(x => x.id === id) ?? TOPICS[0]); },
  topics: TOPICS.map(({ id, level, name }) => ({ id, level, name })),
  show() { if (!seen) { seen = true; open(TOPICS[0]); } else refresh(); },
  paper(kappa, linked) {
    $('spaperBox').hidden = !linked; if (!linked) { byPaper = false; $('spaper').checked = false; return; }
    if (byPaper && kappa !== null) { const t = Math.max(0, Math.min(1, topic.paper(kappa))); if (Math.abs(t - dial) > 0.002) { dial = t; update(); } }
  },
};
}
