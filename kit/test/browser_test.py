"""앱을 브라우저에서 눌러 보는 시험. 실제 보드 대신 가짜 블루투스 기기를 끼운다.
실행: pip install playwright && playwright install chromium && python kit/test/browser_test.py [스크린샷 폴더]
"""
import functools
import http.server
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent / "app"
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
FAKE = """
globalThis.fake = {k: 0, mute: false, open: false, fail: 0, cut: null, seq: 0, echo: 0, links: 0};
Object.defineProperty(navigator, 'bluetooth', {configurable: true, value: {requestDevice: async () => {
  const dev = new EventTarget(); dev.name = 'SmartPaper-TEST';
  const sample = {startNotifications: async () => {}}, ping = {writeValueWithoutResponse: async b => { setTimeout(() => { fake.echo = b[0] | b[1] << 8; }, 15); }};
  const service = {getCharacteristic: async id => id.startsWith('5a3d0002') ? sample : ping};
  dev.gatt = {connect: async () => { if (fake.fail > 0) { fake.fail--; throw new Error('no device'); } fake.open = true; fake.links++; return {getPrimaryService: async () => service}; },
    disconnect: () => { if (fake.open) { fake.open = false; dev.dispatchEvent(new Event('gattserverdisconnected')); } }};
  fake.cut = () => dev.gatt.disconnect();
  setInterval(() => {
    if (!fake.open || fake.mute || !sample.oncharacteristicvaluechanged) return;
    fake.sim ??= new Paper.SimPaper({repeat: 0.005}); fake.sim.kappa = fake.k;
    const mv = fake.mv ?? fake.sim.read(), v = new DataView(new ArrayBuffer(16));
    v.setUint8(0, 1); v.setUint16(2, fake.seq = (fake.seq + 1) & 65535, true); v.setUint32(4, performance.now(), true); mv.forEach((x, i) => v.setUint16(8 + 2 * i, x, true)); v.setUint16(14, fake.echo, true);
    sample.oncharacteristicvaluechanged({target: {value: v}});
  }, 20);
  return dev; }}});
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(APP)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-proxy-server"])
        errors = []

        def page(fake, w=390, h=844, scheme="light"):
            c = b.new_context(viewport={"width": w, "height": h}, color_scheme=scheme, accept_downloads=True)
            g = c.new_page()
            g.route("https://fonts.*/**", lambda r: r.abort())
            g.on("pageerror", lambda e: errors.append(str(e)))
            if fake:
                g.add_init_script(FAKE)
            g.goto(url)
            return g

        def shot(g, name):
            if SHOTS:
                g.screenshot(path=str(SHOTS / f"{name}.png"), full_page=True)

        def fits(g):
            assert g.evaluate("document.documentElement.scrollWidth <= innerWidth"), "가로로 넘친다"

        def press(g, text):
            g.get_by_role("button", name=text, exact=True).locator("visible=true").first.click()

        # 1. 처음 쓰는 사람: 연습 모드로 바로 해 본다 (전원 → 연결 → 활동 → 구부리기)
        g = page(False)
        press(g, "종이 없이 연습하기")
        fits(g); shot(g, "1-pick")
        g.locator("#acts button").first.click()
        g.evaluate("bend.value=10;bend.dispatchEvent(new Event('input'))")
        g.wait_for_function("Math.abs(parseFloat(k.textContent)-10)<1.6")
        g.fill("#guess", "9")
        press(g, "3초 동안 재기")
        g.wait_for_selector("#taskOut table", timeout=8000)
        out = g.inner_text("#taskOut")
        assert "내 예상" in out and "10.0 /m" in out and "다시 계산해" in out, out
        g.wait_for_timeout(600)
        fits(g); shot(g, "2-live")
        # 움직이는 동안에는 받아들이지 않는다
        press(g, "3초 동안 재기")
        g.wait_for_timeout(1500)
        g.evaluate("bend.value=20;bend.dispatchEvent(new Event('input'))")
        g.wait_for_selector("#taskOut .bad", timeout=5000)
        assert "움직였어요" in g.inner_text("#taskOut")
        press(g, "끝내고 저장하기")
        assert "저장했어요" in g.inner_text("#done") and "실제 측정이 아니에요" in g.inner_text("#done")
        g.reload()
        press(g, "기록")
        press(g, "열어 보기")
        assert g.locator("#logs path").count() == 1 and "9.0" in g.inner_text("#logs")
        fits(g); shot(g, "3-log")
        with g.expect_download() as d:
            press(g, "CSV로 받기")
        assert d.value.suggested_filename.startswith("연습_")

        # 탐구 공간: 연결하지 않아도 모든 주제가 열리고, 종이를 연결하면 구부려서 움직인다
        press(g, "탐구")
        for i in range(g.locator("#stopics button").count()):
            g.locator("#stopics button").nth(i).click()
            g.wait_for_timeout(120)
            assert g.inner_text("#ssay") and g.locator("#sfacts dd").count(), i
            fits(g)
        assert g.locator("#bguide").is_visible() and g.locator("#bsteps li").count() == 2
        with g.expect_download() as d:
            press(g, "접는 선 도면 받기 (A4)")
        assert Path(d.value.path()).read_text("utf-8").count("<line") == 2
        press(g, "+ 안장처럼 휘기")
        g.wait_for_function("ssay.textContent.includes('화면에서만')")
        assert not g.locator("#bguide").is_visible()
        press(g, "내 모양 복사하기")
        code = g.input_value("#btext")
        g.fill("#btext", '[{"type":"<img>","args":[1]}]')
        press(g, "열기")
        assert "읽을 수 없어요" in g.inner_text("#bmsg")
        g.fill("#btext", code)
        press(g, "열기")
        assert g.locator("#blist li").count() == 3
        assert not g.locator("#spaperBox").is_visible()
        shot(g, "3b-space")
        press(g, "활동")
        press(g, "종이 없이 연습하기")
        press(g, "탐구")
        g.locator("#stopics button").nth(1).click()
        g.check("#spaper")
        g.evaluate("bend.value=16;bend.dispatchEvent(new Event('input'))")
        g.wait_for_function("sdial.value>.65&&sdial.value<.95")
        # 화면 모양 따라 하기
        press(g, "활동")
        g.locator("#acts button").nth(2).click()
        assert g.inner_text("#k") in ("?", "-")
        press(g, "이 모양이에요")
        g.wait_for_selector("#taskOut .big", timeout=8000)
        assert "% 차이" in g.inner_text("#taskOut") and g.inner_text("#k") != "?"
        shot(g, "3c-follow")

        # 2. 실제 보드: 보정부터 시킨다
        g = page(True, 1280, 900)
        press(g, "블루투스로 연결")
        g.wait_for_selector("#calRun button")
        assert "보정을 먼저" in g.inner_text("#notice") and g.locator("#cal").is_visible()
        press(g, "보정 시작")
        press(g, "3초 동안 재기")
        g.wait_for_function("calRun.innerText.includes('2번째')", timeout=8000)
        # 남은 24번은 시계를 빨리 돌려 채운다
        g.evaluate("""async()=>{const set=t=>{fake.k=t;fake.sim.reseat()};const real=performance.now.bind(performance);let extra=0;performance.now=()=>real()+extra;globalThis.fast=async f=>{while(f()){const m=calRun.offsetParent?calRun:examRun;const t=m.querySelector('.big').innerText.match(/반지름 ([\\d.]+)/);set(t?100/t[1]:0);await new Promise(r=>setTimeout(r,500));const at=m.innerText.match(/중 (\\d+)번째/)[1];[...m.querySelectorAll('button')].find(b=>b.textContent==='3초 동안 재기').click();await new Promise(r=>setTimeout(r,1250));extra+=2000;for(let i=0;i<40&&m.innerText.match(/중 (\\d+)번째/)?.[1]===at;i++)await new Promise(r=>setTimeout(r,50))}}}""")
        g.evaluate("fast(()=>/번째/.test(calRun.innerText))")
        assert "보정을 마쳤어요" in g.inner_text("#calRun"), g.inner_text("#calRun")
        shot(g, "4-cal")
        # 정확도 시험
        press(g, "정확도 시험")
        g.select_option("#examRun select", "3")
        press(g, "시험 시작")
        g.evaluate("fast(()=>/번째/.test(examRun.innerText))")
        text = g.inner_text("#examOut")
        assert "통과" in text and "[연습]" not in text, text
        assert "왕복: 평균" in g.inner_text("#rtt")
        with g.expect_download() as d:
            press(g, "시험 자료 CSV로 받기")
        rows = Path(d.value.path()).read_text("utf-8-sig").splitlines()
        assert len(rows) == 16 and "evaluation" in rows[1] and "simulation" not in rows[1]
        shot(g, "5-exam")
        # 끊김: 마지막 값을 지금 값처럼 보여 주지 않고, 저절로 다시 잇는다
        press(g, "활동")
        g.locator("#acts button").last.click()
        g.evaluate("fake.k=10")
        g.wait_for_function("Math.abs(parseFloat(k.textContent)-10)<1.2")
        g.evaluate("fake.mute=true")
        g.wait_for_function("k.textContent==='-'", timeout=3000)
        g.evaluate("fake.mute=false")
        g.wait_for_function("k.textContent!=='-'")
        g.evaluate("fake.fail=1;fake.cut()")
        g.wait_for_function("document.getElementById('notice').innerText.includes('다시 잇는 중')&&k.textContent==='-'")
        g.wait_for_function("k.textContent!=='-'", timeout=6000)
        assert g.evaluate("fake.links") == 2 and not g.locator("#notice").is_visible()
        g.evaluate("fake.mv=[1500,3300,1500]")
        g.wait_for_function("state.textContent.includes('센서가 끊겨')&&sensors.innerText.includes('끊김')")
        g.evaluate("fake.mv=null")
        g.wait_for_function("k.textContent!=='-'")
        assert abs(float(g.inner_text("#k").split()[0]) - 10) < 1.2, "끊겼던 값이 섞이면 안 된다"
        shot(g, "6-free")
        # 새로고침해도 보정이 남고, 연습 자료와 섞이지 않는다
        g.reload()
        press(g, "블루투스로 연결")
        g.wait_for_function("document.getElementById('cut').offsetParent")
        assert g.locator("#pick").is_visible()
        assert g.evaluate("localStorage['smp.cal.sim']") is None

        # 3. 저장이 막히면 알려 주고 다시 저장할 수 있다
        g = page(False, 760, 900, "dark")
        press(g, "종이 없이 연습하기")
        g.locator("#acts button").nth(1).click()
        g.evaluate("globalThis.keep=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('full')};0")
        g.wait_for_timeout(500)
        press(g, "끝내고 저장하기")
        assert "저장하지 못했어요" in g.inner_text("#done")
        g.evaluate("Storage.prototype.setItem=keep;0")
        press(g, "다시 저장하기")
        assert "기록을 저장했어요" in g.inner_text("#done")
        press(g, "정확도 시험")
        press(g, "시험 시작")
        press(g, "가상 종이로 한꺼번에 재기")
        assert "[연습]" in g.inner_text("#examOut") and "실제 센서의 정확도가 아니에요" in g.inner_text("#examOut")
        fits(g); shot(g, "7-dark")
        assert errors == [], errors
        b.close()
    print("ok 브라우저 시험 모두 통과")


main()
