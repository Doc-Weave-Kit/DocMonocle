# Excel validation

## Manual review

Open the same saved workbook in Excel and the [demo](https://doc-weave-kit.github.io/DocMonocle/). The [workbook folder and checklist](../tests/fixtures/README.md) cover the expected values, sheet state, labels, charts and fallback messages. [Download the review set](https://doc-weave-kit.github.io/DocMonocle/excel-review.zip).

Apply the [preview goals](architecture.md#preview-goals). An extra line break is acceptable when the complete text is readable and associated with the correct cell. A missing minus sign or a legend labeling the wrong series fails review even if the pictures look nearly identical.

## Compatibility and performance

The committed small XLSX fixtures came from [SheetWeave 3e86e79](https://github.com/Doc-Weave-Kit/SheetWeave/tree/3e86e79e906063c1867dbd665a515d523f93fd87). ThemeReport produced sheetweave-theme.xlsx from target/design.xlsx. SheetWeaveFixture produced sheetweave-pages.xlsx with 20 records per worksheet. The automated suite checks headings, merged cells, styled decimals, hidden columns, freeze panes, filters and visiting pages out of order.

Run npm ci, npx playwright install chromium and npm test. To regenerate inputs, set SW to the absolute SheetWeave checkout path and run these commands in DocMonocle with a JDK, Python, Pillow and XlsxWriter installed.

```sh
mkdir -p /tmp/dm-validation/classes
javac -encoding UTF-8 -d /tmp/dm-validation/classes $(find "$SW/src/main/java" -name '*.java') "$SW/examples/ThemeReport.java" tests/SheetWeaveFixture.java
(cd "$SW" && java -cp /tmp/dm-validation/classes ThemeReport)
java -cp /tmp/dm-validation/classes SheetWeaveFixture /tmp/dm-validation/pages.xlsx 20
java -cp /tmp/dm-validation/classes SheetWeaveFixture /tmp/dm-validation/transactions.xlsx 40000
python tests/drawings.py /tmp/dm-validation/drawings.xlsx
DRAWINGS=/tmp/dm-validation/drawings.xlsx node tests/report-benchmark.mjs /tmp/dm-validation/transactions.xlsx
```

### Observations

Linux, Node 24, Chromium 140 headless at 1280 × 800. The fixture generator ran with ECJ 3.39 targeting Java 8 and OpenJDK 21. The 120,000-record report has three sheets, 40,000 distinct keys on each. The figures below represent one run. Machine load, fonts, file contents and browser settings affect timings.

| First parse in isolated Node processes | Rows including headers | Time | Peak process RSS |
| --- | ---: | ---: | ---: |
| Lazy | 40,001 | 2,188 ms | 200 MiB |
| Eager | 120,003 | 4,045 ms | 323 MiB |

RSS covers the whole parser process. It does not measure browser memory. Visiting all sheets can still materialize the whole workbook. Shared strings and package metadata are read up front. Archive allocations are released after all tabs are visited or the viewer closes.

In Chromium the first tab appeared in 2,291 ms. Opening the 40,000-value filter used 13 checkboxes including Select All. The menu was ready 70 ms after the click completed. The second sheet took 1,590 ms to open and the filtered first sheet took 110 ms to revisit, including automation overhead.

| Scroll fixture | Median frame interval | p95 | Peak grid descendants |
| --- | ---: | ---: | ---: |
| Transactions | 32 ms | 47 ms | 290 |
| 1,000 embedded PNG anchors and 1,000 text boxes | 17 ms | 19 ms | 207 |

The harness makes 61 programmatic jumps and samples 60 requestAnimationFrame intervals. It checks that the filter survives tab changes and that images and shapes render. These are frame intervals including scheduling, not pure render durations. A 47 ms p95 leaves room for improvement. The earlier synthetic parser benchmark is still available via node tests/benchmark.mjs.

## Visual comparison

Used the [XlsxWriter examples and published images](https://github.com/jmcnamara/XlsxWriter/tree/6cb4444f8b38c2fe0a8b7668bb7e94d8f57113b3/dev/docs/source/_images) as external references. The sample programs ran with XlsxWriter 3.3.5. The reference UI, zoom and font environment differ from Linux Chromium. The measured differences below are observations, not acceptance thresholds.

| Case | Published reference | Chromium observation |
| --- | --- | --- |
| merge1 | Two yellow merged blocks with centered text, approximately 285 px wide | Same spans and borders, 267 px wide, 40 and 80 px high |
| panes | Frozen top row, B as the left visible column, row 24 under the header | Same visible coordinates. Header height 27 px and column width 117 px |
| format_font_text_wrap | Four lines in A1 and three in A3 | Four and three lines, 71 and 53 px high. Open Sans fallback breaks the first line after one word instead of two |
| chart_column1 | Two blue series, six categories, vertical ticks 0 through 80 in tens | 12 bars, same categories and ticks after calibration. Palette, font weight, plot margins and legend spacing remain approximate |

The additional clipping cases in wrap.xlsx check a filled neighbor and a fixed-height row. The browser uses a 7 px maximum digit width for regular Calibri 11 and measures other Normal fonts. Wrapped rows without a saved height are estimated as they enter the viewport. Merged or rotated content does not trigger automatic height changes.

### Optional screenshot diagnostics

From the DocMonocle root, set XW to the absolute XlsxWriter checkout at the linked revision. Use a clean local folder for captures.

```sh
python tests/visual-workbook.py /tmp/dm-validation
(cd /tmp/dm-validation && for example in merge1 panes chart_column; do python "$XW/examples/$example.py"; done)
npm run build
node tests/capture.mjs /tmp/dm-validation
```

To investigate geometry differences, use the same four trusted workbooks on Windows with Excel, Calibri installed, 100% display scaling and a visible interactive desktop. Run the browser capture there, then run the following command in PowerShell.

```powershell
./tests/capture-excel.ps1 -Folder C:\dm-validation
```

This optional script is unverified on Windows. It opens only the named workbooks read-only, disables macros and link updates, captures Excel windows and writes geometry.csv. Keep screenshots local because window chrome can include account information. Check for blank captures and use browser.json to investigate clipping, wrapping, frozen panes, merged borders and chart layout.
