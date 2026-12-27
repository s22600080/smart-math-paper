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
let bad = 0, page;
const errors = [], closed = [];
const check = async (name, fn) => {
  try { const v = await fn(); report.push(`통과  ${name}${v ? ` (${v})` : ''}`); } catch (e) {
    bad += 1; report.push(`실패  ${name}: ${String(e.message).split('\n').slice(0, 4).join(' / ')}`);
    try { shot(`fail-${bad}`); } catch { /* 화면을 못 찍어도 계속 */ }
    // 실패는 그대로 남긴다. 오래된 CDP 핸들을 다음 시험에 넘겨 연쇄 실패시키지는 않는다.
    if (page?.isClosed()) { try { page = await attach(); listen(); } catch (attachError) { report.push(`연결 복구 실패: ${attachError.message}`); } }
  }
  console.log(report.at(-1)); writeFileSync(`${out}/report.txt`, report.join('\n') + '\n');
};
const stop = (e) => { console.log(e); writeFileSync(`${out}/report.txt`, `${report.join('\n')}\n실패  중단: ${e.stack}\n`); process.exit(1); };
process.on('uncaughtException', stop); process.on('unhandledRejection', stop);
const [device] = await _android.devices();
sh('cmd uimode night no; settings put system font_scale 1.0');
sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0; settings put secure anr_show_background 0; settings put global hide_error_dialogs 1');
sh('cmd connectivity airplane-mode enable');
sh(`logcat -c; am force-stop ${PKG}; am start -W -n ${PKG}/.MainActivity`);
// API 36의 첫 부팅 설정 변경은 Activity를 재생성할 수 있다. 발견만 된
// 첫 WebView 대신 문서와 글꼴이 준비된 뒤에도 살아 있는 CDP 타깃을 고른다.
const attach = async () => {
  const end = Date.now() + 90000;
  let last;
  while (Date.now() < end) {
    try {
      const candidate = await (await device.webView({ pkg: PKG }, { timeout: 15000 })).page();
      await candidate.waitForFunction(() => document.readyState === 'complete' && globalThis.Space && globalThis.Quiz);
      await candidate.evaluate(() => document.fonts.ready.then(() => true));
      await wait(1500);
      await candidate.evaluate(() => document.title);
      if (!candidate.isClosed()) return candidate;
    } catch (e) { last = e; await wait(500); }
  }
  throw new Error(`안정된 WebView 연결 실패: ${last?.message}`);
};
page = await attach();
const listen = () => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('crash', () => closed.push('렌더러 크래시'));
};
listen();
const text = () => page.evaluate(() => document.body.innerText).catch(() => '');
const has = (t) => until(t, async () => (await text()).includes(t));
const reopen = async () => {
  sh(`am force-stop ${PKG}`); await wait(2500); sh(`am start -W -n ${PKG}/.MainActivity`); await wait(2500);
  page = await attach();
  listen();
};
const dumpUi = () => {
  for (let k = 0; k < 8; k += 1) {
    if (k) sh('sleep 1.2');
    sh(`rm -f /sdcard/u.xml; uiautomator dump ${k % 2 ? '--compressed ' : ''}/sdcard/u.xml >/dev/null 2>&1; true`);
    const xml = sh('cat /sdcard/u.xml 2>/dev/null; true');
    if (xml.includes('<hierarchy')) return xml;
  }
  throw new Error('UI 트리를 읽지 못함');
};
const tapText = (re) => {
  let m = null;
  for (let k = 0; k < 4 && !m; k += 1) {
    if (k) sh('sleep 1.2');
    m = dumpUi().match(new RegExp(`${re}[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i'));
  }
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
  const a = await pic();
  // 화면 크기/상태막대/글자 배율과 무관하게 실제 캔버스 안을 손가락으로 끈다.
  await page.locator('#scv').scrollIntoViewIfNeeded();
  const xml = dumpUi();
  const bounds = xml.match(/class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (!bounds) throw new Error('WebView 화면 경계가 없다');
  const [left, top, right] = bounds.slice(1, 4).map(Number);
  const b = await page.locator('#scv').boundingBox();
  const scale = (right - left) / await page.evaluate(() => innerWidth);
  const x1 = Math.round(left + (b.x + b.width * 0.75) * scale), x2 = Math.round(left + (b.x + b.width * 0.25) * scale);
  const y = Math.round(top + (b.y + b.height * 0.5) * scale);
  sh(`input swipe ${x1} ${y} ${x2} ${y} 500`); await wait(700); if (await pic() === a) throw new Error('안 돌아갔다'); shot('07-explore');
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
await check('자바스크립트 오류가 없다', () => { if (closed.length) throw new Error(closed.join(' | ')); if (errors.length) throw new Error(errors.slice(0, 5).join(' | ')); });
await check('앱이 멈추거나 꺼지지 않았다', () => {
  const m = sh('logcat -d -b crash,main,system').match(new RegExp(`(FATAL EXCEPTION[^\\n]*\\n[^\\n]*${PKG}[^\\n]*\\n[^\\n]*|ANR in ${PKG}[^\\n]*)`));
  if (m) throw new Error(m[0]);
  const renderer = sh('logcat -d').match(/PaperWebView.*Renderer gone|aw_browser_terminator.*Renderer process.*crash detected/);
  if (renderer) throw new Error(renderer[0]);
});
sh('cmd connectivity airplane-mode disable');
await device.close();
process.exit(bad ? 1 : 0);
