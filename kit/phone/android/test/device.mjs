// 에뮬레이터에서 앱을 실제로 써 본다. CI가 부른다: node device.mjs 결과폴더
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { _android } from 'playwright-core';

const PKG = 'kr.paper.math', out = process.argv[2];
mkdirSync(out, { recursive: true });
const sh = (...a) => execFileSync('adb', ['shell', ...a], { encoding: 'utf8', maxBuffer: 1 << 27 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => writeFileSync(`${out}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
const focus = () => sh('dumpsys window | grep -E "mCurrentFocus|mFocusedApp"');
const mine = () => new RegExp(`mCurrentFocus.*${PKG.replaceAll('.', '\\.')}`).test(focus());
const until = async (what, fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다려도 안 됨: ${what}`); await wait(300); } };
const report = [];
let bad = 0;
const check = async (name, fn) => {
  try { const v = await fn(); report.push(`통과  ${name}${v ? ` (${v})` : ''}`); } catch (e) {
    bad += 1; report.push(`실패  ${name}: ${String(e.message).split('\n').slice(0, 4).join(' / ')}`);
    try { shot(`fail-${bad}`); } catch { /* 화면을 못 찍어도 계속 */ }
  }
  console.log(report.at(-1)); writeFileSync(`${out}/report.txt`, report.join('\n') + '\n');
};
const stop = (e) => { console.log(e); writeFileSync(`${out}/report.txt`, `${report.join('\n')}\n실패  중단: ${e.stack}\n`); process.exit(1); };
process.on('uncaughtException', stop); process.on('unhandledRejection', stop);
const [device] = await _android.devices();
sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0; settings put secure anr_show_background 0; settings put global hide_error_dialogs 1');
sh('cmd connectivity airplane-mode enable');
sh(`logcat -c; am force-stop ${PKG}; am start -W -n ${PKG}/.MainActivity`);
const attach = async () => (await device.webView({ pkg: PKG }, { timeout: 90000 })).page();
let page = await attach();
const errors = [];
const listen = () => page.on('pageerror', (e) => errors.push(e.message));
listen();
const text = () => page.evaluate(() => document.body.innerText).catch(() => '');
const has = (t) => until(t, async () => (await text()).includes(t));
const reopen = async () => {
  sh(`am force-stop ${PKG}`); await wait(2500); sh(`am start -W -n ${PKG}/.MainActivity`); await wait(2500);
  for (let k = 0; ; k += 1) { try { page = await attach(); await page.evaluate(() => document.title); break; } catch (e) { if (k > 6) throw e; await wait(1500); } }
  listen();
};
const tapText = (re) => {
  sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml');
  const m = sh('cat /sdcard/u.xml').match(new RegExp(`${re}[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i'));
  if (!m) throw new Error(`화면에 없음: ${re}`);
  sh(`input tap ${(+m[1] + +m[3]) / 2} ${(+m[2] + +m[4]) / 2}`);
};
const slide = (sel, v) => page.evaluate(([s, x]) => { const r = document.querySelector(s); r.value = x; r.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);

await check('비행기 모드에서 첫 화면', async () => { await has('종이로 만나는 수학'); await wait(1200); shot('01-first'); return `WebView ${(await page.evaluate(() => navigator.userAgent)).match(/Chrome\/(\d+)/)[1]}`; });
await check('오늘의 다섯 문제를 끝까지 풀고, 껐다 켜도 남는다', async () => {
  await page.locator('.level').nth(1).click(); await has('오늘의 다섯 문제'); await wait(3200); shot('02-home');
  await page.locator('text=시작하기').click(); await slide('.bendbox2 input', 8); await wait(400); shot('03-bend');
  await page.locator('text=이만큼이에요').click(); await wait(900); shot('04-answer');
  for (let i = 1; i < 5; i += 1) { await page.locator('text=다음 문제').click(); await wait(300); await page.locator('.options button').first().click(); await wait(500); if (i === 1) shot('05-choice'); }
  await page.locator('text=결과 보기').click(); await has('개 맞았어요').catch(() => has('모두 맞았어요')); shot('06-result'); await reopen(); await has('새 문제는 내일 나와요');
});
await check('3D 모형을 손가락으로 돌린다', async () => {
  await page.locator('[data-tab=explore]').click(); await wait(800);
  const pic = () => page.evaluate(() => document.querySelector('#scv').toDataURL().length + document.querySelector('#scv').toDataURL().slice(-4000));
  const a = await pic(); sh('input swipe 700 900 350 800 400'); await wait(700); if (await pic() === a) throw new Error('안 돌아갔다'); shot('07-explore');
});
await check('모든 주제가 그려지고 도전 과제를 알아챈다', async () => {
  for (const id of ['surface', 'matrix', 'mobius', 'klein', 'four']) { await page.locator(`#stopics [data-id=${id}]`).click(); await wait(600); if (id === 'mobius') { await slide('#sdial', 1); await has('도전 성공'); } if (id === 'klein') await slide('#sdial', 0.5); await wait(500); shot(`08-${id}`); }
  const n = await page.evaluate(() => JSON.parse(localStorage.getItem('paper')).goals); if (!n.includes('mob-one') || !n.includes('klein-in')) throw new Error(n.join());
});
await check('만든 모양의 접는 선 도면을 저장한다', async () => {
  await page.locator('[data-tab=make]').click(); await wait(700); shot('09-make'); await page.locator('#bprint').click(); await until('저장 화면', () => /documentsui/i.test(focus())); await wait(1500); tapText('text="SAVE"');
  await until('파일', () => sh('cat /sdcard/Download/*.svg /sdcard/Documents/*.svg 2>/dev/null; true').includes('297mm')); await until('앱', mine);
});
await check('앱과 웹을 열쇠로 잇는다', async () => {
  // 진짜 서버 대신 같은 규칙으로 답하는 것을 둔다
  let kept = null; const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  const say = (r, status, body) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/v1/vault', (r) => { const m = r.request().method(), b = r.request().postData() ? JSON.parse(r.request().postData()) : null;
    if (m === 'OPTIONS') return say(r, 204, {}); if (m === 'POST') { kept = { blob: b.blob, rev: 1 }; return say(r, 201, { rev: 1 }); } if (!kept) return say(r, 404, {});
    if (m === 'GET') return say(r, 200, kept); if (m === 'PUT') { kept = { blob: b.blob, rev: kept.rev + 1 }; return say(r, 200, { rev: kept.rev }); } kept = null; return say(r, 200, { ok: true }); });
  await page.locator('[data-tab=mine]').click(); await wait(500); await page.locator('.link button:has-text("열쇠 만들고 켜기")').click(); await until('열쇠', () => page.locator('.link textarea').count()); await page.locator('.link').scrollIntoViewIfNeeded(); await wait(500); shot('09b-link');
  await page.locator('#mine select').selectOption('2'); await until('올림', () => kept.rev > 1); await page.locator('#mine select').selectOption('1'); await page.locator('.link button:has-text("끄기")').click(); await page.locator('.link button:has-text("정말 끌까요?")').click(); await until('지움', () => kept === null); await page.unroute('**/api/v1/vault');
});
await check('뒤로 가기는 오늘 화면을 거쳐 나간다', async () => {
  sh('input keyevent BACK'); await until('오늘', () => page.evaluate(() => !document.querySelector('#today').hidden)); if (!mine()) throw new Error('너무 일찍 나갔다'); sh('input keyevent BACK'); await until('나감', () => !mine()); await reopen();
});
await check('알림: 푼 날에는 안 오고 안 푼 날에만 온다', async () => {
  await page.locator('[data-tab=mine]').click(); await wait(500); shot('10-mine'); await page.locator('text=하루 한 번 알림').click(); await until('권한 창', () => focus().includes('permissioncontroller')); tapText('permission_allow_button"');
  await until('예약', () => sh('dumpsys alarm').includes(`${PKG}.RING`));
  const ring = async () => { sh(`am broadcast -a ${PKG}.RING -n ${PKG}/.Reminder`); await wait(2500); return sh('dumpsys notification --noredact').split('Archive')[0].includes('오늘의 다섯 문제가'); };
  if (await ring()) throw new Error('풀었는데 울렸다'); await page.evaluate(() => globalThis.PaperApp.done('')); await wait(400); if (!await ring()) throw new Error('안 울렸다'); sh('cmd statusbar expand-notifications'); await wait(1500); shot('11-notify'); sh('cmd statusbar collapse');
});
await check('어두운 화면과 1.5배 글자', async () => {
  sh('cmd uimode night yes; settings put system font_scale 1.5'); await wait(1000); await reopen(); await wait(1000); shot('12-dark-big'); await page.locator('[data-tab=explore]').click(); await wait(900); shot('13-dark-explore');
  const [over, bg] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, getComputedStyle(document.body).backgroundColor]); sh('cmd uimode night no; settings put system font_scale 1.0'); await wait(1000); await reopen();
  if (over > 1) throw new Error(`${over}px 넘침`); if (bg !== 'rgb(13, 19, 48)') throw new Error(bg);
});
await check('자바스크립트 오류가 없다', () => { if (errors.length) throw new Error(errors.slice(0, 5).join(' | ')); });
await check('앱이 멈추거나 꺼지지 않았다', () => {
  const m = sh('logcat -d -b crash,main,system').match(new RegExp(`(FATAL EXCEPTION[^\\n]*\\n[^\\n]*${PKG}[^\\n]*\\n[^\\n]*|ANR in ${PKG}[^\\n]*)`));
  if (m) throw new Error(m[0]);
});
sh('cmd connectivity airplane-mode disable');
await device.close();
process.exit(bad ? 1 : 0);
