# -*- coding: utf-8 -*-
"""기획 아카이브(docs/index.html)를 만든다.

원본은 docs/planning/*.md · user-story-map.xlsx · docs/research/*.html 이다.
원본을 고친 뒤 이 스크립트를 다시 실행하면 아카이브가 새로 만들어진다.

    pip install markdown openpyxl pillow
    python3 docs/build_archive.py

- 문서 내용은 만들 때 HTML로 바꿔 넣는다. 그래서 스크립트가 막힌 미리보기에서도 글이 보인다.
- 탭은 CSS만으로 동작한다. 스크립트는 주소(#) 연동과 다이어그램 그리기에만 쓴다.
- 다이어그램(mermaid)만 인터넷에서 불러오고, 못 불러오면 다이어그램 원문을 보여 준다.
- 조사 문서의 캡처 이미지는 작게 다시 저장해서 넣는다(원본 파일은 그대로).
"""
import base64, html, io, json, os, re, subprocess
from datetime import date

import markdown
from openpyxl import load_workbook

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'index.html')
E = lambda s: html.escape('' if s is None else str(s), quote=True)

# 기획 프로세스 순서의 탭. (탭 id, 번호, 탭 이름, 한 줄 설명, [문서...])
# 문서: (id, 제목, 종류, docs/ 기준 경로, 설명)
STEPS = [
    ('research', '1', '조사', '시장과 사용자의 실제 목소리', [
        ('competitor-user-voice', '경쟁 앱 사용자 후기 (VOC)', 'html', 'research/competitor-user-voice.html',
         'App Store · Google Play 후기로 본 불만과 요청'),
        ('app-teardown', '스마트래블 · 트랩플랜 화면 분석', 'html', 'research/app-teardown-smartravel-trapplan.html',
         '두 앱의 실제 화면과 기획자 메모 보강'),
    ]),
    ('persona', '2', '페르소나 · 여정', '누가, 어디서 막히는가', [
        ('persona-journey', '페르소나와 여정 지도', 'html', 'research/persona-journey.html',
         'A 일정 담당자 · B-1 친구 · B-2 부모님 · C 혼자 여행자'),
        ('customer-journey', '고객 여정 지도', 'md', 'planning/customer-journey.md',
         '병목 5구간에서 사용자의 행동 · 불편 · 감정'),
    ]),
    ('definition', '3', '서비스 정의', '무엇을 만들고 무엇을 안 만드는가', [
        ('service-definition', '서비스 정의서', 'md', 'planning/service-definition.md',
         '문제 · 타깃 · MVP 범위 · 정책. 기능 범위를 판단하는 기준'),
    ]),
    ('storymap', '4', '유저 스토리 맵', '페르소나별 활동 · 스토리 · MVP 선', [
        ('user-story-map', '유저 스토리 맵', 'xlsx', 'planning/user-story-map.xlsx',
         '페르소나별 활동 · 스토리 · MVP 선 · 확인 필요'),
    ]),
    ('flow', '5', '서비스 플로우', '화면 목록과 흐름', [
        ('flowchart', '서비스 플로우', 'md', 'planning/flowchart.md', '화면 목록과 흐름'),
    ]),
    ('prototype', '6', '프로토타입', '플로우를 화면으로 확인', []),
]


def updated(path):
    try:
        out = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', path], cwd=ROOT,
                             capture_output=True, text=True).stdout.strip()
        return out or str(date.today())
    except Exception:
        return str(date.today())


# ---------- 마크다운 ----------
DOC_FILES = {}   # 'service-definition.md' -> 'service-definition'


def md_to_html(did, text):
    used = set()

    def slugify(value, sep):
        s = re.sub(r'[^\w가-힣]+', '-', value.strip().lower()).strip('-') or 'sec'
        k, i = f'{did}--{s}', 2
        while k in used:
            k, i = f'{did}--{s}-{i}', i + 1
        used.add(k)
        return k

    m = markdown.Markdown(extensions=['tables', 'fenced_code', 'sane_lists', 'nl2br', 'toc'],
                          extension_configs={'toc': {'slugify': slugify, 'toc_depth': '2-3'}})
    # 목록 바로 위에 빈 줄이 없어도 목록으로 보이게(GitHub과 같게)
    lines, prev = [], ''
    for ln in text.split('\n'):
        is_item = re.match(r'\s*([-*+]|\d+\.)\s', ln)
        prev_item = re.match(r'\s*([-*+]|\d+\.)\s', prev)
        if is_item and prev.strip() and not prev_item and not prev.lstrip().startswith(('|', '>', '#')):
            lines.append('')
        lines.append(ln)
        prev = ln
    body = m.convert('\n'.join(lines))
    toc = m.toc_tokens

    # 다른 문서로 가는 링크(./xxx.md)는 아카이브 안의 문서로
    def relink(mo):
        href = mo.group(1)
        name = os.path.basename(href.split('#')[0])
        if name in DOC_FILES:
            return f'href="#{DOC_FILES[name]}"'
        if href.startswith('http'):
            return f'href="{href}" target="_blank" rel="noopener"'
        return mo.group(0)
    body = re.sub(r'href="([^"]+)"', relink, body)
    # 머메이드 코드 → 다이어그램 자리
    body = re.sub(r'<pre><code class="language-mermaid">(.*?)</code></pre>',
                  lambda mo: f'<pre class="mermaid">{mo.group(1)}</pre>', body, flags=re.S)
    # 문서 맨 위 제목(h1)은 머리글과 겹치므로 뺀다
    body = re.sub(r'<h1[^>]*>.*?</h1>', '', body, count=1, flags=re.S)

    def toc_html(items):
        out = ''
        for t in items:
            out += f'<li><a href="#{t["id"]}">{t["name"]}</a>'
            if t.get('children'):
                out += '<ul>' + toc_html(t['children']) + '</ul>'
            out += '</li>'
        return out
    flat = toc[0]['children'] if len(toc) == 1 and toc[0]['level'] == 1 else toc
    toc_block = f'<details class="toc"><summary>목차</summary><ul>{toc_html(flat)}</ul></details>' if flat else ''
    return toc_block + f'<div class="md">{body}</div>'


# ---------- 조사 HTML ----------
def shrink_images(s):
    try:
        from PIL import Image
    except Exception:
        return s

    def one(mo):
        raw = base64.b64decode(mo.group(2))
        try:
            im = Image.open(io.BytesIO(raw)).convert('RGB')
        except Exception:
            return mo.group(0)
        if im.width > 560:
            im = im.resize((560, round(im.height * 560 / im.width)), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=45, optimize=True, progressive=True)
        if buf.tell() >= len(raw):
            return mo.group(0)
        return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
    return re.sub(r'data:image/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)', one, s)


PRERENDER_JS = r'''
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route('**/*', r => /^(file|data|about):/.test(r.request().url()) ? r.continue() : r.abort());
  await p.goto('file://' + process.argv[process.argv.length - 1]);
  await p.waitForTimeout(500);
  const h = await p.evaluate(() => { document.querySelectorAll('script').forEach(s => s.remove()); return '<!doctype html>\n' + document.documentElement.outerHTML; });
  process.stdout.write(h);
  await b.close();
})();
'''


def prerender(path):
    # 스크립트로 그리는 조사 문서는 미리 그려서 넣는다(스크립트가 막힌 미리보기 대비).
    # Node.js + Playwright가 없으면 원본을 그대로 쓴다.
    try:
        out = subprocess.run(['node', '-e', PRERENDER_JS, path], capture_output=True, text=True, timeout=60)
        if out.returncode == 0 and len(out.stdout) > 1000:
            return out.stdout
    except Exception:
        pass
    return open(path, encoding='utf-8').read()


def scope_css(css, scope):
    """조사 문서의 CSS가 아카이브 화면을 건드리지 않게, 모든 규칙 앞에 scope를 붙인다."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        head = css[i:j].strip()
        # 짝이 맞는 } 찾기
        depth, k = 1, j + 1
        while k < n and depth:
            depth += {'{': 1, '}': -1}.get(css[k], 0)
            k += 1
        block = css[j + 1:k - 1]
        if head.startswith('@media') or head.startswith('@supports'):
            out.append(f'{head}{{{scope_css(block, scope)}}}')
        elif head.startswith('@import'):
            pass
        elif head.startswith('@'):
            out.append(f'{head}{{{block}}}')
        else:
            sels = []
            for sel in head.split(','):
                sel = sel.strip()
                m = re.match(r'^(:root|html|body)\b(.*)$', sel)
                if m:
                    rest = re.sub(r'^\s*(body\b)?', '', m.group(2))
                    sels.append(scope + rest)
                else:
                    sels.append(f'{scope} {sel}')
            out.append(f'{", ".join(sels)}{{{block}}}')
        i = k
    return '\n'.join(out)


def research_html(did, path):
    src = open(path, encoding='utf-8').read()
    s = prerender(path) if '<script' in src else src
    s = re.sub(r'<a[^>]*href="index\.html"[^>]*>.*?</a>', '', s, flags=re.S)   # 목차로 돌아가기 링크
    s = shrink_images(s)
    # 미리보기 창에서는 iframe이 막히므로, 본문을 그대로 넣고 CSS는 이 문서 안에서만 쓰이게 묶는다
    css = '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', s, flags=re.S))
    body = re.search(r'<body[^>]*>(.*)</body>', s, flags=re.S).group(1)
    body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
    scope = f'.rs-{did}'
    return f'<style>{scope_css(css, scope)}</style><div class="rs rs-{did}">{body}</div>'


# ---------- 유저 스토리 맵 ----------
def usm_html(path):
    wb = load_workbook(path, data_only=True)
    ws = wb['스토리보드 상세']
    head = [c.value for c in ws[1]]
    S, last = [], {}
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not r[2]:
            continue
        d = {}
        for k, v in zip(head, r):
            if k is None:
                continue
            if v is None and k in ('페르소나', '활동 (Backbone)'):
                v = last.get(k)
            d[k] = v
            last[k] = v
        S.append(d)
    O, hdr = [], None
    for r in wb['확인 필요'].iter_rows(values_only=True):
        vals = list(r[1:8])
        if vals and vals[0] == 'No':
            hdr = vals
            continue
        if hdr and isinstance(vals[0], (int, float)):
            O.append(dict(zip(hdr, vals)))

    rel = lambda r: '확인' if r == '확인 필요' else r
    tabs = [('A', 'A 일정 담당자'), ('B', 'B 동행자'), ('C', 'C 혼자 여행자'), ('open', '확인 필요')]
    out = '<div class="subtabs usm">'
    for i, (k, name) in enumerate(tabs):
        out += f'<input type="radio" name="usm" id="usm-{k}" {"checked" if i == 0 else ""}><label for="usm-{k}">{name}</label>'
    out += '<div class="subpanels">'
    F = ['화면 (플로우 박스 · 섹션)', '사용자 흐름 (User Flow)', '상호작용 (Interaction)', '피드백 (Feedback)',
         '상태 (State)', '주석 (Annotations)', '수용 기준', '프로토타입', '근거 문서']
    for k, name in tabs[:3]:
        st = [s for s in S if s['ID'][:1] == k]
        acts = list(dict.fromkeys(s['활동 (Backbone)'] for s in st))
        cnt = lambda r: sum(1 for s in st if s['릴리스'] == r)
        out += f'<div class="subpanel" id="usmp-{k}">'
        out += (f'<div class="stats"><div class="stat"><b>{len(st)}</b>스토리</div><div class="stat"><b>{cnt("MVP")}</b>MVP</div>'
                f'<div class="stat"><b>{cnt("보류")}</b>보류</div><div class="stat"><b>{cnt("확인 필요")}</b>확인 필요</div>'
                f'<div class="stat"><b>{sum(1 for s in st if s["프로토타입"] == "있음")}</b>프로토타입 있음</div></div>'
                '<div class="alegend"><span><i class="sw mvp"></i>MVP</span><span><i class="sw hold"></i>보류</span>'
                '<span><i class="sw check"></i>확인 필요</span><span><i class="sw red"></i>빨간 선 = MVP 선</span><span>카드를 누르면 아래 상세로 가요</span></div>')
        out += '<div class="map"><table><tr><th class="rowlab">활동</th>'
        for i, a in enumerate(acts):
            tasks = list(dict.fromkeys(s['단계 (Task)'] for s in st if s['활동 (Backbone)'] == a))
            out += f'<th>{i+1}. {E(a)}<small>{"<br>".join("· " + E(t) for t in tasks)}</small></th>'
        out += '</tr>'
        for rels, label, line in ((['MVP'], 'MVP', True), (['보류', '확인 필요'], 'MVP 밖', False)):
            cols = [[s for s in st if s['활동 (Backbone)'] == a and s['릴리스'] in rels] for a in acts]
            if not any(cols):
                continue
            out += f'<tr class="{"line" if line else ""}"><td class="rowlab">{label}</td>'
            for c in cols:
                out += '<td>' + ''.join(
                    f'<a class="scard {rel(s["릴리스"])}" href="#s-{s["ID"]}"><span class="id">{s["ID"]}</span> {E(s["카드 제목"])}'
                    f'<span class="pr">프로토타입 {E(s["프로토타입"])}</span></a>' for s in c) + '</td>'
            out += '</tr>'
        out += '</table></div><div class="stories">'
        for s in st:
            out += (f'<div class="astory" id="s-{s["ID"]}"><h3><span class="apill {rel(s["릴리스"])}">{E(s["릴리스"])}</span>'
                    f'{s["ID"]} · {E(s["카드 제목"])}</h3><p class="us">{E(s["유저 스토리"])}</p><dl>'
                    f'<dt>활동 · 단계</dt><dd>{E(s["활동 (Backbone)"])} · {E(s["단계 (Task)"])}</dd>')
            for f in F:
                out += f'<dt>{E(re.sub(r" \(.*\)$", "", f))}</dt><dd>{E(s.get(f))}</dd>'
            out += '</dl></div>'
        out += '</div></div>'
    out += ('<div class="subpanel" id="usmp-open"><p class="note">문서에 아직 정해지지 않은 정책입니다. 결정은 엑셀의 노란 \'결정\' 칸에 적습니다.</p>'
            '<div class="owrap"><table class="otable"><tr><th>No</th><th>정하지 않은 것</th><th>걸린 스토리</th><th>어디에 적혀 있나</th><th>정해야 할 질문</th><th>결정</th></tr>')
    for o in O:
        dec = o.get('결정 (기획자가 적는 칸)')
        out += (f'<tr><td>{E(o["No"])}</td><td>{E(o["정하지 않은 것"])}</td><td>{E(o["걸린 스토리"])}</td>'
                f'<td>{E(o["어디에 적혀 있나"])}</td><td>{E(o["정해야 할 질문"])}</td>'
                f'<td class="{"" if dec else "blank"}">{E(dec or "아직")}</td></tr>')
    out += '</table></div></div></div></div>'
    return out


# ---------- 조립 ----------
for _, _, _, _, docs in STEPS:
    for did, _, kind, rel, _ in docs:
        DOC_FILES[os.path.basename(rel)] = did

css = open(os.path.join(ROOT, 'archive_style.css'), encoding='utf-8').read()
# 탭을 CSS만으로 움직이는 규칙(고른 탭의 내용만 보이기)
rules = []
for sid, _, _, _, docs in STEPS:
    rules.append(f'#tab-{sid}:checked ~ .asteps label[for=tab-{sid}]{{color:var(--text);border-bottom-color:var(--text)}}'
                 f'#tab-{sid}:checked ~ .asteps label[for=tab-{sid}] .num{{background:var(--text);color:#fff}}'
                 f'#tab-{sid}:checked ~ .alayout .panels #panel-{sid}{{display:block}}')
    for did, *_ in docs:
        rules.append(f'#doc-{did}:checked + label{{background:var(--text);color:#fff;border-color:var(--text)}}'
                     f'#doc-{did}:checked ~ .subpanels #docp-{did}{{display:block}}')
for k in ('A', 'B', 'C', 'open'):
    rules.append(f'#usm-{k}:checked + label{{color:var(--text);border-bottom-color:var(--text);font-weight:600}}'
                 f'#usm-{k}:checked ~ .subpanels #usmp-{k}{{display:block}}')
css += '\n' + '\n'.join(rules)
tabs, panels = '', ''
for i, (sid, num, name, sub, docs) in enumerate(STEPS):
    tabs += f'<input type="radio" name="step" id="tab-{sid}" {"checked" if i == 0 else ""}>'
    panels_html = ''
    if sid == 'prototype':
        panels_html = ('<div class="apage"><div class="doc-head"><h1>프로토타입</h1><dl class="props"><dt>설명</dt><dd>서비스 플로우를 화면으로 확인하는 프로토타입. 모바일 크기 기준</dd>'
                       '<dt>원본</dt><dd><code>prototype/app.html</code></dd></dl></div>'
                       '<a class="bigbtn" href="../prototype/app.html" target="_blank" rel="noopener">app.html 새 탭에서 열기 ↗</a>'
                       '<p class="note">미리보기 창에서는 이 링크가 열리지 않을 수 있어요. 그럴 땐 prototype/app.html 파일을 따로 열어 주세요.</p></div>')
    else:
        if len(docs) > 1:
            panels_html += f'<div class="subtabs">'
            for j, (did, title, kind, rel, desc) in enumerate(docs):
                panels_html += f'<input type="radio" name="sub-{sid}" id="doc-{did}" {"checked" if j == 0 else ""}><label for="doc-{did}">{E(title)}</label>'
            panels_html += '<div class="subpanels">'
        for did, title, kind, rel, desc in docs:
            path = os.path.join(ROOT, rel)
            kind_name = {'md': '문서 (Markdown)', 'xlsx': '스프레드시트 (Excel)', 'html': '조사 자료 (HTML)'}[kind]
            headh = (f'<div class="doc-head"><h1>{E(title)}</h1><dl class="props"><dt>설명</dt><dd>{E(desc)}</dd>'
                     f'<dt>종류</dt><dd>{kind_name}</dd><dt>원본</dt><dd><code>docs/{rel}</code></dd>'
                     f'<dt>최종 수정</dt><dd>{updated(path)}</dd></dl></div>')
            if kind == 'md':
                body = f'<div class="apage">{headh}{md_to_html(did, open(path, encoding="utf-8").read())}</div>'
            elif kind == 'xlsx':
                body = f'<div class="apage wide"><div class="narrow">{headh}</div>{usm_html(path)}</div>'
            else:
                body = f'<div class="apage wide"><div class="narrow">{headh}</div>{research_html(did, path)}</div>'
            panels_html += f'<div class="subpanel" id="docp-{did}">{body}</div>' if len(docs) > 1 else body
        if len(docs) > 1:
            panels_html += '</div></div>'
    sec = f'<section class="panel" id="panel-{sid}">{panels_html}</section>'
    if sid == 'research':
        tail_panel = sec   # 이미지가 많아 파일 맨 끝에 둔다(미리보기가 큰 파일의 뒷부분을 자르는 경우 대비)
    else:
        panels += sec

panels += tail_panel
labels = ''.join(f'<label for="tab-{sid}"><span class="num">{num}</span>{E(name)}<small>{E(sub)}</small></label>'
                 for sid, num, name, sub, _ in STEPS)
docmap = {did: [sid, len(docs) > 1] for sid, _, _, _, docs in STEPS for did, *_ in docs}

page = f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>트래블메이커 기획 아카이브</title>
<!-- 이 파일은 docs/build_archive.py가 만든다. 직접 고치지 말고 원본 문서를 고친 뒤 다시 만든다. -->
<style>{css}</style>
<script>
// 주소(#) ↔ 탭 연동. 스크립트가 없어도 탭은 CSS만으로 동작한다.
const DOCMAP = {json.dumps(docmap, ensure_ascii=False)};
function openHash() {{
  const h = decodeURIComponent(location.hash.slice(1)); if (!h) return;
  let doc = h.split('--')[0], el = null;
  if (h.startsWith('s-')) {{ const p = h[2]; const r = document.getElementById('usm-' + p); if (r) r.checked = true; doc = 'user-story-map'; }}
  const step = DOCMAP[doc] ? DOCMAP[doc][0] : (document.getElementById('tab-' + h) ? h : null);
  if (step) document.getElementById('tab-' + step).checked = true;
  if (DOCMAP[doc] && DOCMAP[doc][1]) document.getElementById('doc-' + doc).checked = true;
  el = document.getElementById(h);
  if (el && !el.matches('input')) setTimeout(() => el.scrollIntoView({{ block: 'start' }}), 0);
  else window.scrollTo(0, 0);
}}
window.addEventListener('hashchange', openHash); document.addEventListener('DOMContentLoaded', openHash);
document.addEventListener('change', e => {{
  const r = e.target; if (!r.matches('input[type=radio]')) return;
  // 탭을 바꾸면 내용의 맨 위부터 보이게
  if (r.name === 'step' || r.name.startsWith('sub-') || r.name === 'usm') window.scrollTo(0, 0);
  if (r.name === 'step') {{ try {{ history.replaceState(null, '', '#' + r.id.slice(4)); }} catch (err) {{}} }}
}});
// 왼쪽 사이드바: 지금 단계의 문서 목록 + 지금 문서의 목차를 늘 보이게 (넓은 화면). 스크립트가 없으면 본문 위 탭 · 목차를 그대로 쓴다.
function buildAside() {{
  const A = document.getElementById('aside'); if (!A) return;
  const panel = [...document.querySelectorAll('.panel')].find(p => getComputedStyle(p).display !== 'none');
  if (!panel) {{ A.innerHTML = ''; return; }}
  const stepLab = document.querySelector('.asteps label[for=' + document.querySelector('input[name=step]:checked').id + ']');
  let h = '<p class="as-step">' + (stepLab ? stepLab.childNodes[1].textContent : '') + '</p>';
  const subs = panel.querySelector(':scope > .subtabs');
  const docs = subs ? [...subs.querySelectorAll(':scope > input')] : [];
  const cur = docs.find(r => r.checked);
  const visible = (cur ? panel.querySelector('#docp-' + cur.id.slice(4)) : panel);
  const tocOf = el => {{ const t = el && el.querySelector('.toc > ul'); return t ? '<div class="as-toc"><ul>' + t.innerHTML + '</ul></div>' : ''; }};
  const usmOf = el => {{ const u = el && el.querySelector('.usm'); if (!u) return '';
    return '<div class="as-toc"><ul>' + [...u.querySelectorAll(':scope > input')].map(r => '<li><label for="' + r.id + '" class="' + (r.checked ? 'on' : '') + '">' + u.querySelector('label[for=' + r.id + ']').textContent + '</label></li>').join('') + '</ul></div>'; }};
  if (docs.length) {{
    h += '<ul class="as-docs">' + docs.map(r => {{ const lab = subs.querySelector('label[for=' + r.id + ']').textContent;
      return '<li><label for="' + r.id + '" class="' + (r.checked ? 'on' : '') + '">' + lab + '</label>' + (r.checked ? tocOf(visible) + usmOf(visible) : '') + '</li>'; }}).join('') + '</ul>';
  }} else {{
    const t = panel.querySelector('.doc-head h1');
    h += '<ul class="as-docs"><li><span class="on">' + (t ? t.textContent : '') + '</span>' + tocOf(panel) + usmOf(panel) + '</li></ul>';
  }}
  A.innerHTML = h;
  document.body.classList.toggle('has-aside', !!h);
  const top = document.querySelector('.asteps').offsetHeight;
  A.style.top = top + 'px'; A.style.height = 'calc(100vh - ' + top + 'px)';
  markToc();
}}
// 스크롤 위치에 맞춰 목차의 지금 제목에 불 켜기
function markToc() {{
  const A = document.getElementById('aside'); if (!A) return;
  const links = [...A.querySelectorAll('.as-toc a')]; if (!links.length) return;
  let on = null;
  for (const a of links) {{ const el = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
    if (el && el.offsetParent && el.getBoundingClientRect().top < 140) on = a; }}
  links.forEach(a => a.classList.toggle('on', a === on));
  if (on) {{ const r = on.getBoundingClientRect(), ar = A.getBoundingClientRect(); if (r.top < ar.top + 40 || r.bottom > ar.bottom - 20) on.scrollIntoView({{ block: 'nearest' }}); }}
}}
document.addEventListener('DOMContentLoaded', buildAside);
document.addEventListener('change', () => setTimeout(buildAside, 0));
window.addEventListener('hashchange', () => setTimeout(buildAside, 0));
window.addEventListener('resize', buildAside);
window.addEventListener('scroll', () => {{ if (!window._mt) window._mt = requestAnimationFrame(() => {{ window._mt = 0; markToc(); }}); }}, {{ passive: true }});
// 다이어그램: 인터넷에서 도구를 불러와 그린다. 못 불러오면 원문이 그대로 보인다.
document.addEventListener('DOMContentLoaded', function () {{
  if (!document.querySelector('pre.mermaid')) return;
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';
  s.onload = () => {{ try {{ mermaid.initialize({{ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', flowchart: {{ htmlLabels: false }} }});
    window.drawMM = () => {{ const n = [...document.querySelectorAll('pre.mermaid:not([data-processed])')].filter(p => p.offsetParent);
      if (n.length) mermaid.run({{ nodes: n }}).catch(() => {{}}); }};
    document.addEventListener('change', () => setTimeout(window.drawMM, 0));
    window.addEventListener('hashchange', () => setTimeout(window.drawMM, 0));
    window.drawMM(); }} catch (e) {{}} }};
  document.head.appendChild(s);
}});
</script>
</head>
<body>
<header class="atop">
  <div class="brand"><span class="mark">T</span><b>트래블메이커 기획 아카이브</b><span class="built">생성 {date.today()} · 원본은 docs/ 폴더</span></div>
</header>
{tabs}
<nav class="asteps" aria-label="기획 단계">{labels}</nav>
<div class="alayout"><aside class="aside" id="aside" aria-label="문서 · 목차"></aside>
<main class="panels">{panels}</main></div>
</body>
</html>
'''
open(OUT, 'w', encoding='utf-8').write(page)
print('built', OUT, f'{len(page.encode())/1024:.0f}KB')
