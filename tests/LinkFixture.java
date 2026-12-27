import io.github.chrislee0.sheetweave.*;
import java.io.*;

public class LinkFixture {
    public static void main(String[] args) throws Exception {
        for (ExcelFormat format : new ExcelFormat[]{ExcelFormat.XLSX, ExcelFormat.XLSB}) {
            try (OutputStream out = new FileOutputStream(args[0] + "." + format.extension());
                 WorkbookWriter book = format.writer(out)) {
                book.sheet("Test").row(1, 2, Cell.formula("SUM($A$1:B1)", 3),
                    Cell.link("https://example.org", "View"), Cell.nativeLink("#Test!A1", "Jump"),
                    Cell.nativeLink("https://example.org#item", "Item"), Cell.formula("B1>A1", true));
            }
        }
    }
}
