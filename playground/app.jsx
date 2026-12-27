import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { DocMonocle } from "../dist/index.js";
function App() {
  const [source, set] = useState("./sample.xlsx");
  return (
    <>
      <header>
        <strong>DocMonocle</strong>
        <span className="name">{source.name || "sample.xlsx"}</span>
        <label className="open">
          Open .xlsx
          <input
            type="file"
            accept=".xlsx"
            onChange={(e) => {
              const file = e.target.files[0];
              if (file) set(file);
              e.target.value = "";
            }}
          />
        </label>
      </header>
      <DocMonocle
        className="preview"
        source={source}
        loadingText="Loading workbook…"
      />
    </>
  );
}
createRoot(document.querySelector("main")).render(<App />);
