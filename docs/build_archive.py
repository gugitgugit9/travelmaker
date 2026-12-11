# -*- coding: utf-8 -*-
"""기획 아카이브(docs/index.html)를 만든다.

원본은 docs/planning/*.md · user-story-map.xlsx · docs/research/*.html 이다.
원본을 고친 뒤 이 스크립트를 다시 실행하면 아카이브가 새로 만들어진다.

    python3 docs/build_archive.py

필요한 것: Python 3, openpyxl (pip install openpyxl)
마크다운 표시 도구(marked)는 docs/vendor/에 있어 파일 안에 그대로 들어간다. 인터넷 없이 열린다.
다이어그램(mermaid)만 인터넷에서 불러오고, 못 불러오면 원문을 보여 준다.
"""
import json, os, re, subprocess, html
from datetime import date

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'index.html')

DOCS = [
    # (id, 그룹, 제목, 종류, 원본 경로(docs/ 기준), 한 줄 설명)
    ('service-definition', '기획 문서', '서비스 정의서', 'md', 'planning/service-definition.md',
     '문제 · 타깃 · MVP 범위 · 정책. 기능 범위를 판단하는 기준'),
    ('flowchart', '기획 문서', '서비스 플로우', 'md', 'planning/flowchart.md',
     '화면 목록과 흐름'),
    ('customer-journey', '기획 문서', '고객 여정 지도', 'md', 'planning/customer-journey.md',
     '병목 5구간에서 사용자의 행동 · 불편 · 감정'),
    ('user-story-map', '기획 문서', '유저 스토리 맵', 'xlsx', 'planning/user-story-map.xlsx',
     '페르소나별 활동 · 스토리 · MVP 선 · 확인 필요'),
    ('persona-journey', '조사', '페르소나와 여정 지도', 'html', 'research/persona-journey.html',
     'A 일정 담당자 · B-1 친구 · B-2 부모님 · C 혼자 여행자'),
    ('competitor-user-voice', '조사', '경쟁 앱 사용자 후기 (VOC)', 'html', 'research/competitor-user-voice.html',
     'App Store · Google Play 후기로 본 불만과 요청'),
    ('app-teardown', '조사', '스마트래블 · 트랩플랜 화면 분석', 'html', 'research/app-teardown-smartravel-trapplan.html',
     '두 앱의 실제 화면과 기획자 메모 보강'),
]


def updated(path):
    try:
        out = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', path], cwd=ROOT,
                             capture_output=True, text=True).stdout.strip()
        return out or str(date.today())
    except Exception:
        return str(date.today())


def read_xlsx(path):
    from openpyxl import load_workbook
    wb = load_workbook(path, data_only=True)
    ws = wb['스토리보드 상세']
    head = [c.value for c in ws[1]]
    rows, last = [], {}
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not r[2]:
            continue
        d = {}
        for k, v in zip(head, r):
            if k is None:
                continue
            if v is None and k in ('페르소나', '활동 (Backbone)'):
                v = last.get(k)   # 세로로 합친 칸은 위 값을 이어 받는다
            d[k] = v
            last[k] = d[k]
        rows.append(d)
    op = wb['확인 필요']
    opens, hdr = [], None
    for r in op.iter_rows(values_only=True):
        vals = [v for v in r[1:8]]
        if vals and vals[0] == 'No':
            hdr = vals
            continue
        if hdr and isinstance(vals[0], (int, float)):
            opens.append(dict(zip(hdr, vals)))
    return {'stories': rows, 'open': opens}


def strip_back_link(s):
    # 조사 문서 안의 '목차로 돌아가기' 링크는 아카이브에서는 쓸 곳이 없다
    return re.sub(r'<a[^>]*href="index\.html"[^>]*>.*?</a>', '', s, flags=re.S)


docs = []
for did, group, title, kind, rel, desc in DOCS:
    path = os.path.join(ROOT, rel)
    d = {'id': did, 'group': group, 'title': title, 'kind': kind, 'src': 'docs/' + rel,
         'desc': desc, 'updated': updated(path)}
    if kind == 'md':
        d['body'] = open(path, encoding='utf-8').read()
    elif kind == 'html':
        d['body'] = strip_back_link(open(path, encoding='utf-8').read())
    else:
        d['body'] = read_xlsx(path)
    docs.append(d)

data = json.dumps({'built': str(date.today()), 'docs': docs}, ensure_ascii=False)
data = data.replace('</', '<\\/')   # 문서 안의 </script>가 아카이브를 깨지 않게

tpl = open(os.path.join(ROOT, 'archive_template.html'), encoding='utf-8').read()
marked = open(os.path.join(ROOT, 'vendor', 'marked-12.0.2.min.js'), encoding='utf-8').read()
out = tpl.replace('/*__MARKED__*/', marked).replace('/*__DATA__*/null', data)
open(OUT, 'w', encoding='utf-8').write(out)
print('built', OUT, f'{len(out)/1024:.0f}KB', len(docs), 'docs')
