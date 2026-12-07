param(
    [Parameter(Mandatory)] [string] $Source,
    [Parameter(Mandatory)] [ValidateSet('strawberry', 'kiwi', 'yuzu')] [string] $Fruit,
    [string] $Destination = (Join-Path $PSScriptRoot '../public/assets')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing.Common
$drawingReferences = @([System.Drawing.Bitmap].Assembly.Location,
    [System.Drawing.Rectangle].Assembly.Location, [System.Runtime.InteropServices.Marshal].Assembly.Location)
$drawingReferences += @(Get-ChildItem -LiteralPath $PSHOME -Filter 'System.Private.Windows*.dll' | ForEach-Object FullName)

if (-not ('WorkerMotionPacker' -as [type])) {
    Add-Type -ReferencedAssemblies $drawingReferences -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class WorkerMotionPacker
{
    const int Cell = 96;
    const int Columns = 8;
    const int Rows = 6;

    readonly struct Pose
    {
        public readonly Rectangle Bounds;
        public readonly float FootX;

        public Pose(Rectangle bounds, float footX)
        {
            Bounds = bounds;
            FootX = footX;
        }
    }

    public static void Pack(string sourcePath, string basePath, string outputPath)
    {
        using var original = new Bitmap(sourcePath);
        using var source = original.Clone(new Rectangle(0, 0, original.Width, original.Height),
            PixelFormat.Format32bppArgb);
        using var baseline = new Bitmap(basePath);
        if (baseline.Width != Columns * Cell || baseline.Height != Rows * Cell)
            throw new ArgumentException("The base atlas must be 768 by 576 pixels.");

        CleanSourceGutters(source);
        var sourcePoses = FindPoses(source, 4, 3, 0, 0, source.Width, source.Height);
        var planterIdle = FindPoses(baseline, 1, 1, 0, 0, Cell, Cell)[0];
        var pickerIdle = FindPoses(baseline, 1, 1, 0, 3 * Cell, Cell, Cell)[0];
        using var output = baseline.Clone(new Rectangle(0, 0, baseline.Width, baseline.Height),
            PixelFormat.Format32bppArgb);

        using (var graphics = Graphics.FromImage(output))
        {
            graphics.CompositingMode = CompositingMode.SourceCopy;
            graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
            graphics.PixelOffsetMode = PixelOffsetMode.Half;
            graphics.FillRectangle(Brushes.Transparent, 0, 0, Columns * Cell, 5 * Cell);

            PackBreathing(graphics, baseline, planterIdle, 0);
            PackWalk(graphics, source, planterIdle, sourcePoses, 0, 1);
            PackPlanting(graphics, source, baseline, planterIdle, sourcePoses);
            PackBreathing(graphics, baseline, pickerIdle, 3);
            PackWalk(graphics, source, pickerIdle, sourcePoses, 4, 4);
        }

        // Preserve exact transitions and leave the validated harvest row untouched.
        CopyFrame(baseline, output, 0, 0, 0, 0);
        CopyFrame(baseline, output, 0, 3, 0, 3);
        CopyFrame(baseline, output, 0, 0, 0, 2);
        CopyFrame(baseline, output, 0, 0, 7, 2);
        output.Save(outputPath, ImageFormat.Png);
    }

    static void PackBreathing(Graphics graphics, Bitmap source, Pose idle, int row)
    {
        float[] breath = { 0, .35f, 1.35f, 2.35f, 2.8f, 2.35f, 1.35f, .35f };
        float[] sway = { 0, .18f, .38f, .51f, .61f, .47f, .23f, .04f };
        for (int frame = 0; frame < Columns; frame++)
            Draw(graphics, source, idle, frame, row, idle.Bounds.Height + breath[frame],
                idle.FootX, idle.Bounds.Bottom - row * Cell, sway[frame]);
    }

    static void PackWalk(Graphics graphics, Bitmap source, Pose idle, Pose[] poses, int start, int row)
    {
        // Contacts and opposing passing poses form the gait. Intermediate keyframes keep
        // the grounded sole fixed while the body and brim or basket follow through.
        int[] sequence = { 0, 0, 1, 1, 2, 2, 3, 3 };
        float[] height = { -1f, -.5f, .5f, 1f, -1f, -.5f, .5f, 1f };
        float[] lean = { .3f, 1.35f, .85f, -.35f, -.45f, -1.2f, -.6f, .4f };
        float[] weight = { 0, .5f, .55f, .3f, 0, -.5f, -.55f, -.3f };
        float floor = idle.Bounds.Bottom - (row - 1) * Cell;
        for (int frame = 0; frame < Columns; frame++)
            Draw(graphics, source, poses[start + sequence[frame]], frame, row,
                idle.Bounds.Height + height[frame], idle.FootX + weight[frame], floor, lean[frame]);
    }

    static void PackPlanting(Graphics graphics, Bitmap source, Bitmap baseline, Pose idle, Pose[] poses)
    {
        const int row = 2;
        float floor = idle.Bounds.Bottom;
        Draw(graphics, baseline, idle, 1, row, idle.Bounds.Height - 4f, idle.FootX, floor, 2f);

        float[] kneelHeight = { .86f, .8f, .79f, .87f };
        for (int frame = 0; frame < 4; frame++)
            Draw(graphics, source, poses[8 + frame], frame + 2, row,
                idle.Bounds.Height * kneelHeight[frame], idle.FootX, floor, .6f);

        Draw(graphics, baseline, idle, 6, row, idle.Bounds.Height - 2f, idle.FootX, floor, .7f);
    }

    static void Draw(Graphics graphics, Bitmap source, Pose pose, int column, int row, float height,
        float footX, float floor, float lean)
    {
        const float MaxWidth = 80f;
        float scale = Math.Min(height / pose.Bounds.Height, MaxWidth / pose.Bounds.Width);
        float width = pose.Bounds.Width * scale;
        height = pose.Bounds.Height * scale;
        float left = column * Cell + footX - (pose.FootX - pose.Bounds.Left) * scale;
        float top = row * Cell + floor - height;
        var points = new PointF[] {
            new PointF(left + lean, top), new PointF(left + lean + width, top),
            new PointF(left, top + height)
        };
        graphics.SetClip(new Rectangle(column * Cell, row * Cell, Cell, Cell));
        graphics.DrawImage(source, points, pose.Bounds, GraphicsUnit.Pixel);
        graphics.ResetClip();
    }

    static void CopyFrame(Bitmap source, Bitmap destination, int fromColumn, int fromRow, int toColumn, int toRow)
    {
        var sourceData = source.LockBits(new Rectangle(fromColumn * Cell, fromRow * Cell, Cell, Cell),
            ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        try
        {
            var destData = destination.LockBits(new Rectangle(toColumn * Cell, toRow * Cell, Cell, Cell),
                ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
            try
            {
                var bytes = new byte[Cell * 4];
                for (int row = 0; row < Cell; row++)
                {
                    Marshal.Copy(IntPtr.Add(sourceData.Scan0, row * sourceData.Stride), bytes, 0, bytes.Length);
                    Marshal.Copy(bytes, 0, IntPtr.Add(destData.Scan0, row * destData.Stride), bytes.Length);
                }
            }
            finally { destination.UnlockBits(destData); }
        }
        finally { source.UnlockBits(sourceData); }
    }

    static Pose[] FindPoses(Bitmap bitmap, int columns, int rows, int x, int y, int width, int height)
    {
        var bitmapData = bitmap.LockBits(new Rectangle(0, 0, bitmap.Width, bitmap.Height),
            ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        try
        {
            var bytes = new byte[bitmapData.Stride * bitmap.Height];
            Marshal.Copy(bitmapData.Scan0, bytes, 0, bytes.Length);
            var poses = new Pose[columns * rows];
            for (int row = 0; row < rows; row++)
            for (int col = 0; col < columns; col++)
            {
                try
                {
                    poses[row * columns + col] = FindPose(bytes, bitmapData.Stride,
                        x + width * col / columns, y + height * row / rows,
                        x + width * (col + 1) / columns, y + height * (row + 1) / rows);
                }
                catch (ArgumentException error)
                {
                    throw new ArgumentException($"Pose row {row + 1}, column {col + 1}: {error.Message}");
                }
            }
            return poses;
        }
        finally { bitmap.UnlockBits(bitmapData); }
    }

    static void CleanSourceGutters(Bitmap source)
    {
        var data = source.LockBits(new Rectangle(0, 0, source.Width, source.Height),
            ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        try
        {
            var bytes = new byte[data.Stride * data.Height];
            Marshal.Copy(data.Scan0, bytes, 0, bytes.Length);
            for (int row = 0; row < 3; row++)
            for (int col = 0; col < 4; col++)
                ClearDetachedFringe(bytes, data.Stride, source.Width * col / 4, source.Height * row / 3,
                    source.Width * (col + 1) / 4, source.Height * (row + 1) / 3);
            Marshal.Copy(bytes, 0, data.Scan0, bytes.Length);
        }
        finally { source.UnlockBits(data); }
    }

    static void ClearDetachedFringe(byte[] bytes, int stride, int left, int top, int right, int bottom)
    {
        // Generated RGB can remain behind an alpha matte. Keep the painted figure,
        // sufficiently large props and the original two-pixel antialiased fringe.
        int width = right - left, height = bottom - top;
        var labels = new int[width * height];
        var queue = new int[labels.Length];
        var sizes = new int[labels.Length + 1];
        int label = 0, largest = 0;

        int AlphaOffset(int index) => (top + index / width) * stride + (left + index % width) * 4 + 3;

        for (int index = 0; index < labels.Length; index++)
        {
            if (labels[index] != 0 || bytes[AlphaOffset(index)] < 152) continue;
            labels[index] = ++label;
            int count = 1;
            queue[0] = index;
            for (int cursor = 0; cursor < count; cursor++)
            {
                int point = queue[cursor], x = point % width, y = point / width;
                for (int nextY = Math.Max(0, y - 1); nextY <= Math.Min(height - 1, y + 1); nextY++)
                for (int nextX = Math.Max(0, x - 1); nextX <= Math.Min(width - 1, x + 1); nextX++)
                {
                    int next = nextY * width + nextX;
                    if (labels[next] != 0 || bytes[AlphaOffset(next)] < 152) continue;
                    labels[next] = label;
                    queue[count++] = next;
                }
            }
            sizes[label] = count;
            largest = Math.Max(largest, count);
        }

        // These secondary components can be soil or a seedling beside the main body.
        int minimum = Math.Max(24, largest / 120);
        var keep = new bool[labels.Length];
        for (int index = 0; index < labels.Length; index++)
        {
            if (sizes[labels[index]] < minimum) continue;
            int x = index % width, y = index / width;
            for (int nextY = Math.Max(0, y - 2); nextY <= Math.Min(height - 1, y + 2); nextY++)
            for (int nextX = Math.Max(0, x - 2); nextX <= Math.Min(width - 1, x + 2); nextX++)
                keep[nextY * width + nextX] = true;
        }

        for (int index = 0; index < labels.Length; index++)
            if (!keep[index]) bytes[AlphaOffset(index)] = 0;
    }

    static Pose FindPose(byte[] bytes, int stride, int left, int top, int right, int bottom)
    {
        const int Transparent = 64;
        int minX = right, minY = bottom, maxX = left - 1, maxY = top - 1;
        for (int y = top; y < bottom; y++)
        for (int x = left; x < right; x++)
        {
            if (bytes[y * stride + x * 4 + 3] < Transparent) continue;
            minX = Math.Min(minX, x);
            minY = Math.Min(minY, y);
            maxX = Math.Max(maxX, x);
            maxY = Math.Max(maxY, y);
        }
        if (maxX < minX || maxY < minY || (maxX - minX + 1 == right - left && maxY - minY + 1 == bottom - top))
            throw new ArgumentException("Fit an isolated pose inside each transparent cell.");

        // The median of substantial low pixels follows the boots even when a nearby
        // seedling or basket changes the overall width of the drawing.
        int band = Math.Max(5, (maxY - minY + 1) / 10);
        var weights = new int[maxX - minX + 1];
        int count = 0;
        for (int x = minX; x <= maxX; x++)
        for (int y = Math.Max(minY, maxY - band + 1); y <= maxY; y++)
        {
            if (bytes[y * stride + x * 4 + 3] < Transparent) continue;
            weights[x - minX]++;
            count++;
        }
        int middle = count / 2;
        int leftWeight = 0;
        int footX = minX;
        while (footX < maxX && (leftWeight += weights[footX - minX]) <= middle) footX++;
        return new Pose(Rectangle.FromLTRB(Math.Max(left, minX - 1), Math.Max(top, minY - 1),
            Math.Min(right, maxX + 2), Math.Min(bottom, maxY + 2)), footX);
    }
}
'@
}

$sourcePath = (Resolve-Path -LiteralPath $Source).Path
$destinationPath = (Resolve-Path -LiteralPath $Destination).Path
$basePath = Join-Path $PSScriptRoot "../public/assets/mascot-$Fruit-motion.png"
$outputPath = Join-Path $destinationPath "mascot-$Fruit-full.png"
[WorkerMotionPacker]::Pack($sourcePath, $basePath, $outputPath)
Write-Output $outputPath
