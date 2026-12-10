# SimTrust 중간발표 덱 빌드 스크립트
# - 레이아웃 뼈대(표지·제목·바닥글)는 mckinsey-pptx 플러그인을 쓰고
# - 캡처 이미지와 세부 도형은 python-pptx로 직접 얹는다 (플러그인 템플릿엔 이미지 칸이 없음)
# 실행: <venv>\python.exe build_deck.py  →  SimTrust_중간발표.pptx
import os, sys, glob
from dataclasses import replace

# 플러그인 패키지 경로 (버전 폴더가 바뀌어도 찾도록 glob)
PLUGIN = sorted(glob.glob(os.path.expanduser("~/.claude/plugins/cache/axlabs/axlabs-mckinsey-pptx/*")))[-1]
sys.path.insert(0, PLUGIN)

from lxml import etree
from PIL import Image
from pptx.util import Inches, Pt
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR, MSO_SHAPE_TYPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.oxml.ns import qn
from mckinsey_pptx import PresentationBuilder
from mckinsey_pptx.theme import Theme, Palette, Typography, Layout, rgb
from mckinsey_pptx.base import (add_textbox, write_paragraph, add_title,
                                add_footer, add_oval, blank_slide)

HERE = os.path.dirname(os.path.abspath(__file__))
ASSET = os.path.join(HERE, "assets")
OUT = os.path.join(HERE, "SimTrust_중간발표.pptx")
FONT = "맑은 고딕"

# ---------- 색: 목업과 같은 토스 회색 단계 + 파랑 한 계열 ----------
G900, G700, G600, G500 = rgb("191F28"), rgb("4E5968"), rgb("6B7684"), rgb("8B95A1")
G400, G300, G200, G100, G50 = rgb("B0B8C1"), rgb("D1D6DB"), rgb("E5E8EB"), rgb("F2F4F6"), rgb("F9FAFB")
B50, B200, B500, B700 = rgb("E8F3FF"), rgb("90C2FF"), rgb("3182F6"), rgb("1B64DA")
C0, C1, C2, C3 = rgb("5794E4"), rgb("246ECE"), rgb("195097"), rgb("0C3060")  # AI 조건 0~3 단계색
WHITE = rgb("FFFFFF")

THEME = Theme(
    palette=Palette(dark_navy=G900, deep_navy=G900, bright_blue=B500, mid_blue=B700,
                    light_blue=B200, royal_blue=B500, text_dark=G900, rule_gray=G300,
                    light_gray=G200, soft_gray=G100, grid_gray=G300, footer_gray=G500,
                    placeholder_gray=G400, status_green=B500, status_amber=B200,
                    status_red=G500),
    typography=Typography(family=FONT, title_size=26, section_title_size=16,
                          body_size=14, small_size=12, footer_size=10),
    layout=replace(Layout(), margin_left_in=0.75, margin_right_in=0.75, title_top_in=0.66,
                   title_height_in=0.55, title_underline_top_in=1.32, body_top_in=1.5),
    copyright_text="SimTrust · SE4",
)
L, R = 0.75, 13.333 - 0.75   # 좌우 여백 기준선 (여백을 넉넉히)
In = Inches
LEFT, CENTER, RIGHT_A = PP_ALIGN.LEFT, PP_ALIGN.CENTER, PP_ALIGN.RIGHT
TOP, MID, BOT = MSO_ANCHOR.TOP, MSO_ANCHOR.MIDDLE, MSO_ANCHOR.BOTTOM


# ---------- 작은 도우미 ----------
def est_w(text, size):
    """글자 폭 대충 계산 (맑은 고딕 굵게 기준: 한글 1em, 영문·숫자 0.58em, 공백 0.3em, 기호 0.4em)"""
    def em(c):
        if ord(c) > 0x2E80:
            return 1.0
        if c == " ":
            return 0.3
        return 0.58 if c.isalnum() else 0.4
    return sum(em(c) for c in text) * size / 72


def box(slide, x, y, w, h, fill=None, line=None, lw=0.75, rounded=0.0, dash=False):
    """사각형(rounded>0이면 둥근 모서리, 값은 짧은 변 대비 비율). dash=True면 점선 테두리"""
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    s = slide.shapes.add_shape(kind, In(x), In(y), In(w), In(h))
    s.shadow.inherit = False
    if rounded:
        s.adjustments[0] = rounded
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid(); s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line; s.line.width = Pt(lw)
        if dash:
            s.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    return s


def put(tf, lines, pad=0.0, anchor=TOP):
    """텍스트 프레임에 줄 단위로 쓰기. 줄은 str 또는 dict(t, size, bold, color, align, sb)
    t 대신 runs=[(글자, 색, 굵게)]를 주면 한 줄 안에서 색을 섞는다"""
    tf.word_wrap = True
    for m in ("margin_left", "margin_right", "margin_top", "margin_bottom"):
        setattr(tf, m, In(pad))
    tf.vertical_anchor = anchor
    for i, ln in enumerate(lines):
        if isinstance(ln, str):
            ln = dict(t=ln)
        size, color = ln.get("size", 16), ln.get("color", G900)
        if "runs" in ln:
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.alignment = ln.get("align", LEFT)
            if ln.get("sb"):
                p.space_before = Pt(ln["sb"])
            for t, c, b in ln["runs"]:
                r = p.add_run(); r.text = t
                r.font.size = Pt(size); r.font.bold = b; r.font.color.rgb = c; r.font.name = ln.get("font", FONT)
        else:
            write_paragraph(tf, ln["t"], size=size, bold=ln.get("bold", False), color=color,
                            family=ln.get("font", FONT), align=ln.get("align", LEFT),
                            space_before=ln.get("sb"), first=(i == 0))


def text(slide, x, y, w, h, lines, anchor=TOP):
    tb = add_textbox(slide, x, y, w, h, anchor=anchor)
    put(tb.text_frame, lines, anchor=anchor)
    return tb


def pill(slide, x, y, label, fill=B50, color=B700, size=12, h=0.32, right=False):
    """작은 알약 모양 이름표. right=True면 x가 오른쪽 끝 기준"""
    w = est_w(label, size) + 0.45
    if right:
        x = x - w
    s = box(slide, x, y, w, h, fill=fill, rounded=0.5)
    put(s.text_frame, [dict(t=label, size=size, bold=True, color=color, align=CENTER)], anchor=MID)
    return s


def badge(slide, cx, cy, n, d=0.36, fill=B500, size=14):
    """번호 동그라미 (중심 좌표 기준)"""
    s = add_oval(slide, cx - d / 2, cy - d / 2, d, d, fill=fill)
    put(s.text_frame, [dict(t=str(n), size=size, bold=True, color=WHITE, align=CENTER)], anchor=MID)
    return s


def arrow(slide, x1, y1, x2, y2, color=G400, w=1.5):
    """끝에 화살촉이 달린 직선"""
    c = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, In(x1), In(y1), In(x2), In(y2))
    c.line.color.rgb = color; c.line.width = Pt(w)
    tail = etree.SubElement(c.line._get_or_add_ln(), qn("a:tailEnd"))
    tail.set("type", "triangle"); tail.set("w", "med"); tail.set("len", "med")
    return c


def picture(slide, path, x, y, w=None, h=None, border=G200):
    pic = slide.shapes.add_picture(path, In(x), In(y), In(w) if w else None, In(h) if h else None)
    if border is not None:
        pic.line.color.rgb = border; pic.line.width = Pt(0.75)
    return pic


def crop(src, dst, bbox):
    """캡처에서 필요한 부분만 잘라 assets에 저장 (원본은 그대로 둠)"""
    Image.open(os.path.join(ASSET, src)).crop(bbox).save(os.path.join(ASSET, dst))
    return os.path.join(ASSET, dst)


# 판정 꼬리표 (목업 규칙: 파랑은 판정 단계에만, 자료 부족은 빈 동그라미)
VERDICT = {"trust": ("믿고 써도 됨", B500), "ref": ("참고용", B200),
           "ask": ("사람에게 물어볼 것", G400), "none": ("자료 부족", None)}


def verdict_chip(slide, x, y, kind, size=12, h=0.3):
    """판정 꼬리표 알약: 색 동그라미 + 판정 이름. 오른쪽 끝 x를 돌려준다"""
    label, col = VERDICT[kind]
    w = 0.42 + est_w(label, size) + 0.14
    box(slide, x, y, w, h, fill=G100, rounded=0.5)
    d = 0.14
    add_oval(slide, x + 0.16, y + (h - d) / 2, d, d, fill=col,
             line=None if col else G500, line_width=1.25)
    text(slide, x + 0.38, y, w - 0.4, h, [dict(t=label, size=size, bold=True)], anchor=MID)
    return x + w


def edge_chip(slide, x, y, size=11, h=0.3):
    """'경계' 점선 꼬리표 (목업의 고유 표식, 판정 문턱선과 같은 점선)"""
    w = est_w("경계", size) + 0.3
    s = box(slide, x, y, w, h, fill=WHITE, line=G500, lw=1.0, rounded=0.2, dash=True)
    put(s.text_frame, [dict(t="경계", size=size, bold=True, color=G700, align=CENTER)], anchor=MID)
    return x + w


def chrome(b, tag, title, mock=False):
    """본문 슬라이드 공통 틀: 왼쪽 위 평가 항목 이름표, 결론 한 줄 제목, 바닥글"""
    slide = blank_slide(b.prs)
    b._page += 1
    pill(slide, L, 0.26, tag)
    if mock:
        pill(slide, R, 0.26, "목업 · 숫자는 예시", fill=G700, color=WHITE, size=13, right=True)
    add_title(slide, title, THEME)
    add_footer(slide, THEME, page_number=b._page)
    return slide


# ---------- 슬라이드 ----------
def s01_cover(b):
    # 표지는 플러그인 cover 템플릿 (오른쪽 세로 띠, 큰 제목, 아래 메타)
    slide = b.add("cover_slide", title="SimTrust",
                  client="오픈소스 AI·SW 융합 프로젝트 · 중간발표",
                  date="2026. 10. 21   SE4 팀  김민우 · 강선우 · 김승하 · 양정우",
                  confidentiality=None)
    text(slide, L + 0.15, 3.95, 7.6, 0.6,
         [dict(t="가상 사용자의 지적, 얼마나 믿어도 될까", size=24, color=G700)])
    # 오른쪽 발표 순서 (평가 항목 6개 그대로)
    items = ["개요 · 목적", "오픈소스 · AI 적용", "산출물", "개발 진행 현황", "현재 이슈", "향후 계획"]
    text(slide, 9.2, 2.45, 3.3, 0.35, [dict(t="발표 순서", size=13, bold=True, color=G600)])
    for i, it in enumerate(items):
        text(slide, 9.2, 2.85 + i * 0.42, 3.3, 0.38,
             [dict(runs=[(f"{i + 1}   ", B500, True), (it, G700, False)], size=15)])


def s02_problem(b):
    s = chrome(b, "개요 · 목적", "만드는 건 빨라졌는데, 검증은 그대로다")
    # 윗줄: 문제 흐름 3칸 (칸마다 두 줄만)
    cards = [("바이브코딩", "MVP는 금방 나온다", False),
             ("사용자 검증", "여전히 사람 모으기부터", False),
             ("AI 가상 사용자", "맞는지 가릴 기준 없음", True)]
    gap = 0.7
    cw = (R - L - 2 * gap) / 3
    y, h = 1.85, 1.6
    for i, (a, c, hot) in enumerate(cards):
        x = L + i * (cw + gap)
        card = box(s, x, y, cw, h, fill=B50 if hot else G50, line=B500 if hot else None,
                   lw=1.25, rounded=0.08)
        put(card.text_frame, [dict(t=a, size=15, bold=True, color=B700 if hot else G600),
                              dict(t=c, size=19, bold=True, color=G900, sb=6)], pad=0.25, anchor=MID)
        if i < 2:
            arrow(s, x + cw + 0.15, y + h / 2, x + cw + gap - 0.15, y + h / 2, color=G400, w=2)
    # 아랫줄: 대상 사용자 한 줄 + 해결 한 줄
    y2 = 4.15
    text(s, L, y2, 5.6, 0.36, [dict(t="대상 사용자", size=14, bold=True, color=B700)])
    text(s, L, y2 + 0.42, 5.6, 0.5, [dict(t="1인·소규모 창업자", size=24, bold=True)])
    text(s, L, y2 + 1.05, 5.6, 0.9, [dict(t="지어낸 지적에 시간 쓰고,", size=17, color=G700),
                                     dict(t="진짜 문제는 놓친다", size=17, color=G700)])
    sx = L + 6.2
    sol = box(s, sx, y2, R - sx, 2.15, fill=G900, rounded=0.06)
    put(sol.text_frame, [dict(t="SimTrust", size=14, bold=True, color=B200),
                         dict(t="가상 사용자 지적을", size=21, bold=True, color=WHITE, sb=8),
                         dict(t="실제 사용자 지적으로 채점해", size=21, bold=True, color=WHITE),
                         dict(t="문제 유형별 신뢰도를 알려준다", size=21, bold=True, color=WHITE)],
        pad=0.4, anchor=MID)


def s03_result(b):
    s = chrome(b, "개요 · 목적", "지적마다 유형별 판정을 붙여, 고칠 것과 물어볼 것을 나눠준다", mock=True)
    # 5-1 점검 결과를 도형으로 다시 그림 (지적은 판정 4종이 다 보이는 4건만)
    x0, y0, w, h = L, 1.65, 8.4, 4.35
    box(s, x0, y0, w, h, fill=WHITE, line=G200, rounded=0.03)
    hx, hy = x0 + 0.35, y0 + 0.3
    head = [("2건", B500, True), ("은 바로 고치고, 4건은 먼저 사람에게 물어보세요", G900, True)]
    text(s, hx, hy, w - 0.7, 0.45, [dict(runs=head, size=19)])
    head_end = hx + est_w("2건은 바로 고치고, 4건은 먼저 사람에게 물어보세요", 19)
    colw = (w - 0.7 - 0.4) / 2
    lx, rx = hx, hx + colw + 0.4
    box(s, hx + colw + 0.2, y0 + 1.05, 0.01, h - 1.35, fill=G200)
    rows = {"left": ("바로 고칠 것", [("마감일이 상세 화면에 안 보임", "trust", True),
                                     ("학교별 필터를 못 찾음", "trust", True)]),
            "right": ("먼저 물어볼 것", [("지원 후 외부 폼에서 길을 잃음", "ref", True),
                                       ("연합·중앙 구분이 무슨 뜻인지 모름", "ask", False),
                                       ("메인 일러스트가 유치해 보임", "none", False)])}
    pins, chip_h = {}, 0.36
    for side, cx in (("left", lx), ("right", rx)):
        title, items = rows[side]
        text(s, cx, y0 + 0.95, colw, 0.35, [dict(t=title, size=15, bold=True, color=G600)])
        for i, (t, kind, edge) in enumerate(items):
            ry = y0 + 1.42 + i * 0.92
            text(s, cx, ry, colw, 0.32, [dict(t=t, size=14)])
            vx = verdict_chip(s, cx, ry + 0.38, kind, size=13, h=chip_h)
            if kind == "ask":
                pins[2] = (vx, ry + 0.38)
            if edge:
                ex = edge_chip(s, vx + 0.1, ry + 0.38, size=12, h=chip_h)
                if side == "right" and i == 0:
                    pins[3] = (ex, ry + 0.38)
    text(s, rx, y0 + h - 0.32, colw, 0.28, [dict(t="외 1건 · 참고용", size=12, color=G500)])
    badge(s, head_end + 0.3, hy + 0.22, 1)
    for n in (2, 3):
        px, py = pins[n]
        badge(s, px + 0.25, py + chip_h / 2, n, d=0.3, size=12)
    text(s, x0, y0 + h + 0.22, w, 0.36,
         [dict(t="판정 = 이 유형의 AI 지적이 얼마나 맞았고, 실제 문제를 얼마나 찾아냈는지로 매긴 등급",
               size=13, color=G600)])
    # 오른쪽: 번호 설명 (제목 + 한 줄)
    notes = [("할 일 한 줄", "고칠 것 · 물어볼 것 건수"), ("판정 꼬리표", "판정 4종으로 다음 행동"),
             ("경계 표시", "문턱에 붙은 유형")]
    tx = x0 + w + 0.75
    for i, (t, d) in enumerate(notes):
        yy = 1.95 + i * 1.35
        badge(s, tx - 0.35, yy + 0.2, i + 1)
        text(s, tx, yy, R - tx, 0.4, [dict(t=t, size=19, bold=True)])
        text(s, tx, yy + 0.5, R - tx, 0.4, [dict(t=d, size=14, color=G600)])


def s04_approach(b):
    s = chrome(b, "개요 · 목적", "실제 사용자 지적을 정답지로 삼아, 가상 사용자를 채점한다")
    # 윗줄: 사람·가상 → 채점 → 신뢰도 지도 → 새 MVP
    bw0, by1, by2, bh = 2.75, 1.75, 2.95, 0.95
    a = box(s, L, by1, bw0, bh, fill=G100, rounded=0.1)
    put(a.text_frame, [dict(t="사람 참가자 10명+", size=16, bold=True),
                       dict(t="사용 테스트 → 정답지", size=13, color=G700)], pad=0.22, anchor=MID)
    v = box(s, L, by2, bw0, bh, fill=B50, rounded=0.1)
    put(v.text_frame, [dict(t="가상 사용자", size=16, bold=True),
                       dict(t="같은 화면 · 같은 과제", size=13, color=G700)], pad=0.22, anchor=MID)
    fy, fh = 2.05, 1.55
    mid = fy + fh / 2
    cx, cw = L + bw0 + 0.55, 2.2
    c = box(s, cx, fy, cw, fh, fill=G900, rounded=0.1)
    put(c.text_frame, [dict(t="채점", size=22, bold=True, color=WHITE, align=CENTER)], anchor=MID)
    arrow(s, L + bw0 + 0.05, by1 + bh / 2, cx - 0.05, mid - 0.25, color=G400, w=1.75)
    arrow(s, L + bw0 + 0.05, by2 + bh / 2, cx - 0.05, mid + 0.25, color=G400, w=1.75)
    mx, mw = cx + cw + 0.55, 2.35
    m = box(s, mx, fy, mw, fh, fill=WHITE, line=B500, lw=1.5, rounded=0.1)
    put(m.text_frame, [dict(t="유형별", size=18, bold=True, align=CENTER),
                       dict(t="신뢰도 지도", size=18, bold=True, align=CENTER)], anchor=MID)
    arrow(s, cx + cw + 0.05, mid, mx - 0.05, mid, color=G400, w=1.75)
    nx = mx + mw + 0.55
    n = box(s, nx, fy, R - nx, fh, fill=G50, line=G200, rounded=0.1)
    put(n.text_frame, [dict(t="새 MVP 점검", size=18, bold=True, align=CENTER),
                       dict(t="참고값으로 붙임", size=13, color=G600, align=CENTER, sb=4)], anchor=MID)
    arrow(s, mx + mw + 0.05, mid, nx - 0.05, mid, color=G400, w=1.75)
    # 가운데: 가상 쪽 조건 4개 (같은 높이 칸)
    text(s, L, 4.3, R - L, 0.36,
         [dict(runs=[("가상 쪽 조건 4개  ", G900, True), ("조건 0보다 나아야 의미가 있다", G600, False)], size=15)])
    names = ["페르소나 없음", "나이·직업만", "전체 프로필", "+ 대외활동 후기"]
    tg = 0.2
    tw = (R - L - 3 * tg) / 4
    for i, (col, nm) in enumerate(zip([C0, C1, C2, C3], names)):
        t = box(s, L + i * (tw + tg), 4.8, tw, 0.9, fill=col, rounded=0.1)
        lines = [dict(runs=[(f"{i}   ", WHITE, True), (nm, WHITE, True)], size=16)]
        if i == 0:
            lines.append(dict(t="기준선", size=12, bold=True, color=WHITE))
        put(t.text_frame, lines, pad=0.25, anchor=MID)
    # 아래 한 줄: 왜 링커리어
    text(s, L, 6.15, R - L, 0.4,
         [dict(runs=[("벤치마크  ", G700, True),
                     ("링커리어 · 에브리커리어(캠퍼스픽) · 초기 MVP엔 정답지 만들 사용자가 없어서 · 결과는 정보 탐색형에만 적용", G600, False)],
               size=14)])


def s05_oss(b):
    s = chrome(b, "오픈소스 · AI 적용", "화면을 보고 지적하는 가상 사용자가 필요해서 TinyTroupe를 골랐다")
    # 표: 용도 | 선택 · 라이선스 | 고른 이유
    cols = [("용도", 2.35), ("선택", 4.85), ("고른 이유", R - L - 7.2)]
    ty0, rh = 1.6, 0.74
    x = L
    for name, cw in cols:
        text(s, x + 0.25, ty0, cw - 0.25, 0.36, [dict(t=name, size=13, bold=True, color=G600)], anchor=MID)
        x += cw
    rows = [("가상 사용자 실행", "TinyTroupe", "MIT", "인물마다 따로 반응 · 이미지 입력", True),
            ("페르소나 원천", "Nemotron-Personas-Korea", "CC BY 4.0", "통계 분포 기반 · 정답지와 독립", False),
            ("응답 생성", "gpt-5-mini", "API", "본실험은 한 모델로 고정", False),
            ("매칭 후보", "sentence-transformers", "Apache-2.0", "로컬 실행 · 비용 없음", False),
            ("검색 · 지표 · 화면", "FAISS · sklearn · Streamlit", "MIT·BSD·Apache", "서버 없이 로컬", False)]
    for i, (use, pick, lic, why, hot) in enumerate(rows):
        y = ty0 + 0.42 + i * rh
        box(s, L, y, R - L, rh - 0.1, fill=B50 if hot else G50, rounded=0.15)
        c1, c2, c3 = (c[1] for c in cols)
        text(s, L + 0.25, y, c1 - 0.3, rh - 0.1, [dict(t=use, size=14, color=G700)], anchor=MID)
        text(s, L + c1 + 0.25, y, c2 - 0.3, rh - 0.1,
             [dict(runs=[(pick, B700 if hot else G900, True), (f"   {lic}", G500, False)], size=15)], anchor=MID)
        text(s, L + c1 + c2 + 0.25, y, c3 - 0.3, rh - 0.1, [dict(t=why, size=14)], anchor=MID)
    # 아래 두 줄: 공개 조건 · 고르지 않은 것
    yb = ty0 + 0.42 + 5 * rh + 0.2
    text(s, L, yb, R - L, 0.36,
         [dict(runs=[("공개 조건  ", B700, True), ("코드는 MIT로 공개 · Nemotron 파생 데이터는 출처 표기", G700, False)],
               size=14)])
    text(s, L, yb + 0.45, R - L, 0.36,
         [dict(runs=[("고르지 않은 것  ", G700, True),
                     ("MiroFish (AGPL) · CAMEL OASIS (SNS 시뮬레이터) · genagents (참가자 인터뷰 기반 → 정답 누출)", G600, False)],
               size=14)])


def s06_ai(b):
    s = chrome(b, "오픈소스 · AI 적용", "AI는 생성·추출·후보 제시에 쓰고, 같은 문제인지는 사람이 가린다")
    half = (R - L - 0.6) / 2
    lx, rx, y0 = L, L + half + 0.6, 1.65
    text(s, lx, y0, half, 0.4, [dict(t="AI를 쓰는 곳", size=16, bold=True, color=B700)], anchor=MID)
    text(s, rx, y0, half, 0.4, [dict(t="AI를 일부러 안 쓰는 곳", size=16, bold=True, color=G700)], anchor=MID)
    uses = [("응답 → 이슈 카드", "LLM"), ("매칭 후보 제시", "임베딩"), ("개발", "Claude Code")]
    nots = [("사용 테스트 녹취록", "LLM에 안 보냄"), ("같은 문제인지 판정", "사람 2명 · κ ≥ 0.6")]
    span, gap = 2.55, 0.15
    for col_x, items, fill, mark in ((lx, uses, B50, B500), (rx, nots, G100, G500)):
        ch = (span - (len(items) - 1) * gap) / len(items)
        for i, (t, d) in enumerate(items):
            y = y0 + 0.55 + i * (ch + gap)
            box(s, col_x, y, half, ch, fill=fill, rounded=0.12)
            box(s, col_x, y, 0.08, ch, fill=mark)
            text(s, col_x + 0.35, y, half - 0.5, ch,
                 [dict(runs=[(t, G900, True), (f"   {d}", G600, False)], size=16)], anchor=MID)
    # 아래: TinyTroupe에 있는 것 / 우리가 만드는 것
    by = 5.0
    for row, (label, items, fill, col) in enumerate(
            [("TinyTroupe에 있는 것", ["이미지 입력", "결과 추출", "API 캐시"], G100, G900),
             ("없어서 우리가 만드는 것", ["이슈 카드 형식 검증", "이슈 단위 정밀도·재현율"], G900, WHITE)]):
        yy = by + row * 0.72
        text(s, L, yy, 3.0, 0.5, [dict(t=label, size=14, bold=True, color=B700 if row else G600)], anchor=MID)
        x = L + 3.1
        for it in items:
            w = est_w(it, 15) + 0.55
            c = box(s, x, yy + 0.02, w, 0.46, fill=fill, rounded=0.5)
            put(c.text_frame, [dict(t=it, size=15, bold=True, color=col, align=CENTER)], anchor=MID)
            x += w + 0.18


def s07_deliverables(b):
    s = chrome(b, "산출물", "중간 산출물 4종, 요구사항부터 화면까지 ID로 이어진다")
    cards = [("TRD v0.2", "무엇을 어떻게 재나",
              ["FR · NFR · IF-01~13", "실험 설계 480회"]),
             ("프로그램 목록", "요구정의 → 프로그램",
              ["요구정의 · UI · 프로그램", "API · 테이블 목록"]),
             ("StoryBoard", "UI 설계서",
              ["메뉴 5개 · 화면 11개", "창업자 화면 2개"]),
             ("형상관리", "GitHub",
              ["브랜치 → PR → master", ".env · 실행 결과 제외"])]
    cw = (R - L - 3 * 0.25) / 4
    y0, ch = 1.65, 2.55
    for i, (nm, what, items) in enumerate(cards):
        x = L + i * (cw + 0.25)
        box(s, x, y0, cw, ch, line=G200, rounded=0.05)
        box(s, x, y0, cw, 0.08, fill=B500)
        text(s, x + 0.25, y0 + 0.25, cw - 0.4, 0.3, [dict(t=str(i + 1), size=13, bold=True, color=B500)])
        text(s, x + 0.25, y0 + 0.55, cw - 0.4, 0.45, [dict(t=nm, size=20, bold=True)])
        text(s, x + 0.25, y0 + 1.02, cw - 0.4, 0.32, [dict(t=what, size=14, color=G600)])
        for j, it in enumerate(items):
            yy = y0 + 1.55 + j * 0.45
            add_oval(s, x + 0.27, yy + 0.13, 0.08, 0.08, fill=G400)
            text(s, x + 0.45, yy, cw - 0.6, 0.36, [dict(t=it, size=14)], anchor=MID)
    # 아래: 요구사항 번호로 이어지는 흐름
    fy = 4.6
    text(s, L, fy - 0.05, 6.0, 0.35, [dict(t="ID를 따라 요구사항에서 화면까지 이어진다", size=14, bold=True, color=G600)])
    chain = ["FR 기능 요구 (TRD 2장)", "IF-01~13 (TRD 6장)", "프로그램 · API · 테이블", "화면 11개 (ST-xx-xxxx)"]
    gx, gy, gh = L, fy + 0.4, 0.55
    gw = (R - L - 3 * 0.5) / 4
    for i, c in enumerate(chain):
        x = gx + i * (gw + 0.5)
        chip = box(s, x, gy, gw, gh, fill=G900 if i == 1 else G100, rounded=0.5)
        put(chip.text_frame, [dict(t=c, size=15, bold=True, color=WHITE if i == 1 else G900, align=CENTER)],
            anchor=MID)
        if i < 3:
            arrow(s, x + gw + 0.08, gy + gh / 2, x + gw + 0.42, gy + gh / 2, color=G400, w=2)
    text(s, L, 6.1, R - L, 0.35,
         [dict(runs=[("먼저 낸 것  ", G600, True),
                     ("Project Charter v0.5 (9/14) · PRD (9/23) · WBS · OSS 조사 보고서", G700, False)],
               size=14)])


def s08_system(b):
    s = chrome(b, "산출물", "폴더 3개가 파일로 이어지고, 진한 칸이 우리가 새로 만드는 부분이다")
    MONO = "Consolas"

    def node(x, y, w, h, lines, fill, line=None):
        bx = box(s, x, y, w, h, fill=fill, line=line, rounded=0.08)
        put(bx.text_frame, lines, pad=0.16, anchor=MID)
        return bx

    def ln(t, size=13, bold=False, color=G900, font=None, sb=None):
        d = dict(t=t, size=size, bold=bold, color=color)
        if font:
            d["font"] = font
        if sb:
            d["sb"] = sb
        return d

    # 열 위치는 좌우 여백(L, R) 기준으로 계산 (여백을 바꿔도 안 깨지게)
    g, wa, wr = 0.38, 1.85, 2.35
    wl = (R - L - wa - wr - 4 * g) / 3
    xa = L
    x1 = xa + wa + g
    x2 = x1 + wl + g
    x3 = x2 + wl + g
    xr = x3 + wl + g
    r1y, r2y, rh = 1.7, 3.4, 1.2
    node(xa, r1y, wa, r2y + rh - r1y,
         [ln("0  준비", 12, True, G600), ln("서비스 화면 고정", 14, True, sb=4),
          ln("snapshot.json", 11, color=G600, font=MONO),
          ln("측정 규칙서", 14, True, sb=14), ln("유형 · 판정 규칙", 12, color=G700)],
         fill=G50, line=G200)
    node(x1, r1y, wl, rh, [ln("1  사람 쪽", 12, True, G600), ln("사용 테스트 10명+", 14, True)], fill=G100)
    node(x2, r1y, wl, rh, [ln("정답지 이슈", 14, True), ln("gt_issues.csv", 11, color=G600, font=MONO)],
         fill=G100)
    node(x1, r2y, wl, rh, [ln("2  가상 쪽", 12, True, B700), ln("페르소나 4조건", 14, True)], fill=B50)
    node(x2, r2y, wl, rh, [ln("simulation/", 11, True, B700, font=MONO), ln("TinyTroupe 480회", 14, True)],
         fill=B50)
    node(x3, r2y, wl, rh, [ln("evaluation/", 11, True, B200, font=MONO), ln("이슈 카드 검증", 14, True, WHITE)],
         fill=G900)
    node(xr, r1y, wr, r2y + rh - r1y,
         [ln("evaluation/", 11, True, B200, font=MONO), ln("채점", 20, True, WHITE, sb=2),
          ln("임베딩 후보", 13, color=G300, sb=8), ln("→ 사람 2명 판정", 13, color=G300),
          ln("matches.csv", 11, color=G400, font=MONO, sb=8)],
         fill=G900)
    for yy in (r1y + rh / 2, r2y + rh / 2):
        arrow(s, xa + wa + 0.05, yy, x1 - 0.05, yy)
    arrow(s, x1 + wl + 0.05, r1y + rh / 2, x2 - 0.05, r1y + rh / 2)
    arrow(s, x2 + wl + 0.05, r1y + rh / 2, xr - 0.05, r1y + rh / 2)
    arrow(s, x1 + wl + 0.05, r2y + rh / 2, x2 - 0.05, r2y + rh / 2)
    arrow(s, x2 + wl + 0.05, r2y + rh / 2, x3 - 0.05, r2y + rh / 2)
    arrow(s, x3 + wl + 0.05, r2y + rh / 2, xr - 0.05, r2y + rh / 2)
    # 사람 쪽 → 페르소나: 참가자 구성 비율만 넘긴다 (정답이 새지 않게)
    ax = x1 + wl / 2
    arrow(s, ax, r1y + rh + 0.03, ax, r2y - 0.03, color=B500, w=2)
    text(s, ax + 0.15, r1y + rh + 0.06, 5.5, 0.38,
         [dict(t="참가자 구성 비율만 넘김 (응답 내용은 안 씀)", size=14, bold=True, color=B700)], anchor=MID)
    # 3줄: 채점 → 지표 → 신뢰도 지도 → 새 MVP 점검 (오른쪽에서 왼쪽으로)
    r3y, r3h = 5.1, 1.05
    node(xr, r3y, wr, r3h, [ln("지표", 15, True, WHITE), ln("정밀도·재현율·F1", 12, color=G300)], fill=G900)
    node(x3, r3y, wl, r3h, [ln("app/", 11, True, B200, font=MONO), ln("신뢰도 지도", 14, True, WHITE)], fill=G900)
    node(x2, r3y, wl, r3h, [ln("새 MVP 점검", 14, True), ln("IF-12", 11, color=G600)], fill=WHITE, line=G300)
    arrow(s, xr + wr / 2, r2y + rh + 0.03, xr + wr / 2, r3y - 0.03)
    arrow(s, xr - 0.05, r3y + r3h / 2, x3 + wl + 0.05, r3y + r3h / 2)
    arrow(s, x3 - 0.05, r3y + r3h / 2, x2 + wl + 0.05, r3y + r3h / 2)
    # 왼쪽 아래: 범례 + 설계 원칙 (새 MVP 상자에 닿지 않게 두 줄)
    lx = L
    for fill, name in ((G100, "사람 쪽"), (B50, "가상 쪽"), (G900, "새로 만드는 것")):
        box(s, lx, r3y + 0.14, 0.22, 0.22, fill=fill, line=G300 if fill != G900 else None, rounded=0.2)
        text(s, lx + 0.3, r3y + 0.07, 1.8, 0.34, [dict(t=name, size=12, color=G700)], anchor=MID)
        lx += 0.3 + est_w(name, 12) + 0.28
    text(s, L, r3y + 0.55, x2 - L - 0.3, 0.4,
         [dict(t="서버·DB 없이 파일(JSON·CSV)로 단계를 잇는다", size=12, color=G700)])


def s09_storyboard(b):
    s = chrome(b, "산출물", "메뉴 5개 · 화면 11개, 창업자는 그중 2개만 본다", mock=True)
    groups = [("1  벤치마크 준비", [("1-1", "서비스·스냅샷"), ("1-2", "정답지"), ("1-3", "페르소나 세트")]),
              ("2  시뮬레이션", [("2-1", "실행 기록"), ("2-2", "이슈 카드")]),
              ("3  판정", [("3-1", "가상 이슈 묶기"), ("3-2", "이슈 매칭 판정")]),
              ("4  결과", [("4-1", "지표 대시보드"), ("4-2", "신뢰도 지도"), ("4-3", "시장성 비교")]),
              ("5  새 MVP 점검", [("5-1", "점검 결과")])]
    founder = {"4-2", "5-1"}
    shots = os.path.join(HERE, "..", "시안", "r5")
    gap = 0.2
    cw = (R - L - 4 * gap) / 5
    crop_h = 780                                   # 캡처 위쪽(첫 화면)만 잘라 씀
    th = cw * crop_h / 1425
    y0 = 1.55
    for gi, (gname, screens) in enumerate(groups):
        x = L + gi * (cw + gap)
        text(s, x, y0, cw, 0.32, [dict(t=gname, size=14, bold=True)])
        for si, (sid, sname) in enumerate(screens):
            yy = y0 + 0.4 + si * (th + 0.42)
            src = os.path.join(shots, f"shot_{sid}.png")
            Image.open(src).crop((0, 0, 1425, crop_h)).save(os.path.join(ASSET, f"thumb_{sid}.png"))
            hot = sid in founder
            pic = picture(s, os.path.join(ASSET, f"thumb_{sid}.png"), x, yy, w=cw,
                          border=B500 if hot else G200)
            if hot:
                pic.line.width = Pt(2.25)
                pill(s, x + 0.08, yy + 0.08, "창업자", fill=B500, color=WHITE, size=11, h=0.28)
            text(s, x, yy + th + 0.04, cw, 0.32,
                 [dict(runs=[(f"{sid}  ", B700 if hot else G600, True), (sname, G900, hot)], size=13)])


def mock_detail(b, title, sid, bbox, pins, notes):
    """목업 화면 하나를 크게: 캡처 위 번호 핀 + 한 줄 설명 3개 (가로로 길면 아래, 세로로 길면 오른쪽)"""
    s = chrome(b, "산출물", title, mock=True)
    src = os.path.join(HERE, "..", "시안", "r5", f"shot_{sid}.png")
    dst = os.path.join(ASSET, f"detail_{sid}.png")
    Image.open(src).crop(bbox).save(dst)
    cw_px, ch_px = bbox[2] - bbox[0], bbox[3] - bbox[1]
    y0 = 1.55
    wide = cw_px / ch_px >= 2.2
    if wide:
        w = R - L
        h = w * ch_px / cw_px
    else:
        h = 4.85
        w = h * cw_px / ch_px
    picture(s, dst, L, y0, w=w, border=G300)
    k = w / cw_px
    for n, (px, py) in enumerate(pins, start=1):
        badge(s, L + px * k, y0 + py * k, n)
    if wide:
        nw = (R - L) / 3
        for i, t in enumerate(notes):
            x = L + i * nw
            ny = y0 + h + 0.17
            badge(s, x + 0.18, ny + 0.2, i + 1, d=0.32, size=12)
            text(s, x + 0.45, ny, nw - 0.55, 0.4, [dict(t=t, size=15)], anchor=MID)
    else:
        tx = L + w + 0.6
        for i, t in enumerate(notes):
            yy = y0 + 0.4 + i * 1.3
            badge(s, tx + 0.18, yy + 0.2, i + 1)
            text(s, tx + 0.5, yy, R - tx - 0.5, 0.8, [dict(t=t, size=16, bold=True)])


WIDE_BOX = (60, 185, 1380, 722)            # 목업 첫 패널 + 표 앞부분


def s09a_groundtruth(b):
    mock_detail(b, "사람 테스트 기록을 정답지로 정리한다", "1-2", WIDE_BOX,
                [(500, 167), (795, 128), (885, 386)],
                ["참가자 기록 → 정답지 이슈 건수", "문제 유형별 분류 (초기 후보 4개)", "같은 문제는 합치고 겪은 사람 수"])


def s09b_issuecards(b):
    mock_detail(b, "가상 사용자 응답은 이슈 카드로 정리하고 형식을 검사한다", "2-2", WIDE_BOX,
                [(375, 226), (880, 128), (130, 386)],
                ["파싱 실패율 · 기준 5% 이하", "조건별 카드 수", "카드 = 페르소나·화면·유형·결과"])


def s09c_matching(b):
    mock_detail(b, "가상 지적과 정답지를 사람 2명이 따로 맞춰 본다", "3-2", WIDE_BOX,
                [(345, 170), (910, 129), (840, 508)],
                ["판정자 일치도 κ · 기준 0.6 이상", "일치 · 유효 추가 · 허위 · 판단 불가", "A·B가 다른 칸만 협의"])


def s09d_trustmap(b):
    mock_detail(b, "신뢰도 지도에서 어떤 유형의 지적을 믿을지 정한다", "4-2", (60, 185, 1380, 866),
                [(140, 195), (640, 149), (565, 411)],
                ["정밀도 × 재현율 지도", "유형마다 판정 꼬리표", "판정 기준은 위에서부터"])


def s10_running(b):
    s = chrome(b, "개발 진행 현황", "로컬에서 화면 11개가 실제로 돈다")
    # 위: 화면 개발 과정 4단계 (한 줄 알약)
    steps = [("Streamlit 초기 구현", "완료", "done"), ("구조 재설계", "완료", "done"),
             ("디자인 고도화", "진행 중", "now"), ("실데이터 연결", "13주 예정", "next")]
    sw = (R - L - 3 * 0.35) / 4
    for i, (t, tag, st) in enumerate(steps):
        x = L + i * (sw + 0.35)
        fill, tc, dc, line = {"done": (G100, G900, G600, None), "now": (B500, WHITE, B50, None),
                              "next": (WHITE, G900, G600, G300)}[st]
        bx = box(s, x, 1.6, sw, 0.62, fill=fill, line=line, rounded=0.5)
        put(bx.text_frame, [dict(runs=[(t, tc, True), (f"  {tag}", dc, False)], size=14, align=CENTER)], anchor=MID)
        if i < 3:
            arrow(s, x + sw + 0.05, 1.91, x + sw + 0.3, 1.91, color=G400, w=2)
    # 오른쪽: 실행 화면 크게 (사이드바 빼고 본문만)
    app = crop("streamlit_local.png", "streamlit_main.png", (300, 0, 1440, 620))
    ax = L + 4.55
    aw = R - ax
    ah = aw * 620 / 1140
    picture(s, app, ax, 2.55, w=aw, border=G300)
    text(s, ax, 2.55 + ah + 0.06, aw, 0.3,
         [dict(t="localhost:8501 실행 화면 · 1-1 서비스·스냅샷 · 예시 데이터", size=12, color=G600)])
    # 왼쪽: 실행 명령 + 터미널 (팀원 노트북 원본, 사용자 경로 줄은 잘라냄)
    tw_ = 4.15
    text(s, L, 2.55, tw_, 0.6, [dict(t="$ streamlit run app/main.py", size=13, bold=True, font="Consolas"),
                                dict(t="    --server.address localhost", size=13, bold=True, font="Consolas")])
    term = crop("terminal.png", "terminal_crop.png", (0, 74, 980, 215))
    picture(s, term, L, 3.3, w=tw_, border=G300)
    text(s, L, 3.3 + tw_ * 141 / 980 + 0.15, tw_, 0.7,
         [dict(t="팀원 노트북에서 실행한 터미널", size=14, color=G700),
          dict(t="localhost로만 띄움 · 외부 접속 없음", size=14, color=G700)])


def s11_engine(b):
    s = chrome(b, "개발 진행 현황", "TinyTroupe를 한국어로 돌려 보고 설계를 바꿨다")
    # 왼쪽: 실제 페르소나 폴더
    pimg = crop("personas.png", "personas_crop.png", (0, 0, 596, 800))
    ph = 4.15
    pw = ph * 596 / 800
    picture(s, pimg, L, 1.6, w=pw, border=G300)
    tx = L + pw + 0.25
    text(s, tx, 1.6, 3.0, 0.4, [dict(t="사전 추출 30명", size=20, bold=True)])
    text(s, tx, 2.05, 3.0, 2.6, [dict(t="취준생 15 · 재학생 15", size=14, color=G700),
                                 dict(t="Nemotron 후보", size=13, color=G600, sb=10),
                                 dict(t="재학생 12,574 · 취준생 12,567", size=13, color=G600),
                                 dict(t="→ 성별×나이 비례층화", size=13, color=G600),
                                 dict(t="본실험은 정답지 참가자", size=13, bold=True, color=B700, sb=10),
                                 dict(t="비율로 서비스당 10명", size=13, bold=True, color=B700),
                                 dict(t="다시 뽑음", size=13, bold=True, color=B700)])
    # 오른쪽: 사전검증 숫자 3개
    rx = 7.15
    rw = R - rx
    text(s, rx, 1.6, rw, 0.35, [dict(t="한국어 사전검증 · 페르소나 3명 × 3회", size=14, bold=True, color=G600)])
    stats = [("0.97~1.00", "한글 응답 비율"), ("9 / 9", "고정 스키마 추출"), ("0.37~0.78", "반복 간 유형 겹침")]
    tw = (rw - 2 * 0.2) / 3
    for i, (v, k) in enumerate(stats):
        x = rx + i * (tw + 0.2)
        bx = box(s, x, 2.05, tw, 1.15, fill=G50, line=G200, rounded=0.08)
        put(bx.text_frame, [dict(t=v, size=22, bold=True, color=B700 if i == 2 else G900, align=CENTER),
                            dict(t=k, size=13, color=G600, align=CENTER, sb=2)], anchor=MID)
    # 설계에 반영한 것 2개
    text(s, rx, 3.45, rw, 0.35, [dict(t="그래서 설계를 바꿈", size=14, bold=True, color=B700)])
    fixes = [("지적 내용이 매번 바뀜", "반복 일관성을 지표로 추가"),
             ("서로 대화시키면 사용성 지적 4 → 1, 토큰 2배", "페르소나마다 따로 호출")]
    for i, (why, what) in enumerate(fixes):
        y = 3.85 + i * 0.95
        bx = box(s, rx, y, rw, 0.82, fill=B50, rounded=0.1)
        box(s, rx, y, 0.08, 0.82, fill=B500)
        text(s, rx + 0.3, y + 0.08, rw - 0.45, 0.32, [dict(t=why, size=13, color=G700)])
        text(s, rx + 0.3, y + 0.4, rw - 0.45, 0.36, [dict(runs=[("→ ", B500, True), (what, G900, True)], size=16)])
    text(s, L, 6.0, R - L, 0.6,
         [dict(t="사전검증은 무료 Gemini lite 모델로 돌린 결과다. 본실험(gpt-5-mini) 수치가 아니다.", size=13, color=G600),
          dict(t="스모크용 페르소나 3명은 직접 작성 · 토큰: 따로 호출 152,917 → 서로 대화 314,064", size=13,
               color=G600)])


def s12_ai_review(b):
    s = chrome(b, "개발 진행 현황", "AI가 짠 코드를 데이터·소스·화면으로 검증했다")
    flow = [("생성", "Claude Code"), ("검토", "데이터·소스·화면"),
            ("수정", ""), ("검증", "실행·AppTest"), ("기록", "README·FINDINGS")]
    widths = [est_w(f"{t}  {d}" if d else t, 14) + 0.55 for t, d in flow]
    gap = (R - L - sum(widths)) / 4
    x = L
    for i, ((t, d), w) in enumerate(zip(flow, widths)):
        bx = box(s, x, 1.6, w, 0.6, fill=G900 if i == 1 else G100, rounded=0.5)
        put(bx.text_frame, [dict(runs=[(t, WHITE if i == 1 else G900, True),
                                       (f"  {d}" if d else "", G300 if i == 1 else G600, False)], size=14,
                                 align=CENTER)], anchor=MID)
        if i < 4:
            arrow(s, x + w + 0.04, 1.9, x + w + gap - 0.04, 1.9, color=G400, w=1.75)
        x += w + gap
    # 사례 2개 (줄은 세 개씩만)
    cases = [("데이터 검증", "Nemotron에 '대학생'이 없다",
              [("발견", "육아휴직 중인 졸업자가 대학생으로 잡힘"),
               ("원인", "'재학 중' 상태가 데이터에 없음"),
               ("수정", "재학생(근사) · 취준생(확정)으로 분리")]),
             ("코드 검증", "Streamlit 초기 화면",
              [("오류", "페르소나 31명 · $가 수식 · nan"),
               ("수정", "목록 파일 제외 · 기호 이스케이프"),
               ("검증", "AppTest로 상태 23개 자동 실행")])]
    cw = (R - L - 0.4) / 2
    for ci, (kind, title, rows) in enumerate(cases):
        x = L + ci * (cw + 0.4)
        y0 = 2.6
        box(s, x, y0, cw, 2.5, line=G200, rounded=0.06)
        text(s, x + 0.3, y0 + 0.22, cw - 0.5, 0.4,
             [dict(runs=[(f"{kind}  ", B700, True), (title, G900, True)], size=16)])
        for ri, (k, v) in enumerate(rows):
            yy = y0 + 0.82 + ri * 0.52
            text(s, x + 0.3, yy, 0.7, 0.42, [dict(t=k, size=13, bold=True, color=G600)], anchor=MID)
            text(s, x + 1.0, yy, cw - 1.2, 0.42, [dict(t=v, size=14, bold=(k == "수정"))], anchor=MID)
    text(s, L, 5.45, R - L, 0.4,
         [dict(runs=[("이 외 발견·해결 10건  ", G700, True),
                     ("우리 코드 + TinyTroupe (BASE_URL 미전달, 파라미터 400 오류 등)", G600, False)], size=14)])


def s13_roles(b):
    s = chrome(b, "개발 진행 현황", "4명이 영역을 나눠 맡고, 기능 브랜치로 합친다")
    # 역할표: 맡은 영역(TRD 표지·4장) | 지금까지 한 것(실제 산출물) | 9주차부터(TRD 미정 항목·차터 R&R)
    cols = [("팀원", 1.3), ("맡은 영역", 2.55), ("지금까지", 4.2), ("다음 할 일", R - L - 8.05)]
    y0, rh = 1.45, 0.86
    x = L
    for i, (name, cw) in enumerate(cols):
        text(s, x + 0.15, y0, cw, 0.34,
             [dict(t=name, size=13, bold=True, color=B700 if i == 3 else G600)], anchor=MID)
        x += cw
    rows = [("김민우", "팀장", "실험 설계", "simulation/",
             ["TinyTroupe 한국어 사전검증", "smoke_ko 실험 · 리포트"],
             ["화면 입력 방식 결정 · 후기 자료 출처", "본실험 480회 실행"]),
            ("강선우", "", "사용자 연구", "calibration/ (확장)",
             ["실행 환경 · 제공자 안전장치", "TRD 작성 · HTML 목업 11화면"],
             ["사람 테스트 모집 (지금~10주)", "본실험 비용 상한 · 매칭 판정자 A"]),
            ("김승하", "", "평가 · 벤치마크", "evaluation/",
             ["Nemotron 페르소나 30명", "Streamlit 화면 11개 + AppTest"],
             ["문제 유형 분류 · 임베딩 모델 선정", "지표 · 신뢰도 지도 계산"]),
            ("양정우", "", "엔지니어링 · 오픈소스", "app/",
             ["OSS 조사 보고서 (5번 선정 근거)", "WBS 작성"],
             ["신뢰도 지도 실데이터 연결 IF-11", "종료 코드 정리 IF-01·02 · 매칭 판정자 B"])]
    for i, (nm, sub, area, folder, done, nxt) in enumerate(rows):
        y = y0 + 0.4 + i * rh
        box(s, L, y, R - L, rh - 0.1, fill=G50, rounded=0.1)
        x = L
        text(s, x + 0.15, y, cols[0][1] - 0.15, rh - 0.1,
             [dict(t=nm, size=16, bold=True)] + ([dict(t=sub, size=12, color=B700, bold=True)] if sub else []),
             anchor=MID)
        x += cols[0][1]
        text(s, x + 0.15, y, cols[1][1] - 0.2, rh - 0.1,
             [dict(t=area, size=14, color=G700), dict(t=folder, size=12, color=B700, font="Consolas")], anchor=MID)
        x += cols[1][1]
        text(s, x + 0.15, y, cols[2][1] - 0.2, rh - 0.1, [dict(t=d, size=14) for d in done], anchor=MID)
        x += cols[2][1]
        text(s, x + 0.15, y, cols[3][1] - 0.2, rh - 0.1, [dict(t=d, size=14, color=G700) for d in nxt],
             anchor=MID)
    text(s, L, y0 + 0.4 + 4 * rh - 0.02, R - L, 0.3,
         [dict(t="맡은 영역은 TRD 표지·4장, 다음 할 일은 TRD 미정 항목 담당과 차터 R&R 기준 · app/ 초기 화면은 김승하가 먼저 구현",
               size=11, color=G600)])
    # 아래 띠: GitHub 이력(가로 타임라인) + 브랜치 규칙
    gy = 5.72
    text(s, L, gy, 1.4, 0.3, [dict(t="GitHub 이력", size=13, bold=True, color=G600)])
    hist = [("9/16", "초기 환경 구성", "강선우"), ("9/19", "한국어 스모크", "김민우"),
            ("10/6", "페르소나 30명", "김승하"), ("10/15", "Streamlit 11화면", "김승하"),
            ("10/16", "HTML 목업 11화면", "강선우")]
    bx = 9.6
    tx0, tx1 = L + 0.85, bx - 1.0                  # 양 끝 글자가 잘리거나 오른쪽 상자와 겹치지 않게
    step = (tx1 - tx0) / (len(hist) - 1)
    ly = gy + 0.5
    box(s, tx0, ly - 0.015, tx1 - tx0, 0.03, fill=G300)
    for i, (d, what, who) in enumerate(hist):
        cx = tx0 + i * step
        add_oval(s, cx - 0.09, ly - 0.09, 0.18, 0.18, fill=B500)
        text(s, cx - 0.9, ly + 0.14, 1.8, 0.62,
             [dict(runs=[(f"{d}  ", G600, True), (who, G600, False)], size=11, align=CENTER),
              dict(t=what, size=12, bold=True, align=CENTER)])
    box(s, bx, gy, R - bx, 1.15, fill=G100, rounded=0.08)
    text(s, bx + 0.22, gy, R - bx - 0.35, 1.15,
         [dict(t="기능 브랜치 → PR → master", size=14, bold=True),
          dict(t="master 직접 push 금지", size=12, color=G700),
          dict(t="팀원 확인 후 병합 (SEC-11)", size=12, color=G700)], anchor=MID)


def s14_issues(b):
    s = chrome(b, "현재 이슈", "설계는 끝났고, 실험은 약 2주 늦었다")
    # 위: 마일스톤 (이름 · 상태 한 줄)
    ms = [("착수", "1~2주", "완료"), ("Sprint 1", "3~4주", "완료"), ("Sprint 2", "5~7주", "변경"),
          ("Sprint 3", "8~9주", "지연")]
    mw = (R - L - 3 * 0.2) / 4
    for i, (nm, wk, st) in enumerate(ms):
        x = L + i * (mw + 0.2)
        done = st == "완료"
        bx = box(s, x, 1.6, mw, 0.62, fill=G100 if done else B50, line=None if done else B500, lw=1.0,
                 rounded=0.5)
        put(bx.text_frame, [dict(runs=[(f"{nm} ", G900, True), (f"{wk}  ", G600, False),
                                       (st, G600 if done else B700, True)], size=14, align=CENTER)], anchor=MID)
    # 가운데: 이슈 → 대응 3줄
    half = (R - L - 0.7) / 2
    rx = L + half + 0.7
    text(s, L, 2.55, half, 0.32, [dict(t="이슈", size=13, bold=True, color=G600)])
    text(s, rx, 2.55, half, 0.32, [dict(t="대응", size=13, bold=True, color=B700)])
    issues = [("정답지 수집 방식 재설계 (10/14)", "비대면 20~30명 → 사용 테스트·인터뷰 10명+",
               "9주차 첫 세션", "진행 대본 · 개입 규칙 고정"),
              ("사람 테스트가 일정을 쥐고 있음", "9~10주에 끝내야 11주 본실험 가능",
               "정답지 없이 되는 일 먼저", "9주 판정 기준값 동결 · 10주 추출 정식화"),
              ("gpt-5-mini 빈 응답 · 비용 위험", "유료 모델은 아직 미실행",
               "본실험 전 시범 실행", "빈 응답 비율 확인 · 예산 넘으면 중단")]
    for i, (t, d, at, ad) in enumerate(issues):
        y = 2.95 + i * 0.98
        box(s, L, y, half, 0.84, fill=G50, line=G200, rounded=0.1)
        text(s, L + 0.25, y + 0.08, half - 0.4, 0.36, [dict(t=t, size=15, bold=True)])
        text(s, L + 0.25, y + 0.45, half - 0.4, 0.32, [dict(t=d, size=13, color=G600)])
        arrow(s, L + half + 0.1, y + 0.42, rx - 0.1, y + 0.42, color=B500, w=2)
        box(s, rx, y, R - rx, 0.84, fill=B50, rounded=0.1)
        text(s, rx + 0.25, y + 0.08, R - rx - 0.4, 0.36, [dict(t=at, size=15, bold=True, color=B700)])
        text(s, rx + 0.25, y + 0.45, R - rx - 0.4, 0.32, [dict(t=ad, size=13, color=G700)])
    text(s, L, 6.05, R - L, 0.4,
         [dict(runs=[("방향 변경으로 없어진 작업  ", G700, True),
                     ("그룹 A 인터뷰 · genagents 변환기 · 20~30명 실사용 테스트", G600, False)], size=14)])


def s15_plan(b):
    s = chrome(b, "향후 계획", "9~14주, 정답지부터 신뢰도 지도까지")
    # 주차별 개발 / 테스트·검증 (IF 번호는 TRD 6장)
    # 판정 기준값은 본실험 전에 동결 (TRD FR-08-01) · 이유 매칭 후보 IF-13은 판정 반영 IF-09보다 먼저
    weeks = [("9", "10/26~", "스냅샷 고정 IF-03 · 판정 기준값 동결 · 진행 대본",
              "gpt-5-mini 시범 실행 · 사람 테스트 첫 세션"),
             ("10", "11/2~", "시뮬레이션 · 추출 정식화 IF-05·06", "사람 테스트 진행 → 정답지 정리 IF-07"),
             ("11", "11/9~", "정답지 비율로 페르소나 재추출 IF-04", "본실험 480회 · 파싱 실패 5% 이하"),
             ("12", "11/16~", "묶기·매칭 후보 IF-08·13 · 판정 반영 IF-09", "2인 판정 κ ≥ 0.6"),
             ("13", "11/23~", "지표 IF-10 · 신뢰도 지도 실데이터 IF-11", "TinyTroupe 이슈 제보"),
             ("14", "11/30~", "새 MVP 점검 시연 IF-12 · 공개 준비", "통합 테스트 · README만으로 재현")]
    c0, c1 = 1.55, (R - L - 1.55) / 2
    y0 = 1.55
    text(s, L + c0 + 0.2, y0, c1, 0.32, [dict(t="개발", size=13, bold=True, color=G600)])
    text(s, L + c0 + c1 + 0.2, y0, c1, 0.32, [dict(t="테스트 · 검증", size=13, bold=True, color=B700)])
    rh = 0.76
    for i, (wk, dt, dev, test) in enumerate(weeks):
        y = y0 + 0.42 + i * rh
        hot = {"11": "test", "13": "dev"}.get(wk)    # 본실험(테스트 칸) · 실데이터 연결(개발 칸)
        box(s, L, y, R - L, rh - 0.1, fill=B50 if hot else G50, rounded=0.12)
        text(s, L + 0.2, y, c0 - 0.2, rh - 0.1,
             [dict(runs=[(f"{wk}주 ", G900, True), (dt, G600, False)], size=14)], anchor=MID)
        text(s, L + c0 + 0.2, y, c1 - 0.3, rh - 0.1,
             [dict(t=dev, size=14, bold=hot == "dev", color=B700 if hot == "dev" else G900)], anchor=MID)
        text(s, L + c0 + c1 + 0.2, y, c1 - 0.3, rh - 0.1,
             [dict(t=test, size=14, bold=hot == "test", color=B700 if hot == "test" else G900)], anchor=MID)
    text(s, L, y0 + 0.42 + 6 * rh + 0.08, R - L, 0.35,
         [dict(t="파란 줄: 본실험(11주)과 신뢰도 지도 실데이터 연결(13주)", size=12, color=G600)])


def s16_close(b):
    slide = blank_slide(b.prs)
    b._page += 1
    # 마지막 장은 "감사합니다" 한 줄만
    box(slide, 0, 0, 13.333, 7.5, fill=G900)
    text(slide, 0, 0, 13.333, 7.5, [dict(t="감사합니다", size=48, bold=True, color=WHITE, align=CENTER)],
         anchor=MID)


QA = [
    ("480회 비용은?", "시범 실행으로 호출당 비용을 재고 상한을 정함 · 넘으면 자동 중단 · 페르소나 프롬프트가 커서 호출당 입력이 1만 토큰을 넘는 것도 파악함"),
    ("왜 창업자 서비스 말고 링커리어?", "초기 MVP엔 정답지를 만들 실제 사용자가 없음 · 그래서 참고값은 같은 정보 탐색형에만 적용"),
    ("그냥 GPT에 물으면 되잖아?", "그게 조건 0(기준선) · 페르소나가 그보다 나은지부터 잼"),
    ("10명이면 충분?", "통계적 확정이 아니라 방향 제시 수준 · 두 서비스 합산 · 5건 미만은 \"자료 부족\" · 신뢰구간 같이 표시"),
    ("LLM은 매번 답이 다른데 재현성은?", "지표는 공개 파일로 누구나 재계산 · 실행은 캐시로 팀 안에서 재현 · 흔들림은 반복 일관성으로 측정"),
    ("사람 판정은 주관적이지 않나?", "2명이 따로 판정 · 일치도 κ ≥ 0.6(우연히 맞을 확률을 뺀 일치도) · 미달이면 기준 고치고 재판정"),
    ("페르소나에 19세가 있는데?", "Nemotron에 재학 여부 필드가 없어 근사 · 지금 30명은 사전 추출 · 정답지 확정 후 참가자 비율로 다시 뽑음"),
    ("화면을 이미지로 넣어 돌려 봤나?", "이미지 입력은 TinyTroupe 코드로 확인 · 실제 캡처 실행은 9주차 시범 실행에서 · "
                                       "이미지/텍스트 입력 방식은 시범 실행 뒤 결정(TRD 미정 항목)"),
    ("TinyTroupe에 검증 기능 있지 않나?", "그건 집계값 비교 · 우리는 이슈 단위로 같은 문제인지 2명이 맞춰 보고 정밀도·재현율을 냄"),
    ("왜 오픈 모델(로컬 LLM)은 안 쓰나?", "이번 범위에선 모델 비교를 안 함 · 본실험은 모델 하나로 고정 · "
                                         "로컬 모델은 확장 후보 (TinyTroupe에 Ollama 클라이언트 있음)"),
    ("창업자가 정말 이걸 원하나?", "PRD 대표 페르소나의 가정 · 창업자 인터뷰는 아직 안 했음 · 앞으로 검증할 부분으로 인정"),
    ("\"3주\"의 출처는?", "팀 추정(TRD 1장에 표기) · 실측 자료는 없음"),
    ("Streamlit이랑 목업이 왜 따로?", "Streamlit으로 로컬 흐름을 먼저 검증 · 구조 확정 후 디자인은 목업으로 올리는 중 · 실데이터 연결은 13주차"),
    ("목업 숫자는 진짜인가?", "예시 · 화면 구조와 흐름을 검증하려는 목적"),
    ("서비스 화면이 바뀌면?", "캠퍼스픽이 리브랜딩 중 · 사람 테스트와 같은 주에 캡처하고, 바뀌면 날짜를 기록해 전후 응답을 나눠 봄"),
    ("MiroFish를 뺀 근거는?", "문서 넣고 집단 반응 예측용이라 용도가 다름 · AGPL이라 MIT 공개와 충돌 · "
                               "Zep Cloud 필수 (TRD 5장)"),
]


def appendix(b, items, part, total):
    s = chrome(b, "부록 · 예상 질문", f"질문이 나오면 띄울 답 ({part}/{total})")
    y0, rh = 1.55, 0.66
    for i, (qq, aa) in enumerate(items):
        y = y0 + i * rh
        box(s, L, y, R - L, rh - 0.08, fill=G50 if i % 2 == 0 else WHITE, rounded=0.1)
        text(s, L + 0.2, y, 3.3, rh - 0.08, [dict(t=qq, size=13, bold=True)], anchor=MID)
        text(s, L + 3.65, y, R - L - 3.85, rh - 0.08, [dict(t=aa, size=12, color=G700)], anchor=MID)


def s17_appendix1(b):
    appendix(b, QA[:8], 1, 2)


def s18_appendix2(b):
    appendix(b, QA[8:], 2, 2)


SLIDES = [s01_cover, s02_problem, s03_result, s04_approach, s05_oss, s06_ai,
          s07_deliverables, s08_system, s09_storyboard,
          s09a_groundtruth, s09b_issuecards, s09c_matching, s09d_trustmap,
          s10_running, s11_engine, s12_ai_review, s13_roles,
          s14_issues, s15_plan, s16_close]
APPENDIX = [s17_appendix1, s18_appendix2]   # 발표 때 안 보이게 별도 파일로


# ---------- 마무리: 한글까지 같은 글꼴로 ----------
def iter_shapes(shapes):
    for sh in shapes:
        if sh.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from iter_shapes(sh.shapes)
        else:
            yield sh


def apply_font(prs, name):
    """python-pptx는 영문 글꼴(latin)만 바꾼다. 한글(ea)·기타(cs)까지 같은 글꼴로 고정"""
    for slide in prs.slides:
        for sh in iter_shapes(slide.shapes):
            if not sh.has_text_frame:
                continue
            for p in sh.text_frame.paragraphs:
                # 한글 단어가 중간에서 잘려 줄바꿈되지 않게
                p._p.get_or_add_pPr().set("latinLnBrk", "0")
                for r in p.runs:
                    rPr = r._r.get_or_add_rPr()
                    # 언어 표시가 없으면 영어로 보고 한글을 글자 단위로 끊는다 → 한국어로 지정
                    rPr.set("lang", "ko-KR"); rPr.set("altLang", "en-US")
                    lat = rPr.find(qn("a:latin"))
                    keep_latin = lat is not None and lat.get("typeface") == "Consolas"
                    for tag in ("a:latin", "a:ea", "a:cs"):
                        if tag == "a:latin" and keep_latin:
                            continue
                        el = rPr.find(qn(tag))
                        if el is None:
                            el = etree.SubElement(rPr, qn(tag))
                        el.set("typeface", name)



def add_notes(prs, md_path):
    """발표대본.md의 '## n. 제목 (시간)' 절을 n번 장 슬라이드 노트로 넣는다 (발표자 보기용)"""
    if not os.path.exists(md_path):
        return
    secs = open(md_path, encoding="utf-8").read().split("\n## ")[1:]
    for sec in secs:
        head, body = sec.split("\n", 1)
        n = int(head.split(".")[0])
        if n <= len(prs.slides):
            prs.slides[n - 1].notes_slide.notes_text_frame.text = f"[{head}]\n" + body.strip()


if __name__ == "__main__":
    if len(sys.argv) > 1:          # 원본 pptx가 파워포인트에 열려 있을 땐 다른 이름으로 저장
        OUT = os.path.join(HERE, sys.argv[1])
    b = PresentationBuilder(THEME)
    for fn in SLIDES:
        fn(b)
    apply_font(b.prs, FONT)
    add_notes(b.prs, os.path.join(HERE, "발표대본.md"))
    b.save(OUT)
    print("saved", OUT, len(b.prs.slides), "slides")
    # 부록(예상 질문)은 발표 파일과 따로
    ab = PresentationBuilder(THEME)
    for fn in APPENDIX:
        fn(ab)
    apply_font(ab.prs, FONT)
    aout = os.path.join(HERE, "SimTrust_중간발표_부록.pptx")
    ab.save(aout)
    print("saved", aout, len(ab.prs.slides), "slides")
