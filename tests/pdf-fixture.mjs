// Deterministic two-page file with mixed geometry, links, an outline and a text attachment.
export function samplePdf() {
  const stream = (s) =>
    "<< /Length " + s.length + " >>\nstream\n" + s + "\nendstream";
  const page = (w, h, content, more = "") =>
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
    w +
    " " +
    h +
    "] /Contents " +
    content +
    " 0 R /Resources << /Font << /F1 5 0 R >> >> " +
    more +
    " >>";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Outlines 8 0 R /Names << /EmbeddedFiles << /Names [(notes.txt) 10 0 R] >> >> >>",
    "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
    page(600, 760, 6, "/Annots [12 0 R]"),
    page(720, 480, 7),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    stream(
      "0.05 0.27 0.24 rg 0 470 600 290 re f 1 g BT /F1 14 Tf 46 690 Td (DOCMONOCLE    /    01) Tj /F1 42 Tf 0 -124 Td (Quarterly review) Tj ET 0.07 0.3 0.27 rg BT /F1 18 Tf 46 400 Td (Open the regional summary  >) Tj ET 0.75 0.89 0.84 rg 46 76 90 100 re f 158 76 90 158 re f 270 76 90 205 re f 382 76 90 260 re f",
    ),
    stream(
      "0.94 0.96 0.95 rg 0 0 720 480 re f 0.05 0.27 0.24 rg BT /F1 14 Tf 48 400 Td (DOCMONOCLE    /    02) Tj /F1 34 Tf 0 -80 Td (Regional summary) Tj /F1 17 Tf 0 -80 Td (North    100      East    158      South    205      West    260) Tj ET",
    ),
    "<< /Type /Outlines /First 9 0 R /Last 9 0 R /Count 1 >>",
    "<< /Title (Regional summary) /Parent 8 0 R /Dest [4 0 R /Fit] >>",
    "<< /Type /Filespec /F (notes.txt) /EF << /F 11 0 R >> >>",
    stream("Illustrative data for the DocMonocle preview."),
    "<< /Type /Annot /Subtype /Link /Rect [46 390 380 425] /Dest [4 0 R /Fit] /Border [0 0 0] >>",
  ];
  let s = "%PDF-1.7\n",
    index = "0000000000 65535 f \n";
  objects.forEach((o, i) => {
    index += String(s.length).padStart(10, "0") + " 00000 n \n";
    s += i + 1 + " 0 obj\n" + o + "\nendobj\n";
  });
  return (
    s +
    "xref\n0 " +
    (objects.length + 1) +
    "\n" +
    index +
    "trailer\n<< /Root 1 0 R /Size " +
    (objects.length + 1) +
    " >>\nstartxref\n" +
    s.length +
    "\n%%EOF\n"
  );
}
