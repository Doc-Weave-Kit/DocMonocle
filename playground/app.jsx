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
  function open(next) {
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
      {text && local && (
        <div className="options">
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
        </div>
      )}
      <DocMonocle
        excel={
          text
            ? {
                csv: {
                  encoding,
                  delimiter,
                  header: true,
                  filters: true,
                  freezeHeader: true,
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
