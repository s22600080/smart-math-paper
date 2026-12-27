"""공통 빌드가 루트와 GitHub Pages 하위 경로에서 동작하는지 확인한다."""
import functools
import http.server
import os
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'build/web'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

assert (OUT / '.nojekyll').exists(), '먼저 python kit/build_web.py 실행'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-proxy-server'])
    for directory, prefix in [(OUT, '/'), (OUT.parent, '/web/')]:
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(directory)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}{prefix}'
        context = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme='dark', reduced_motion='reduce')
        for route in ['', 'privacy.html', 'kit/app/', 'tools/preview/', 'tools/curvature-viewer/']:
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            response = page.goto(base + route)
            assert response.status == 200, route
            page.wait_for_timeout(200)
            assert page.locator('h1').first.is_visible(), route
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), route
            assert not errors, errors
            if not route:
                page.locator('[data-tab=explore]').click()
                assert page.locator('#scv').is_visible()
            page.close()
        context.close()
        server.shutdown()
        print('ok 정적 경로:', prefix)
    browser.close()
