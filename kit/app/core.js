// 계산 부분. 화면과 떨어져 있어 kit/test/core.test.mjs로 바로 시험한다.
(function (root) {
'use strict';
const VREF = 3300, LOW_MV = 50, HIGH_MV = 3000;
const RADII = [5, 10, 15, 20];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const quantile = (a, q) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };

/* 받은 자료 읽기: 형식은 firmware/smart-paper/paper_core.h와 같아야 한다 */
function parsePacket(v) {
  // Web Serial adapters and tests can hand this boundary null or a non-DataView.
  // Treat malformed input as a rejected packet instead of crashing the reader.
  if (!v || typeof v.byteLength !== 'number' || typeof v.getUint8 !== 'function' ||
      typeof v.getUint16 !== 'function' || typeof v.getUint32 !== 'function' ||
      v.byteLength < 16) return null;
  if (v.getUint8(0) !== 1) return null;
  return { faults: v.getUint8(1), seq: v.getUint16(2, true), ms: v.getUint32(4, true), mv: [8, 10, 12].map(o => v.getUint16(o, true)), echo: v.getUint16(14, true) };
}
function parseLine(line) {
  if (typeof line !== 'string') return null;
  const p = line.trim().split(',');
  if (p.length !== 9 || p[0] !== 'SMP' || p[1] !== '1') return null;
  const n = p.slice(2).map(Number);
  // SMP v1 fields mirror the firmware's unsigned wire types:
  // faults:u8, seq:u16, millis:u32, three ADC readings:u16, echo:u16.
  const max = [0xff, 0xffff, 0xffffffff, 0xffff, 0xffff, 0xffff, 0xffff];
  if (!n.every((x, i) => Number.isInteger(x) && x >= 0 && x <= max[i])) return null;
  return { faults: n[0], seq: n[1], ms: n[2], mv: n.slice(3, 6), echo: n[6] };
}

/* 전압 → 굽힘 센서 저항 ÷ 고정 저항. 고정 저항값을 몰라도 보정하면 상쇄된다. */
const ratio = mv => mv / (VREF - mv);
const broken = mv => !(mv >= LOW_MV && mv <= HIGH_MV);
/* 기준 곡률(1/m). 종이 두께가 있으면 가운데 면은 틀보다 두께의 절반만큼 바깥이다. */
const kappaOf = (radiusCm, thicknessMm = 0) => radiusCm === Infinity || radiusCm === 0 ? 0 : 100 / (radiusCm + thicknessMm / 20);
const radiusOf = kappa => Math.abs(kappa) < 0.2 ? Infinity : 100 / kappa;

/* 보정. points: [{kappa, mv:[3]}], 평면(0)과 서로 다른 반지름 2개 이상이 있어야 한다. */
function calibrate(points) {
  if (!Array.isArray(points) || !points.length ||
      points.some(p => !p || !Number.isFinite(p.kappa) || p.kappa < 0 ||
        !Array.isArray(p.mv) || p.mv.length !== 3 || !p.mv.every(Number.isFinite))) {
    return { error: '측정 자료 형식이 올바르지 않아요. 평평한 상태와 원통 측정값을 다시 확인해 주세요.' };
  }
  const groups = new Map();
  for (const p of points) {
    if (p.mv.some(broken)) return { error: '센서가 끊긴 측정이 섞여 있어요. 배선을 확인하고 다시 재 주세요.' };
    const key = p.kappa.toFixed(4);
    if (!groups.has(key)) groups.set(key, { kappa: p.kappa, r: [[], [], []] });
    p.mv.forEach((mv, i) => groups.get(key).r[i].push(ratio(mv)));
  }
  const g = [...groups.values()].sort((a, b) => a.kappa - b.kappa);
  if (g.length < 3 || g[0].kappa !== 0) return { error: '평평한 상태와 서로 다른 원통 두 개 이상을 재야 해요.' };
  const sensors = [];
  for (let i = 0; i < 3; i++) {
    const table = g.map(x => [mean(x.r[i]), x.kappa]);
    const span = table.at(-1)[0] - table[0][0];
    if (span / table[0][0] < 0.01) return { error: `센서 S${i + 1}이 굽힘에 거의 반응하지 않아요. 센서를 뒤집어 붙였는지, 끝이 떨어졌는지 확인해 주세요.` };
    for (let k = 1; k < table.length; k++) if (table[k][0] <= table[k - 1][0]) return { error: `센서 S${i + 1}의 값이 순서대로 커지지 않았어요. 원통에 꼭 붙여서 다시 재 주세요.` };
    // 같은 틀을 여러 번 쟀을 때 곡률로 얼마나 흔들리는지. 덜 흔들리는 센서를 더 믿는다.
    const wobble = Math.sqrt(mean(g.map((x, k) => (sd(x.r[i]) / slope(table, k)) ** 2)));
    sensors.push({ table, wobble, flat: table[0][0] });
  }
  const floor = 0.1, w = sensors.map(s => 1 / Math.max(floor, s.wobble) ** 2), sum = w.reduce((a, b) => a + b, 0);
  sensors.forEach((s, i) => { s.weight = w[i] / sum; });
  return { sensors, max: g.at(-1).kappa, count: points.length };
}
function slope(table, k) {
  const a = table[Math.max(0, k - 1)], b = table[Math.min(table.length - 1, k + 1)];
  return (b[0] - a[0]) / (b[1] - a[1]);
}
function lookup(table, r) {
  let k = 1;
  while (k < table.length - 1 && r > table[k][0]) k++;
  const [r0, k0] = table[k - 1], [r1, k1] = table[k];
  return k0 + (r - r0) / (r1 - r0) * (k1 - k0);
}
/* 평평한 상태를 다시 잡는다. 저항은 비율로 변하므로 곱해서 맞춘다. */
function retare(cal, mv) {
  if (mv.some(broken)) return { error: '센서가 끊겨 있어요. 배선을 확인해 주세요.' };
  const scale = mv.map((v, i) => cal.sensors[i].flat / ratio(v));
  if (scale.some(s => s < 0.7 || s > 1.43)) return { error: '보정할 때와 너무 달라요. 종이를 평평하게 놓았는지 확인하고, 맞다면 보정을 다시 해 주세요.' };
  return { ...cal, scale };
}
/* state: ok | sensor(끊김) | reverse(반대로 굽힘) | uneven(고르지 않음) | range(보정 범위 밖) */
function estimate(cal, mv) {
  const bad = mv.map((v, i) => broken(v) ? i + 1 : 0).filter(Boolean);
  if (bad.length) return { state: 'sensor', bad };
  const each = mv.map((v, i) => lookup(cal.sensors[i].table, ratio(v) * (cal.scale ? cal.scale[i] : 1)));
  const kappa = each.reduce((a, k, i) => a + k * cal.sensors[i].weight, 0);
  const spread = Math.max(...each) - Math.min(...each);
  let state = 'ok';
  if (kappa < -1.5) state = 'reverse';
  else if (spread > Math.max(4, 0.6 * kappa)) state = 'uneven';
  else if (kappa > cal.max * 1.25) state = 'range';
  return { state, kappa, each, spread };
}
const errorPct = (est, ref) => Math.abs(est - ref) / Math.abs(ref) * 100;

/* 정확도 시험: 곡률 단위는 모두 1/m. 기준은 docs/03-measurement-plan.md에서 미리 정한 값이다. */
const LIMIT = { error: 10, flat: 0.5, latency: 100 };
function summarize(trials) {
  const groups = RADII.map(r => {
    const t = trials.filter(x => x.nominal === r), e = t.map(x => errorPct(x.est, x.ref));
    return { radius: r, n: t.length, mean: e.length ? mean(e) : null, max: e.length ? Math.max(...e) : null };
  });
  const flat = trials.filter(x => x.nominal === 0).map(x => Math.abs(x.est));
  const done = groups.every(g => g.n) && flat.length > 0;
  const total = done ? mean(groups.map(g => g.mean)) : null, flatMean = flat.length ? mean(flat) : null;
  const over = groups.filter(g => g.mean !== null && g.mean > LIMIT.error).map(g => g.radius);
  let verdict = 'unfinished';
  if (done) verdict = total > LIMIT.error ? 'fail' : over.length || flatMean > LIMIT.flat ? 'partial' : 'pass';
  return { groups, flat: { n: flat.length, mean: flatMean }, total, over, verdict };
}
/* 순서를 섞는다. 같은 것이 몰리지 않게 한 바퀴씩 섞는다. */
function shuffled(perRadius, rnd = Math.random) {
  const out = [];
  for (let k = 0; k < perRadius; k++) {
    const a = [0, ...RADII];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    out.push(...a);
  }
  return out;
}
const cell = v => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function trialsCsv(rows) {
  const head = 'run_id,date,set,order_index,radius_nominal_cm,radius_measured_cm,s1_raw,s2_raw,s3_raw,kappa_true_per_m,kappa_est_per_m,error_pct,room_temp_c,notes';
  return [head, ...rows.map((t, i) => [i + 1, t.date, t.set, t.order, t.nominal || 'flat', t.nominal ? t.radius : '', ...t.mv.map(x => x.toFixed(1)), t.ref.toFixed(3),
    t.est === null || t.est === undefined ? '' : t.est.toFixed(3), t.nominal && t.est !== null && t.est !== undefined ? errorPct(t.est, t.ref).toFixed(2) : '', t.temp ?? '', t.sim ? 'simulation (not a measurement); raw=mV' : 'raw=mV'].map(cell).join(','))].join('\n') + '\n';
}

/* 부품이 없을 때 쓰는 가상 센서 종이. 저항이 굽은 각도에 비례해 늘고, 붙일 때마다 조금씩 다르다. */
class SimPaper {
  constructor({ lengthMm = 95, gainPerRad = 1 / Math.PI, repeat = 0.01, noiseMv = 1.5, rnd = Math.random } = {}) {
    Object.assign(this, { lengthMm, repeat, noiseMv, rnd, kappa: 0 });
    this.flatOhm = [21000, 27000, 24000]; this.gain = [0.94, 1.08, 1].map(g => g * gainPerRad); this.fixed = 47000;
    this.reseat();
  }
  normal() { return Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd()); }
  reseat() { this.wobble = [0, 0, 0].map(() => 1 + this.repeat * this.normal()); }
  read() {
    return this.flatOhm.map((r0, i) => {
      const angle = this.kappa * this.lengthMm / 1000, r = r0 * (1 + this.gain[i] * Math.max(0, angle) ** 1.05) * this.wobble[i];
      return Math.round(Math.max(0, VREF * r / (r + this.fixed) + this.noiseMv * this.normal()));
    });
  }
}
root.Paper = { RADII, LIMIT, mean, sd, quantile, parsePacket, parseLine, ratio, broken, kappaOf, radiusOf, calibrate, retare, estimate, errorPct, summarize, shuffled, trialsCsv, SimPaper };
})(typeof globalThis !== 'undefined' ? globalThis : this);
