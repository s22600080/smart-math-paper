"""폰 앱에 넣을 파일을 android/site에 모은다. 글꼴까지 담아 인터넷 없이 열린다. 먼저: npm i --prefix kit/phone/fonts"""
import re, shutil
from pathlib import Path
HERE = Path(__file__).parent; APP = HERE.parent / 'app'; SITE = HERE / 'android/site'
shutil.rmtree(SITE, ignore_errors=True); (SITE / 'fonts').mkdir(parents=True)
for f in ('core.js', 'view.js', 'models.js', 'space.js', 'style.css'): shutil.copy(APP / f, SITE)
for f in ('index.html', 'phone.js', 'quiz.js', 'phone.css', 'privacy.html', 'keep.js', 'link.js'): shutil.copy(HERE / f, SITE)
# light-dark()는 Chrome 123부터라서, 오래된 WebView도 알아듣는 변수로 바꾼다
def plain(text):
    pairs = []
    def one(m): pairs.append(m.groups()); return f'var(--ld{len(pairs)})'
    text = re.sub(r'light-dark\((#\w+),\s*(#\w+)\)', one, text); assert 'light-dark' not in text
    day, night = (''.join(f'--ld{i + 1}:{p[k]};' for i, p in enumerate(pairs)) for k in (0, 1))
    return f':root{{color-scheme:light;{day}}}@media (prefers-color-scheme:dark){{:root:not([data-theme=light]){{color-scheme:dark;{night}}}}}:root[data-theme=dark]{{color-scheme:dark;{night}}}\n' + text.replace('color-scheme:light dark;', '').replace('color-scheme:light dark', '')
both = plain((SITE / 'style.css').read_text('utf-8') + '\n' + (SITE / 'phone.css').read_text('utf-8'))
(SITE / 'style.css').write_text(both, 'utf-8'); (SITE / 'phone.css').unlink()
index = (SITE / 'index.html').read_text('utf-8'); (SITE / 'index.html').write_text(index.replace('<link rel="stylesheet" href="phone.css">', ''), 'utf-8')
page = (SITE / 'privacy.html').read_text('utf-8'); page = re.sub(r'<style>(.*?)</style>', lambda m: '<style>' + plain(m[1]) + '</style><script>if(window.PaperApp)document.documentElement.dataset.theme=PaperApp.dark()?"dark":"light"</script>', page, flags=re.S); (SITE / 'privacy.html').write_text(page, 'utf-8')
css = ''; src = HERE / 'fonts/node_modules/@fontsource/gothic-a1'
for w in (400, 600, 800):
    rules = (src / f'{w}.css').read_text('utf-8')
    for f in set(re.findall(r'\./files/([\w.-]+\.woff2)', rules)): shutil.copy(src / 'files' / f, SITE / 'fonts' / f)
    css += re.sub(r',\s*url\(\./files/[\w.-]+\.woff\) format\(.woff.\)', '', rules).replace('./files/', '')
(SITE / 'fonts/fonts.css').write_text(css, 'utf-8')
print(sum(p.stat().st_size for p in SITE.rglob('*') if p.is_file()) // 1024, 'KB')
