# Excel 人工验收样例

[下载全部样例和本清单](https://doc-weave-kit.github.io/DocMonocle/excel-review.zip) · [打开在线预览](https://doc-weave-kit.github.io/DocMonocle/)

解压后，用桌面 Excel 打开原文件，再在演示页点 **Open file** 选择同一份文件。保留原始保存状态，避免刷新透视表或另存。先看综合报表，再用小文件复现疑点。

**验收标准**　数字、日期、正负号、单位、文字和可见范围必须正确。图例、标签、线条与数据要对应，不能丢失关键内容。允许字距、行高、折行位置、线宽和配色略有不同，前提是仍然清楚易读，含义不变。只在原文件有意裁切时保留裁切。遇到不支持的图表，应在原位置明确提示。

## 综合报表

打开 [sample.xlsx](sample.xlsx)，按下表检查。请保留文件名，以便 Excel 识别透视图引用。

| 工作表 | 核对要点 |
| --- | --- |
| Orders | 前三行和 A 列冻结，H 列隐藏。第一条订单 NW-8021 的数量为 12，收入为 $336.00，利润率为 14.0%。按 Region 筛选后确认各列仍对应同一笔订单。 |
| Summary | B2 显示 120。临时筛选订单后，已保存的公式结果仍为 120。 |
| Charts、Trends | 各有四张图。Revenue and margin 的柱形对应金额，折线对应右侧百分比轴。Orders by status 的三个占比依次为 60%、20%、20%。 |
| PivotChart | 七种产品对应七根条形，Desk lamp 为 1989，B12 总计 14112。总计不应变成第八根条形。 |
| Formats | B 列数据条、C 列色阶、D 列图标分别对准数据。E5 的 -12 和 F5 的 Review 有强调色。检查第 15 行的三种迷你图，点击 A14 应跳到 Summary。 |

## 专项检查

| 文件 | 操作与预期 |
| --- | --- |
| [sheetweave-theme.xlsx](sheetweave-theme.xlsx) | 在 Sales 查看跨列标题、冻结的前两行和金额 12.50、25.00、37.50。C 列默认隐藏，取消隐藏后出现 Sequence。 |
| [sheetweave-pages.xlsx](sheetweave-pages.xlsx) | 三张交易表各有 20 条记录。按第一、第三、第二、第一张的顺序切换，首条编号依次为 TX-1、TX-41、TX-21、TX-1。筛选和选区应留在各自工作表。 |
| [autofilter02.xlsx](autofilter02.xlsx) | 打开时仅显示 East 的 14 条记录，前几个数据行号是 2、3、17。清除筛选后应看到 50 条记录。 |
| [outline02.xlsx](outline02.xlsx) | 初始显示表头与第 12 行总计 6400。逐级展开查看 North 和 South 的小计 4300 和 2100，收起后总计不变。 |
| [panes.xlsx](panes.xlsx) | 前三张表分别冻结首行、首列、首行和首列。双向滚动检查表头与数据。第四张是分割窗格，单独观察，不按冻结窗格验收。 |
| [merge1.xlsx](merge1.xlsx) | B4:D4 和 B7:D8 各有一个黄色合并区域，文字居中，外围边框连续，内部没有多余分隔线。 |
| [wrap.xlsx](wrap.xlsx) | A1 自动换行，A3 保留手动分行。A5 不得盖住 B5 的 Keep，固定行高的 A7 不得覆盖 A8 的 End。 |
| [chart_column.xlsx](chart_column.xlsx) | 从上到下依次为簇状、堆积、百分比堆积柱形图。每张有六个类别。类别 4 的两组数值为 50、70，堆积总高 120，百分比堆积总高 100%。 |
| [chart_stock01.xlsx](chart_stock01.xlsx) | Excel 显示股价图。当前预览应保留五行数据，在图表位置提示暂不支持并建议下载，不能画成普通折线图。 |

记录问题时写明文件、工作表、位置、操作、Excel 显示内容和预览差异。截图可选。

## 来源

- sample.xlsx 是 [DocMonocle 演示工作簿](https://github.com/Doc-Weave-Kit/DocMonocle/blob/main/playground/sample.py)的固定样本。wrap.xlsx 来自[换行测试](https://github.com/Doc-Weave-Kit/DocMonocle/blob/main/tests/visual-workbook.py)。
- 两份 sheetweave 文件由 [SheetWeave](https://github.com/Doc-Weave-Kit/SheetWeave/tree/3e86e79e906063c1867dbd665a515d523f93fd87) 导出，详见[验证记录](https://github.com/Doc-Weave-Kit/DocMonocle/blob/main/docs/excel-validation.md)。
- merge1、panes、chart_column 来自 [XlsxWriter 示例](https://github.com/jmcnamara/XlsxWriter/tree/6cb4444f8b38c2fe0a8b7668bb7e94d8f57113b3/examples)。autofilter02、outline02、chart_stock01 取自其[对照文件](https://github.com/jmcnamara/XlsxWriter/tree/6cb4444f8b38c2fe0a8b7668bb7e94d8f57113b3/xlsxwriter/test/comparison/xlsx_files)。见 [BSD 许可](LICENSE-XlsxWriter.txt)。

The paired SheetWeave link fixtures were generated with SheetWeave 3e86e79 and tests/LinkFixture.java (pass the output path without an extension). Use tests/SheetWeaveFixture.java with sheetweave-pages.xlsb and 20 rows per sheet for the binary paging fixture. These are parser inputs, excluded from the original ten-file review download.
