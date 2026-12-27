import static io.github.chrislee0.sheetweave.SheetWeave.*;
import java.nio.file.Paths;
import java.util.stream.IntStream;

public final class SheetWeaveFixture {
    public static void main(String[] args) throws Exception {
        int perSheet = Integer.parseInt(args[1]);
        workbook(pagedSheet("Transactions", perSheet,
            IntStream.rangeClosed(1, perSheet * 3).boxed(),
            field("Key", (Integer n) -> "TX-" + n).width(20),
            field("Region", (Integer n) -> n % 2 == 0 ? "East" : "West").width(18),
            field("Amount", (Integer n) -> n / 100.0).width(18).style(style().decimal(2)))
            .headerStyle(style().bold().color("white").background("#17365D"))
            .freeze(1, 1).autoFilter()).write(Paths.get(args[0]));
    }
}
