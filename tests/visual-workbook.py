"""Create the wrap and clipping cases for the desktop comparison."""
from pathlib import Path
from sys import argv
from xlsxwriter import Workbook

folder = Path(argv[1])
folder.mkdir(parents=True, exist_ok=True)
with Workbook(folder / "wrap.xlsx") as book:
    sheet = book.add_worksheet()
    wrapped = book.add_format({"text_wrap": True})
    sheet.write("A1", "Some long text to wrap in a cell", wrapped)
    sheet.write("A3", "It's\na bum\nwrap", wrapped)
    sheet.write("A5", "Long content with a neighbour")
    sheet.write("B5", "Keep")
    sheet.set_row(6, 18)
    sheet.write("A7", "One\nTwo", wrapped)
    sheet.write("A8", "End")
