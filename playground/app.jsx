import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { DocMonocle } from "../dist/index.js";
function App() {
  const [source, set] = useState("./sample.xlsx");
  const [encoding, setEncoding] = useState("utf-8");
  const local = typeof source !== "string";
  const name = local ? source.name : source.slice(2);
  const text = /\.[ct]sv$/i.test(name);
  const [delimiter, setDelimiter] = useState("auto");
  const plain = /\.(txt|log)$/i.test(name);
  const [opts, update] = useState({
    fontFamily: "monospace",
    fontSize: 14,
    wrap: true,
    lineSpacing: 4,
    tabSize: 4,
    padding: 12,
    color: "#24292f",
    backgroundColor: "#ffffff",
  });
  const [numbers, setNumbers] = useState({
    visible: false,
    color: "#777777",
    fontSize: 12,
    textAlign: "right",
    sticky: true,
  });
  const [rule, setRule] = useState({
    visible: true,
    gap: 12,
    style: "solid",
    color: "#dddddd",
  });
  const isPdf = /\.pdf$/i.test(name),
    slides = /\.pptx$/i.test(name);
  const word = /\.docx$/i.test(name);
  const [docx, setDocx] = useState({
    layout: "pages",
    fitWidth: true,
    showHeaderFooter: true,
  });
  const [pptx, setPptx] = useState({
    showThumbnails: true,
    showHiddenSlides: false,
  });
  const [pdf, setPdf] = useState({
    engine: "native",
    showToolbar: true,
    showBorder: true,
    showPageBorder: true,
    showSidebar: true,
    showThumbnails: false,
    showBookmarks: false,
    showAttachments: false,
    previewAttachments: false,
    padding: 16,
    pageGap: 12,
  });
  const md = /\.(md|markdown)$/i.test(name);
  const [header, setHeader] = useState(false);
  const [row, setRow] = useState("1");
  const [filters, setFilters] = useState(true);
  const [freeze, setFreeze] = useState(true);
  const [custom, setCustom] = useState(false);
  const [theme, setTheme] = useState("light");
  const [assets, setAssets] = useState();
  const [remote, setRemote] = useState(false);
  function open(next, images) {
    setAssets(images);
    setRemote(false);
    setHeader(typeof next === "string");
    setRow("1");
    setFilters(true);
    setFreeze(true);
    setCustom(false);
    setEncoding("utf-8");
    setDelimiter("auto");
    set(next);
  }
  return (
    <>
      <header>
        <strong>DocMonocle</strong>
        <label className="sample">
          Sample
          <select
            aria-label="Sample format"
            value={local ? "" : source}
            onChange={(e) => open(e.target.value)}
          >
            {local && (
              <option disabled value="">
                Local file
              </option>
            )}
            <option value="./sample.xlsx">XLSX</option>
            <option value="./sample.csv">CSV</option>
            <option value="./sample.xlsb">XLSB</option>
            <option value="./sample.txt">TXT</option>
            <option value="./sample.pdf">PDF</option>
            <option value="./sample.docx">DOCX</option>
            <option value="./sample.pptx">PPTX</option>
            <option value="./sample.md">MD</option>
          </select>
        </label>
        <span className="name" title={name}>
          {name}
        </span>
        <label className="open">
          Open file
          <input
            type="file"
            multiple
            accept=".xlsx,.xlsb,.csv,.tsv,.md,.markdown,.txt,.log,.pdf,.pptx,.docx,image/*"
            onChange={(e) => {
              const files = Array.from(e.target.files);
              const file = files.find((f) =>
                /\.(xlsx|xlsb|csv|tsv|txt|log|pdf|pptx|docx|md|markdown)$/i.test(
                  f.name,
                ),
              );
              const images = Object.fromEntries(
                files
                  .filter((f) => f.type.startsWith("image/"))
                  .map((f) => [f.name, f]),
              );
              if (file)
                open(
                  file,
                  /\.(md|markdown)$/i.test(file.name) ? images : undefined,
                );
              else if (md && local)
                setAssets((prev) => ({ ...prev, ...images }));
              e.target.value = "";
            }}
          />
        </label>
      </header>
      {(text || md) && (
        <div className="options">
          {md && (
            <>
              <label>
                Theme{" "}
                <select
                  aria-label="Theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="auto">Auto</option>
                </select>
              </label>
              {local && (
                <label>
                  <input
                    type="checkbox"
                    checked={remote}
                    onChange={(e) => setRemote(e.target.checked)}
                  />
                  Remote images
                </label>
              )}
            </>
          )}
          {text && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={header}
                  onChange={(e) => setHeader(e.target.checked)}
                />
                Header
              </label>
              <label>
                Row{" "}
                <input
                  aria-label="Header row"
                  type="number"
                  min="1"
                  max="10000"
                  disabled={!header}
                  value={row}
                  onChange={(e) => setRow(e.target.value)}
                  onBlur={(e) => {
                    if (!row || !e.target.validity.valid) setRow("1");
                  }}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={!header}
                  checked={header && filters}
                  onChange={(e) => setFilters(e.target.checked)}
                />
                Filters
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={!header}
                  checked={header && freeze}
                  onChange={(e) => setFreeze(e.target.checked)}
                />
                Freeze
              </label>
            </>
          )}
          {text && local && (
            <>
              <label>
                Encoding{" "}
                <select
                  value={encoding}
                  onChange={(e) => setEncoding(e.target.value)}
                >
                  <option>utf-8</option>
                  <option>gbk</option>
                  <option>gb18030</option>
                </select>
              </label>
              <label>
                Delimiter{" "}
                <select
                  value={delimiter}
                  onChange={(e) => setDelimiter(e.target.value)}
                >
                  <option value="auto">Auto</option>
                  <option value=",">Comma</option>
                  <option value={"\t"}>Tab</option>
                </select>
              </label>
            </>
          )}
          <label>
            <input
              type="checkbox"
              checked={custom}
              onChange={(e) => setCustom(e.target.checked)}
            />
            Custom CSS
          </label>
          {md && local && (
            <span>
              Use Open file to select Markdown and its images together.
            </span>
          )}
        </div>
      )}
      {plain && (
        <div className="options controls">
          <Fields
            value={opts}
            change={update}
            names="fontFamily fontSize bold italic wrap lineSpacing tabSize padding color backgroundColor"
          />
          <Fields
            value={numbers}
            change={setNumbers}
            names="visible"
            prefix="Line numbers"
          />
          {numbers.visible && (
            <>
              <Fields
                value={numbers}
                change={setNumbers}
                names="fontSize color textAlign sticky"
                prefix="Number "
              />
              <Fields
                value={rule}
                change={setRule}
                names="visible color style gap"
                prefix="Separator "
              />
            </>
          )}
        </div>
      )}
      {isPdf && (
        <div className="options controls">
          <Fields
            value={pdf}
            change={setPdf}
            names="engine showToolbar showBorder showPageBorder showSidebar showThumbnails showBookmarks showAttachments previewAttachments padding pageGap"
          />
          <button
            onClick={() =>
              setPdf({
                ...pdf,
                engine: "pdfjs",
                showToolbar: false,
                showBorder: false,
                showPageBorder: false,
                padding: 0,
                pageGap: 0,
                showSidebar: false,
              })
            }
          >
            Minimal
          </button>
          <button
            onClick={() =>
              setPdf({
                ...pdf,
                engine: "pdfjs",
                showToolbar: true,
                showBorder: true,
                showPageBorder: true,
                padding: 16,
                pageGap: 12,
                showSidebar: true,
                showThumbnails: true,
                showBookmarks: true,
                showAttachments: true,
                previewAttachments: true,
              })
            }
          >
            Full viewer
          </button>
        </div>
      )}
      {word && (
        <div className="options controls">
          <label>
            Layout{" "}
            <select
              value={docx.layout}
              onChange={(e) => setDocx({ ...docx, layout: e.target.value })}
            >
              <option value="pages">Pages</option>
              <option value="continuous">Continuous</option>
            </select>
          </label>
          <Fields
            value={docx}
            change={setDocx}
            names="fitWidth showHeaderFooter"
          />
        </div>
      )}
      {slides && (
        <div className="options controls">
          <Fields
            value={pptx}
            change={setPptx}
            names="showThumbnails showHiddenSlides"
          />
        </div>
      )}
      <DocMonocle
        docx={word ? docx : undefined}
        pptx={slides ? pptx : undefined}
        pdf={isPdf ? pdf : undefined}
        text={
          plain
            ? { ...opts, lineNumbers: { ...numbers, separator: rule } }
            : undefined
        }
        markdown={
          md
            ? {
                theme,
                assets,
                allowRemoteImages: remote,
                ...(custom && {
                  className: "report",
                  css: ".report h1, .report h2 { color:var(--important) } .report th { background:color-mix(in srgb,var(--important) 14%,var(--paper)) } .report blockquote { border-color:var(--important) }",
                }),
              }
            : undefined
        }
        excel={
          text
            ? {
                csv: {
                  encoding,
                  delimiter,
                  header,
                  headerRow:
                    Number.isInteger(+row) && +row >= 1 && +row <= 10000
                      ? +row
                      : 1,
                  filters: header && filters,
                  freezeHeader: header && freeze,
                  ...(custom && {
                    className: "report",
                    css: ".report .csv-header {fill:#ded6fc} .report .csv-even {fill:#f5f2ff} .report .csv-values text {fill:#44248a}",
                  }),
                },
              }
            : undefined
        }
        className="preview"
        source={source}
        loadingText="Loading preview…"
      />
    </>
  );
}
createRoot(document.querySelector("main")).render(<App />);

function Fields({ value, change, names, prefix = "" }) {
  const lists = {
    engine: ["native", "pdfjs", "auto"],
    fontFamily: ["monospace", "Arial", "Georgia"],
    textAlign: ["left", "center", "right"],
    style: ["solid", "dashed", "dotted"],
  };
  return names.split(" ").map((k) => {
    const v = value[k],
      set = (x) => change({ ...value, [k]: x });
    return (
      <label key={k}>
        {prefix}
        {k === "visible"
          ? ""
          : k[0].toUpperCase() +
            k.slice(1).replace(/[A-Z]/g, (c) => " " + c.toLowerCase())}
        {lists[k] ? (
          <select value={v} onChange={(e) => set(e.target.value)}>
            {lists[k].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : typeof v === "number" ? (
          <input
            type="number"
            min="0"
            value={v}
            onChange={(e) => set(+e.target.value)}
          />
        ) : typeof v === "string" ? (
          <input type="color" value={v} onChange={(e) => set(e.target.value)} />
        ) : (
          <input
            type="checkbox"
            checked={!!v}
            onChange={(e) => set(e.target.checked)}
          />
        )}
      </label>
    );
  });
}
