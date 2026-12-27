"""Regenerate the bundled demo with python -m pip install xlsxwriter."""
import datetime as dt
from zipfile import ZipFile, ZIP_DEFLATED
from collections import Counter
from pathlib import Path
import xlsxwriter

book = xlsxwriter.Workbook(Path(__file__).with_name('sample.xlsx'))
sheet = book.add_worksheet("Orders")
sheet.freeze_panes(3, 1)
sheet.hide_gridlines(2)
sheet.set_default_row(24)
for i, width in enumerate([16, 27, 17, 18, 14, 17, 17, 18, 18]):
    sheet.set_column(i, i, width, None, {'hidden': i == 7})
sheet.set_row(0, 42)
sheet.set_row(1, 27)
sheet.set_row(2, 27)

def style(bg, fg='#253440', **args):
    return book.add_format(dict(bg_color=bg, font_color=fg, font_name='Arial',
                                valign='vcenter', indent=1, **args))

title = style('#143B36', '#FFFFFF', bold=True, font_size=17)
sub = style('#E5F2ED', '#246752', font_size=10)
heading = style('#20785E', '#FFFFFF', bold=True, font_size=10)
sheet.merge_range('A1:I1', 'Wholesale orders', title)
sheet.merge_range('A2:I2', 'Northwind Studio    /    December 2026    /    USD', sub)
sheet.write_row('A3', ['Order ID', 'Product', 'Region', 'Shipped', 'Units', 'Revenue',
                       'Status', 'Internal', 'Margin'], heading)
sheet.autofilter('A3:I123')
styles = {}
orders = []
for i in range(120):
    name = ['Desk lamp', 'Linen notebook', 'Oak monitor stand', 'Travel case',
            'Walnut tray', 'Leather folio', 'Pen set'][i % 7]
    status = ['Delivered', 'In transit', 'Delivered', 'Pending', 'Delivered'][i % 5]
    units = 12 + (i * 47) % 213
    values = [f'NW-{8021+i}', name, ['East', 'West', 'Central'][i % 3],
              dt.datetime(2026, 12, 1+i//5), units, units * (28 + i % 7 * 3.75),
              status, 'Private', .14+(i*7 % 29)/100]
    orders.append(values)
    for j, value in enumerate(values):
        key = (i % 2, j, status if j == 6 else '')
        if key not in styles:
            color = {'Delivered': '#107450', 'Pending': '#A05C0C', 'In transit': '#2460A0'}[status] if j == 6 else '#233740'
            styles[key] = style(['#FFFFFF', '#F3F7F6'][i % 2], color, font_size=10,
                                align='right' if j in [4, 5, 8] else 'left',
                                num_format={3: 'dd mmm yyyy', 5: '$#,##0.00', 8: '0.0%'}.get(j, 'General'))
        sheet.write(i+3, j, value, styles[key])
summary = book.add_worksheet('Summary')
summary.set_column(0, 3, 24)
summary.set_row(0, 34)
summary.merge_range('A1:D1', 'Monthly summary', title)
summary.write('A2', 'Orders')
summary.write_formula('B2', '=COUNTA(Orders!A4:A123)', None, 120)
summary.write_url('A4', 'https://github.com/Doc-Weave-Kit/DocMonocle', string='DocMonocle')
summary.write_rich_string('A6', 'Read ', book.add_format({'bold': True}), 'only')

# Charts refer to real cells so both Excel and the browser have a data source.
charts = book.add_worksheet("Charts")
trends = book.add_worksheet("Trends")
pivot = book.add_worksheet("PivotChart")
data = book.add_worksheet("Chart data")
book.add_worksheet("Lookup").very_hidden()
colors = ['#16765D', '#5189CF', '#E4A338', '#A86DA0', '#35A6A0', '#E66F51']
for target in (charts, trends, pivot):
    target.hide_gridlines(2)
    target.set_column(0, 24, 8.43)
    target.set_default_row(15)
    target.set_row(0, 32)
    target.merge_range("A1:O1", {"Charts":"Sales overview", "Trends":"Order analysis",
                                  "PivotChart":"Units by product"}[target.name], title)

data.set_column(0, 9, 17)
data.write_row(0, 0, ['Period', 'East', 'West', 'Central', 'Revenue', 'Margin', 'Units',
                      'Status', 'Orders'], heading)
for i in range(6):
    block = orders[i*20:(i+1)*20]
    amounts = [sum(r[4] for r in block if r[2] == region) for region in ('East','West','Central')]
    revenue = sum(r[5] for r in block)
    margin = sum(r[8]*r[5] for r in block) / revenue
    data.write_row(i+1, 0, [f'Dec {i*4+1:02}', *amounts, revenue, margin, sum(amounts)])
for i, (name, amount) in enumerate(Counter(row[6] for row in orders).items()):
    data.write_row(i+1, 7, [name, amount])

def make(kind, subtype=None):
    options = {'type': kind}
    if subtype:
        options['subtype'] = subtype
    return book.add_chart(options)

def series(c, column, kind='fill', color=0, **kw):
    options = {'name': ['Chart data', 0, column],
               'categories': ['Chart data', 1, 0, 6, 0],
               'values': ['Chart data', 1, column, 6, column],
               kind: {'color':colors[color]}}
    options.update(kw)
    c.add_series(options)

def place(sheet, c, cell, name):
    c.set_title({'name':name})
    c.set_size({'width': 438, 'height': 272})
    c.set_legend({'position':'bottom'})
    sheet.insert_chart(cell, c, {'x_offset':12,'y_offset':6})

c = make('column')
for j in range(3):
    series(c,j+1,color=j)
place(charts,c,'A3','Units by region')
c = make('column')
series(c,4)
c.set_y_axis({'num_format':'$0,"k"'})
second = make('line')
series(second,5,'line',2,y2_axis=True,marker={'type':'circle','size':6})
second.set_y2_axis({'num_format':'0%', 'min':0, 'max':.4, 'major_unit':.1})
c.combine(second)
place(charts,c,'H3','Revenue and margin')
for sheet, kind, cell in [(charts,'doughnut','A17'),(trends,'pie','A17')]:
    c = make(kind)
    c.add_series({'categories':['Chart data',1,7,3,7],'values':['Chart data',1,8,3,8],
                  'points':[{'fill':{'color':v}} for v in colors[:3]],
                  'data_labels':{'percentage':True}})
    place(sheet,c,cell,'Orders by status')
for target, kind, subtype, cell, name in [
    (charts,'area','stacked','H17','Regional volume'),
    (trends,'bar','percent_stacked','A3','Regional share'),
    (trends,'line',None,'H3','Regional trends')]:
    c=make(kind, subtype)
    for i in range(3):
        if kind=='line':
            series(c,i+1,'line',i,marker={'type':'circle','size':5})
        else:
            series(c,i+1,color=i)
    if subtype=='percent_stacked':
        c.set_x_axis({'num_format':'0%'})
    place(target,c,cell,name)

c=make('scatter')
series(c,4,'line',0,categories=['Chart data',1,6,6,6],line={'none':True},
       marker={'type':'circle','size':7,'fill':{'color':colors[0]}})
c.set_x_axis({'name':'Units','min':1500,'max':3000})
c.set_y_axis({'num_format':'$0,"k"'})
place(trends,c,'H17','Revenue vs. units')

products = sorted(set(r[1] for r in orders))
totals = [sum(r[4] for r in orders if r[1]==p) for p in products]
pivot.set_column('A:A',25)
pivot.set_column('B:B',18)
pivot.write_row('A4',['Product','Sum of Units'])
for i, (product, units) in enumerate(zip(products,totals)):
    pivot.write_row(i+4,0,[product,units])
pivot.write('A12','Grand Total')
pivot.write('B12',sum(totals))
c=make('bar')
c.add_series({'name':['PivotChart',3,1],'categories':['PivotChart',4,0,10,0],
              'values':['PivotChart',4,1,10,1],'fill':{'color':colors[0]}})
place(pivot,c,'D3','Units shipped')
for i, row in enumerate(orders):
    data.write_row(i+1,10,[row[1],row[4]])
data.write_row(0,10,['Product','Units'],heading)
formats=book.add_worksheet("Formats")
formats.hide_gridlines(2)
formats.set_landscape()
formats.set_paper(9)
formats.print_area("A1:F18")
formats.set_h_pagebreaks([13])
formats.set_default_row(24)
formats.set_column("A:A",22)
formats.set_column("B:F",17)
formats.set_column("C:D",17,None,{"level":1})
for i in range(4,11):
    formats.set_row(i,24,None,{"level":2 if i in (6,7) else 1})
formats.merge_range("A1:F1","Quarterly performance",title)
formats.set_row(0,40)
formats.merge_range("A2:F2","Sales by territory   /   FY 2026",sub)
fields=["Territory","Sales","Score","Rating","Change","Status"]
formats.add_table("A4:F12",{"style":"Table Style Medium 2","columns":[{"header":h} for h in fields]})
for i,name in enumerate(["Toronto","Vancouver","Montreal","Ottawa","Calgary","Halifax","Quebec","Victoria"]):
    formats.write_row(i+4,0,[name,[42,55,40,87,60,29,71,97][i],(i*31+9)%100,(i*17+11)%100,i*4-12,"Review" if i<3 else "On track"])
formats.conditional_format("B5:B12",dict(type="data_bar",bar_color="#4BACC6"))
formats.conditional_format("C5:C12",dict(type="3_color_scale"))
formats.conditional_format("D5:D12",dict(type="icon_set",icon_style="3_arrows"))
alert=book.add_format(dict(bg_color="#FCE3E1",font_color="#952E20",bold=True))
formats.conditional_format("E5:E12",dict(type="cell",criteria="<",value=0,format=alert))
formats.conditional_format("F5:F12",dict(type="text",criteria="containing",value="Review",format=alert))
formats.write_comment("B5","Includes online sales.",{"author":"Operations"})
formats.write_url("A14","internal:Summary!A1",string="View summary")
formats.set_row(14,46)
formats.merge_range("A15:B15","",book.add_format({"text_wrap":True}))
formats.write_rich_string("A15",book.add_format({"bold":True,"font_color":"#166A52","font_size":14}),"Outlook  ", "Weekly sales and change by territory",book.add_format({"text_wrap":True}))
for col,kind,ref in [("C","line","B5:B12"),("D","column","C5:C12"),("E","win_loss","E5:E12")]:
    formats.add_sparkline(col+"15",{"range":"Formats!"+ref,"type":kind,"negative_points":True,"series_color":"#16765D","negative_color":"#CC534F"})
formats.insert_textbox("A17","Figures reflect the saved quarter.",{"width":315,"height":42,"fill":{"color":"#E5F2ED"},"line":{"color":"#16765D"},"font":{"color":"#143B36","size":11}})
book.close()

# Add a local pivot cache, table definition and chart binding to the saved report.
path = Path(__file__).with_name('sample.xlsx')
with ZipFile(path) as z:
    parts = {f: z.read(f) for f in z.namelist()}
ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
def insert(file, before, content):
    assert before.encode() in parts[file]
    parts[file] = parts[file].replace(before.encode(),content.encode()+before.encode(),1)

def relationship(file, kind, dest):
    if file not in parts:
        parts[file] = b'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
    insert(file,'</Relationships>',f'<Relationship Id="rIdPivot" Type="{rel}/{kind}" Target="{dest}"/>')

def part(file, kind, content):
    insert('[Content_Types].xml','</Types>',f'<Override PartName="/xl/{file}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.{kind}+xml"/>')
    parts['xl/'+file]=content.encode()

relationship('xl/_rels/workbook.xml.rels','pivotCacheDefinition','pivotCache/pivotCacheDefinition1.xml')
relationship('xl/worksheets/_rels/sheet5.xml.rels','pivotTable','../pivotTables/pivotTable1.xml')
relationship('xl/pivotTables/_rels/pivotTable1.xml.rels','pivotCacheDefinition','../pivotCache/pivotCacheDefinition1.xml')
relationship('xl/pivotCache/_rels/pivotCacheDefinition1.xml.rels','pivotCacheRecords','pivotCacheRecords1.xml')
insert('xl/workbook.xml','</workbook>','<pivotCaches><pivotCache cacheId="1" r:id="rIdPivot"/></pivotCaches>')
items=''.join(f'<s v="{p}"/>' for p in products)
part('pivotCache/pivotCacheDefinition1.xml','pivotCacheDefinition',f'''<pivotCacheDefinition xmlns="{ns}" xmlns:r="{rel}" r:id="rIdPivot" recordCount="120">
<cacheSource type="worksheet"><worksheetSource sheet="Chart data" ref="K1:L121"/></cacheSource>
<cacheFields count="2"><cacheField name="Product"><sharedItems count="7">{items}</sharedItems></cacheField>
<cacheField name="Units"><sharedItems containsSemiMixedTypes="0" containsString="0" containsNumber="1" containsInteger="1"/></cacheField></cacheFields></pivotCacheDefinition>''')
records=''.join(f'<r><x v="{products.index(r[1])}"/><n v="{r[4]}"/></r>' for r in orders)
part('pivotCache/pivotCacheRecords1.xml','pivotCacheRecords',f'<pivotCacheRecords xmlns="{ns}" count="120">{records}</pivotCacheRecords>')
items=''.join(f'<item x="{i}"/>' for i in range(7))
rows=''.join(f'<i><x v="{i}"/></i>' for i in range(7))
part('pivotTables/pivotTable1.xml','pivotTable',f'''<pivotTableDefinition xmlns="{ns}" name="UnitsByProduct" cacheId="1" dataCaption="Values" indent="0">
<location ref="A4:B12" firstHeaderRow="1" firstDataRow="1" firstDataCol="1"/>
<pivotFields count="2"><pivotField axis="axisRow" showAll="0"><items count="8">{items}<item t="default"/></items></pivotField><pivotField dataField="1"/></pivotFields>
<rowFields count="1"><field x="0"/></rowFields><rowItems count="8">{rows}<i t="grand"><x/></i></rowItems>
<colItems count="1"><i><x/></i></colItems><dataFields count="1"><dataField name="Sum of Units" fld="1" subtotal="sum"/></dataFields>
<pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/></pivotTableDefinition>''')
insert('xl/charts/chart9.xml','<c:chart>','<c:pivotSource><c:name>[sample.xlsx]PivotChart!UnitsByProduct</c:name><c:fmtId val="0"/></c:pivotSource>')
with ZipFile(path,'w',ZIP_DEFLATED) as z:
    for f, content in parts.items():
        z.writestr(f,content)
