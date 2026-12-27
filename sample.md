# December order review

Northwind Studio · December 2026 · USD

The [fulfilment report](#fulfilment-by-status) shows the team delivered **72 of 120 orders**. Another 24 are in transit. The remaining 24 need a dispatch date.[^status]

## Fulfilment by status

| Status | Orders | Share | Revenue |
| :--- | ---: | ---: | ---: |
| Delivered | 72 | 60% | $329,297.25 |
| In transit | 24 | 20% | $110,304.75 |
| Pending | 24 | 20% | $113,566.50 |
| **Total** | **120** | **100%** | **$553,168.50** |

> [!NOTE]
> Pending orders account for one fifth of orders and $113,566.50 in booked revenue.

## Dispatch checklist

- [x] Reconcile the order count with the monthly summary.
- [x] Compare delivered and pending revenue.
- [ ] Confirm dispatch dates for the 24 pending orders.

## Check the source

Select **XLSX** in the sample menu. On the *Orders* sheet, filter the `Status` column to **Pending**. The first matching order is `NW-8024`.

<details>
<summary>View the original worksheet</summary>

![Orders worksheet](./preview.png)

[Open the workbook](./sample.xlsx)

</details>

The following example groups order records by their saved status.

```sql
SELECT status, COUNT(*) AS orders, SUM(revenue) AS revenue
FROM orders
GROUP BY status
ORDER BY revenue DESC
```

[DocMonocle on GitHub](https://github.com/Doc-Weave-Kit/DocMonocle)

[^status]: Status counts reflect the saved workbook. Filtering the preview does not change these totals.
