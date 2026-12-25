import assert from 'node:assert/strict';
import test from 'node:test';
await import('../app/models.js'); await import('../phone/quiz.js');
const { daily, LEVELS, GOALS, streak } = globalThis.Quiz, M = globalThis.Models;
test('400일치 문제: 보기는 서로 다르고 정답이 하나, 같은 날은 같은 문제', () => {
  for (let l = 0; l < LEVELS.length; l++) for (let i = 0; i < 400; i++) {
    const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), set = daily(day, l);
    assert.deepEqual(set, daily(day, l)); assert.equal(set.length, 5); assert.equal(new Set(set.map(q => q.kind)).size, 5);
    for (const q of set) { assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(q)), JSON.stringify(q)); if (q.bend) { assert.ok(q.bend >= 5 && q.bend <= 20); continue; } assert.ok(q.options.length >= 3, q.ask); assert.equal(new Set(q.options).size, q.options.length); assert.ok(q.options[q.answer]); }
  }
});
test('정답을 따로 계산해 맞춰 본다', () => {
  let n = 0;
  for (let i = 0; i < 900; i++) for (const q of daily('x' + i, i % 3)) {
    const a = q.options?.[q.answer], g = q.ask.match(/-?\d+(\.\d+)?/g)?.map(Number);
    if (q.kind === 'half') assert.equal(a, `${100 - 2 * g[0]}%`); else if (q.kind === 'layers') assert.equal(a, `${2 ** g[0]}겹`); else if (q.kind === 'kappa') assert.equal(parseFloat(a), 100 / g[0]);
    else if (q.kind === 'times') assert.ok(Math.abs(parseFloat(a) - g[0] / g[1]) < 0.01); else if (q.kind === 'det') assert.equal(parseFloat(a), Math.abs(g[0] * g[3] - g[1] * g[2])); else if (q.kind === 'mobius') assert.equal(a, g[0] % 2 ? '1개' : '2개');
    else if (q.kind === 'arc') assert.ok(Math.abs(parseFloat(a) - 2 * Math.PI * g[0] * g[1] / 360) < 0.06); else continue; n++;
  }
  assert.ok(n > 500);
});
test('도전 과제는 모두 조절 막대로 이룰 수 있고, 처음 상태에서는 저절로 되지 않는다', () => {
  const r = Math.PI / 180, sheets = [t => M.rollX(5 * t + 1e-5), t => M.cone(1 - 0.65 * t), t => M.saddle(4 * t), t => M.dome(3 * t)];
  const model = { fold: () => ({}), surface: (t, [s]) => ({ surf: M.sheet(sheets[s](t)) }), matrix: () => ({}), mobius: () => ({}), klein: () => ({}), blocks: () => ({}),
    four: (t, [k, mode]) => { if (!mode) return {}; const p = M.polytope(['cube', 'simplex', 'cross', 'c24'][k]); return { lines: M.slice4(p.v.map(x => M.rotate4(x, 0.62, 0.48)), p.faces, (t * 2 - 1) * 0.98) }; } };
  const start = { fold: [0.45, [50, 0]], surface: [0.6, [2]], matrix: [1, [1, 0.5, 0, 1]], mobius: [0.75, [1]], klein: [1, []], four: [0.2, [0, 0]], blocks: [1, []] };
  const grid = { fold: [[1], [[50, 0], ...[...Array(81).keys()].flatMap(a => [5, 10, 15, 20, 25, 30].map(b => [a + 10, b]))]], surface: [[1], [[0], [1], [2], [3]]], matrix: [[1], [[2, 0, 0, 0.5], [1, 1, 1, 1], [-1, 0, 0, 1], [0, -1, 1, 0]]], mobius: [[1], [[1], [3]]], klein: [[0.3], [[]]], four: [[...Array(201).keys()].map(i => i / 200), [[0, 1], [3, 0]]] };
  const two = [{ type: 'fold', args: [30, 0, 70] }, { type: 'fold', args: [60, 0, 70] }];
  for (const g of GOALS) {
    const [t0, v0] = start[g.topic]; if (g.id !== 'mat-keep') assert.ok(!g.ok(t0, v0, model[g.topic](t0, v0), two, new Set()), '저절로 됨: ' + g.text);
    const seen = new Set(); let hit = false;
    if (g.topic === 'blocks') hit = [[...two, { type: 'fold', args: [80, 0, 50] }], [{ type: 'saddle', args: [3] }]].some(b => g.ok(1, [], {}, b, seen));
    else for (const t of grid[g.topic][0]) for (const v of grid[g.topic][1]) hit ||= g.ok(t, v, model[g.topic](t, v), two, seen);
    assert.ok(hit, '이룰 수 없음: ' + g.text);
  }
});
test('이어서 한 날', () => {
  assert.equal(streak(['2027-01-01', '2027-01-02', '2027-01-03'], '2027-01-03'), 3); assert.equal(streak(['2027-01-01', '2027-01-02'], '2027-01-03'), 2);
  assert.equal(streak(['2027-01-01'], '2027-01-03'), 0); assert.equal(streak(['2026-12-31', '2027-01-01'], '2027-01-01'), 2);
});
