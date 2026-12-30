$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$path = Join-Path $PSScriptRoot '../src/FanSpeed.ico'
$file = [IO.BinaryWriter]::new([IO.File]::Create($path))
$sizes = @(16,24,32,48,64,128,256)
$file.Write([uint16]0)
$file.Write([uint16]1)
$file.Write([uint16]$sizes.Length)
$offset = 6 + 16 * $sizes.Length
$buffers = [Collections.Generic.List[byte[]]]::new()
foreach ($size in $sizes) {
    $bmp = [Drawing.Bitmap]::new($size,$size)
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $g.ScaleTransform($size/100,$size/100)
    $back = [Drawing.Drawing2D.GraphicsPath]::new()
    foreach ($corner in @(@(2,2,180),@(54,2,270),@(54,54,0),@(2,54,90))) {
        $back.AddArc($corner[0],$corner[1],44,44,$corner[2],90)
    }
    $back.CloseFigure()
    $brush = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(0,0),[Drawing.Point]::new(80,100),
        [Drawing.Color]::FromArgb(75,158,255), [Drawing.Color]::FromArgb(34,79,225))
    $g.FillPath($brush,$back)
    $g.TranslateTransform(50,50)
    $blade = [Drawing.Drawing2D.GraphicsPath]::new()
    $blade.AddBezier(0,-10,-24,-12,-22,-33,-12,-36)
    $blade.AddBezier(-12,-36,2,-40,10,-33,6,-26)
    $blade.AddBezier(6,-26,2,-19,2,-17,5,-9)
    $blade.CloseFigure()
    for ($n=0;$n -lt 6;$n++) {
        $g.FillPath([Drawing.Brushes]::White,$blade)
        $g.RotateTransform(60)
    }
    $g.FillEllipse([Drawing.Brushes]::White,-7,-7,14,14)
    $stream = [IO.MemoryStream]::new()
    $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    $buffers.Add($stream.ToArray())
    $file.Write([byte]($size%256))
    $file.Write([byte]($size%256))
    $file.Write([uint16]0)
    $file.Write([uint16]1)
    $file.Write([uint16]32)
    $file.Write([uint32]$stream.Length)
    $file.Write([uint32]$offset)
    $offset += $stream.Length
    foreach ($obj in $stream,$blade,$back,$brush,$g,$bmp) { $obj.Dispose() }
}
foreach ($buf in $buffers) { $file.Write($buf) }
$file.Dispose()
