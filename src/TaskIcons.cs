using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

namespace FanSpeed;

// Shell links need a persistent path. Use the same glyphs as the tray and
// include native-sized images for the common Windows display scale factors.
static class TaskIcons
{
    static readonly int[] Sizes = [16, 20, 24, 32, 40, 48, 64];

    public static string Location(string command, bool preview)
    {
        string folder = preview ? Path.GetFullPath("task-icons")
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FanSpeed", "Taskbar");
        string path = Path.Combine(folder, $"v1-{command}.ico");
        try
        {
            if (!preview && File.Exists(path)) return path;
            Directory.CreateDirectory(folder);
            var data = Encode(command);
            string temp = Path.Combine(folder, Path.GetRandomFileName());
            try
            {
                using (var file = File.Open(temp, FileMode.CreateNew, FileAccess.Write)) file.Write(data);
                File.Move(temp, path, overwrite:true);
            }
            finally { File.Delete(temp); }
            return path;
        }
        catch (Exception ex) when (!preview && ex is IOException or UnauthorizedAccessException)
        {
            return Application.ExecutablePath;
        }
    }

    static byte[] Render(string command, int size)
    {
        int rgb = command switch
        {
            "gpu" => 0x008D78, "boost" => 0xD56B1E, "home" => 0x536C95,
            "curve" => 0x7955CC, "full" => 0x1656D3, "fans" => 0x1179A9, _ => 0x2578F4
        };
        using var bitmap = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bitmap))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.ScaleTransform(size / 28f, size / 28f);
            using var tile = new SolidBrush(Color.FromArgb(255, Color.FromArgb(rgb)));
            using var outline = new GraphicsPath();
            outline.AddRoundedRectangle(new Rectangle(0,0,28,28), new Size(8,8));
            g.FillPath(tile, outline);
            g.TranslateTransform(3.5f, 3.5f);
            TrayMenu.DrawSymbol(g, command, Color.White);
        }
        using var pixels = new MemoryStream();
        bitmap.Save(pixels, ImageFormat.Png);
        return pixels.ToArray();
    }

    // ICONDIR followed by one 16-byte ICONDIRENTRY per PNG.
    static byte[] Encode(string command)
    {
        using var stream = new MemoryStream();
        using var writer = new BinaryWriter(stream);
        var frames = Sizes.Select(n => Render(command, n)).ToArray();
        writer.Write((ushort)0);
        writer.Write((ushort)1);
        writer.Write((ushort)frames.Length);
        int offset = 6 + 16 * frames.Length;
        for (int i = 0; i < frames.Length; i++)
        {
            writer.Write((byte)Sizes[i]);
            writer.Write((byte)Sizes[i]);
            writer.Write((ushort)0);
            writer.Write((ushort)1);
            writer.Write((ushort)32);
            writer.Write(frames[i].Length);
            writer.Write(offset);
            offset += frames[i].Length;
        }
        foreach (var frame in frames) writer.Write(frame);
        return stream.ToArray();
    }
}
