# Run in an interactive Windows desktop with Excel and the four trusted test workbooks.
param([Parameter(Mandatory=$true)][string]$Folder)
$ErrorActionPreference = 'Stop'
$Folder = (Resolve-Path -LiteralPath $Folder).Path
$browser = Get-Content -LiteralPath (Join-Path $Folder 'browser.json') -Raw | ConvertFrom-Json
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class WorkbookCapture {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left,Top,Right,Bottom; }
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out Rect r);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdc, uint flags);
}
'@
$excel = New-Object -ComObject Excel.Application
$results = @()
try {
    $excel.AutomationSecurity = 3
    $excel.EnableEvents = $false
    $excel.Visible = $true
    foreach ($name in @('merge1','panes','wrap','chart_column')) {
        $workbook = $excel.Workbooks.Open((Join-Path $Folder "$name.xlsx"), 0, $true)
        try {
            $window = $workbook.Windows.Item(1)
            $window.Zoom = 100
            $sheet = $workbook.Worksheets.Item(1)
            if ($name -eq 'panes') {
                $window.ScrollRow = 24
                $window.ScrollColumn = 2
            }
            $bounds = New-Object WorkbookCapture+Rect
            $handle = [IntPtr]$window.Hwnd
            Start-Sleep -Milliseconds 800
            if (-not [WorkbookCapture]::GetWindowRect($handle, [ref]$bounds)) { throw 'Excel window unavailable' }
            $bitmap = New-Object System.Drawing.Bitmap(($bounds.Right-$bounds.Left), ($bounds.Bottom-$bounds.Top))
            try {
                $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
                $device = $graphics.GetHdc()
                try {
                    if (-not [WorkbookCapture]::PrintWindow($handle,$device,2)) { throw 'Excel capture failed' }
                } finally {
                    $graphics.ReleaseHdc($device)
                    $graphics.Dispose()
                }
                $bitmap.Save((Join-Path $Folder "$name-excel.png"), [System.Drawing.Imaging.ImageFormat]::Png)
            } finally { $bitmap.Dispose() }

            # Compare points in Excel with 96-dpi CSS pixels. Skip the cropped chart.
            foreach ($axis in @('columns','rows')) {
                $measurements = @($browser.$name.$axis)
                for ($i=0; $i -lt $measurements.Count; $i++) {
                    $index = $i+1
                    if ($name -eq 'panes') {
                        if ($axis -eq 'columns') { $index++ }
                        elseif ($i -gt 0) { $index += 22 }
                    }
                    $points = if ($axis -eq 'columns') { $sheet.Columns.Item($index).Width } else { $sheet.Rows.Item($index).Height }
                    $px = [Math]::Round($points*96/72,2)
                    $results += [pscustomobject]@{ Case=$name; Axis=$axis; Index=$index; ExcelPx=$px; BrowserPx=$measurements[$i]; DeltaPx=$measurements[$i]-$px }
                }
            }
        } finally { $workbook.Close($false) }
    }
    $results | Export-Csv -LiteralPath (Join-Path $Folder 'geometry.csv') -NoTypeInformation
} finally {
    $excel.Quit()
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($excel)
}
