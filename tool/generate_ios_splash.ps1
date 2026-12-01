<#
.SYNOPSIS
  Regenera las imágenes apple-touch-startup-image de web/splash/.

.DESCRIPTION
  iOS muestra estas imágenes (estáticas) al abrir la PWA desde la pantalla
  de inicio, ANTES de que se cargue index.html. Si no se regeneran al cambiar
  el logo, aparece un instante el logo antiguo antes del splash HTML.

  El layout replica exactamente el splash HTML de web/index.html
  (#corpus-splash): fondo negro, logo de min(35vw, 180px) y debajo, a 24px,
  la pista de la barra de carga (2px, rgba(255,255,255,0.08) => #141414),
  todo el bloque centrado verticalmente. Así la transición PNG -> HTML es
  imperceptible (solo aparece la animación de la barra).

  Las resoluciones y el devicePixelRatio se leen de las etiquetas
  <link rel="apple-touch-startup-image"> de web/index.html.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tool/generate_ios_splash.ps1
#>
param(
  [string]$Source = "assets/images/logo/logo_bg_black.png"
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$indexPath = Join-Path $root 'web/index.html'
$srcPath = Join-Path $root $Source
$outDir = Join-Path $root 'web/splash'

$html = Get-Content -Raw -Encoding UTF8 $indexPath
$pattern = '<link rel="apple-touch-startup-image" href="splash/(?<file>apple-splash-(?<w>\d+)-(?<h>\d+)\.png)(\?[^"]*)?" media="[^"]*-webkit-device-pixel-ratio:\s*(?<dpr>\d+)'
$links = [regex]::Matches($html, $pattern)
if ($links.Count -eq 0) { throw "No se encontraron apple-touch-startup-image en $indexPath" }

$logo = [System.Drawing.Image]::FromFile($srcPath)
$barColor = [System.Drawing.Color]::FromArgb(255, 0x14, 0x14, 0x14)

try {
  foreach ($m in $links) {
    $file = $m.Groups['file'].Value
    $w = [int]$m.Groups['w'].Value
    $h = [int]$m.Groups['h'].Value
    $dpr = [double]$m.Groups['dpr'].Value

    # Medidas en px CSS, igual que en el CSS de #corpus-splash.
    $cssW = $w / $dpr
    $cssH = $h / $dpr
    $logoCss = [Math]::Min(0.35 * $cssW, 180.0)
    $wrapCss = $logoCss + 24 + 2
    $topCss = ($cssH - $wrapCss) / 2

    $logoPx = [int][Math]::Round($logoCss * $dpr)
    $logoX = [int][Math]::Round(($w - $logoPx) / 2)
    $logoY = [int][Math]::Round($topCss * $dpr)
    $barY = [int][Math]::Round(($topCss + $logoCss + 24) * $dpr)
    $barH = [int][Math]::Max(1, [Math]::Round(2 * $dpr))

    $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $g.Clear([System.Drawing.Color]::Black)
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
      $g.DrawImage($logo, $logoX, $logoY, $logoPx, $logoPx)

      $brush = New-Object System.Drawing.SolidBrush $barColor
      $g.FillRectangle($brush, $logoX, $barY, $logoPx, $barH)
      $brush.Dispose()

      $bmp.Save((Join-Path $outDir $file), [System.Drawing.Imaging.ImageFormat]::Png)
      Write-Host ("{0,-28} dpr={1} logo={2}px" -f $file, $dpr, $logoPx)
    }
    finally {
      $g.Dispose()
      $bmp.Dispose()
    }
  }
}
finally {
  $logo.Dispose()
}

# splash_logo.png (logo del splash HTML): 180px CSS x 3 (dpr máx.) = 540px,
# misma fuente que los PNG de iOS para que la transición sea idéntica.
$logo = [System.Drawing.Image]::FromFile($srcPath)
try {
  $size = 540
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.Clear([System.Drawing.Color]::Black)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.DrawImage($logo, 0, 0, $size, $size)
    $bmp.Save((Join-Path $root 'web/splash_logo.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    Write-Host "splash_logo.png              ${size}px"
  }
  finally {
    $g.Dispose()
    $bmp.Dispose()
  }
}
finally {
  $logo.Dispose()
}

Write-Host "Generadas $($links.Count) imagenes en $outDir"
