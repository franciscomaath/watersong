# Gera scripts\installer\watersong.ico a partir do ícone do PWA (apps\web\public\icons\icon-512.png).
# O build-installer.ps1 usa esse .ico no menu Iniciar, no atalho e em Aplicativos.
# Rode de novo só se o ícone do app mudar. Não instala nada.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Src = Join-Path $Root 'apps\web\public\icons\icon-512.png'
$Dst = Join-Path $PSScriptRoot 'watersong.ico'
$Sizes = 16, 20, 24, 32, 40, 48, 64, 128, 256

$source = [System.Drawing.Image]::FromFile($Src)
$pngs = @()
try {
    foreach ($s in $Sizes) {
        $bmp = New-Object System.Drawing.Bitmap $s, $s
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.DrawImage($source, 0, 0, $s, $s)
        $g.Dispose()
        if ($s -ge 256) {
            # 256: PNG dentro do ICO (padrão do Windows para o tamanho grande)
            $ms = New-Object System.IO.MemoryStream
            $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
            $data = $ms.ToArray()
        } else {
            # demais: bitmap 32 bits (BGRA, de baixo para cima) + máscara AND vazia
            $rect = New-Object System.Drawing.Rectangle 0, 0, $s, $s
            $bd = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
            $px = New-Object byte[] ($bd.Stride * $s)
            [System.Runtime.InteropServices.Marshal]::Copy($bd.Scan0, $px, 0, $px.Length)
            $bmp.UnlockBits($bd)
            $maskRow = [int]([math]::Ceiling($s / 32.0) * 4)
            $ms = New-Object System.IO.MemoryStream
            $bw = New-Object System.IO.BinaryWriter $ms
            $bw.Write([uint32]40); $bw.Write([int32]$s); $bw.Write([int32]($s * 2))
            $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]0)
            $bw.Write([uint32]($s * $s * 4 + $maskRow * $s))
            $bw.Write([int32]0); $bw.Write([int32]0); $bw.Write([uint32]0); $bw.Write([uint32]0)
            for ($y = $s - 1; $y -ge 0; $y--) { $bw.Write($px, $y * $bd.Stride, $s * 4) }
            $bw.Write((New-Object byte[] ($maskRow * $s)))
            $bw.Flush()
            $data = $ms.ToArray()
        }
        $bmp.Dispose()
        $pngs += , @($s, $data)
    }
} finally { $source.Dispose() }

# ICO com imagens PNG dentro (aceito pelo Windows Vista em diante).
$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $out
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pngs.Count)
$offset = 6 + 16 * $pngs.Count
foreach ($p in $pngs) {
    $dim = if ($p[0] -ge 256) { 0 } else { $p[0] }
    $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32)
    $w.Write([uint32]$p[1].Length); $w.Write([uint32]$offset)
    $offset += $p[1].Length
}
foreach ($p in $pngs) { $w.Write([byte[]]$p[1]) }
$w.Flush()
[System.IO.File]::WriteAllBytes($Dst, $out.ToArray())
Write-Host "Gerado: $Dst ($($out.Length) bytes, $($Sizes.Count) tamanhos)"
