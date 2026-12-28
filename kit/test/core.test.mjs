import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
await import('../app/core.js');
const P = globalThis.Paper, here = dirname(fileURLToPath(import.meta.url));
const seeded = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const read = (sim, k) => { sim.kappa = k; sim.reseat(); const a = Array.from({ length: 150 }, () => sim.read()); return [0, 1, 2].map(i => P.mean(a.map(x => x[i]))); };
const points = (sim, n = 5) => [0, ...P.RADII].flatMap(r => Array.from({ length: n }, () => ({ kappa: P.kappaOf(r), mv: read(sim, P.kappaOf(r)) })));

test('보드가 보낸 자료를 화면이 똑같이 읽는다', { skip: spawnSync('g++', ['--version']).error ? 'g++ 없음' : false }, () => {
  const bin = join(mkdtempSync(join(tmpdir(), 'smp-')), 't');
  execFileSync('g++', ['-std=c++17', '-Wall', '-Wextra', '-Werror', '-o', bin, join(here, 'core_test.cpp')]);
  const [hex, line] = execFileSync(bin, { encoding: 'utf8' }).trim().split('\n');
  const want = { faults: 6, seq: 65535, ms: 4000000000, mv: [1234, 20, 3300], echo: 513 };
  assert.deepEqual(P.parsePacket(new DataView(Uint8Array.from(Buffer.from(hex, 'hex')).buffer)), want);
  assert.deepEqual(P.parseLine(line), want);
});
test('깨진 자료는 버린다', () => {
  assert.equal(P.parsePacket(null), null);
  assert.equal(P.parsePacket(undefined), null);
  assert.equal(P.parsePacket({ byteLength: 16 }), null);
  assert.equal(P.parseLine(null), null);
  assert.equal(P.parseLine(undefined), null);
  assert.equal(P.parseLine(42), null);
  assert.equal(P.parsePacket(new DataView(new ArrayBuffer(8))), null);
  assert.equal(P.parsePacket(new DataView(new ArrayBuffer(16))), null);
  for (const l of ['', 'SMP,1,0,1', 'SMP,2,0,1,1,1,1,1,1', 'SMP,1,0,1,x,1,1,1,1', '1,0,1,1,1,1,1',
    'SMP,1,256,1,1,1,1,1,1', 'SMP,1,0,65536,1,1,1,1,1',
    'SMP,1,0,1,4294967296,1,1,1,1', 'SMP,1,0,1,1,65536,1,1,1',
    'SMP,1,0,1,1,1,1,65536,1']) assert.equal(P.parseLine(l), null, l);
});
test('곡률과 반지름', () => {
  assert.equal(P.kappaOf(10), 10); assert.equal(P.kappaOf(0), 0); assert.equal(P.radiusOf(0.1), Infinity);
  assert.ok(Math.abs(P.kappaOf(5, 0.2) - 100 / 5.01) < 1e-9);
});
test('흔들림이 없으면 보정한 점과 사이 값을 정확히 맞힌다', () => {
  const sim = new P.SimPaper({ repeat: 0, noiseMv: 0, rnd: seeded(1) }), cal = P.calibrate(points(sim));
  assert.equal(cal.error, undefined);
  for (const r of [5, 6, 8, 10, 12, 15, 18, 20]) { const e = P.estimate(cal, read(sim, P.kappaOf(r))); assert.equal(e.state, 'ok'); assert.ok(P.errorPct(e.kappa, P.kappaOf(r)) < 2.5, `${r}: ${e.kappa}`); }
  assert.ok(Math.abs(P.estimate(cal, read(sim, 0)).kappa) < 0.1);
});
test('영점이 비율로 밀려도 다시 잡으면 돌아온다', () => {
  const sim = new P.SimPaper({ repeat: 0, noiseMv: 0 }), cal = P.calibrate(points(sim));
  sim.flatOhm = sim.flatOhm.map(r => r * 1.08);
  assert.ok(P.errorPct(P.estimate(cal, read(sim, 10)).kappa, 10) > 15);
  const again = P.retare(cal, read(sim, 0));
  assert.ok(P.errorPct(P.estimate(again, read(sim, 10)).kappa, 10) < 1);
  assert.match(P.retare(cal, read(sim, 40)).error, /평평/);
});
test('문제가 있는 보정은 이유를 알려 준다', () => {
  assert.match(P.calibrate(null).error, /측정 자료 형식/);
  assert.match(P.calibrate([null]).error, /측정 자료 형식/);
  assert.match(P.calibrate([{ kappa: 1, mv: [1200, 1300] }]).error, /측정 자료 형식/);
  assert.match(P.calibrate([{ kappa: Infinity, mv: [1200, 1300, 1400] }]).error, /측정 자료 형식/);
  const sim = new P.SimPaper({ repeat: 0, noiseMv: 0 }), pts = points(sim, 1);
  assert.match(P.calibrate(pts.slice(0, 2)).error, /평평/); assert.match(P.calibrate(pts.slice(1)).error, /평평/);
  assert.match(P.calibrate(pts.map(p => ({ ...p, mv: [p.mv[0], 1500, p.mv[2]] }))).error, /S2이 굽힘에 거의/);
  assert.match(P.calibrate(pts.map(p => ({ ...p, mv: [p.mv[0], 3300, p.mv[2]] }))).error, /끊긴/);
  const swap = structuredClone(pts); [swap[1].mv, swap[2].mv] = [swap[2].mv, swap[1].mv];
  assert.match(P.calibrate(swap).error, /순서대로/);
});
test('잘못된 상태를 구분한다', () => {
  const sim = new P.SimPaper({ repeat: 0, noiseMv: 0 }), cal = P.calibrate(points(sim)), flat = read(sim, 0), bent = read(sim, 20);
  assert.deepEqual(P.estimate(cal, [flat[0], 3300, 10]), { state: 'sensor', bad: [2, 3] });
  assert.equal(P.estimate(cal, [flat[0], bent[1], flat[2]]).state, 'uneven');
  assert.equal(P.estimate(cal, read(sim, 32)).state, 'range');
  assert.equal(P.estimate(cal, flat.map(x => x * 0.93)).state, 'reverse');
});
test('시험 판정은 미리 정한 기준을 따른다', () => {
  const make = (e, flat = 0.1) => [...P.RADII.flatMap((r, i) => [1, 2].map(() => ({ nominal: r, ref: P.kappaOf(r), est: P.kappaOf(r) * (1 + e[i] / 100) }))), { nominal: 0, ref: 0, est: -flat }];
  assert.equal(P.summarize(make([5, 5, 5, 5])).verdict, 'pass'); assert.equal(P.summarize(make([2, 2, 2, 20])).verdict, 'partial');
  assert.equal(P.summarize(make([12, 12, 12, 12])).verdict, 'fail'); assert.equal(P.summarize(make([5, 5, 5, 5], 0.8)).verdict, 'partial');
  assert.equal(P.summarize([]).verdict, 'unfinished');
  assert.ok(Math.abs(P.summarize(make([2, 4, 6, 8])).total - 5) < 1e-9);
});
test('순서를 섞어도 개수는 같다', () => {
  const o = P.shuffled(10); assert.equal(o.length, 50); for (const r of [0, ...P.RADII]) assert.equal(o.filter(x => x === r).length, 10);
});
test('CSV는 측정 계획서의 열과 같고, 연습 자료는 표시한다', () => {
  const t = { date: '2026-12-23', set: 'evaluation', order: 1, nominal: 10, radius: 10.02, mv: [1, 2, 3], ref: 9.98, est: 10.5, sim: true };
  const [h, a, b] = P.trialsCsv([t, { ...t, nominal: 0, ref: 0, sim: false }]).split('\n');
  assert.equal(h.split(',').length, 14); assert.equal(a.split(',').length, 14); assert.equal(b.split(',').length, 14);
  assert.match(a, /simulation/); assert.doesNotMatch(b, /simulation/); assert.match(b, /,flat,,/);
});
