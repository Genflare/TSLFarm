param(
    [Parameter(Mandatory)] [string] $Source,
    [Parameter(Mandatory)] [ValidateSet('strawberry', 'kiwi', 'yuzu')] [string] $Fruit,
    [ValidateSet('mascot', 'crop')] [string] $Kind = 'mascot',
    [string] $Destination = (Join-Path $PSScriptRoot '../public/assets')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing.Common

function Find-Gutter($Bytes, [int] $Length, [int] $Across,
    [int] $Index, [int] $Count, [int] $AlongStep, [int] $AcrossStep) {
    $nominal = [int][Math]::Floor($Length * $Index / $Count)
    $radius = [int][Math]::Ceiling(0.16 * $Length / $Count)
    $best = $nominal
    $lowest = [int]::MaxValue
    for ($position = $nominal - $radius; $position -le $nominal + $radius; $position++) {
        $total = 0
        $offset = $position * $AlongStep + 3
        for ($line = 0; $line -lt $Across; $line++) {
            if ($Bytes[$offset] -ge 24) { $total++ }
            $offset += $AcrossStep
        }
        if ($total -lt $lowest -or ($total -eq $lowest -and
            [Math]::Abs($position - $nominal) -lt [Math]::Abs($best - $nominal))) {
            $best = $position
            $lowest = $total
        }
    }
    return $best
}

function Find-PoseBounds($Image, [int] $Columns, [int] $Rows) {
    $rectangle = [System.Drawing.Rectangle]::new(0, 0, $Image.Width, $Image.Height)
    $pixels = $Image.LockBits(
        $rectangle,
        [System.Drawing.Imaging.ImageLockMode]::ReadOnly,
        [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
    )
    try {
        if ($pixels.Stride -lt 0) { throw 'The source must use a top-down pixel buffer.' }
        $bytes = [byte[]]::new($pixels.Stride * $Image.Height)
        [Runtime.InteropServices.Marshal]::Copy($pixels.Scan0, $bytes, 0, $bytes.Length)
        $columnEdges = @(0) + @(for ($column = 1; $column -lt $Columns; $column++) {
            Find-Gutter $bytes $Image.Width $Image.Height $column $Columns 4 $pixels.Stride
        }) + @($Image.Width)
        $rowEdges = @(0) + @(for ($row = 1; $row -lt $Rows; $row++) {
            Find-Gutter $bytes $Image.Height $Image.Width $row $Rows $pixels.Stride 4
        }) + @($Image.Height)
        for ($row = 0; $row -lt $Rows; $row++) {
            $top = $rowEdges[$row]
            $bottom = $rowEdges[$row + 1]
            for ($column = 0; $column -lt $Columns; $column++) {
                $left = $columnEdges[$column]
                $right = $columnEdges[$column + 1]
                $minX = $right
                $minY = $bottom
                $maxX = $left - 1
                $maxY = $top - 1
                for ($y = $top; $y -lt $bottom; $y++) {
                    $offset = $y * $pixels.Stride + $left * 4 + 3
                    for ($x = $left; $x -lt $right; $x++) {
                        if ($bytes[$offset] -ge 24) {
                            if ($x -lt $minX) { $minX = $x }
                            if ($x -gt $maxX) { $maxX = $x }
                            if ($y -lt $minY) { $minY = $y }
                            $maxY = $y
                        }
                        $offset += 4
                    }
                }
                if ($maxX -lt $minX -or $maxY -lt $minY) {
                    throw "No visible sprite in source cell $row,$column."
                }
                $width = $maxX - $minX + 1
                $height = $maxY - $minY + 1
                if ($width -eq ($right - $left) -and $height -eq ($bottom - $top)) {
                    throw "Source cell $row,$column fills its entire rectangle. Check transparency and padding."
                }
                [System.Drawing.Rectangle]::new($minX, $minY, $width, $height)
            }
        }
    } finally {
        $Image.UnlockBits($pixels)
    }
}

function Draw-SpriteFrame($Graphics, $Image, $Bounds, [int] $Column, [int] $Row,
    [double] $Height, [double] $WidthLimit, [double] $AnchorX, [double] $AnchorY,
    [double] $GroundY, [double] $Lean = 0, [double] $Lift = 0) {
    $scale = [Math]::Min($Height / $Bounds.Height, $WidthLimit / $Bounds.Width)
    $width = $Bounds.Width * $scale
    $height = $Bounds.Height * $scale
    $left = 96 * $Column + 48 - $width * $AnchorX
    $top = 96 * $Row + $GroundY - $height * $AnchorY - $Lift
    $points = [System.Drawing.PointF[]] @(
        [System.Drawing.PointF]::new($left + $Lean, $top),
        [System.Drawing.PointF]::new($left + $Lean + $width, $top),
        [System.Drawing.PointF]::new($left, $top + $height)
    )
    $Graphics.SetClip([System.Drawing.Rectangle]::new(96 * $Column, 96 * $Row, 96, 96))
    $Graphics.DrawImage($Image, $points, $Bounds, [System.Drawing.GraphicsUnit]::Pixel)
    $Graphics.ResetClip()
}

$fullSource = (Resolve-Path -LiteralPath $Source).Path
$outputDirectory = (Resolve-Path -LiteralPath $Destination).Path
$bitmap = [System.Drawing.Bitmap]::new($fullSource)
$output = $null
$graphics = $null
try {
    $isMascot = $Kind -eq 'mascot'
    $bounds = @(Find-PoseBounds $bitmap ($isMascot ? 3 : 2) 2)
    $output = [System.Drawing.Bitmap]::new(
        ($isMascot ? 768 : 384), ($isMascot ? 576 : 96),
        [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
    )
    $graphics = [System.Drawing.Graphics]::FromImage($output)
    $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    if ($isMascot) {
        # Each row uses pose master, height adjustment, lean and lift keyframes.
        $idle = @(@(0, 0, 0, 0), @(0, 1, 0, 0), @(0, 2, 0, 0), @(0, 1, 0, 0))
        $walk = @(
            @(1, 0, 1, 0), @(1, 0, 2, 2), @(0, -2, 2, 1), @(0, 0, 1, 1),
            @(1, 1, 0, 0), @(1, 0, -2, 2), @(0, -2, -1, 1), @(0, 0, 0, 1)
        )
        $action = @(
            @(0, -2, 2, 0), @(2, 2, 1, 0), @(2, 0, 0, 0),
            @(2, -1, 1, 0), @(2, 1, 0, 0), @(0, -1, 0, 0)
        )
        $clips = @($idle, $walk, $action)
        $poseHeight = @(65, 65, 59, 61, 61, 56)
        $anchorX = @(0.58, 0.54, 0.34, 0.62, 0.57, 0.31)
        $anchorY = @(1, 1, 1, 1, 1, 0.92)
        for ($role = 0; $role -lt 2; $role++) {
            for ($clip = 0; $clip -lt $clips.Length; $clip++) {
                $frames = $clips[$clip]
                for ($column = 0; $column -lt $frames.Length; $column++) {
                    $pose, $heightChange, $lean, $lift = $frames[$column]
                    $index = 3 * $role + $pose
                    $height = $poseHeight[$index] + $heightChange
                    Draw-SpriteFrame $graphics $bitmap $bounds[$index] $column (3 * $role + $clip) `
                        $height 76 $anchorX[$index] $anchorY[$index] 82 $lean $lift
                }
            }
        }
    } else {
        $stageHeights = @(17, 29, 40, 50)
        $stageWidths = @(27, 48, 64, 74)
        for ($column = 0; $column -lt $stageHeights.Length; $column++) {
            Draw-SpriteFrame $graphics $bitmap $bounds[$column] $column 0 `
                $stageHeights[$column] $stageWidths[$column] 0.5 1 72
        }
    }

    $outputPath = Join-Path $outputDirectory "$Kind-$Fruit.png"
    $output.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    Write-Output $outputPath
} finally {
    if ($graphics) { $graphics.Dispose() }
    if ($output) { $output.Dispose() }
    $bitmap.Dispose()
}
