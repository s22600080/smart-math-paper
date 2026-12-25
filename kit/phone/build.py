"""폰 앱에 넣을 파일을 android/site에 모은다. 글꼴까지 담아 인터넷 없이 열린다. 먼저: npm i --prefix kit/phone/fonts"""
import re, shutil
from pathlib import Path
HERE = Path(__file__).parent; APP = HERE.parent / 'app'; SITE = HERE / 'android/site'
shutil.rmtree(SITE, ignore_errors=True); (SITE / 'fonts').mkdir(parents=True)
for f in ('core.js', 'view.js', 'models.js', 'space.js', 'style.css'): shutil.copy(APP / f, SITE)
for f in ('index.html', 'phone.js', 'quiz.js', 'phone.css', 'privacy.html'): shutil.copy(HERE / f, SITE)
css = ''; src = HERE / 'fonts/node_modules/@fontsource/gothic-a1'
for w in (400, 600, 800):
    rules = (src / f'{w}.css').read_text('utf-8')
    for f in set(re.findall(r'\./files/([\w.-]+\.woff2)', rules)): shutil.copy(src / 'files' / f, SITE / 'fonts' / f)
    css += re.sub(r',\s*url\(\./files/[\w.-]+\.woff\) format\(.woff.\)', '', rules).replace('./files/', '')
(SITE / 'fonts/fonts.css').write_text(css, 'utf-8')
print(sum(p.stat().st_size for p in SITE.rglob('*') if p.is_file()) // 1024, 'KB')
