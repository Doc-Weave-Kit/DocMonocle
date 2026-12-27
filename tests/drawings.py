"""Generate a drawing-heavy fixture with XlsxWriter and Pillow."""
from io import BytesIO
from sys import argv
from PIL import Image
import xlsxwriter

icon = BytesIO()
Image.new('RGB', (48, 48), '#107c41').save(icon, format='PNG')
with xlsxwriter.Workbook(argv[1]) as book:
    sheet = book.add_worksheet('Drawings')
    for i in range(1000):
        sheet.write(i*8, 0, i)
        sheet.insert_image(i*8, 2, 'tile.png', {'image_data': icon})
        sheet.insert_textbox(i*8, 4, 'Report ' + str(i), {'width': 150, 'height': 36})
