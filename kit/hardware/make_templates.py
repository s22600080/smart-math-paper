"""실제 크기 도면(templates.pdf) 만들기: pip install reportlab && FONT=한글글꼴.ttf python kit/hardware/make_templates.py
1쪽: 종이(A4)와 센서 자리  2~4쪽: 반지름 5, 10, 15, 20 cm 틀의 옆면(골판지에 붙여 오려 쓴다)"""
import math
import os
import sys
from pathlib import Path

from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT = "Korean"
pdfmetrics.registerFont(TTFont(FONT, os.environ["FONT"]))  # 글꼴을 PDF에 넣어 어디서나 똑같이 인쇄되게 한다
W, H = landscape(A4)
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("templates.pdf")
# 센서 자리: app/view.js의 STRIPS와 같다 [가로 시작, 끝, 세로 가운데]
STRIPS = [(0.09, 0.41, 0.22), (0.59, 0.91, 0.22), (0.09, 0.41, 0.78)]  # 기획 정리본 8-3


def text(c, x, y, s, size=11, center=False):
    c.setFont(FONT, size)
    (c.drawCentredString if center else c.drawString)(x, y, s)


def ruler(c):
    c.setLineWidth(1)
    x, y = 20 * mm, 12 * mm
    c.line(x, y, x + 50 * mm, y)
    for i in range(6):
        c.line(x + i * 10 * mm, y - 2 * mm, x + i * 10 * mm, y + 2 * mm)
    text(c, x + 55 * mm, y - 1.5 * mm, "이 선이 자로 5 cm여야 맞게 인쇄된 거예요. 인쇄할 때 '실제 크기' 또는 '100%'를 고르세요.", 10)


def sheet(c):
    """A4 한 장이 그대로 센서 종이의 크기다."""
    c.setLineWidth(0.3)
    c.setStrokeGray(0.8)
    for i in range(10, 297, 10):
        c.line(i * mm, 8 * mm, i * mm, H - 8 * mm)
    for j in range(10, 210, 10):
        c.line(8 * mm, j * mm, W - 8 * mm, j * mm)
    c.setStrokeGray(0)
    c.setLineWidth(1)
    c.setDash(6, 3)
    c.line(W / 2, 8 * mm, W / 2, H - 8 * mm)
    c.setDash()
    for n, (a, b, v) in enumerate(STRIPS, 1):
        x, w, y = a * W, (b - a) * W, (1 - v) * H
        c.setFillGray(0.85)
        c.rect(x, y - 3.2 * mm, w, 6.4 * mm, fill=1)
        c.setFillGray(0)
        text(c, x + w / 2, y - 1.4 * mm, f"S{n}  굽는 부분 95 mm", 10, True)
        tail = 1 if n == 2 else -1  # 단자는 가까운 가장자리 쪽으로
        edge = x + w if tail > 0 else x
        c.setDash(3, 2)
        c.line(edge, y, edge + tail * 17 * mm, y)
        c.setDash()
    c.setFillGray(1)
    c.rect(62 * mm, 74 * mm, 173 * mm, 56 * mm, fill=1, stroke=0)
    c.setFillGray(0)
    text(c, 68 * mm, 120 * mm, "종이와 센서 자리 (이 A4 한 장이 실제 크기)", 15)
    for k, s in enumerate(["1. A4 크기 PET 필름이나 두꺼운 합성지를 이 도면 위에 겹쳐 놓아요.",
                           "2. 굽는 부분을 회색 칸에 맞추고, 점선 쪽으로 단자가 가게 붙여요.",
                           "3. 단자 쪽 2 cm만 단단히 고정하고 나머지는 얇은 테이프로 덮어요.",
                           "4. 긴 변이 둥글게 말리는 방향으로, 센서가 바깥쪽에 오게 구부려요."]):
        text(c, 68 * mm, 110 * mm - k * 7.5 * mm, s, 11)
    ruler(c)
    c.showPage()


def rib(c, r, cx, top):
    """A4 긴 변(29.7 cm)이 모두 닿는 틀의 옆면. top은 꼭대기 높이."""
    half = min(0.5 * 299 / (r * 10), math.pi)
    pts = []
    for i in range(121):
        a = -half + 2 * half * i / 120
        pts.append((cx + r * 10 * math.sin(a) * mm, top - r * 10 * (1 - math.cos(a)) * mm))
    p = c.beginPath()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    if half < math.pi / 2:
        base = pts[0][1] - 14 * mm
        p.lineTo(pts[-1][0], base)
        p.lineTo(pts[0][0], base)
    p.close()
    c.setLineWidth(1)
    c.drawPath(p)
    c.setDash(2, 2)
    c.line(cx, top, cx, top - 10 * mm)
    c.setDash()
    text(c, cx, top - 16 * mm, f"반지름 {r} cm", 13, True)


def ribs(c):
    def head(t):
        text(c, 20 * mm, H - 14 * mm, f"원통 틀 옆면 (실제 크기): {t}", 15)
    head("5 cm")
    rib(c, 5, 75 * mm, H - 35 * mm)
    for k, s in enumerate(["틀마다 5장씩 오려요.", "21 cm 폭이 되게 나란히 세우고,", "두꺼운 종이로 둥근 면을 감싸 붙여요.", "", "5 cm는 지름 10 cm 원통(보온병, 통)을 써도 돼요.", "실제 반지름은 자로 재서 앱에 적어 주세요."]):
        text(c, 145 * mm, 130 * mm - k * 8 * mm, s, 12)
    ruler(c)
    c.showPage()
    head("10 cm")
    rib(c, 10, W / 2, H - 25 * mm)
    ruler(c)
    c.showPage()
    head("15 cm와 20 cm")
    rib(c, 15, W / 2, H - 20 * mm)
    rib(c, 20, W / 2, H - 108 * mm)
    ruler(c)
    c.showPage()


c = canvas.Canvas(str(OUT), pagesize=landscape(A4), invariant=1)
c.setTitle("Smart Math Paper 도면")
sheet(c)
ribs(c)
c.save()
