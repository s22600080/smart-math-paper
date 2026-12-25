// 오늘의 문제와 도전 과제. 화면과 떨어져 있어 kit/test/quiz.test.mjs로 시험한다.
(function (root) {
'use strict';
const M = root.Models ?? (typeof require === 'function' ? require('../app/models.js') : null);
const { round, abs, floor } = Math;

/* 같은 날에는 누구에게나 같은 문제가 나오게 날짜로 섞는다 */
function dice(text) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, h | 1); h ^= h + Math.imul(h ^ h >>> 7, h | 61); return ((h ^ h >>> 14) >>> 0) / 4294967296; }; }
const sg = x => x < 0 ? `(${x})` : `${x}`;
const num = x => String(+x.toFixed(3));

/* 문제 하나: ask 질문, options 보기, answer 정답 번호, why 풀이, topic 만져 볼 곳. bend면 종이를 직접 구부린다(목표 곡률 /m). */
function choice(r, ask, right, wrong, why, topic) {
  const options = [right, ...new Set(wrong.filter(x => x !== right))].slice(0, 4);
  for (let i = options.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
  return { ask, options, answer: options.indexOf(right), why, topic };
}
const pick = (r, a) => a[floor(r() * a.length)];
const KINDS = {
  bend(r) { const R = pick(r, [5, 6, 8, 10, 12, 15, 20]); return { bend: 100 / R, ask: `반지름 ${R} cm 원통에 꼭 감기는 만큼 구부려 보세요.`, why: `곡률은 1 ÷ 반지름이에요. ${R} cm는 ${R / 100} m라서 곡률은 ${num(round(1000 / R) / 10)} /m쯤이에요.`, topic: 'surface' }; },
  half(r) { const a = 5 * (2 + floor(r() * 7)); return choice(r, `종이의 왼쪽 ${a}%를 세로 선으로 접어 넘겼어요. 한 겹으로 남는 부분은 처음 종이의 몇 %일까요?`, `${100 - 2 * a}%`, [`${100 - a}%`, `${a}%`, `${2 * a}%`, `${50 - a / 2}%`], `넘긴 ${a}%가 그 옆 ${a}%를 덮어요. 그래서 100 − ${a} − ${a} = ${100 - 2 * a}%만 한 겹이에요.`, 'fold'); },
  layers(r) { const n = 2 + floor(r() * 4); return choice(r, `종이를 반으로 접기를 ${n}번 되풀이했어요. 몇 겹이 됐을까요?`, `${2 ** n}겹`, [`${2 * n}겹`, `${n * n + 1}겹`, `${2 ** (n + 1)}겹`, `${n + 2}겹`], `접을 때마다 두 배가 돼요. 2를 ${n}번 곱하면 ${2 ** n}이에요.`, 'fold'); },
  mirror(r) { return choice(r, '접는 선이 대칭축이 되는 때는 언제일까요?', '접었을 때 두 부분이 꼭 맞게 겹칠 때', ['두 부분의 넓이가 같을 때는 언제나', '선이 종이의 가운데를 지날 때는 언제나', '선이 비스듬할 때'], '넓이가 같아도 모양이 어긋나면 겹치지 않아요. 기울여서 가운데를 접어 보면 알 수 있어요.', 'fold'); },
  kappa(r) { const R = pick(r, [4, 5, 8, 10, 20, 25]); return choice(r, `반지름이 ${R} cm인 원통이에요. 곡률은 얼마일까요?`, `${num(100 / R)} /m`, [`${num(R / 100)} /m`, `${R} /m`, `${num(50 / R)} /m`, `${num(200 / R)} /m`], `${R} cm = ${R / 100} m이고, 1 ÷ ${R / 100} = ${num(100 / R)}이에요.`, 'surface'); },
  times(r) { const a = pick(r, [12, 20, 24, 30]), k = pick(r, [2, 3, 4]); return choice(r, `원통의 반지름이 ${a} cm에서 ${num(a / k)} cm로 줄었어요. 곡률은 몇 배가 될까요?`, `${k}배`, [`1/${k}배`, `${k * k}배`, '그대로', `${2 * k}배`], `곡률은 반지름에 반비례해요. 반지름이 1/${k}이 되면 곡률은 ${k}배예요.`, 'surface'); },
  arc(r) { const R = pick(r, [5, 10, 15]), d = pick(r, [90, 120, 180]); const L = round(2 * Math.PI * R * d / 360 * 10) / 10; return choice(r, `반지름 ${R} cm 원통을 ${d}도만큼 감싸려면 종이가 몇 cm 필요할까요?`, `${L.toFixed(1)} cm`, [`${(L * 2).toFixed(1)} cm`, `${(L / 2).toFixed(1)} cm`, `${(R * d / 90).toFixed(1)} cm`, `${(L * 1.5).toFixed(1)} cm`], `둘레 2π × ${R}의 ${d}/360이라서 약 ${L.toFixed(1)} cm예요.`, 'surface'); },
  flatK(r) { return choice(r, '평평한 종이를 찢거나 늘리지 않고 만들 수 있는 것은 무엇일까요?', pick(r, ['원통의 옆면', '원뿔의 옆면']), ['공의 겉면', '말안장 모양', '도넛의 겉면'], '종이는 어떻게 굽혀도 가우스 곡률이 0이에요. 원통과 원뿔의 옆면은 0이지만 공, 말안장, 도넛은 0이 아니에요.', 'surface'); },
  signK(r) { const [q, a, why] = pick(r, [['말안장', '음수', '한쪽은 위로, 다른 쪽은 아래로 휘어서 두 곡률의 부호가 달라요. 곱하면 음수예요.'], ['공', '양수', '어느 방향으로나 같은 쪽으로 휘어서 곱하면 양수예요.'], ['원통', '0', '곧은 방향의 곡률이 0이라서 곱하면 0이에요.']]); return choice(r, `${q}의 가우스 곡률은 어떤 값일까요?`, a, ['양수', '음수', '0', '알 수 없다'].filter(x => x !== a), why, 'surface'); },
  det(r) { const v = () => floor(r() * 5) - 1; let a, b, c, d; do { [a, b, c, d] = [v(), v(), v(), v()]; } while (a * d - b * c === 0 && r() < 0.8); const D = a * d - b * c; return choice(r, `행렬 (${a}, ${b} ; ${c}, ${d})로 종이를 바꿨어요. 넓이는 몇 배가 될까요?`, `${abs(D)}배`, [`${abs(a * d + b * c)}배`, `${abs(a + d)}배`, `${abs(D) + 1}배`, `${abs(D) + 2}배`], `행렬식은 ${a}×${sg(d)} − ${sg(b)}×${sg(c)} = ${D}이고, 넓이는 그 절댓값만큼 배가 돼요.${D < 0 ? ' 음수라서 뒤집히기도 해요.' : ''}`, 'matrix'); },
  eigen(r) { return choice(r, '90도 돌리는 변환에서, 방향이 그대로인 화살표는 몇 방향일까요? (영벡터 빼고)', '없다', ['1방향', '2방향', '모든 방향'], '모두 90도씩 돌아가요. 그래서 실수 고윳값이 없어요.', 'matrix'); },
  mobius(r) { const n = 1 + floor(r() * 5); return choice(r, `종이띠를 반 바퀴씩 ${n}번 꼬아서 이어 붙였어요. 면은 몇 개일까요?`, n % 2 ? '1개' : '2개', [n % 2 ? '2개' : '1개', '3개'], n % 2 ? '홀수 번 꼬면 앞뒤가 이어져서 면이 하나예요.' : '짝수 번 꼬면 안쪽과 바깥쪽이 따로 있어요.', 'mobius'); },
  cut(r) { return choice(r, '뫼비우스 띠를 가운데 선을 따라 끝까지 자르면 어떻게 될까요?', '더 긴 고리 하나', ['뫼비우스 띠 두 개', '떨어진 고리 두 개', '평평한 띠 하나'], '가장자리가 하나로 이어져 있어서 두 조각으로 나뉘지 않아요. 두 번 꼬인 긴 고리 하나가 돼요. 종이로 해 보세요.', 'mobius'); },
  klein(r) { return choice(r, '클라인 병의 가장자리는 몇 개일까요?', '0개', ['1개', '2개', '셀 수 없이 많다'], '면은 하나인데 가장자리가 없어요. 그래서 안과 밖을 나눌 수 없어요.', 'klein'); },
  poly(r) { const [k, name] = pick(r, [['cube', '정팔포체(4차원 정육면체)'], ['simplex', '정오포체'], ['cross', '정십육포체']]), p = M.polytope(k), [w, n] = pick(r, [['꼭짓점', p.v.length], ['모서리', p.edges.length], ['면', p.faces.length]]); return choice(r, `${name}의 ${w}은 몇 개일까요?`.replace('모서리은', '모서리는'), `${n}개`, [p.v.length, p.edges.length, p.faces.length, n + 4, n * 2].filter(x => x !== n).map(x => `${x}개`), `꼭짓점 ${p.v.length}개, 모서리 ${p.edges.length}개, 면 ${p.faces.length}개예요. 돌려 보면서 세어 볼 수 있어요.`, 'four'); },
};
const LEVELS = [
  { name: '초등·중등', kinds: ['bend', 'half', 'layers', 'mirror', 'mobius', 'arc', 'cut'] },
  { name: '고등', kinds: ['bend', 'kappa', 'times', 'arc', 'half', 'flatK', 'mobius', 'det'] },
  { name: '대학·호기심', kinds: ['bend', 'signK', 'flatK', 'det', 'eigen', 'poly', 'klein', 'cut', 'kappa'] },
];
/* 하루 다섯 문제. 구부리기 하나는 꼭 들어간다. */
function daily(day, level) {
  const r = dice(day + '/' + level), rest = LEVELS[level].kinds.filter(k => k !== 'bend');
  for (let i = rest.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return ['bend', ...rest.slice(0, 4)].map(k => ({ kind: k, ...KINDS[k](r) }));
}

/* 도전 과제: 만지기 화면의 상태(t 막대, v 조절값, m 모형, b 블록, seen 지금까지 본 것)를 보고 스스로 알아챈다 */
const joined = t => t > 0.995;
const GOALS = [
  { id: 'fold-same', topic: 'fold', text: '두 부분이 꼭 맞게 겹치도록 접기', ok: (t, [a, b]) => a === 50 && b === 0 && t > 0.97 },
  { id: 'fold-half', topic: 'fold', text: '넓이는 반반인데 겹치지는 않게 접기', ok: (t, [a, b]) => abs(b) >= 5 && t > 0.97 && abs(M.foldShare(a / 100 - 0.5, b * Math.PI / 180) - 0.5) < 0.006 },
  { id: 'fold-quarter', topic: 'fold', text: '비스듬한 선으로 왼쪽을 정확히 25%로 만들기', ok: (t, [a, b]) => abs(b) >= 5 && abs(M.foldShare(a / 100 - 0.5, b * Math.PI / 180) - 0.25) < 0.006 },
  { id: 'surf-paper', topic: 'surface', text: '종이로 만들 수 있는 곡면 두 가지 찾기', ok: (t, [s], m, b, seen) => { if (t > 0.3 && s < 2) seen.add('paper' + s); return seen.has('paper0') && seen.has('paper1'); } },
  { id: 'surf-minus', topic: 'surface', text: '가우스 곡률을 −10보다 작게 만들기', ok: (t, v, m) => M.curvature(m.surf, 0.5, 0.5).K < -10 },
  { id: 'surf-plus', topic: 'surface', text: '가우스 곡률을 5보다 크게 만들기', ok: (t, v, m) => M.curvature(m.surf, 0.5, 0.5).K > 5 },
  { id: 'mat-keep', topic: 'matrix', text: '모양은 바뀌는데 넓이는 그대로인 변환', ok: (t, v) => t > 0.99 && abs(M.analyze(v).det - 1) < 0.02 && (abs(v[0] - 1) > 0.05 || abs(v[3] - 1) > 0.05) },
  { id: 'mat-flat', topic: 'matrix', text: '종이를 한 줄로 눌러 버리기', ok: (t, v) => t > 0.99 && abs(M.analyze(v).det) < 0.005 },
  { id: 'mat-flip', topic: 'matrix', text: '종이를 뒤집기', ok: (t, v) => t > 0.99 && M.analyze(v).det < -0.2 },
  { id: 'mat-spin', topic: 'matrix', text: '방향이 그대로인 화살표가 없게 만들기', ok: (t, v) => t > 0.99 && !M.analyze(v).eigen.length },
  { id: 'mob-one', topic: 'mobius', text: '면이 하나뿐인 띠 만들기', ok: (t, [k]) => joined(t) && k === 1 },
  { id: 'mob-three', topic: 'mobius', text: '세 번 꼬아서 면이 하나인 띠 만들기', ok: (t, [k]) => joined(t) && k === 3 },
  { id: 'klein-in', topic: 'klein', text: '클라인 병을 반쯤 잘라 안을 들여다보기', ok: t => t < 0.55 },
  { id: 'four-slice', topic: 'four', text: '4차원 정육면체를 잘라 모서리가 12개보다 많은 입체 찾기', ok: (t, [k, mode], m) => k === 0 && mode === 1 && m.lines.length > 12 },
  { id: 'four-24', topic: 'four', text: '정이십사포체를 반 바퀴 넘게 돌려 보기', ok: (t, [k, mode]) => k === 3 && !mode && t > 0.6 },
  { id: 'make-real', topic: 'blocks', text: '진짜 종이로 만들 수 있는 모양을 블록 3개로', ok: (t, v, m, b) => b.length >= 3 && M.makeable(b) },
  { id: 'make-screen', topic: 'blocks', text: '화면에서만 만들 수 있는 모양 만들기', ok: (t, v, m, b) => b.length > 0 && M.stretch(M.build(b, 1)) >= 0.02 },
];
/* 이어서 한 날 수. 오늘 아직 안 했으면 어제까지를 센다. */
function streak(days, today) {
  const has = new Set(days), d = new Date(today + 'T12:00:00Z'), key = () => d.toISOString().slice(0, 10); let n = 0;
  if (!has.has(key())) d.setUTCDate(d.getUTCDate() - 1);
  while (has.has(key())) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}
root.Quiz = { daily, LEVELS, KINDS, GOALS, streak };
if (typeof module !== 'undefined') module.exports = root.Quiz;
})(globalThis);
