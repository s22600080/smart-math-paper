// 탐구 공간의 수학 부분. 화면과 떨어져 있어 kit/test/models.test.mjs로 시험한다.
// 종이 좌표: x는 가로(-0.5~0.5), y는 세로(-0.35~0.35). 길이 1이 A4 긴 쪽이다.
(function (root) {
'use strict';
const { sin, cos, PI, abs, sqrt } = Math, HALF = 0.35;
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), len = a => sqrt(dot(a, a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/* 종이를 바꾸는 동작 하나하나. 점 [x,y,z]를 받아 새 점을 준다. keep: 종이를 늘리지 않는 동작 */
const rollX = k => ([x, y, z]) => abs(k) < 1e-6 ? [x, y, z] : [sin(k * x) * (1 / k + z), y, cos(k * x) * (1 / k + z) - 1 / k];
const rollY = k => ([x, y, z]) => { const [a, , c] = rollX(k)([y, 0, z]); return [x, a, c]; };
const twist = t => ([x, y, z]) => [x, y * cos(t * x) - z * sin(t * x), y * sin(t * x) + z * cos(t * x)];
/* 접는 선: (at, 0)을 지나고 세로에서 tilt만큼 기울어진 선. 오른쪽 부분을 angle만큼 들어 접는다. */
const fold = (at, tilt, angle) => p => {
  const d = [sin(tilt), cos(tilt), 0], n = [cos(tilt), -sin(tilt), 0], v = [p[0] - at, p[1], p[2]], side = dot(v, n);
  if (side <= 0) return p;
  const c = dot(v, d), h = v[2], a = min(angle, PI - 0.012), s2 = side * cos(a) - h * sin(a), h2 = side * sin(a) + h * cos(a);
  return [at + d[0] * c + n[0] * s2, d[1] * c + n[1] * s2, h2];
};
const min = Math.min;
const saddle = a => ([x, y, z]) => [x, y, z + a * (x * x - y * y) / 2];
const dome = a => ([x, y, z]) => [x, y, z - a * (x * x + y * y) / 2];
const matrix = m => ([x, y, z]) => [m[0] * x + m[1] * y, m[2] * x + m[3] * y, z];
/* 원뿔: 종이 아래쪽 바깥의 꼭짓점을 중심으로 말아 올린다. s=1이면 평평, 작을수록 뾰족하다. */
const cone = s => ([x, y]) => { const r = sqrt(x * x + (y + 0.6) ** 2), f = Math.atan2(x, y + 0.6), h = sqrt(1 - s * s); return [r * s * sin(f / s), r * h - 0.6 * h, r * s * cos(f / s) - 0.6 * s]; };
/* 띠: 길이를 지키며 고리로 말고, 도는 동안 반 바퀴씩 turns번 꼰다. */
const band = (join, turns) => (u, v) => {
  const L = 1, t = (u - 0.5) * 2 * PI * join, R = L / (2 * PI * max(join, 1e-4)), w = (v - 0.5) * 0.2, a = (u - 0.5) * PI * turns * join;
  return [(R + w * sin(a)) * sin(t), w * cos(a), (R + w * sin(a)) * cos(t) - R + R * join];
};
const max = Math.max;
const klein = (u, v) => { u *= 2 * PI; v *= 2 * PI; const r = 4 * (1 - cos(u) / 2); let x, y; if (u < PI) { x = 6 * cos(u) * (1 + sin(u)) + r * cos(u) * cos(v); y = 16 * sin(u) + r * sin(u) * cos(v); } else { x = 6 * cos(u) * (1 + sin(u)) + r * cos(v + PI); y = 16 * sin(u); } return [x / 36, r * sin(v) / 36, y / 36]; };
const sheet = f => (u, v) => f([u - 0.5, (v - 0.5) * 2 * HALF, 0]);

/* 가우스 곡률 K와 평균 곡률 H를 수치로 구한다 */
function curvature(S, u, v) {
  const h = 1e-3, c = S(u, v), d = (a, b, k) => a.map((x, i) => (x - b[i]) / k);
  const up = S(u + h, v), um = S(u - h, v), vp = S(u, v + h), vm = S(u, v - h), Su = d(up, um, 2 * h), Sv = d(vp, vm, 2 * h);
  const uu = up.map((x, i) => (x - 2 * c[i] + um[i]) / h ** 2), vv = vp.map((x, i) => (x - 2 * c[i] + vm[i]) / h ** 2);
  const pp = S(u + h, v + h), pm = S(u + h, v - h), mp = S(u - h, v + h), mm = S(u - h, v - h), uv = pp.map((x, i) => (x - pm[i] - mp[i] + mm[i]) / (4 * h * h));
  const n0 = cross(Su, Sv), A = len(n0); if (A < 1e-9) return { K: 0, H: 0 };
  const n = n0.map(x => x / A), E = dot(Su, Su), F = dot(Su, Sv), G = dot(Sv, Sv), e = dot(uu, n), f = dot(uv, n), g = dot(vv, n), D = E * G - F * F;
  return { K: (e * g - f * f) / D, H: (e * G - 2 * f * F + g * E) / (2 * D) };
}
/* 종이를 얼마나 늘려야 하는지: 작은 네모들의 변과 대각선 길이가 바뀐 비율. 접는 선에 걸린 칸(전체의 5% 이하)은 짧아 보이므로 위쪽 10%는 뺀다. */
function stretch(S, W = 1, Hh = 2 * HALF) {
  const all = []; const N = 24, h = 1 / 400;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) for (const [a, b] of [[h, 0], [0, h], [h, h], [h, -h]]) {
    const u = i / N + 0.0007, v = j / N + 0.0007, flat = sqrt((a * W) ** 2 + (b * Hh) ** 2); all.push(abs(len(sub(S(u + a, v + b), S(u, v))) / flat - 1));
  }
  all.sort((a, b) => a - b); return all[Math.floor(all.length * 0.9)];
}
/* 접는 선 왼쪽이 전체에서 차지하는 비율 */
function foldShare(at, tilt) {
  const n = [cos(tilt), -sin(tilt)], side = p => (p[0] - at) * n[0] + p[1] * n[1], q = [[-0.5, -HALF], [0.5, -HALF], [0.5, HALF], [-0.5, HALF]], out = [];
  q.forEach((a, i) => { const b = q[(i + 1) % 4], s = side(a), t = side(b); if (s <= 0) out.push(a); if (s * t < 0) out.push(a.map((x, k) => x + (b[k] - x) * s / (s - t))); });
  return abs(out.reduce((s, a, i) => { const b = out[(i + 1) % out.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2 / (2 * HALF);
}

/* 4차원 도형: 꼭짓점, 모서리, 면(2차원) */
function polytope(kind) {
  let v = [];
  const signs = n => n ? signs(n - 1).flatMap(a => [[...a, -1], [...a, 1]]) : [[]];
  if (kind === 'cube') v = signs(4);
  if (kind === 'cross') for (let i = 0; i < 4; i++) for (const s of [-1, 1]) v.push([0, 0, 0, 0].map((_, k) => k === i ? s : 0));
  if (kind === 'simplex') { const r = sqrt(5); v = [[1, 1, 1, -1 / r], [1, -1, -1, -1 / r], [-1, 1, -1, -1 / r], [-1, -1, 1, -1 / r], [0, 0, 0, 4 / r]]; }
  if (kind === 'c24') for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) for (const s of [-1, 1]) for (const t of [-1, 1]) v.push([0, 0, 0, 0].map((_, k) => k === i ? s : k === j ? t : 0));
  const big = max(...v.map(len)); v = v.map(p => p.map(x => x / big));
  const D = v.map(a => v.map(b => len(sub(a, b)))), e0 = min(...D.flat().filter(x => x > 1e-6)), on = (i, j) => abs(D[i][j] - e0) < 1e-6, edges = [], faces = [];
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (on(i, j)) edges.push([i, j]);
  for (const [i, j] of edges) for (let k = 0; k < v.length; k++) {
    if (kind !== 'cube') { if (k > j && on(i, k) && on(j, k)) faces.push([i, j, k]); continue; }
    if (k === i || !on(j, k)) continue;
    for (let m = i + 1; m < v.length; m++) if (m !== j && on(k, m) && on(m, i) && i < k && j < m) faces.push([i, j, k, m]);
  }
  return { v, edges, faces };
}
const rotate4 = (p, a, b) => { const [x, y, z, w] = p, x1 = x * cos(a) - w * sin(a), w1 = x * sin(a) + w * cos(a); return [x1, y, z * cos(b) - w1 * sin(b), z * sin(b) + w1 * cos(b)]; };
const project4 = p => { const f = 1.9 / (2.6 - p[3]); return p.slice(0, 3).map(x => x * f * 0.62); };
/* 3차원 공간 w=c로 자른 단면의 모서리들 */
function slice4(v, faces, c) {
  const out = [];
  for (const f of faces) {
    const pts = f.flatMap((i, k) => { const a = v[i], b = v[f[(k + 1) % f.length]], s = a[3] - c, t = b[3] - c; return s * t < 0 ? [a.slice(0, 3).map((x, q) => x + (b[q] - x) * s / (s - t))] : []; });
    if (pts.length === 2) out.push(pts);
  }
  return out;
}

/* 블록: 종이에 차례로 하는 동작 */
const BLOCKS = {
  rollX: { name: '가로로 말기', args: [['얼마나 (도)', 0, 360, 180]], make: ([d], t) => rollX(d * t * PI / 180), say: ([d]) => `종이의 짧은 변과 나란한 원통에 대고, 끝에서 끝까지 ${d}도가 되게 말아요.` },
  rollY: { name: '세로로 말기', args: [['얼마나 (도)', 0, 360, 120]], make: ([d], t) => rollY(d * t * PI / 180 / (2 * HALF)), say: ([d]) => `종이의 긴 변과 나란한 원통에 대고, 끝에서 끝까지 ${d}도가 되게 말아요.` },
  fold: { name: '접기', args: [['접는 자리 (%)', 5, 95, 50], ['선 기울기 (도)', -60, 60, 0], ['접는 각도 (도)', 0, 180, 90]], make: ([a, b, d], t) => fold(a / 100 - 0.5, b * PI / 180, d * t * PI / 180), say: ([a, b, d]) => `왼쪽에서 ${(a * 0.297).toFixed(1)} cm 되는 곳을 지나고 세로에서 ${b}도 기울어진 선을 따라 ${d}도 접어요.`, crease: true },
  twist: { name: '비틀기', args: [['얼마나 (도)', -180, 180, 90]], make: ([d], t) => twist(d * t * PI / 180) },
  saddle: { name: '안장처럼 휘기', args: [['세기', 1, 6, 3]], make: ([a], t) => saddle(a * t) },
  dome: { name: '볼록하게 부풀리기', args: [['세기', 1, 5, 2.5]], make: ([a], t) => dome(a * t) },
  scale: { name: '늘이기', args: [['가로 (배)', 0.2, 2, 1.5], ['세로 (배)', 0.2, 2, 1]], make: ([a, b], t) => matrix([1 + (a - 1) * t, 0, 0, 1 + (b - 1) * t]) },
  shear: { name: '밀기', args: [['얼마나', -1.5, 1.5, 0.5]], make: ([a], t) => matrix([1, a * t, 0, 1]) },
};
/* 잇달아 나오는 접기는 종이 위에 그은 선을 기준으로 한다. 오른쪽 선부터 접어야 왼쪽 선이 제자리에 있다. */
function inOrder(list) {
  const out = []; let run = [];
  for (const b of [...list, null]) { if (b?.type === 'fold') run.push(b); else { out.push(...run.sort((x, y) => y.args[0] - x.args[0])); run = []; if (b) out.push(b); } }
  return out;
}
/* 진짜 종이로 그대로 따라 할 수 있는가: 한 번 말거나, 서로 만나지 않는 선들을 접는 경우만 안내한다 */
function makeable(list) {
  if (list.length === 1) return !!BLOCKS[list[0].type].say;
  if (!list.length || !list.every(b => b.type === 'fold')) return false;
  const ends = list.map(b => [1, -1].map(s => b.args[0] / 100 + s * HALF * Math.tan(b.args[1] * PI / 180))).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  return ends.every((e, i) => !i || (e[0] - ends[i - 1][0] > 0.01 && e[1] - ends[i - 1][1] > 0.01));
}
const build = (list, t = 1) => { const f = inOrder(list).map(b => BLOCKS[b.type].make(b.args, t)); return sheet(p => f.reduce((q, g) => g(q), p)); };
/* 남이 준 글자도 믿지 않고 하나씩 확인한다 */
function readBlocks(text) {
  let a; try { a = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(a) || !a.length || a.length > 12) return null;
  const out = [];
  for (const b of a) {
    const def = b && Object.hasOwn(BLOCKS, b.type) ? BLOCKS[b.type] : null; if (!def || !Array.isArray(b.args) || b.args.length !== def.args.length || !b.args.every(Number.isFinite)) return null;
    out.push({ type: b.type, args: b.args.map((x, i) => max(def.args[i][1], min(def.args[i][2], x))) });
  }
  return out;
}
/* 실제 크기(A4) 접는 선 도면 */
function creaseSvg(list) {
  const W = 297, H = 210, lines = list.filter(b => b.type === 'fold').map((b, i) => { const [a, t] = b.args, x = a * W / 100, d = Math.tan(t * PI / 180) * H / 2; return `<line x1="${(x + d).toFixed(2)}" y1="0" x2="${(x - d).toFixed(2)}" y2="${H}" stroke="#000" stroke-width="0.4" stroke-dasharray="3 2"/><text x="${(x + 2).toFixed(2)}" y="${H / 2}" font-size="6" font-family="sans-serif">${i + 1}: ${b.args[2]}°</text>`; });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}"><rect x="0.2" y="0.2" width="${W - 0.4}" height="${H - 0.4}" fill="none" stroke="#999" stroke-width="0.3"/>${lines.join('')}</svg>`;
}
/* 2x2 행렬: 넓이 배율과 방향이 안 바뀌는 축 */
function analyze(m) {
  const det = m[0] * m[3] - m[1] * m[2], tr = m[0] + m[3], q = tr * tr / 4 - det;
  return { det, eigen: q < -1e-9 ? [] : [tr / 2 + sqrt(max(0, q)), tr / 2 - sqrt(max(0, q))] };
}
root.Models = { HALF, sheet, rollX, rollY, twist, fold, saddle, dome, cone, matrix, band, klein, curvature, stretch, foldShare, polytope, rotate4, project4, slice4, BLOCKS, build, makeable, readBlocks, creaseSvg, analyze };
})(globalThis);
