#!/usr/bin/env python3
"""결의 새 버전을 모둠결로 가져오기.

쓰는 법(저장소 맨 위에서):  python3 modum/tools/sync_from_gyeol.py
 1) 결 js/ 를 modum/js/ 로 복사(모둠결 전용 파일과 쓰지 않는 파일은 건너뜀)
 2) 결 css/style.css → modum/css/base.css, vendor/lunar.js
 3) 복사본에 학교판 직접 고침을 다시 적용(아래 PATCHES). 고칠 자리를 못 찾으면 알려 주고 실패로 끝남
 4) 결 보안 규칙(firebase/firestore.rules) + 모둠결 규칙(modum/firebase/modum.rules)을 합쳐
    modum/firebase/firestore.rules 를 다시 만듦 → 이 파일을 파이어베이스 콘솔 규칙에 붙여 넣고 게시
 5) modum/GYEOL_VERSION 에 결 커밋을 적음
그다음 할 일: node --check, modum/tools/schoolcheck.mjs, 결 tools/copycheck.mjs, 화면 점검 → 커밋
"""
import os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MODUM = os.path.dirname(HERE)
ROOT = os.path.dirname(MODUM)
SRC_JS, DST_JS = os.path.join(ROOT, 'js'), os.path.join(MODUM, 'js')

SKIP = {  # 결에서 가져오지 않는 파일(모둠결은 쓰지 않거나 따로 있음)
    'app.js', 'store.js', 'config.js', 'preview2027.js', 'shareImage.js',
    'daily.js', 'copy/dailyText.js',  # 오늘의 결(결 3.6)은 결에만 — 모둠결에는 넣지 않음(사용자 지시 2026-12-04)
    'fortune.js', 'futureDay.js', 'year2027.js', 'copy/futureText.js', 'copy/futureFit.js', 'copy/yearText.js', 'copy/tojeongText.js',  # 미래 엿보기(결 3.8)도 결에만
    'jeom.js', 'copy/jeomText.js', 'copy/jeomMore.js', 'jeomBoard.js', 'hourWave.js',  # 결 점과 나무판, 하루의 물결(결 3.13)도 결에만
    'bujeok.js', 'habit2027.js', 'reportFill.js', 'copy/bujeokText.js', 'copy/habitText.js', 'copy/fillText.js',  # 오늘의 부적·2027 습관·서로 채워 주는 기운(결 3.16)도 결에만
    'copy/pairModes/lover.js', 'copy/pairModes/family.js', 'copy/pairModes/work.js', 'copy/pairModes/mentor.js',
    'copy/pairModes/saju/lover.js', 'copy/pairModes/saju/family.js', 'copy/pairModes/saju/work.js', 'copy/pairModes/saju/mentor.js',
}
OWN = ('mstore.js', 'grouping.js', 'groupSizes.js', 'school/')  # 모둠결 전용(덮지 않음)

def copy_js():
    n = 0
    for dp, _, files in os.walk(SRC_JS):
        for f in files:
            rel = os.path.relpath(os.path.join(dp, f), SRC_JS).replace(os.sep, '/')
            if rel in SKIP or rel.startswith(OWN):
                continue
            dst = os.path.join(DST_JS, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(os.path.join(dp, f), dst)
            n += 1
    shutil.copyfile(os.path.join(ROOT, 'css', 'style.css'), os.path.join(MODUM, 'css', 'base.css'))
    shutil.copyfile(os.path.join(ROOT, 'vendor', 'lunar.js'), os.path.join(MODUM, 'vendor', 'lunar.js'))
    return n

problems = []
def edit(rel, fn):
    p = os.path.join(DST_JS, rel)
    s = open(p, encoding='utf-8').read()
    s2 = fn(s)
    open(p, 'w', encoding='utf-8').write(s2)

def must(s, a, b, label, count=1):
    if a not in s:
        problems.append(f'{label}: "{a[:60]}" 자리를 못 찾음')
        return s
    return s.replace(a, b) if count is None else s.replace(a, b, count)

def p_paircopy(s):
    for m in ['LOVER', 'FAMILY', 'WORK', 'MENTOR']:
        s = s.replace(f"import {m} from './copy/pairModes/{m.lower()}.js';\n", '')
        s = s.replace(f"import S_{m} from './copy/pairModes/saju/{m.lower()}.js';\n", '')
    s = re.sub(r"const PAIR_FILES = \{[^}]*\};", "// 모둠결: 관계는 학교 친구 하나라 친구 파일만 싣는다(다른 유형은 친구 문구로 대신).\nconst PAIR_FILES = { lover: FRIEND, family: FRIEND, friend: FRIEND, work: FRIEND, mentor: FRIEND };", s)
    s = re.sub(r"const SAJU_FILES = \{[^}]*\};", "const SAJU_FILES = { lover: S_FRIEND, family: S_FRIEND, friend: S_FRIEND, work: S_FRIEND, mentor: S_FRIEND };", s)
    if re.search(r"import (LOVER|FAMILY|WORK|MENTOR|S_LOVER|S_FAMILY|S_WORK|S_MENTOR) ", s):
        problems.append('pairCopy.js: 다른 관계 유형 import가 남음')
    return s

def p_reportself(s):
    s = must(s, "title: '일할 때', emoji: '💼'", "title: '조별 활동할 때', emoji: '🧩'", 'reportSelf 일할 때')
    s = must(s, "title: '사람들 사이에서'", "title: '친구들 사이에서'", 'reportSelf 사람들 사이에서')
    s = must(s, "title: '앞날 계획 세울 때'", "title: '진로와 앞날 계획'", 'reportSelf 앞날 계획')
    return s

def p_reportgroup(s):
    a = s.find('const TOGETHER = [')
    b = s.find('const TOGETHER_END = [')
    c = s.find('\n];\n', b) + 4 if b >= 0 else -1
    if a < 0 or b < 0 or c < 4:
        problems.append('reportGroup: TOGETHER 자리를 못 찾음')
    else:
        s = s[:a] + open(os.path.join(HERE, 'patches', 'together.js'), encoding='utf-8').read() + s[c:]
    s = must(s, "title: '함께하면 좋은 것'", "title: '우리 모둠이 해 보면 좋은 것'", 'reportGroup 함께하면')
    return s.replace('모임', '모둠')

def p_namematch(s):
    i = s.find('// ── 모임 ──')
    if i < 0:
        problems.append('nameMatch: 모임 부분 표시를 못 찾음'); return s
    return s[:i] + s[i:].replace('모임', '모둠')

def p_sajutext(s):
    for a, b in [("'새 길로 출근'", "'새 길로 등교'"), ('친구·동료와 어깨를', '친구들과 어깨를'),
                 ('동료가 경쟁자이자 응원군이 되는 시기라', '친구가 경쟁자이자 응원군이 되는 시기라'),
                 ('돈, 일의 성과, 살림의 크기가 커지고', '맡은 일과 성과, 용돈의 크기가 커지고')]:
        s = must(s, a, b, 'sajuText')
    return s

def build_rules():
    g = open(os.path.join(ROOT, 'firebase', 'firestore.rules'), encoding='utf-8').read()
    m = open(os.path.join(MODUM, 'firebase', 'modum.rules'), encoding='utf-8').read()
    head = '// 결 — 파이어베이스 보안 규칙'
    if head not in g:
        problems.append('결 규칙 첫머리 설명이 바뀜(합친 규칙의 제목 줄을 확인)')
    g = g.replace(head, '// 결 + 모둠결 — 파이어베이스 보안 규칙 (모둠결 부분은 맨 아래 modum_ 컬렉션)', 1)
    end = '  }\n}\n'
    if not g.endswith(end):
        problems.append('결 규칙의 끝 모양이 바뀜 — 모둠결 규칙을 넣을 자리를 손으로 확인')
        return
    out = g[:-len(end)] + '\n' + m + end
    p = os.path.join(MODUM, 'firebase', 'firestore.rules')
    old = open(p, encoding='utf-8').read() if os.path.exists(p) else ''
    open(p, 'w', encoding='utf-8').write(out)
    return old != out

def check_card_v():
    # 결의 카드 계산 판(CARD_V)이 모둠결 DIMS_GEN 표에 있는지(없으면 조 짜기 점수가 바뀌었는지 사람이 보고 적어야 함)
    integ = open(os.path.join(DST_JS, 'integrate.js'), encoding='utf-8').read()
    m = re.search(r'export const CARD_V = (\d+)', integ)
    gen = open(os.path.join(DST_JS, 'school', 'cardGen.js'), encoding='utf-8').read()
    known = set(re.findall(r'(\d+):\s*\d+', gen.split('DIMS_GEN')[1].split('}')[0]))
    if m and m.group(1) not in known:
        problems.append(f'카드 판이 {m.group(1)}로 올랐어요. 조 짜기 점수(dims) 계산이 바뀌었는지 보고 modum/js/school/cardGen.js 의 DIMS_GEN에 적어 주세요.')

PATCHES = [('pairCopy.js', p_paircopy), ('reportSelf.js', p_reportself), ('reportGroup.js', p_reportgroup),
           ('nameMatch.js', p_namematch), ('copy/sajuText.js', p_sajutext)]

if __name__ == '__main__':
    n = copy_js()
    for rel, fn in PATCHES:
        edit(rel, fn)
    rules_changed = build_rules()
    check_card_v()
    try:
        rev = subprocess.run(['git', '-C', ROOT, 'log', '-1', '--format=%h %s', '--', 'js', 'css', 'vendor'], capture_output=True, text=True).stdout.strip()
    except Exception:
        rev = '?'
    open(os.path.join(MODUM, 'GYEOL_VERSION'), 'w', encoding='utf-8').write(rev + '\n')
    print(f'결 파일 {n}개 복사, 학교판 고침 {len(PATCHES)}곳 적용, 결 기준: {rev}')
    # 결 3.7.1: 스크립트 주소에 내용 지문 붙이기(브라우저가 예전 파일을 붙잡지 않게) — 결·모둠결 index.html 둘 다
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'stamp.py')], check=False)
    if rules_changed:
        print('보안 규칙이 바뀌었어요 → modum/firebase/firestore.rules 를 파이어베이스 콘솔 > Firestore > 규칙에 붙여 넣고 게시하세요.')
    if problems:
        print('손으로 확인할 곳:'); [print(' -', p) for p in problems]; sys.exit(1)
