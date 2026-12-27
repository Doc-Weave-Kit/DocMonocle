# Spreadsheet validation

## Saved results

- SheetWeave 3e86e79 generated paired workbooks. All 189 nonempty values matched across three 20-record sheets. The link pair also matched cached formula values, target URLs including fragments and an internal jump. The automated tests check limits, deferred errors, dimensions, formatting and panes.
- [Apache POI spreadsheet test data](https://github.com/apache/poi/tree/trunk/test-data/spreadsheet) provided additional inputs. The 29 nonempty display strings across all three sheets of sample.xlsx and sample.xlsb matched by coordinate. Parsed 51519, 62815, Simple, WithTextBox, bug66682, comments, date, hyperlink, sample and testVarious in XLSB format. The encrypted protected_passtika file was rejected. These are parser checks. Binary comments are omitted with a warning.
- Synthetic BIFF12 records exercise a merged area, a table, a pivot region, a saved PivotChart drawing, a data bar and a local range sparkline. They do not establish desktop Excel fidelity. Reference for record layouts is [MS-XLSB](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-xlsb/acc8aa92-1f02-4167-99f5-84f9f676b95a).
- The filter checks cover date groups, comparisons, rank ties and hidden rows. A saved hidden flag alone cannot tell whether a manually hidden row also failed the original filter. Rows matching the saved filter stay hidden on clear if they were hidden on open.

## Large workbook probe

One local Node 24 run per format, using tests/SheetWeaveFixture.java with 50,000 records on each of three sheets. The timer covered openWorkbook in full mode and the first read. Only the active sheet was materialized. Process peak RSS includes Node. These are exploratory measurements before final filter cleanup, excluding browser transfer and painting.

| Format | Bytes | First sheet | Peak RSS |
| --- | ---: | ---: | ---: |
| XLSB | 942,963 | 2.38 s | 151 MiB |
| XLSX | 2,603,913 | 8.77 s | 188 MiB |
