import assert from 'node:assert/strict';
import test from 'node:test';
await import('../app/models.js');
const M = globalThis.Models, near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
test('가우스 곡률: 말기만 한 종이는 0, 안장은 음수, 볼록하면 양수', () => {
  near(M.curvature(M.sheet(M.rollX(4)), 0.4, 0.6).K, 0); near(Math.abs(M.curvature(M.sheet(M.rollX(4)), 0.4, 0.6).H), 2);
  near(M.curvature(M.sheet(M.cone(0.5)), 0.4, 0.6).K, 0); near(M.curvature(M.sheet(M.saddle(3)), 0.5, 0.5).K, -9); near(M.curvature(M.sheet(M.dome(2)), 0.5, 0.5).K, 4);
  assert.ok(M.curvature(M.sheet(M.twist(1.5)), 0.5, 0.5).K < -1);
});
test('종이를 늘리지 않는 동작을 가려낸다', () => {
  for (const f of [M.rollX(5), M.rollY(5), M.cone(0.4), M.fold(0.1, 0.3, 2)]) assert.ok(M.stretch(M.sheet(f)) < 0.01, M.stretch(M.sheet(f)));
  for (const f of [M.saddle(3), M.dome(2), M.twist(1.5), M.matrix([1.5, 0, 0, 1])]) assert.ok(M.stretch(M.sheet(f)) > 0.05);
  assert.ok(M.stretch(M.build([{ type: 'fold', args: [50, 0, 90] }, { type: 'rollY', args: [90] }])) > 0.02, '접은 뒤 가로질러 말 수는 없다');
  assert.ok(M.stretch(M.build([{ type: 'rollX', args: [90] }, { type: 'rollY', args: [90] }])) > 0.02, '두 방향으로 한꺼번에 말 수는 없다');
});
test('접기: 넓이 비율과 대칭', () => {
  near(M.foldShare(0, 0), 0.5); near(M.foldShare(0, 0.7), 0.5); near(M.foldShare(-0.25, 0), 0.25);
  const [x, y] = M.fold(0.1, 0, Math.PI)([0.3, 0.2, 0]); near(x, -0.1); near(y, 0.2);
});
test('띠는 끝까지 말면 이어진다: 반 바퀴면 뒤집혀서, 한 바퀴면 그대로', () => {
  const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6), one = M.band(1, 1), two = M.band(1, 2);
  assert.ok(same(one(0, 0.2), one(1, 0.8)) && !same(one(0, 0.2), one(1, 0.2))); assert.ok(same(two(0, 0.2), two(1, 0.2)));
});
test('클라인 병은 두 방향 모두 이어진다', () => {
  for (const t of [0.1, 0.4, 0.8]) { const a = M.klein(t, 0), b = M.klein(t, 1); a.forEach((x, i) => near(x, b[i], 1e-6)); }
  for (const t of [0.1, 0.4, 0.8]) { const a = M.klein(0, t), b = M.klein(0.999999, 0.5 - t + 1); a.forEach((x, i) => near(x, b[i], 1e-3)); }
});
test('4차원 도형의 꼭짓점, 모서리, 면 수', () => {
  for (const [k, ...n] of [['cube', 16, 32, 24], ['cross', 8, 24, 32], ['simplex', 5, 10, 10], ['c24', 24, 96, 96]]) { const p = M.polytope(k); assert.deepEqual([p.v.length, p.edges.length, p.faces.length], n, k); }
});
test('4차원 정육면체의 가운데 단면은 정육면체다', () => {
  const p = M.polytope('cube'); assert.equal(M.slice4(p.v, p.faces, 0).length, 12);
  assert.equal(M.slice4(p.v, p.faces, 2).length, 0);
});
test('행렬', () => { assert.deepEqual(M.analyze([2, 0, 0, 3]), { det: 6, eigen: [3, 2] }); assert.deepEqual(M.analyze([0, -1, 1, 0]), { det: 1, eigen: [] }); });
test('블록 글자는 확인하고 받는다', () => {
  const ok = [{ type: 'fold', args: [50, 0, 90] }]; assert.deepEqual(M.readBlocks(JSON.stringify(ok)), ok);
  assert.deepEqual(M.readBlocks('[{"type":"rollX","args":[9999]}]'), [{ type: 'rollX', args: [360] }]);
  for (const bad of ['', '{}', '[]', '[null]', '[{"type":"constructor","args":[]}]', '[{"type":"fold","args":[1]}]', '[{"type":"rollX","args":["<b>"]}]']) assert.equal(M.readBlocks(bad), null, bad);
  assert.equal((M.creaseSvg(ok).match(/<line/g) || []).length, 1); assert.match(M.creaseSvg(ok), /width="297mm"/);
});
test('여러 번 접기: 쌓은 순서와 상관없이 종이 위의 선에서 접힌다', () => {
  const a = { type: 'fold', args: [30, 0, 90] }, b = { type: 'fold', args: [60, 0, 90] };
  for (const l of [[a, b], [b, a]]) M.build(l)(1, 0.5 + 0.2 / 0.7).forEach((x, i) => near(x, [-0.6, 0.2, 0.3][i], 0.001));
  assert.ok(M.makeable([a, b]) && M.makeable([{ type: 'rollX', args: [90] }]));
  for (const l of [[], [a, { type: 'fold', args: [40, 45, 90] }], [a, { type: 'rollX', args: [90] }], [{ type: 'saddle', args: [3] }]]) assert.ok(!M.makeable(l));
});
