"""Regenerate sample.pptx with python-pptx 1.0.2 from the repository root."""
from pptx import Presentation
from pptx.util import Inches as I, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE

deck = Presentation()
deck.slide_width, deck.slide_height = I(12), I(6.75)
def slide(color):
    s = deck.slides.add_slide(deck.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = RGBColor.from_string(color)
    return s

def label(s, x, y, w, h, value, size, color, bold=False):
    shape = s.shapes.add_textbox(I(x), I(y), I(w), I(h))
    run = shape.text_frame.paragraphs[0].add_run()
    run.text = value
    run.font.size, run.font.bold = Pt(size), bold
    run.font.name = 'Arial'
    run.font.color.rgb = RGBColor.from_string(color)
    return run

def block(s, x, y, w, h, color):
    shape = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, I(x), I(y), I(w), I(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = RGBColor.from_string(color)
    shape.line.fill.background()
    shape.shadow.inherit = False
    return shape

s = slide('0C403D')
label(s, .68, .56, 9, .5, 'DOCMONOCLE     /     FIELD NOTES                                            01', 13, 'B5E9D5', True)
label(s, .65, 2.28, 9, 1, 'Quarterly review', 48, 'FFFFFF', True)
label(s, .7, 3.46, 8, 1, 'Order volume by region   ·   Illustrative data', 18, 'D2EFE7')
for i, h in enumerate([1.3, 2.2, 3.4, 4.8]):
    block(s, 8.07+i*.87, 5.99-h, .63, h, ['297F74', '51B198', '83D2AD', 'E1EE9E'][i])
jump = label(s,.7,5.52,6,.6,'Regional summary  →',16,'E1EE9E',True)
s = slide('F4F7F5')
label(s,.6,.42,10,.7,'Regional summary',30,'0C403D',True)
data = CategoryChartData()
data.categories = ['North','East','South','West']
data.add_series('Orders', (100,158,205,260))
chart = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED,I(.62),I(1.65),I(6.25),I(4.45),data).chart
chart.has_legend = False
chart.series[0].format.fill.solid()
chart.series[0].format.fill.fore_color.rgb = RGBColor.from_string('18796C')
table = s.shapes.add_table(5,2,I(7.3),I(1.76),I(4.1),I(3.95)).table
for i,(region,number) in enumerate(zip(['Region','North','East','South','West'], ['Orders','100','158','205','260'])):
    for j,text in enumerate([region,number]):
        cell = table.cell(i,j)
        cell.fill.solid()
        cell.fill.fore_color.rgb = RGBColor.from_string('0C403D' if not i else 'FFFFFF')
        cell.text = text
        run = cell.text_frame.paragraphs[0].runs[0]
        run.font.size = Pt(16)
        run.font.color.rgb = RGBColor.from_string('FFFFFF' if not i else '0C403D')
deck.slides[0].shapes[-1].click_action.target_slide = s
s=deck.slides.add_slide(deck.slide_layouts[5])
s.shapes.title.text='Workbook detail'
s.shapes.add_picture('docs/preview.png',I(.82),I(1.54),width=I(9.3))
s=slide('FFFFFF')
s._element.set('show','0')
label(s,1,2,9,1,'Hidden appendix',34,'0C403D')
deck.save('playground/sample.pptx')
