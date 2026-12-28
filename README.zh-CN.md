# DocMonocle

[**在线演示 ↗**](https://doc-weave-kit.github.io/DocMonocle/) · [English](README.md) · [架构设计](docs/architecture.md) · [后续计划](TODO.md)

浏览器端只读 XLSX、XLSB、CSV、TSV、Markdown、TXT、LOG、PDF、PPTX 和 DOCX 预览组件。React 管理容器和加载状态，独立的 TypeScript 引擎用 SVG 绘制当前可见的表格。表格预览只显示工作表、行号、列名、滚动条和底部标签。下图顶部的文件选择器属于演示页。

**还原目标**　Excel、PowerPoint 和Word 预览以内容正确、关键要素清晰为准。文字、数字、单位、标签、线条和图表必须对应正确。在不影响阅读和含义的前提下，允许字距、换行和线宽等细节有差异，无需逐像素一致。PDF 预览则尽量逐页精确还原文字位置、图形、图像、颜色与裁剪，仅接受缺少字体引起的不可避免的差异。详见[架构设计](docs/architecture.md#preview-goals)。

[下载 10 份 Excel 验收样例及清单](https://doc-weave-kit.github.io/DocMonocle/excel-review.zip) · [逐项核对说明](tests/fixtures/README.md)

![示例工作簿](docs/preview.png)

在演示页的 Sample 下拉框选择 XLSX、CSV、XLSB、MD、TXT、PDF、PPTX 或 DOCX 即可切换内置样例。点击 **Open file** 可在浏览器本地预览自己的文件。更新演示时，运行 `npm run build`，将 `playground/dist/` 中的文件（包括 `.nojekyll`）发布到 `gh-pages` 分支根目录。

## 运行示例

使用 Node.js 22 或 24，在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 [本地演示页](http://127.0.0.1:4173)，可以切换示例工作表，也可以打开自己的受支持文件。演示页在浏览器内解析本地文件，不上传文件内容。

## 接入 React

### 离线接入（不访问外部 npm 仓库）

1. 打开 [Build offline npm package 工作流](https://github.com/Doc-Weave-Kit/DocMonocle/actions/workflows/build-artifact.yml)，点击 **Run workflow**，选择目标分支，进入成功的运行记录。
2. 下载 `docmonocle-offline-<commit>` Artifact，解压 ZIP，可在解压目录执行 `sha256sum -c SHA256SUMS` 校验。
3. 将其中的 `.tgz` 复制到业务项目的 `libs/` 目录。在 React 18+ 及其他业务项目依赖已安装或可从本地缓存获得的前提下执行：

```sh
npm install --offline --no-audit --no-fund --ignore-scripts ./libs/docmonocle-react-0.2.0.tgz
```

文件名以实际版本为准。npm 会记录本地文件依赖；如果企业审批政策允许，将 tgz 和更新后的 package.json、锁文件一起提交到内部仓库，后续安装保留相同相对路径。离线包包含预编译 ES Modules、TypeScript 类型声明、Worker 脚本、PDF.js 资源以及已打包的解析库；React 仍是 peer dependency。本包不负责离线安装 React、Vite 或业务项目的其他依赖。无需额外 CSS 或 Vite 插件。

使用 Vite 的 PDF 增强模式时，将完整目录复制到静态资源目录（升级时同步替换）：

```sh
mkdir -p public/pdfjs
cp -R node_modules/@docmonocle/react/dist/pdfjs/. public/pdfjs/
```

应用位于站点对应基路径时可设置 `pdf={{ engine: "pdfjs", assetBase: "./pdfjs/" }}`；其他路由或子路径使用实际同源静态资源地址，例如 Vite 的 `import.meta.env.BASE_URL + "pdfjs/"`。保留 Worker、字体、CMaps、ICC、WASM 和许可证。原生 PDF 模式不需要复制这些资源。若 CSP 禁止 Blob Worker，按后文说明将相应 Worker 文件部署到同源地址并配置 URL。

Push 和 Pull Request 仅编译测试，不生成离线包。仅手动运行时打包，在预先安装宿主项目依赖后使用空 npm 缓存验证离线安装，再验证 Vite 生产构建并上传。产物保留 30 天，不会自动创建 Release 或发布 npm。GitHub 托管构建本身仍需访问 npm；普通源码构建的 `npm ci && npm pack` 不等同于该离线发行包。

```tsx
import { DocMonocle, type Source } from "@docmonocle/react"

export function Preview({ file }: { file?: Source }) {
  return <DocMonocle
    source={file}
    height={600}
    loadingIcon={<img src="/spinner.svg" alt="" width={32} height={32} />}
    loadingText="正在加载工作簿…"
    excel={{ mode: "auto", showGridlines: "auto" }}
    onError={error => console.error(error)}
  />
}
```

- `source` 支持 URL 字符串、File、Blob、ArrayBuffer 和 Uint8Array。默认宽高为 100%，父容器需有明确高度。
- 未传文件、值为 null 或空字符串，以及下载、解析和首屏绘制期间，均显示加载提示。失败时改为错误提示。替换文件会取消旧任务。
- `loadingIcon` 和 `loadingText` 都接受 React 节点，可分别定制。默认显示绿色旋转圆环和 Loading…，单独传 null 可以隐藏对应元素。仅修改图标或文字不会重新加载文件。
- `zoom` 支持 0.25 到 4。可通过 `fonts={{ Calibri: "/fonts/calibri.woff2" }}` 提供有使用权的字体。严格 CSP 环境可自行托管构建产物 dist/worker.js 并设置 workerUrl。
- 支持 onProgress、onReady、onError、onSheetChange 和 onSelectionChange。进度按阶段上报。

## 表格操作

点击或拖动选择单元格，方向键移动，通过 Ctrl/Cmd+C 复制可见值。右击列名可以隐藏列、显示全部隐藏列、清除过滤或恢复视图。点击文件已有的筛选按钮可多选值，跨列条件取交集。切换工作表保留滚动位置、选区和临时筛选。工作表标签随名称在 72–200px 之间自动伸缩，超长名称显示省略号，悬停可查看全名，放不下时可横向滚动。所有操作只影响当前预览。

通过 ref.current.excel 调用 selectSheet、scrollToCell、selectRange、hideColumn、unhideColumn、clearFilters 和 resetView。工作表序号从 0 开始，只统计可见工作表。完整参数、原生 TypeScript 用法见 [英文文档](README.md)。

## 工作表按需加载

默认先打开已保存的活动表或指定的 `initialSheet`。其他工作表 XML 按需解压解析。共享字符串和样式提前加载。缺少缓存的图表、迷你图可能读取关联表。访问过的表缓存在当前文档中。

调用 `const ok = await ref.current.excel.selectSheet("Summary")`，成功后再操作目标表。切换被后续请求取代或加载失败时返回 false，无效名称或索引会抛出错误。通过 `loadedSheets` 查看已缓存的表。设置 `excel={{ lazySheets: false }}` 可一次加载全部可见表。工作簿总量限制仍然生效。详见[验证记录](docs/excel-validation.md)。

## 快捷键

先让表格获得焦点。方向键移动，Ctrl + 方向键跳到数据边界或下一段，配合 Shift 扩展和收缩选区。Home / End 跳到行首、行尾，Ctrl + Home / End 跳到首个可见单元格或已加载使用区域的可见右下角。Page Up / Down 翻页，配合 Ctrl 切换工作表。Ctrl + A 全选已加载区域，Ctrl + 空格选列，Shift + 空格选行，Esc 收起选区，Ctrl + 滚轮缩放。Mac 可用 Command 代替 Ctrl，系统和浏览器保留的快捷键可能无法传入组件。通过视图对象的 `selection` 和 `zoom` 可读取选区和缩放比例。

## 工作表细节

打开示例的 **Formats** 工作表，点击行列分组按钮展开或折叠，点击 B5 右上角查看备注，点击 A14 跳转到汇总页。第 15 行展示混合字体、折线、柱形和盈亏迷你图。点击标签栏提示可查看预览限制。

- 右击列名选择 **Show page breaks** 显示分页线，默认关闭。可设置 `excel={{ showPageBreaks: true }}` 或调用 `ref.current.excel.setPageBreaks(true)`。自动分页根据常用纸张、方向、边距、缩放和单一矩形区域估算。打印机参数、重复标题可能造成差异。
- 支持数值比较、常用文本规则、色阶、经典数据条和部分图标集，按优先级与停止规则处理。暂不支持公式条件和新版数据条扩展。
- 普通表格和已保存的透视表支持内置主题样式、表头、交替行列和总计。复杂小计和手动覆盖可能有差异。预设数据改编自 [Apache POI 5.4.1](licenses/poi.txt)。
- 支持可见工作表 A1 区域和简单全局名称跳转、只读备注和线程批注。常用形状、箭头、文本框和混合字体换行为近似还原，暂不支持组合自由图形和日期轴迷你图。
- 构建后执行 `node tests/benchmark.mjs` 可复现 10 万行合成样本的解析与浏览器基准测试。

## 图表预览

在演示页切换到 **Charts**、**Trends** 和 **PivotChart**，可查看 9 张 SVG 示例图。支持二维簇状、堆积和百分比堆积柱形图及条形图、折线图、面积图、饼图、圆环图、XY 散点图、柱线双轴组合图，以及使用这些图形的静态透视图。另支持多级分类轴标签及带总计的单系列 ChartEx 瀑布图。独立图表工作表使用整个预览区域。

优先读取文件保存的图表缓存。没有缓存时可读取已加载工作表中的单行或单列 A1 引用，使用单元格原始数值。不会刷新透视缓存、连接外部数据源或随临时筛选重新计算。未实现透视字段按钮和切片器交互。自动布局、字体、主题色变体、多级标签和标记形状可能与 Excel 有差异。

非堆积柱形图、折线图和散点图可根据已保存的数据点绘制简单线性趋势线。不支持的类型、无法还原的布局（如多项式趋势线、预测延伸、方程、对数轴）、数据缺失或超限时，在原位置显示英文提示并建议下载后用 Excel 查看。每张图最多 10,000 个数据点、64 个系列、4 MiB 图表 XML，工作簿共享 100,000 个数据点的预算。不会抽样绘制部分数据。加密工作簿直接拒绝预览，仅限制编辑的工作表仍可只读预览。

## 范围与限制

- 支持合并、冻结、隐藏行列、常用日期和数字格式、字体、富文本、纯色填充、常见边框、换行、外部链接和基本 PNG/JPEG 图片定位。不同字体环境下文字尺寸和换行可能变化，旋转、边框冲突及复杂样式为近似还原。
- 公式显示缓存值，不重新计算。无缓存时默认显示公式，可把 formulaFallback 设为 warning 或 blank。日期组、自定义比较和排名筛选可清除或替换为值筛选，其他复杂条件只读，手动隐藏和已筛选行有时无法完全区分。隐藏数据不能用于权限控制。
- auto 模式下，解压后超过 16 MiB 的工作表 XML 默认只保留前 10,000 行。preview 始终限制行数，full 取消此默认行数限制，maxRows 可指定截止行号。截断时会显示提示，筛选和复制仅针对已加载数据。
- 输入限制 64 MiB，选取的解压内容限制 256 MiB，所有可见工作表合计最多保留 50 万行记录、100 万个单元格。另有 XML 复杂度限制。预览模式仍需扫描后续 XML 来读取合并和筛选等信息。虚拟滚动只减少页面节点，不能保证百万行工作簿可完整载入。
- 暂不支持编辑、搜索、公式重算、加密文件、旧版 XLS。只打开可信文件。

运行 `npx playwright install chromium` 和 `npm test` 验证构建、解析和浏览器交互。


表格向辅助技术提供当前单元格地址、筛选列标题及内容。选中带链接的单元格后按 Enter 即可打开链接。

XLSX 的 HYPERLINK 支持常量、同表单元格引用、简单拼接和内部跳转，优先保留已保存的显示文本。

## CSV / TSV

组件和演示页打开本地文件时默认关闭表头和筛选。演示页的内置 CSV 样例会开启这两项。开启表头后默认使用第一条记录。以下示例将第三条记录设为表头。

```jsx
<DocMonocle
  source={bytes}
  type="csv"
  excel={{
    maxRows: 10000,
    csv: {
      header: true,
      headerRow: 3,
      filters: true,
      freezeHeader: true,
      className: "orders",
      css: ".orders .csv-header { fill: #e8efff }",
    },
  }}
/>
```

- `headerRow` 从 1 开始，带引号字段内的换行不计为新记录。`headerRow` 或 `filters: true` 可单独开启表头，显式 `header: false` 优先。筛选仅作用于表头之后的已加载记录。`freezeHeader` 冻结开头到表头的所有行，空间不足时允许整表滚动。
- `maxRows` 默认 10,000，包含说明行和表头。表头超出已加载范围时显示提示，跳过冻结和筛选。行号必须为正整数。
- 文件名或 URL 可自动识别格式。分隔符优先从表头检测，可通过 `delimiter` 指定逗号或制表符。`encoding` 默认为 UTF-8，可选 `gbk` 或 `gb18030`。`autoWidth: false` 关闭自动列宽。字段始终保留为文本。
- CSV/TSV 在独立 Shadow DOM 内使用 SVG 网格。通过 `.csv-body`、`.csv-header`、`.csv-even`、`.csv-odd` 和 `.csv-values text` 定制样式，颜色使用 `fill`。可调用 `ref.current.excel.setCsvStyles?.({ className, css })`。

## XLSB

可传入 File、URL，或使用 `type="xlsb"`。Worker 按需读取 BIFF12 记录，与 XLSX 共用表格、样式、筛选、绘图、图表缓存及导航。支持常用格式、公式缓存、富文本、合并、分组、链接、已保存的透视表单元格、简单数值条件格式、色阶、数据条、部分图标集和区域引用迷你图。二进制批注、任意条件公式、自定义透视布局及日期轴迷你图尚不完整。不刷新数据，不执行宏。详见[验证记录](docs/validation.md)。

## Markdown

在演示页选择 **MD**，可切换主题、跳转脚注或展开工作表图片。使用 **Open file** 同时选择本地 Markdown 和同目录图片即可按文件名匹配。子目录中的图片可通过下方的 assets 映射指定。

```jsx
const images = { "figures/chart.png": imageFile };

<DocMonocle
  source={bytes}
  type="md"
  markdown={{
    theme: "auto",
    outline: true,
    assets: images,
    allowRemoteImages: false,
    className: "report",
    css: ".report h1 { color: #3455a0 } .report th { background: #eef3ff }",
  }}
  onMarkdownReady={view => console.log(view.article)}
/>
```

默认采用 GitHub 风格浅色主题。`theme` 可选 `light`、`dark` 或 `auto`（跟随系统）。有两个或以上标题时自动显示可折叠目录，可用 `outline: false` 隐藏。支持 GFM 表格、任务列表、删除线、文内标题跳转、五类提示块和脚注。用 `说明[^a]` 引用脚注，另起一段写 `[^a]: 详情`。同一脚注可从多个位置引用和返回。

- **图片与路径**　URL 文档根据自身地址解析相对链接和图片。可用 `baseUrl` 指定文档地址或以 `/` 结尾的目录。默认只加载与该基址同源的图片、受支持的内嵌位图和显式传入的本地资源。需要加载其他 HTTP(S) 图片时，对可信文档设置 `allowRemoteImages: true`。
- **本地预览**　File 和字节输入默认没有网络基址。`assets` 把文档中的相对路径映射到 File 或 Blob。上例的 `imageFile` 是本地文件，匹配 `![图](figures/chart.png)`。请保持映射对象引用稳定，资源变化时传入新对象。没有对应图片时显示替代文字。不会自动读取相邻文件。
- **代码**　支持复制代码和离线基础词法高亮，覆盖 SQL、Java、JS/TS、Python、常见 C 系语言、Shell、JSON、HTML 和 CSS 等。语言未知或超出高亮预算时保留纯文本。未启用数学排版和 Mermaid 渲染。
- **HTML**　仅重建允许的标签和属性，包括 `details`、`summary`、`kbd`、`sup`、`sub`、表格和图片。文档脚本、样式及事件处理器不会执行。`a` 和 `img` 复用 Markdown 的链接和资源规则。

原生插件为 `@docmonocle/react/markdown` 导出的 `markdown({ className, css, workerUrl })`。可通过 `ref.current.markdown.setStyles({ className, css })` 更新样式，调用 `setStyles()` 恢复默认。支持 2 MiB 以内的 UTF-8 文件。若 CSP 限制 Blob Worker，可自行托管 `markdown-worker.js` 并设置 `markdownWorkerUrl`。

### 样式隔离

组件外层的 `className` 只作用于宿主。`markdown.className` 追加到 Shadow DOM 内的 `article.markdown-body`，`excel.csv.className` 追加到 `.csv-body`。把相应样式放入各自的 `css` 字符串。更新样式时无需重新解析文件。**只使用可信应用代码提供的 CSS**，`url()` 或 `@import` 可能发起网络请求。请勿将文档内容拼接到样式中。


## 流式纯文本

在演示页选择 TXT 或打开本地 TXT、LOG。其他扩展名可指定 type="text"。Core 可在 createViewer 中注册 text(options)。onTextReady 表示视口就绪，读取进度请监听 text.onProgress，包含 bytes、total（若已知）、lines、state 和 error。调用 ref.current.text.cancel() 停止。

```tsx
<DocMonocle source={file} text={{ lineNumbers: true }} />
<DocMonocle source={file} text={{
  fontFamily: "monospace", fontSize: 14, bold: false, italic: false,
  color: "#24292f", backgroundColor: "#fff", wrap: true, lineSpacing: 4,
  padding: { top: 12, right: 12, bottom: 12, left: 12 }, tabSize: 4,
  lineNumbers: {
    visible: true, fontFamily: "monospace", fontSize: 12, color: "#999",
    backgroundColor: "transparent", textAlign: "right", minDigits: 3,
    paddingLeft: 12, paddingRight: 10, startFrom: 1, width: "auto",
    sticky: true, selectable: false, bold: false, italic: false,
    separator: { visible: true, color: "#ddd", width: 1, style: "solid", gap: 12 }
  }
}} />
```

行号默认关闭，传对象即开启。正文默认使用 CanvasText/Canvas 或 --docmonocle-color/--docmonocle-background。其余值展示默认配置。padding 可用单个数字，左内边距与分隔线 gap 相加，隐藏线条仍保留 gap，关闭行号则移除。宽度支持 CSS 像素或 auto。通过 props 或 setTextOptions 改样式无需重新加载。css 只能来自可信应用。

Worker 默认流式解码 UTF-8 和带 BOM 的 UTF-16，可通过 encoding 指定编码、workerUrl 指定 CSP 允许的脚本。本地文件和通过强 ETag 与字节范围验证的远端文件支持稀疏定位。其他流及传统编码最多预览 16 MiB。内存输入本身已缓冲。极长行即使关闭自动换行也会分段显示。复制限于已渲染行。

## PDF

`<DocMonocle source={file} pdf={{ padding: 0, showBorder: false, initialPage: 2 }} />` 默认使用浏览器原生预览。Core 注册 `pdf(options)`。输入上限 64 MiB。通过 `onPdfReady` 和 `view.state` 获取实际引擎、请求与生效配置、能力及警告。原生模式控制外边框和内边距。页码、缩放和工具栏参数仅作提示，浏览器负责密码、搜索、当前页、内部边框、间隔及面板。无法显示时可另开标签页或下载。隐藏控件不能限制文件访问。

### 可选增强预览

在演示页选择 PDF → Full viewer。使用自带的 PDF.js 6.5.438 兼容构建。无需用户额外安装，部署时将包内 dist/pdfjs/ 整个目录复制到站点同源静态目录。默认地址相对于页面，支持自定义 assetBase。请使用 HTTP(S)，以 JavaScript MIME 提供 .mjs，保留 worker、字体、CMaps、ICC、Wasm 和许可证。CSP 需允许同源模块、Worker、资源请求、内嵌样式和字体。详见[部署说明](docs/preview-api.md)。原生模式无需复制增强资源。

```tsx
<DocMonocle source={file} pdf={{
  engine: "pdfjs", assetBase: "./pdfjs/",
  showToolbar: true, showSidebar: true, showBorder: true, showPageBorder: true,
  showThumbnails: true, showBookmarks: true, showAttachments: true,
  previewAttachments: true, initialPanel: "thumbnails", sidebarWidth: 190,
  padding: 16, pageGap: 12, initialPage: 1, initialZoom: "fit-width"
}} />
```

默认使用 native。auto 会在原生预览不可用或需要精细控制时选择增强模式，pdfjs 强制增强。缩略图、书签、附件及附件预览默认关闭。可调用 goToPage、zoomTo、rotate、search、openPanel、downloadAttachment、cancel。setPdfOptions 更新界面，引擎切换需重新打开。附件单层预览，默认每个最多 16 MiB，最多 50 个。浏览器显示的结果不能替代原文件验收。

## PowerPoint

演示页选择 PPTX。封面链接可跳到图表和表格页，文件还包含图片和隐藏的附录。

```tsx
<DocMonocle source={file} pptx={{ initialSlide: 1, showThumbnails: true,
  showHiddenSlides: false, onSlideChange: n => console.log(n) }} />
```

Core 注册 `pptx(options)`。通过 `ref.current.pptx` 或 `onPptxReady` 获取 slide、slideCount、goToSlide(1)、setPptxOptions。页码按当前可见顺序从 1 开始。支持方向键、Page Up/Down、Home/End 和缩略图导航。严格 CSP 下可通过 workerUrl 指定 pptx-worker.js。按保存坐标还原主题、占位符、常用形状、富文本、组合、PNG/JPEG、表格及图表缓存。不会刷新外部数据，不支持的图表在原位提示。字体替代、复杂几何、自动适配、编号、特效和表格主题可能有差异。仅静态预览，不播放动画或媒体。限制为输入 64 MiB、2,000 张幻灯片、30,000 个对象和 250,000 个文本片段。

## Word 预览

演示页选择 **DOCX**。默认按页显示并自适应宽度，设置 `layout: "continuous"` 可以按节连续阅读。

```tsx
<DocMonocle source={file} docx={{ layout: "pages", fitWidth: true, showHeaderFooter: true }}
  onDocxReady={view => console.log(view.pageCount)} />
```

非 React 项目可以从 `@docmonocle/react/core` 注册 `docx(options)`。支持 `goToPage(2)`、`setZoom(1.2)` 和 `setDocxOptions(options)`。输入上限为 64 MiB。分页依赖浏览器字体，复杂浮动对象和分栏可能发生偏移。脚注集中在文末，超高合并行可能撑高页面。详见[接口与限制](docs/preview-api.md#word)。
