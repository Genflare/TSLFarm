param(
    [Parameter(Mandatory)] [string] $Source,
    [Parameter(Mandatory)] [ValidateSet('strawberry', 'kiwi', 'yuzu')] [string] $Fruit,
    [string] $Destination = (Join-Path $PSScriptRoot '../public/assets')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing.Common
if (-not ('HarvestSpritePacker' -as [type])) {
    $drawingReferences = @([System.Drawing.Bitmap].Assembly.Location,
        [System.Drawing.Rectangle].Assembly.Location, [System.Runtime.InteropServices.Marshal].Assembly.Location)
    $drawingReferences += @(Get-ChildItem -LiteralPath $PSHOME -Filter 'System.Private.Windows*.dll' | ForEach-Object FullName)
    Add-Type -ReferencedAssemblies $drawingReferences -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class HarvestSpritePacker
{
    const int Cell = 96;
    const int Row = 5;
    const int AlphaThreshold = 76;

    sealed class Pose
    {
        public Rectangle Bounds;
        public float FootX;
    }

    public static void Pack(string sourcePath, string idleSheetPath, string outputPath)
    {
        using var source = new Bitmap(sourcePath);
        using var idleSheet = new Bitmap(idleSheetPath);
        if (idleSheet.Width != 8 * Cell || idleSheet.Height != 6 * Cell)
            throw new ArgumentException("The original mascot sheet must be 768 by 576 pixels.");

        var poses = Grid(source, 4, 2, 0, 0, source.Width, source.Height);
        var idle = Grid(idleSheet, 1, 1, 0, 3 * Cell, Cell, Cell)[0];
        float scale = ((float)idle.Bounds.Height) / poses[7].Bounds.Height;
        float targetFootX = idle.FootX;
        int targetFootY = idle.Bounds.Bottom - 3 * Cell - 1;

        using var output = idleSheet.Clone(new Rectangle(0, 0, idleSheet.Width, idleSheet.Height),
            PixelFormat.Format32bppArgb);
        using (var graphics = Graphics.FromImage(output))
        {
            graphics.CompositingMode = CompositingMode.SourceCopy;
            graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
            graphics.PixelOffsetMode = PixelOffsetMode.Half;
            graphics.FillRectangle(Brushes.Transparent, 0, Row * Cell, 8 * Cell, Cell);

            for (int frame = 0; frame < 7; frame++)
            {
                var pose = poses[frame];
                var bounds = pose.Bounds;
                float left = frame * Cell + targetFootX - (pose.FootX - bounds.Left) * scale;
                float top = Row * Cell + targetFootY - (bounds.Height - 1) * scale;
                var size = new RectangleF(left, top, bounds.Width * scale, bounds.Height * scale);
                graphics.SetClip(new Rectangle(frame * Cell, Row * Cell, Cell, Cell));
                graphics.DrawImage(source, size, bounds, GraphicsUnit.Pixel);
                graphics.ResetClip();
            }
        }

        // End with the actual idle frame so the transition back to the loop is seamless.
        CopyIdleFrame(idleSheet, output);
        output.Save(outputPath, ImageFormat.Png);
    }

    static void CopyIdleFrame(Bitmap source, Bitmap output)
    {
        var original = source.LockBits(new Rectangle(0, 3 * Cell, Cell, Cell),
            ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        try
        {
            var destination = output.LockBits(new Rectangle(7 * Cell, Row * Cell, Cell, Cell),
                ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
            try
            {
                var row = new byte[4 * Cell];
                for (int y = 0; y < Cell; y++)
                {
                    Marshal.Copy(IntPtr.Add(original.Scan0, y * original.Stride), row, 0, row.Length);
                    Marshal.Copy(row, 0, IntPtr.Add(destination.Scan0, y * destination.Stride), row.Length);
                }
            }
            finally { output.UnlockBits(destination); }
        }
        finally { source.UnlockBits(original); }
    }

    static Pose[] Grid(Bitmap image, int columns, int rows, int x, int y, int width, int height)
    {
        var data = image.LockBits(new Rectangle(0, 0, image.Width, image.Height),
            ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        try
        {
            var bytes = new byte[data.Stride * data.Height];
            Marshal.Copy(data.Scan0, bytes, 0, bytes.Length);
            var poses = new Pose[columns * rows];
            for (int row = 0; row < rows; row++)
            for (int col = 0; col < columns; col++)
            {
                int left = x + width * col / columns;
                int right = x + width * (col + 1) / columns;
                int top = y + height * row / rows;
                int bottom = y + height * (row + 1) / rows;
                poses[row * columns + col] = ReadPose(bytes, data.Stride, left, right, top, bottom);
            }
            return poses;
        }
        finally { image.UnlockBits(data); }
    }

    static Pose ReadPose(byte[] bytes, int stride, int left, int right, int top, int bottom)
    {
        int minX = right, minY = bottom, maxX = left - 1, maxY = top - 1;
        for (int y = top; y < bottom; y++)
        for (int x = left; x < right; x++)
        {
            if (bytes[y * stride + x * 4 + 3] < AlphaThreshold) continue;
            minX = Math.Min(minX, x);
            minY = Math.Min(minY, y);
            maxX = Math.Max(maxX, x);
            maxY = Math.Max(maxY, y);
        }
        if (maxX < minX || maxY < minY || (maxX - minX + 1 >= right - left && maxY - minY + 1 >= bottom - top))
            throw new ArgumentException("Each cell needs an isolated pose and transparent gutters.");

        // Find the stance from the lowest boot pixels. The reaching hand may touch the ground
        // farther right, so prefer the substantial foot region rather than the total width.
        int band = Math.Max(4, (maxY - minY + 1) / 15);
        var columns = new int[maxX - minX + 1];
        int total = 0;
        for (int x = minX; x <= maxX; x++)
        for (int y = Math.Max(minY, maxY - band + 1); y <= maxY; y++)
        {
            if (bytes[y * stride + x * 4 + 3] < AlphaThreshold) continue;
            columns[x - minX]++;
            total++;
        }
        int start = Quantile(columns, total * 12 / 100);
        int end = Quantile(columns, total * 71 / 100);
        return new Pose {
            Bounds = Rectangle.FromLTRB(minX, minY, maxX + 1, maxY + 1),
            FootX = minX + (start + end) / 2f,
        };
    }

    static int Quantile(int[] weights, int target)
    {
        int sum = 0;
        for (int x = 0; x < weights.Length; x++)
        {
            sum += weights[x];
            if (sum > target) return x;
        }
        return weights.Length - 1;
    }
}
'@
}

$sourcePath = (Resolve-Path -LiteralPath $Source).Path
$destinationPath = (Resolve-Path -LiteralPath $Destination).Path
$idleSheet = Join-Path $PSScriptRoot "../public/assets/mascot-$Fruit.png"
$outputPath = Join-Path $destinationPath "mascot-$Fruit-motion.png"
[HarvestSpritePacker]::Pack($sourcePath, $idleSheet, $outputPath)
Write-Output $outputPath
