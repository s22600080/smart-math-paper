// 폰 앱의 화면. 3D 만지기는 space.js, 문제와 과제는 quiz.js가 맡는다. 기록은 이 기기에 두고, 켠 사람만 link.js로 잇는다.
{
'use strict';
const SITE = 'smart-math-paper.vercel.app';
const Q = globalThis.Quiz, P = globalThis.Paper, M = globalThis.Models, S = globalThis.Space, A = globalThis.PaperApp, $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e; };
const fill = (box, ...kids) => box.replaceChildren(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
const btn = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
const today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const load = () => { try { return JSON.parse(localStorage.getItem('paper')) ?? {}; } catch { return {}; } };
let me = { level: null, days: {}, goals: [], now: null, ...load() };
/* 앱과 웹 잇기: 날마다, 과제마다, 만든 모양이 한 칸씩. 풀던 문제는 기기마다 따로 둔다 */
const blocks = () => { try { return JSON.parse(localStorage.getItem('smp.blocks')) ?? undefined; } catch { return undefined; } };
const link = globalThis.Link({ app: 'paper',
  get: () => ({ ...Object.fromEntries(Object.entries(me.days).map(([d, n]) => ['d:' + d, n])), ...Object.fromEntries(me.goals.map(g => ['g:' + g, 1])), ...(me.level === null ? {} : { level: me.level }), ...(blocks() ? { blocks: blocks() } : {}) }),
  put: c => {
    for (const [k, v] of Object.entries(c)) {
      const id = k.slice(2);
      if (k === 'level') { if (Q.LEVELS[v]) me.level = v; } else if (k === 'blocks') { if (v === undefined) localStorage.removeItem('smp.blocks'); else if (Array.isArray(v)) localStorage.setItem('smp.blocks', JSON.stringify(v)); }
      else if (k.startsWith('d:')) { if (v === undefined) delete me.days[id]; else if (/^\d{4}-\d\d-\d\d$/.test(id) && v >= 0 && v <= 5) me.days[id] = v; }
      else if (k.startsWith('g:')) { me.goals = me.goals.filter(g => g !== id); if (v !== undefined && Q.GOALS.some(g => g.id === id)) me.goals.push(id); }
    }
    save(); tell(); if (page === 'mine') mine(); else if (page === 'today' && !me.now?.open) home();
  }, merge: (k, a, b) => k.startsWith('d:') ? Math.max(a, b) : a });
const save = () => { link.touch(); try { localStorage.setItem('paper', JSON.stringify(me)); } catch { toast('저장하지 못했어요. 저장 공간을 확인해 주세요.'); } };
/* 받침이 있으면 이에요, 없으면 예요 */
const ends = w => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? '이에요' : '예요') : /[013678]$/.test(w) ? '이에요' : '예요'); };
let timer; const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('toast').hidden = true; }, 3200); };
if (A?.dark) { const look = () => { document.documentElement.dataset.theme = A.dark() ? 'dark' : 'light'; }; look(); addEventListener('focus', look); }

/* ---------- 오늘의 문제 ---------- */
let view = null, waveFrame = null;
function releaseView() { if (waveFrame !== null) cancelAnimationFrame(waveFrame); waveFrame = null; view?.dispose(); view = null; }
function welcome() {
  const art = el('div', { className: 'intro-art' }); art.setAttribute('aria-hidden', 'true');
  // 직접 그린 정적 SVG. 외부 자산이나 네트워크 요청 없이 앱 안에서도 보인다.
  art.innerHTML = `<svg viewBox="0 0 500 350" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M64 263h375M95 57v244" stroke="#b2b8bf" stroke-width=".7"/>
    <ellipse cx="266" cy="257" rx="140" ry="15" fill="#253a64" opacity=".07"/>
    <path d="m126 223 122-146 167 148-151 26z" fill="#d6e3ff" stroke="#2962ff" stroke-width="1.2"/>
    <path d="m126 223 122-146 14 139z" fill="#faf8f1" stroke="#2962ff" stroke-width="1.2"/>
    <path d="m248 77 167 148-153-9z" fill="#2962ff"/><path d="m262 216 26-80 127 89z" fill="#2962ff"/>
    <path d="m126 223 136-7 2 35z" fill="#e84c3d"/><path d="m264 251-2-35 153 9z" fill="#f7b4b3" stroke="#e84c3d" stroke-width=".8"/>
    <path d="m248 77 14 139 153 9M126 223l138 28" stroke="#fff" stroke-opacity=".7"/>
    <path d="m170 170 92 46 71-64" stroke="#e84c3d" stroke-dasharray="4 4"/>
    <path d="M142 91h49m-8-4 8 4-8 4M347 105l23-26h39M106 283h290m-290-4v8m290-8v8" stroke="#8b96a4" stroke-width=".8"/>
    <circle cx="248" cy="77" r="4" fill="#e84c3d"/><circle cx="262" cy="216" r="3" fill="#fff" stroke="#2962ff"/>
    <g fill="#626a76" font-family="monospace" font-size="9" letter-spacing="1"><text x="111" y="80">FOLD / 01</text><text x="374" y="71">A → A′</text><text x="224" y="300">29.7 cm</text><text x="101" y="251">x</text><text x="432" y="250">y</text></g>
  </svg>`;
  const descriptions = ['접기와 대칭부터, 눈으로 보고 발견해요.', '곡률과 넓이를 움직이며 이해해요.', '행렬과 차원을 넘나들며 탐구해요.'];
  return [el('div', { className: 'welcome' }, el('div', { className: 'welcome-copy' },
    el('p', { className: 'eyebrow', textContent: 'FOLD. EXPLORE. DISCOVER.' }),
    el('h1', {}, '종이로 만나는 수학', el('br'), el('em', { textContent: '손끝에서 펼쳐져요.' })),
    el('p', { textContent: '접고, 말고, 꼬면서 수학을 만져 봐요. 한 장의 종이에서 대칭과 곡률, 새로운 차원까지 발견해 보세요.' }),
    el('div', { className: 'welcome-meta' }, ['하루 다섯 문제', '직접 움직이는 3D', '나만의 모양 만들기'].map(textContent => el('span', { textContent })))), art),
    el('div', { className: 'section-heading' }, el('h2', { textContent: '어떤 문제로 시작할까요?' }), el('p', { textContent: '편한 단계를 골라요. 기록 화면에서 언제든 바꿀 수 있어요.' })),
    el('div', { className: 'levels' }, Q.LEVELS.map((l, i) => el('button', { type: 'button', className: 'level', onclick: () => { me.level = i; save(); home(); } }, el('b', { textContent: l.name }), el('small', { textContent: descriptions[i] })))),
    el('p', { className: 'welcome-note', textContent: '회원 가입 없이 시작해요. 잇기를 켜기 전까지 기록은 이 기기에만 남아요.' })];
}
function home() {
  releaseView();
  const box = $('today'), day = today();
  if (me.level === null) return fill(box, welcome());
  if (me.now?.day !== day || me.now.level !== me.level) me.now = { day, level: me.level, marks: [] };
  const set = Q.daily(day, me.level), n = me.now.marks.length, run = Q.streak(Object.keys(me.days), day);
  if (n >= set.length) return result(box, set, run);
  if (n || me.now.open) return question(box, set, n);
  const goal = Q.GOALS.filter(g => !me.goals.includes(g.id))[0], topic = goal && S.topics.find(t => t.id === goal.topic);
  view = new PaperView(el('canvas', { className: 'hello', tabIndex: 0 })); view.strips = false; view.cv.setAttribute('role', 'img'); view.cv.setAttribute('aria-label', '구부러진 종이. 끌어서 돌릴 수 있어요.'); wave();
  fill(box, el('div', { className: 'hero' }, view.cv, el('h1', { textContent: '오늘의 다섯 문제' }), el('p', { textContent: run ? `${run}일째 이어서 하고 있어요. 오늘도 5분이면 돼요.` : '첫 문제는 종이를 직접 구부려요. 5분이면 돼요.' }), btn('시작하기', () => { me.now.open = true; home(); scrollTo(0, 0); }, 'main')),
    goal && el('button', { type: 'button', className: 'next', onclick: () => tab(goal.topic === 'blocks' ? 'make' : 'explore', goal.topic) }, el('small', { textContent: `도전 과제 · ${topic.name}` }), el('b', { textContent: goal.text })));
}
/* 첫 화면의 종이가 한 번 천천히 말렸다 펴진다 */
function wave() { const v = view, t0 = performance.now(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) { v.set(7, true); return; } const step = t => { if (v.disposed || (!v.cv.isConnected && t - t0 > 200)) return; const x = Math.min(1, (t - t0) / 2600); v.set(Math.sin(x * Math.PI * 0.72) ** 2 * 11 * (1 - x * 0.1), true); if (x < 1) waveFrame = requestAnimationFrame(step); }; waveFrame = requestAnimationFrame(step); }

function question(box, set, n) {
  const q = set[n], out = el('div', { className: 'why', role: 'status' }), dots = el('p', { className: 'dots' }, set.map((_, i) => el('i', { className: i < n ? (me.now.marks[i] ? 'yes' : 'no') : i === n ? 'at' : '' }))); dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', `${set.length}문제 중 ${n + 1}번째`);
  const say = (good, text) => {
    me.now.marks[n] = good ? 1 : 0; if (me.now.marks.length === set.length) { me.days[me.now.day] = me.now.marks.reduce((a, b) => a + b, 0); } save(); tell();
    out.replaceChildren(el('p', { className: 'big ' + (good ? 'good' : 'bad'), textContent: text }), el('p', { textContent: q.why }), el('div', { className: 'btns' }, btn(n + 1 < set.length ? '다음 문제' : '결과 보기', () => { home(); scrollTo(0, 0); }, 'main'), btn('직접 만져 보기', () => tab('explore', q.topic))));
    dots.children[n].className = good ? 'yes' : 'no'; out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  fill(box, dots, el('h1', { className: 'q', textContent: q.ask }), q.bend ? bend(q, say) : el('div', { className: 'options' }, q.options.map((o, i) => btn(o, e => {
    const all = [...e.currentTarget.parentNode.children]; all.forEach(b => { b.disabled = true; }); all[q.answer].classList.add('right'); if (i !== q.answer) e.currentTarget.classList.add('wrong');
    say(i === q.answer, i === q.answer ? '맞았어요!' : `답은 ${ends(q.options[q.answer])}.`);
  }))), out);
}
function bend(q, say) {
  const cv = el('canvas', { className: 'bend', tabIndex: 0 }); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '구부릴 종이');
  view = new PaperView(cv); view.strips = false; view.set(0, true); const v = view;
  const range = el('input', { type: 'range', min: 0, max: 24, step: 0.05, value: 0, oninput: () => v.set(+range.value, true) }), ok = btn('이만큼이에요', () => {
    range.disabled = ok.disabled = true; const e = P.errorPct(+range.value, q.bend); v.aim(q.bend);
    say(e <= 12, e <= 4 ? '정말 정확해요!' : e <= 12 ? '거의 맞았어요!' : +range.value > q.bend ? '조금 더 많이 구부렸어요.' : '조금 덜 구부렸어요.');
    ok.after(el('p', { className: 'sub', textContent: `노란 점선이 정답이에요. 내 종이는 반지름 ${+range.value < 0.5 ? '1 m가 넘어요' : (100 / range.value).toFixed(1) + ' cm예요'}. (긴 쪽 길이는 29.7 cm)` }));
  }, 'main');
  return el('div', { className: 'bendbox2' }, el('div', { className: 'sstage' }, cv), el('label', {}, '구부리기', range), el('p', { className: 'sub', textContent: 'A4 종이예요. 긴 쪽이 29.7 cm라는 걸 떠올려 보세요.' }), ok);
}
function result(box, set, run) {
  const good = me.now.marks.reduce((a, b) => a + b, 0);
  fill(box, el('h1', { textContent: good === 5 ? '다섯 문제 모두 맞았어요!' : `다섯 문제 중 ${good}개 맞았어요` }), el('p', { textContent: run > 1 ? `${run}일째 이어 가고 있어요. 새 문제는 내일 나와요.` : '새 문제는 내일 나와요.' }),
    el('ol', { className: 'review' }, set.map((q, i) => el('li', { className: me.now.marks[i] ? 'yes' : 'no' }, el('b', { textContent: q.ask }), el('span', { textContent: q.why }), btn('만져 보기', () => tab('explore', q.topic))))),
    el('div', { className: 'btns' }, btn('도전 과제 하러 가기', () => tab('explore'), 'main'), A && btn('친구에게 보내기', () => A.share(`종이 수학 ${me.now.day}\n${me.now.marks.map(x => x ? '🟦' : '⬜').join('')} ${good}/5`))));
}

/* ---------- 만지기, 만들기, 도전 과제 ---------- */
let topic = 'fold'; const seen = new Set();
S.watch = (id, t, v, m, b) => {
  topic = id; let won = null; if (id === 'blocks') link.touch();
  for (const g of Q.GOALS) if (g.topic === id && !me.goals.includes(g.id) && g.ok(t, v, m, b, seen)) { me.goals.push(g.id); won = g; }
  if (won) { save(); toast(`도전 성공! ${won.text}`); A?.buzz?.(); }
  if (won || $('goals').dataset.id !== id) goals();
};
function goals() {
  $('goals').dataset.id = topic; const list = Q.GOALS.filter(g => g.topic === topic);
  $('goals').replaceChildren(el('h2', { textContent: '도전 과제' }), el('ul', {}, list.map(g => { const li = el('li', { className: me.goals.includes(g.id) ? 'yes' : '' }, el('span', { textContent: g.text })); li.setAttribute('aria-label', g.text + (me.goals.includes(g.id) ? ', 성공' : '')); return li; })));
}
$('stopics').querySelector('[data-id=blocks]').hidden = true; // 만들기 단추로 간다

/* ---------- 기록 ---------- */
function mine() {
  const day = today(), days = Object.keys(me.days), run = Q.streak(days, day), cells = [], d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 27 - (d.getUTCDay() + 6) % 7);
  for (; cells.length < 35 && d.toISOString().slice(0, 10) <= day; d.setUTCDate(d.getUTCDate() + 1)) { const k = d.toISOString().slice(0, 10), s = me.days[k], c = el('i', { className: s === undefined ? '' : 's' + s, textContent: +k.slice(8) }); c.title = s === undefined ? k : `${k}: ${s}개`; cells.push(c); }
  const rem = A ? JSON.parse(A.reminder()) : null, level = el('select', { onchange: e => { me.level = +e.target.value; save(); } }, Q.LEVELS.map((l, i) => el('option', { value: i, textContent: l.name, selected: i === (me.level ?? 0) })));
  const cal = el('div', { className: 'cal' }, ['월', '화', '수', '목', '금', '토', '일'].map(x => el('b', { textContent: x })), cells); cal.setAttribute('role', 'img'); cal.setAttribute('aria-label', `최근 5주 가운데 ${cells.filter(c => c.className).length}일 풀었어요`);
  fill($('mine'), el('h1', { textContent: '내 기록' }), el('dl', { className: 'nums' }, [['이어서', `${run}일`], ['푼 날', `${days.length}일`], ['도전 과제', `${me.goals.length}/${Q.GOALS.length}`]].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))), cal,
    !days.length && el('p', { className: 'empty-note', textContent: '아직은 빈 종이예요. 오늘의 다섯 문제를 마치면 이 달력에 첫 번째 색이 채워져요.' }),
    el('h2', { textContent: '설정' }), el('div', { className: 'form' }, el('label', {}, '문제 단계', level), rem && el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: rem.on, onchange: e => A.setReminder(e.target.checked, rem.hour, rem.minute) }), '하루 한 번 알림'), rem && el('label', {}, '알림 시각', el('input', { type: 'time', value: `${String(rem.hour).padStart(2, '0')}:${String(rem.minute).padStart(2, '0')}`, onchange: e => { const [h, m] = e.target.value.split(':').map(Number); if (h >= 0) A.setReminder(JSON.parse(A.reminder()).on, h, m); } }))),
    rem?.blocked && el('p', { className: 'bad', textContent: '휴대폰 설정에서 이 앱의 알림이 꺼져 있어요.' }),
    linkBox(), el('p', { className: 'sub where', textContent: link.key() ? '기록은 이 기기와, 열쇠로 이은 기기에 있어요.' : '기록은 이 기기 안에만 있어요. 잇기를 켜기 전에는 밖으로 보내지 않아요.' }), el('div', { className: 'btns' }, btn('개인정보 처리방침', () => { location.href = 'privacy.html'; }), btn('기록 모두 지우기', e => { const b = e.currentTarget; if (b.dataset.sure) { me = { level: me.level, days: {}, goals: [], now: null }; save(); localStorage.removeItem('smp.blocks'); tell(); mine(); toast('지웠어요.'); } else { b.dataset.sure = 1; b.textContent = '정말 지울까요?'; } })));
}
function linkBox() { const b = el('section', { className: 'link' }); globalThis.linkPanel(b, link, { site: SITE, what: '기록이' }); return b; }
addEventListener('link', () => { const b = document.querySelector('.link'); if (b && !b.contains(document.activeElement)) globalThis.linkPanel(b, link, { site: SITE, what: '기록이' }); const w = document.querySelector('.where'); if (w) w.textContent = link.key() ? '기록은 이 기기와, 열쇠로 이은 기기에 있어요.' : '기록은 이 기기 안에만 있어요. 잇기를 켜기 전에는 밖으로 보내지 않아요.'; });
addEventListener('paper:reminder', () => { if (page === 'mine') mine(); });
const tell = () => A?.done?.(me.days[today()] === undefined ? '' : today());

/* ---------- 화면 이동 ---------- */
let page = 'today';
function tab(id, open) {
  if (id !== 'today') releaseView();
  $('toast').hidden = true; page = id; const box = id === 'make' ? 'explore' : id;
  for (const p of document.querySelectorAll('.page')) p.hidden = p.id !== box;
  for (const b of document.querySelectorAll('[data-tab]')) if (b.dataset.tab === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  A?.canBack?.(id !== 'today');
  if (id === 'today') home(); if (id === 'mine') mine();
  $('stopics').hidden = id === 'make'; $('spaceTitle').textContent = id === 'make' ? '블록으로 만들기' : '만져 보기';
  if (id === 'make') S.open('blocks'); if (id === 'explore') { S.open(open ?? (topic === 'blocks' ? 'fold' : topic)); $('stopics').querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => tab(b.dataset.tab);
addEventListener('paper:back', () => tab('today'));
let shown = today(); addEventListener('focus', () => { if (shown !== today()) { shown = today(); if (page === 'today') home(); if (page === 'mine') mine(); } }); // 자정이 지나면 새 문제

if (A) { // 앱에서는 파일과 글자를 휴대폰 방식으로 내보낸다
  $('bprint').onclick = () => A.saveFile('접는선_A4.svg', 'image/svg+xml', btoa(unescape(encodeURIComponent(M.creaseSvg(JSON.parse(localStorage.getItem('smp.blocks') ?? '[{"type":"fold","args":[30,0,70]},{"type":"fold","args":[60,0,70]}]'))))));
  $('bcopy').onclick = () => A.share(localStorage.getItem('smp.blocks') ?? '[{"type":"fold","args":[30,0,70]},{"type":"fold","args":[60,0,70]}]');
}
tell(); tab('today');
}
