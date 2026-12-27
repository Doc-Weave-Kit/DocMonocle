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
  const md = /\.(md|markdown)$/i.test(name);
  const [header, setHeader] = useState(false);
  const [row, setRow] = useState("1");
  const [filters, setFilters] = useState(true);
  const [freeze, setFreeze] = useState(true);
  const [custom, setCustom] = useState(false);
  function open(next) {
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
            accept=".xlsx,.xlsb,.csv,.tsv,.md,.markdown"
            onChange={(e) => {
              const file = e.target.files[0];
              if (file) open(file);
              e.target.value = "";
            }}
          />
        </label>
      </header>
      {(text || md) && (
        <div className="options">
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
        </div>
      )}
      <DocMonocle
        markdown={
          md && custom
            ? {
                className: "report",
                css: ".report h1, .report h2 { color:#6045a1 } .report th { background:#eeeafe } .report blockquote { border-color:#7656b9 }",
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
