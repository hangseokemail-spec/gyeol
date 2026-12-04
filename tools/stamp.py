#!/usr/bin/env python3
"""파일 표식 붙이기(결 3.7.1) — 판이 바뀌어도 브라우저가 예전 스크립트를 붙잡지 않게.

index.html(결)과 modum/index.html(모둠결)에
- js 아래 모든 모듈을 내용 지문(?h=앞 8자리)이 붙은 주소로 바꿔 주는 import map
- 첫 스크립트(app.js)와 css 링크에도 같은 지문
을 넣는다. 파일 내용이 바뀌면 지문이 바뀌어 새로 받고, 안 바뀐 파일은 보관본을 그대로 쓴다.
판을 올릴 때(그리고 modum/tools/sync_from_gyeol.py 뒤에) 저장소 맨 위에서: python3 tools/stamp.py
"""
import hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def h8(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()[:8]

def stamp(html_rel, base_rel):
    base = os.path.join(ROOT, base_rel)
    html_path = os.path.join(ROOT, html_rel)
    js_dir = os.path.join(base, 'js')
    imports = {}
    for dp, _, fs in os.walk(js_dir):
        for fn in sorted(fs):
            if not fn.endswith('.js'):
                continue
            full = os.path.join(dp, fn)
            rel = './' + os.path.relpath(full, base).replace(os.sep, '/')
            imports[rel] = f'{rel}?h={h8(full)}'
    imports = dict(sorted(imports.items()))
    s = open(html_path, encoding='utf-8').read()
    block = ('<!-- importmap:start (tools/stamp.py가 만듦 — 손으로 고치지 마세요) -->\n'
             '  <script type="importmap">' + json.dumps({'imports': imports}, ensure_ascii=False, separators=(',', ':')) + '</script>\n'
             '  <!-- importmap:end -->')
    if '<!-- importmap:start' in s:
        s = re.sub(r'<!-- importmap:start.*?<!-- importmap:end -->', lambda m: block, s, flags=re.S)
    else:
        anchor = '<script src="vendor/lunar.js"></script>'
        assert anchor in s, f'{html_rel}: 붙일 자리를 못 찾음'
        s = s.replace(anchor, block + '\n  ' + anchor, 1)
    # 첫 스크립트·css에도 지문
    s = re.sub(r'src="js/app\.js(\?[^"]*)?"', lambda m: f'src="js/app.js?h={h8(os.path.join(js_dir, "app.js"))}"', s)
    def css(m):
        p = m.group(1)
        return f'href="css/{p}?h={h8(os.path.join(base, "css", p))}"'
    s = re.sub(r'href="css/([^"?]+\.css)(\?[^"]*)?"', css, s)
    open(html_path, 'w', encoding='utf-8').write(s)
    return len(imports)

if __name__ == '__main__':
    a = stamp('index.html', '.')
    b = stamp('modum/index.html', 'modum')
    print(f'표식 붙임: 결 모듈 {a}개, 모둠결 모듈 {b}개')
