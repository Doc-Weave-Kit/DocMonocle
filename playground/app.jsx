import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { DocMonocle } from "../dist/index.js";
function App() {
  const [source, set] = useState("./sample.xlsx");
  const [encoding, setEncoding] = useState("utf-8");
  const text = /\.[ct]sv$/i.test(source.name);
  return (
    <>
      <header>
        <strong>DocMonocle</strong>
        <span className="name">{source.name || "sample.xlsx"}</span>
        <label className="open">
          Open file
          <input
            type="file"
            accept=".xlsx,.xlsb,.csv,.tsv"
            onChange={(e) => {
              const file = e.target.files[0];
              if (file) set(file);
              e.target.value = "";
            }}
          />
        </label>
      </header>
      {text && (
        <label style={{ paddingBottom: 10 }}>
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
      )}
      <DocMonocle
        excel={
          text
            ? {
                csv: {
                  encoding,
                  header: true,
                  filters: true,
                  freezeHeader: true,
                },
              }
            : undefined
        }
        className="preview"
        source={source}
        loadingText="Loading workbook…"
      />
    </>
  );
}
createRoot(document.querySelector("main")).render(<App />);
