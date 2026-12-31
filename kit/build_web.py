"""Vercel과 GitHub Pages에 같은 상대 경로 기반 정적 사이트를 내보낸다."""
import runpy
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
runpy.run_path(str(ROOT / 'kit/phone/build.py'), run_name='__main__')
OUT = ROOT / 'build/web'
shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(ROOT / 'kit/phone/android/site', OUT)
shutil.copytree(ROOT / 'kit/app', OUT / 'kit/app')
shutil.copytree(ROOT / 'tools', OUT / 'tools')
shutil.copy(ROOT / 'kit/phone/og.jpg', OUT / 'og.jpg')
(OUT / '.nojekyll').touch()
print('정적 웹 빌드:', OUT.relative_to(ROOT))
