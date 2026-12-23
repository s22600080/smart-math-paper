// 부품을 사기 전 계산: 센서 길이와 되풀이 오차에 따라 목표(평균 오차 10%)가 가능한지 어림한다. 측정 결과가 아니다.
// 가정: 저항이 굽은 각도에 비례하고 180도에서 2배(데이터시트의 최소값), 3개 센서의 오차는 서로 무관
await import('../app/core.js');
const P = globalThis.Paper;
const rows = [];
for (const lengthMm of [55, 95]) for (const repeat of [0.005, 0.01, 0.02]) {
  const E = [], r20 = [], pass = [];
  for (let run = 0; run < 200; run++) {
    const sim = new P.SimPaper({ lengthMm, repeat, noiseMv: 0 });
    const read = r => { sim.kappa = P.kappaOf(r); sim.reseat(); return sim.read(); };
    const cal = P.calibrate([0, ...P.RADII].flatMap(r => Array.from({ length: 5 }, () => ({ kappa: P.kappaOf(r), mv: read(r) }))));
    if (cal.error) { pass.push(0); continue; }
    const s = P.summarize(P.shuffled(10).map(r => ({ nominal: r, ref: P.kappaOf(r), est: P.estimate(cal, read(r)).kappa })));
    E.push(s.total); r20.push(s.groups[3].mean); pass.push(s.total <= 10 ? 1 : 0);
  }
  rows.push({ '센서 길이(mm)': lengthMm, '되풀이 오차': repeat * 100 + '%', '평균 오차': E.length ? P.mean(E).toFixed(1) + '%' : '-', '20cm 오차': r20.length ? P.mean(r20).toFixed(1) + '%' : '-', '10% 이하일 확률': Math.round(P.mean(pass) * 100) + '%' });
}
console.table(rows);
