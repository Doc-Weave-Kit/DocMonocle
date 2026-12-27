// Detect the Office compound container and ZIP encryption flags before inflation.
// Sheet/workbook editing protection is not file encryption.
export function checkInput(input: ArrayBuffer) {
  const data = new Uint8Array(input);
  const error =
    "Encrypted workbooks can't be previewed. Download the file and open it in Excel.";
  if (
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every(
      (v, i) => data[i] === v,
    )
  ) {
    // Legacy .xls and encrypted OOXML both use a compound file container.
    throw Error(
      "Encrypted and legacy Excel files can't be previewed. Download the file and open it in Excel.",
    );
  }
  const view = new DataView(input);
  const short = (offset: number) => view.getUint16(offset, true);
  const word = (offset: number) => view.getUint32(offset, true);
  if (data.length < 22 || word(0) !== 0x04034b50)
    throw Error("Expected an XLSX workbook or XLSB workbook.");
  if (short(6) & 1) throw Error(error);
  for (let p = data.length - 22; p >= Math.max(0, data.length - 65557); p--) {
    if (word(p) !== 0x06054b50 || p + 22 + short(p + 20) !== data.length)
      continue;
    const entries = short(p + 10);
    let off = word(p + 16);
    for (
      let i = 0;
      i < entries && off + 46 <= p && word(off) === 0x02014b50;
      i++
    ) {
      const local = word(off + 42);
      if (short(off + 8) & 1 || (local + 8 <= p && short(local + 6) & 1))
        throw Error(error);
      off += 46 + short(off + 28) + short(off + 30) + short(off + 32);
    }
    break;
  }
}
