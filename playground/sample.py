"""Regenerate the bundled demo with python -m pip install xlsxwriter."""
import datetime as dt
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
for i in range(120):
    name = ['Desk lamp', 'Linen notebook', 'Oak monitor stand', 'Travel case',
            'Walnut tray', 'Leather folio', 'Pen set'][i % 7]
    status = ['Delivered', 'In transit', 'Delivered', 'Pending', 'Delivered'][i % 5]
    units = 12 + (i * 47) % 213
    values = [f'NW-{8021+i}', name, ['East', 'West', 'Central'][i % 3],
              dt.datetime(2026, 12, 1+i//5), units, units * (28 + i % 7 * 3.75),
              status, 'Private', .14+(i*7 % 29)/100]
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
book.add_worksheet('Lookup').very_hidden()
book.close()
