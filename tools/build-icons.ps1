# Renders the Antikit logo (same geometry as docs/logo.svg, 64 x 64 units) to PNG files.
# Usage: powershell -ExecutionPolicy Bypass -File tools\build-icons.ps1
# Output: docs/apple-touch-icon.png, docs/og.png (share image)
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot

$lav  = [System.Drawing.Color]::FromArgb(255, 182, 166, 240)
$lavH = [System.Drawing.Color]::FromArgb(128, 182, 166, 240)
$lavT = [System.Drawing.Color]::FromArgb(90, 182, 166, 240)
$text = [System.Drawing.Color]::FromArgb(255, 236, 232, 225)
$tile = [System.Drawing.Color]::FromArgb(255, 24, 24, 27)

function New-RoundRect([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# Draws the mark in a 64-unit box at (ox, oy) scaled by s. $withTile draws the dark rounded tile.
function Draw-Logo($g, [single]$ox, [single]$oy, [single]$s, [bool]$withTile) {
  if ($withTile) {
    $rr = New-RoundRect $ox $oy (64 * $s) (64 * $s) (16 * $s)
    $g.FillPath((New-Object System.Drawing.SolidBrush $tile), $rr)
  }
  $tp = New-Object System.Drawing.Pen $lavT, (2 * $s)
  foreach ($t in @(@(9, 9), @(35, 9), @(9, 35), @(35, 35))) {
    $g.DrawPath($tp, (New-RoundRect ($ox + $t[0] * $s) ($oy + $t[1] * $s) (20 * $s) (20 * $s) (5 * $s)))
  }
  function P([single]$x, [single]$y) { New-Object System.Drawing.PointF ($ox + $x * $s), ($oy + $y * $s) }
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddBezier((P 14 50), (P 28 50), (P 25 16), (P 32 16))
  $path.AddBezier((P 32 16), (P 36 16), (P 36 50), (P 50 50))
  $pen = New-Object System.Drawing.Pen $lav, (4.5 * $s)
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  $g.DrawPath($pen, $path)
  $hp = New-Object System.Drawing.Pen $lavH, (2 * $s)
  $hp.StartCap = 'Round'; $hp.EndCap = 'Round'
  $g.DrawLine($hp, (P 22 40), (P 42 40))
  $b = New-Object System.Drawing.SolidBrush $text
  $r = 3.2 * $s
  $g.FillEllipse($b, ($ox + 22 * $s - $r), ($oy + 40 * $s - $r), 2 * $r, 2 * $r)
  $g.FillEllipse($b, ($ox + 42 * $s - $r), ($oy + 40 * $s - $r), 2 * $r, 2 * $r)
}

function New-Canvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'HighQuality'; $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear([System.Drawing.Color]::Transparent)
  return @($bmp, $g)
}

function Save-Png($bmp, [string]$rel) {
  $path = Join-Path $root $rel
  New-Item -ItemType Directory -Force (Split-Path -Parent $path) | Out-Null
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Host "wrote $rel"
}

# Apple touch icon 180 x 180
$bmp, $g = New-Canvas 180 180
$g.Clear($tile); Draw-Logo $g 0 0 (180 / 64) $false
Save-Png $bmp "docs\apple-touch-icon.png"; $g.Dispose(); $bmp.Dispose()

# Social preview 1280 x 640 (og:image)
$bmp, $g = New-Canvas 1280 640
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0, 0), (New-Object System.Drawing.Point 1280, 640), ([System.Drawing.Color]::FromArgb(255, 28, 27, 33)), ([System.Drawing.Color]::FromArgb(255, 20, 20, 22))
$g.FillRectangle($bg, 0, 0, 1280, 640)
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse(700, 40, 560, 560)
$pg = New-Object System.Drawing.Drawing2D.PathGradientBrush $glow
$pg.CenterColor = [System.Drawing.Color]::FromArgb(60, 182, 166, 240)
$pg.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 182, 166, 240))
$g.FillPath($pg, $glow)
Draw-Logo $g 820 160 5 $true
$f1 = New-Object System.Drawing.Font "Segoe UI Semibold", 96, ([System.Drawing.GraphicsUnit]::Pixel)
$f2 = New-Object System.Drawing.Font "Segoe UI", 34, ([System.Drawing.GraphicsUnit]::Pixel)
$f3 = New-Object System.Drawing.Font "Segoe UI", 24, ([System.Drawing.GraphicsUnit]::Pixel)
$x = 96
foreach ($ch in "Antikit".ToCharArray()) {
  $g.DrawString([string]$ch, $f1, (New-Object System.Drawing.SolidBrush $lav), $x, 200)
  $x += $g.MeasureString([string]$ch, $f1, 1000, [System.Drawing.StringFormat]::GenericTypographic).Width + 8
}
$g.DrawString("The free project toolkit for After Effects.", $f2, (New-Object System.Drawing.SolidBrush $text), 100, 330)
$g.DrawString("Folders, clean up, create, align, labels, split text.", $f3, (New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 142, 138, 131))), 102, 384)
Save-Png $bmp "docs\og.png"; $g.Dispose(); $bmp.Dispose()
