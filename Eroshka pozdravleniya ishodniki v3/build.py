"""Собирает сайт в один файл Eroshka.html (открывается двойным кликом).
Запуск из папки сайта:  python build.py
"""
import base64, io, json, pathlib, re

root = pathlib.Path(__file__).parent
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml'}

def data_url(path):
    return 'data:%s;base64,%s' % (MIME[path.suffix], base64.b64encode(path.read_bytes()).decode())

assets = {p.relative_to(root).as_posix(): data_url(p)
          for p in sorted((root / 'assets').rglob('*')) if p.suffix in MIME}

read = lambda name: (root / name).read_text(encoding='utf-8')
html = read('index.html')
css = read('style.css').replace('url("assets/fonts/Rostov.ttf")', 'url("%s")' % assets['assets/fonts/Rostov.ttf'])
html = re.sub(r'\s*<link rel="icon"[^>]*>', '', html)
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n%s</style>' % css)
html = re.sub(r'src="(assets/[^"]+)"', r'data-asset="\1"', html)
html = re.sub(r'style="--img:url\(\'(assets/[^\']+)\'\)"', r'data-thumb="\1"', html)
html = re.sub(r'data-icon="(assets/[^"]+)" style="[^"]*"', r'data-icon="\1"', html)
names = re.findall(r'<script src="([^"]+)"></script>', html)
html = re.sub(r'\s*<script src="[^"]+"></script>', '', html)
scripts = '<script>window.ASSETS=%s;</script>\n' % json.dumps(assets)
scripts += ''.join('<script>\n%s</script>\n' % read(n) for n in names)
html = html.replace('</body>', scripts + '</body>')
(root / 'Eroshka.html').write_text(html, encoding='utf-8')
print('Готово: Eroshka.html, %.1f МБ' % ((root / 'Eroshka.html').stat().st_size / 1e6))
