"""배포되는 종이 수학 웹/폰 화면 회귀 시험.
먼저 npm i --prefix kit/phone/fonts && python kit/phone/build.py
실행: CHROME=/usr/bin/chromium python kit/test/phone_browser_test.py [스크린샷 폴더]
"""
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / 'kit/phone/android/site'
CSP = next(h['value'] for h in json.loads((ROOT / 'vercel.json').read_text())['headers'][0]['headers'] if h['key'] == 'Content-Security-Policy')
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None


class Site(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Content-Security-Policy', CSP)
        super().end_headers()


def main():
    assert (SITE / 'index.html').exists(), '먼저 kit/phone/build.py 실행'
    if SHOTS:
        SHOTS.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Site, directory=str(SITE)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    errors = []
    external = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-proxy-server'])
        for width, scheme in [(320, 'light'), (390, 'light'), (320, 'dark'), (390, 'dark'), (768, 'dark'), (1280, 'light')]:
            context = browser.new_context(viewport={'width': width, 'height': 900}, color_scheme=scheme, reduced_motion='reduce', accept_downloads=True)
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: external.append(r.url) if not r.url.startswith(url) else None)
            page.add_init_script("document.addEventListener('securitypolicyviolation', e => { globalThis.cspErrors ??= []; cspErrors.push(e.violatedDirective); })")

            def fits():
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{width}px 가로 넘침'

            def shot(name):
                if SHOTS:
                    page.screenshot(path=str(SHOTS / f'{width}-{scheme}-{name}.png'), full_page=True)

            def slide(selector, value):
                page.locator(selector).evaluate('(e, v) => { e.value = v; e.dispatchEvent(new Event("input", {bubbles:true})); }', value)

            def tab(name):
                page.locator(f'[data-tab={name}]').click()
                assert page.locator(f'[data-tab={name}]').get_attribute('aria-current') == 'page'
                fits()

            page.add_init_script("""(() => {
              const Native = ResizeObserver;
              globalThis.paperObservers = new Set();
              globalThis.ResizeObserver = class extends Native {
                observe(target, options) { paperObservers.add(this); return super.observe(target, options); }
                disconnect() { paperObservers.delete(this); return super.disconnect(); }
              };
            })();""")
            page.goto(url)
            page.locator('.level').first.wait_for()
            fits(); shot('welcome')
            assert page.locator('.level').count() == 3
            tab('mine')
            assert '아직은 빈 종이예요' in page.inner_text('.empty-note')
            page.get_by_role('button', name='개인정보 처리방침', exact=True).click()
            page.get_by_role('link', name='← 종이 수학으로 돌아가기', exact=True).click()
            page.locator('.level').first.wait_for()
            page.locator('.level').nth(1).focus()
            page.keyboard.press('Enter')
            page.get_by_role('button', name='시작하기', exact=True).wait_for()
            fits(); shot('daily')
            page.get_by_role('button', name='시작하기', exact=True).click()
            slide('.bendbox2 input', 8)
            page.get_by_role('button', name='이만큼이에요', exact=True).click()
            for _ in range(4):
                page.get_by_role('button', name='다음 문제', exact=True).click()
                page.locator('.options button').first.click()
                assert page.locator('.options button:disabled').count() >= 3
                fits()
            page.get_by_role('button', name='결과 보기', exact=True).click()
            assert page.locator('.review li').count() == 5
            fits(); shot('result')
            page.reload()
            assert '새 문제는 내일 나와요' in page.inner_text('#today')
            assert page.evaluate('paperObservers.size') == 1, '분리된 종이 캔버스 관찰자 누수'
            tab('explore')
            for topic in ['fold', 'surface', 'matrix', 'mobius', 'klein', 'four']:
                page.locator(f'#stopics [data-id={topic}]').click()
                assert page.inner_text('#ssay')
                assert page.locator('#sfacts dd').count() > 0
                slide('#sdial', 0.72)
                page.wait_for_timeout(70)
                fits()
            for _ in range(3):
                for topic in ['surface', 'matrix', 'mobius', 'klein', 'four', 'fold']:
                    page.locator(f'#stopics [data-id={topic}]').click()
                    slide('#sdial', 0.5)
                    page.wait_for_timeout(30)
            assert page.evaluate('paperObservers.size') == 1
            page.locator('#stopics [data-id=fold]').click()
            before = page.locator('#scv').evaluate('(c) => c.toDataURL()')
            page.locator('#scv').focus()
            page.keyboard.press('ArrowRight')
            assert before != page.locator('#scv').evaluate('(c) => c.toDataURL()')
            fits(); shot('explore')
            tab('make')
            assert page.locator('#blist li').count() == 2
            with page.expect_download() as download:
                page.locator('#bprint').click()
            assert '297mm' in Path(download.value.path()).read_text()
            page.get_by_role('button', name='+ 접기', exact=True).click()
            assert page.locator('#blist li').count() == 3
            page.get_by_role('button', name='3번 접기 위로', exact=True).click()
            page.locator('#btext').fill('not a shape')
            page.locator('#bopen').click()
            assert '읽을 수 없어요' in page.inner_text('#bmsg')
            page.locator('#btext').fill('[{"type":"fold","args":[50,0,90]}]')
            page.locator('#bopen').click()
            assert page.locator('#blist li').count() == 1
            fits(); shot('make')
            tab('mine')
            assert page.locator('.nums dd').nth(1).inner_text() == '1일'
            page.locator('#mine select').select_option('2')
            assert page.evaluate('JSON.parse(localStorage.paper).level') == 2
            fits(); shot('records')
            tab('make')
            page.reload()
            tab('make')
            assert page.locator('#blist li').count() == 1
            context.set_offline(True)
            tab('mine'); tab('explore'); tab('today')
            assert '오늘의 다섯 문제' in page.inner_text('#today')
            assert page.evaluate('globalThis.cspErrors ?? []') == []
            if scheme == 'dark':
                assert page.evaluate('getComputedStyle(document.body).backgroundColor') == 'rgb(13, 19, 48)'
                page.add_style_tag(content='body { font-size: 22.5px; }')
                # Android text zoom affects fixed px typography too. Scale all text, not layout widths.
                page.evaluate('''() => { const sheet = new CSSStyleSheet(); for (const s of document.styleSheets) { try { for (const r of s.cssRules) { if (r.selectorText && r.style.fontSize?.endsWith('px')) sheet.insertRule(`${r.selectorText} { font-size: ${parseFloat(r.style.fontSize) * 1.5}px; }`, sheet.cssRules.length); } } catch {} } document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; }''')
                for name in ['mine', 'explore', 'make', 'today']:
                    tab(name)
                    shot('big-' + name)
            context.close()
            print(f'ok {width}px {scheme}: 첫 방문, 퀴즈, 6개 주제, 키보드 회전, 도면, 블록, 기록, 오프라인, CSP')
        assert errors == [], errors
        assert external == [], external
        browser.close()
    server.shutdown()
    print('ok 종이 수학 배포 화면 회귀 시험 모두 통과')


if __name__ == '__main__':
    main()
