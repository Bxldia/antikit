<#
  Builds the Antikit live demo: docs/demo.html
  = extension/client/index.html with js/bridge.js inlined (one file, no After Effects needed).

    powershell -ExecutionPolicy Bypass -File tools\build-demo.ps1
#>
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$client = Join-Path $root "extension\client"
$out = Join-Path $root "docs\demo.html"
$utf8 = New-Object System.Text.UTF8Encoding($false)

$html = [IO.File]::ReadAllText((Join-Path $client "index.html"), $utf8)
$bridge = [IO.File]::ReadAllText((Join-Path $client "js\bridge.js"), $utf8)
$tag = '<script src="js/bridge.js"></script>'
if (-not $html.Contains($tag)) { throw "bridge.js tag not found in index.html" }
$html = $html.Replace($tag, "<script>`n" + $bridge + "`n</script>")
$html = $html.Replace("<title>Antikit</title>", "<title>Antikit - live demo</title>")

New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
[IO.File]::WriteAllText($out, $html, $utf8)
Write-Host "Built $out ($([math]::Round($html.Length / 1KB)) KB)"
