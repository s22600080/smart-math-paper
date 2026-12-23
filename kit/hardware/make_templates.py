"""실제 크기 도면(templates.pdf) 만들기: pip install reportlab && FONT=한글글꼴.ttf python kit/hardware/make_templates.py
1쪽: 종이와 센서 자리  2~3쪽: 반지름 5, 10, 15, 20 cm 틀의 옆면(골판지에 붙여 오려 쓴다)"""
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
STRIPS = [(0.03, 0.505, 0.22), (0.2625, 0.7375, 0.5), (0.495, 0.97, 0.78)]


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
    text(c, 20 * mm, H - 18 * mm, "종이와 센서 자리 (실제 크기, 가로 20 cm x 세로 10 cm)", 15)
    x0, y0 = (W - 200 * mm) / 2, 62 * mm
    c.setLineWidth(0.3)
    c.setStrokeGray(0.75)
    for i in range(0, 201, 10):
        c.line(x0 + i * mm, y0, x0 + i * mm, y0 + 100 * mm)
    for j in range(0, 101, 10):
        c.line(x0, y0 + j * mm, x0 + 200 * mm, y0 + j * mm)
    c.setStrokeGray(0)
    c.setLineWidth(1.2)
    c.rect(x0, y0, 200 * mm, 100 * mm)
    for n, (a, b, v) in enumerate(STRIPS, 1):
        x, w, y = x0 + a * 200 * mm, (b - a) * 200 * mm, y0 + (1 - v) * 100 * mm
        c.setFillGray(0.88)
        c.rect(x, y - 3.2 * mm, w, 6.4 * mm, fill=1)
        c.setFillGray(0)
        text(c, x + w / 2, y - 1.4 * mm, f"S{n}  굽는 부분 95 mm", 10, True)
        # 단자 쪽 여유(약 17 mm)는 가까운 가장자리로 뺀다
        tail = -1 if n == 1 else 1
        c.setDash(3, 2)
        edge = x if tail < 0 else x + w
        c.line(edge, y, edge + tail * 17 * mm, y)
        c.setDash()
    for k, s in enumerate(["1. 투명 PET 필름(0.2 mm 안팎)을 20 x 10 cm로 자르고 이 도면 위에 겹쳐 놓아요.",
                           "2. 센서의 굽는 부분을 회색 칸에 맞추고, 점선 쪽으로 단자가 가게 붙여요.",
                           "3. 단자 쪽 2 cm만 단단히 고정하고 나머지는 얇은 테이프로 덮어요. 센서가 살짝 미끄러져야 오래 가요.",
                           "4. 센서를 붙인 면이 원통의 바깥쪽에 오게 써요."]):
        text(c, 25 * mm, 51 * mm - k * 7 * mm, s, 11)
    ruler(c)
    c.showPage()


def rib(c, r, cx, top):
    """종이 20 cm가 모두 닿는 틀의 옆면. top은 꼭대기 높이."""
    half = min(0.5 * 210 / (r * 10), math.pi)  # 양쪽으로 5 mm씩 여유
    pts = []
    for i in range(121):
        a = -half + 2 * half * i / 120
        pts.append((cx + r * 10 * math.sin(a) * mm, top - r * 10 * (1 - math.cos(a)) * mm))
    p = c.beginPath()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    if half < math.pi / 2:
        base = pts[0][1] - 18 * mm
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
    text(c, 20 * mm, H - 18 * mm, "원통 틀 옆면 (실제 크기): 5 cm와 10 cm", 15)
    rib(c, 5, 61 * mm, H - 40 * mm)
    rib(c, 10, 200 * mm, H - 40 * mm)
    for k, s in enumerate(["틀 하나마다 4장씩 오려요. 5 cm는 아래가 잘린 원이에요.", "10 cm 폭이 되게 나란히 세우고, 두꺼운 종이로 둥근 면을 감싸 붙여요."]):
        text(c, 118 * mm, 48 * mm - k * 7 * mm, s, 11)
    ruler(c)
    c.showPage()
    text(c, 20 * mm, H - 18 * mm, "원통 틀 옆면 (실제 크기): 15 cm와 20 cm", 15)
    rib(c, 15, W / 2, H - 30 * mm)
    rib(c, 20, W / 2, H - 100 * mm)
    text(c, 20 * mm, 24 * mm, "다 만든 뒤 실제 반지름을 자로 재서 앱의 '원통 크기'에 적어 주세요. 도면대로 안 나와도 괜찮아요.", 11)
    ruler(c)
    c.showPage()


c = canvas.Canvas(str(OUT), pagesize=landscape(A4), invariant=1)
c.setTitle("Smart Math Paper 도면")
sheet(c)
ribs(c)
c.save()
