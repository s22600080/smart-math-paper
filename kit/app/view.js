// 모눈종이를 3D로 그린다. 종이는 늘어나지 않으므로 길이를 지키며 반지름 1/κ인 원호가 된다.
(function (root) {
'use strict';
const L = 0.297, W = 0.21, PITCH = 0.62;
const at = (u, v, k) => { const s = (u - 0.5) * L, y = (v - 0.5) * W; return Math.abs(k) < 0.01 ? [s, y, 0] : [Math.sin(k * s) / k, y, -(1 - Math.cos(k * s)) / k]; };
// 센서 자리: hardware/templates.pdf와 같은 배치 [가로 시작, 끝, 세로 가운데]
// 기획 정리본 8-3: 세로 중심선 기준 위쪽 왼편 S1, 오른편 S2, 아래쪽 왼편 S3
const STRIPS = [[0.09, 0.41, 0.22], [0.59, 0.91, 0.22], [0.09, 0.41, 0.78]];
class PaperView {
  constructor(canvas) {
    this.disposed = false; this.cv = canvas; this.c = canvas.getContext('2d'); this.yaw = -0.55; this.k = 0; this.live = false; this.goal = null; this.strips = true;
    let drag = null;
    canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => { if (drag === null) return; this.turn((e.clientX - drag) * 0.006); drag = e.clientX; };
    canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
    canvas.onkeydown = e => { const d = { ArrowLeft: -0.12, ArrowRight: 0.12 }[e.key]; if (d) { e.preventDefault(); this.turn(d); } };
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(canvas);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.ro.disconnect();
    this.cv.onpointerdown = this.cv.onpointermove = this.cv.onpointerup = this.cv.onpointercancel = this.cv.onkeydown = null;
    this.cv.width = this.cv.height = 0;
  }
  turn(d) { this.yaw = Math.max(-1.15, Math.min(1.15, this.yaw + d)); this.draw(); }
  set(k, live) { this.k = k; this.live = live; this.draw(); }
  /* 목표 모양: 점선으로 겹쳐 보여 준다 */
  aim(k) { this.goal = k; this.draw(); }
  draw() {
    if (this.disposed) return;
    const { cv, c } = this, k = Math.max(-25, Math.min(27, this.k)), b = cv.getBoundingClientRect(), w = b.width, h = b.height;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) cv.width = Math.round(w * dpr);
    if (cv.height !== Math.round(h * dpr)) cv.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const end = at(0, 0, k)[2], low = Math.min(0, end), mid = end / 2, sc = Math.min(w / 0.35, h / 0.3);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    const proj = ([x, y, z0]) => { const z = z0 - mid, X = x * cy - y * sy, Y = x * sy + y * cy, d = Y * cp - z * sp, f = 1 / (1 + d * 1.1); return [w / 2 + X * sc * f, h / 2 - (Y * sp + z * cp) * sc * f, d]; };
    const path = a => { c.beginPath(); a.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); };
    const sh = []; for (let i = 0; i <= 30; i++) sh.push(proj([at(i / 30, 0, k)[0] + 0.012, -W / 2 - 0.006, low - 0.01])); for (let i = 30; i >= 0; i--) sh.push(proj([at(i / 30, 1, k)[0] + 0.012, W / 2 - 0.006, low - 0.01]));
    path(sh); c.fillStyle = '#17339c'; c.fill();
    if (this.live && k > 2) { const R = 1 / k - 0.001; c.save(); c.lineWidth = 2; c.strokeStyle = '#9db4ff'; c.setLineDash([5, 6]);
      for (const y of [-W / 2 - 0.012, W / 2 + 0.012]) { path(Array.from({ length: 61 }, (_, i) => { const a = i / 30 * Math.PI; return proj([Math.sin(a) * R, y, -1 / k + Math.cos(a) * R]); })); c.stroke(); } c.restore(); }
    if (this.goal != null) { c.save(); c.lineWidth = 3; c.strokeStyle = '#ffd23e'; c.setLineDash([8, 6]);
      for (const v of [0, 1]) { path(Array.from({ length: 41 }, (_, i) => proj(at(i / 40, v, this.goal)))); c.stroke(); } c.restore(); }
    const N = 60, q = [];
    for (let i = 0; i < N; i++) {
      const th = k * ((i + 0.5) / N - 0.5) * L, p = [at(i / N, 0, k), at((i + 1) / N, 0, k), at((i + 1) / N, 1, k), at(i / N, 1, k)].map(proj);
      const face = (p[1][0] - p[0][0]) * (p[3][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[3][0] - p[0][0]) < 0, lit = Math.max(0, Math.sin(th) * -0.45 + Math.cos(th) * 0.89);
      q.push({ i, p, face, v: face ? 0.72 + 0.28 * lit : 0.68 - 0.12 * lit, z: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4 });
    }
    q.sort((a, b2) => b2.z - a.z);
    const dim = this.live ? 1 : 0.72;
    for (const { i, p, face, v: v0 } of q) {
      const v = v0 * dim, col = `rgb(${255 * v | 0},${255 * v | 0},${Math.min(255, 262 * v + 4) | 0})`;
      path(p); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = col; c.lineWidth = 1; c.stroke();
      if (!face) continue;
      c.strokeStyle = '#7fa0f2';
      for (let j = 0; j <= 14; j++) { path([proj(at(i / N, j / 14, k)), proj(at((i + 1) / N, j / 14, k))]); c.globalAlpha = j % 7 ? 0.4 : 0.9; c.stroke(); }
      if (i % 3 === 0) { path([p[0], p[3]]); c.globalAlpha = i % 15 ? 0.35 : 0.9; c.stroke(); }
      c.globalAlpha = 1;
      for (const [a, b2, y] of this.strips ? STRIPS : []) { const u = (i + 0.5) / N; if (u < a || u > b2) continue;
        path([[i, y - 0.02], [i + 1, y - 0.02], [i + 1, y + 0.02], [i, y + 0.02]].map(([m, t]) => proj(at(m / N, t, k)))); c.closePath(); c.fillStyle = c.strokeStyle = this.live ? '#ff6a3d' : '#b0644c'; c.fill(); c.stroke(); }
    }
  }
}
root.PaperView = PaperView;
})(globalThis);
