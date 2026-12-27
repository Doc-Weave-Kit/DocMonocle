# DocMonocle

[**在线演示 ↗**](https://doc-weave-kit.github.io/DocMonocle/) · [English](README.md) · [架构设计](docs/architecture.md) · [后续计划](TODO.md)

浏览器端只读 XLSX 预览组件。React 管理容器和加载状态，独立的 TypeScript 引擎用 SVG 绘制当前可见的表格。组件只显示工作表、行号、列名、滚动条和底部标签。下图顶部的文件选择器属于演示页。

![示例工作簿](docs/preview.png)

演示页默认打开示例工作簿。点击 **Open .xlsx** 可在浏览器本地预览自己的文件。更新演示时，运行 `npm run build`，将 `playground/dist/` 中的文件（包括 `.nojekyll`）发布到 `gh-pages` 分支根目录。

## 运行示例

使用 Node.js 22 或 24，在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 [本地演示页](http://127.0.0.1:4173)，可以切换示例工作表，也可以打开自己的 XLSX。演示页在浏览器内解析本地文件，不上传文件内容。

## 接入 React

执行 `npm pack`，再在业务项目中安装生成的 `docmonocle-react-0.1.0.tgz`。组件使用 ESM，要求 React 18 或更高版本，无需额外引入 CSS。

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

点击或拖动选择单元格，方向键移动，通过 Ctrl/Cmd+C 复制可见值。右击列名可以隐藏列、显示全部隐藏列、清除过滤或恢复视图。点击文件已有的筛选按钮可多选值，跨列条件取交集。切换工作表保留滚动位置、选区和临时筛选。所有操作只影响当前预览。

通过 ref.current.excel 调用 selectSheet、scrollToCell、selectRange、hideColumn、unhideColumn、clearFilters 和 resetView。工作表序号从 0 开始，只统计可见工作表。完整参数、原生 TypeScript 用法见 [英文文档](README.md)。

## 范围与限制

- 支持合并、冻结、隐藏行列、常用日期和数字格式、字体、富文本、纯色填充、常见边框、换行、外部链接和基本 PNG/JPEG 图片定位。不同字体环境下文字尺寸和换行可能变化，旋转、边框冲突及复杂样式为近似还原。
- 公式显示缓存值，不重新计算。无缓存时默认显示公式，可把 formulaFallback 设为 warning 或 blank。复杂筛选条件只读，手动隐藏和已筛选行有时无法完全区分。隐藏数据不能用于权限控制。
- auto 模式下，解压后超过 16 MiB 的工作表 XML 默认只保留前 10,000 行。preview 始终限制行数，full 取消此默认行数限制，maxRows 可指定截止行号。截断时会显示提示，筛选和复制仅针对已加载数据。
- 输入限制 64 MiB，选取的解压内容限制 256 MiB，所有可见工作表合计最多保留 50 万行记录、100 万个单元格。另有 XML 复杂度限制。预览模式仍需扫描后续 XML 来读取合并和筛选等信息。虚拟滚动只减少页面节点，不能保证百万行工作簿可完整载入。
- 暂不支持编辑、搜索、图表、条件格式计算、加密文件、XLS、XLSB。只打开可信文件。

运行 `npx playwright install chromium` 和 `npm test` 验证构建、解析和浏览器交互。
