using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace FanSpeed;

// Keep the native context menu's positioning, keyboard navigation and accessibility.
sealed class TrayMenu : ContextMenuStrip
{
    const int RowWidth = 286;
    readonly Action<string> invoke;
    readonly Icon? logo;
    readonly bool demo;
    bool dark;
    TrayState? info;
    Color Surface => dark ? Hex(0x212733) : Hex(0xFFFFFF);
    Color Ink => dark ? Hex(0xF1F5FF) : Hex(0x182235);
    Color Muted => dark ? Hex(0xA8B6CB) : Hex(0x697991);
    Color Primary => dark ? Hex(0x91BCFF) : Hex(0x2269ED);
    Color Highlight => dark ? Hex(0x314461) : Hex(0xE9F1FF);
    Color Teal => dark ? Hex(0x5EDBC7) : Hex(0x008976);
    Color Line => dark ? Hex(0x394151) : Hex(0xE8EDF5);
    Color Danger => dark ? Hex(0xFFA297) : Hex(0xC5444D);
    static Color Hex(int value) => Color.FromArgb(unchecked((int)0xFF000000) | value);
    int Px(int n) => (int)Math.Round(n * DeviceDpi / 96.0);

    public TrayMenu(Icon? logo, bool demo, Action<string> invoke)
    {
        this.invoke = invoke;
        this.logo = logo;
        this.demo = demo;
        ShowCheckMargin = false;
        ShowImageMargin = false;
        ShowItemToolTips = false;
        AutoSize = false;
        Renderer = new Background(this);
        AddRow("home", "FanSpeed", 86);
        AddRow("fans", "风扇总览");
        AddRow("modes", "快捷模式");
        AddRow("full", "全部风扇全速");
        AddRow("gpu", "显卡风扇");
        AddRow("boost", "全速 5 分钟");
        AddRow("reset", "恢复全部自动控制");
        AddRow("settings", "设置", 48);
        AddRow("quit", "退出 FanSpeed");
        LayoutRows();
        Opening += (_, _) => LayoutRows();
        DpiChangedAfterParent += (_, _) => LayoutRows();
        SetState(null);
    }

    void AddRow(string key, string text, int height = 39)
    {
        var item = new Row(this, key, height) { Text = text, AccessibleName = text, Name = key, AutoSize = false };
        item.Click += (_, _) => invoke(key);
        Items.Add(item);
    }

    void LayoutRows()
    {
        SuspendLayout();
        // DropDownMenu restores its own padding at layout. Give the gutters to
        // the individual items so measured bounds match on every monitor.
        int gutter = Px(6);
        int height = gutter * 2;
        foreach (Row row in Items)
        {
            row.Margin = new Padding(gutter, row.Name == "home" ? Math.Max(0, gutter - Padding.Top) : 0, 0, 0);
            row.Size = new(Px(RowWidth), Px(row.DipHeight));
            height += row.Height;
        }
        Size = new Size(Px(RowWidth) + gutter * 2, height);
        ResumeLayout(true);
    }

    public void SetState(TrayState? value)
    {
        info = value;
        bool ready = value is { Blocked:false, Ports:>0, Pending:0 };
        Items["reset"]!.Enabled = value is { Active:>0 } or { Pending:>0 };
        Items["gpu"]!.Enabled = value?.GpuPorts > 0;
        Items["boost"]!.Enabled = Items["full"]!.Enabled = ready;
        if (Visible) Invalidate(true);
    }

    public void SetDark(bool enabled)
    {
        dark = enabled;
        BackColor = Surface;
        Invalidate(true);
    }

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int preference = 2;
        DwmSetWindowAttribute(Handle, 33, ref preference, sizeof(int));
    }

    sealed class Background(TrayMenu menu) : ToolStripRenderer
    {
        protected override void OnRenderToolStripBackground(ToolStripRenderEventArgs e) => e.Graphics.Clear(menu.Surface);
        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e)
        {
            using var pen = new Pen(menu.Line);
            e.Graphics.DrawRectangle(pen, 0, 0, menu.Width - 1, menu.Height - 1);
        }
    }

    sealed class Row(TrayMenu host, string command, int dipHeight) : ToolStripMenuItem
    {
        public int DipHeight => dipHeight;
        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            var previous = g.Save();
            g.ScaleTransform(Width / (float)RowWidth, Height / (float)dipHeight);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
            host.PaintRow(g,command,Text ?? "",Enabled,Selected && Enabled);
            g.Restore(previous);
        }
    }

    static void Box(Graphics g, Color color, int x, int y, int w, int h, int radius)
    {
        using var brush = new SolidBrush(color);
        using var path = new GraphicsPath();
        path.AddRoundedRectangle(new Rectangle(x, y, w, h), new Size(radius, radius));
        g.FillPath(brush, path);
    }

    static void Label(Graphics g, string text, Color color, int x, int y, int w, int h,
        float size = 13.5f, bool bold = false, bool right = false)
    {
        using var font = new Font("Microsoft YaHei UI", size, bold ? FontStyle.Bold : FontStyle.Regular, GraphicsUnit.Pixel);
        using var brush = new SolidBrush(color);
        using var format = new StringFormat
        {
            LineAlignment = StringAlignment.Center, Alignment = right ? StringAlignment.Far : StringAlignment.Near,
            FormatFlags = StringFormatFlags.NoWrap, Trimming = StringTrimming.EllipsisCharacter
        };
        g.DrawString(text, font, brush, new RectangleF(x,y,w,h), format);
    }

    void PaintRow(Graphics g, string command, string text, bool enabled, bool hot)
    {
        using var background = new SolidBrush(Surface);
        g.FillRectangle(background, 0, 0, RowWidth, 86);
        if (command == "home")
        {
            Box(g, hot ? Highlight : dark ? Hex(0x2B374B) : Hex(0xEFF5FF), 2, 1, 282, 79, 12);
            if (logo != null) g.DrawIcon(logo, new Rectangle(15,12,26,26));
            Label(g, text, Ink, 46, 10, 145, 29, 15.5f, true);
            string status = demo ? "演示模式" : info?.Status ?? "未连接";
            var color = info?.Pending > 0 ? Danger : Teal;
            Box(g, Color.FromArgb(26,color), 196, 13, 76, 23, 11);
            using var dot = new SolidBrush(color);
            g.FillEllipse(dot, 204, 22, 6, 6);
            Label(g, status, color, 213, 12, 59, 24, 11.5f, true);
            Label(g, "CPU", Muted, 14, 43, 39, 26, 12);
            Label(g, TrayState.Degrees(info?.Cpu), Ink, 48, 42, 65, 27, 16, true);
            Label(g, "GPU", Muted, 105, 43, 40, 26, 12);
            Label(g, TrayState.Degrees(info?.Gpu), Ink, 139, 42, 65, 27, 16, true);
            Label(g, "仪表盘  ›", Primary, 200, 42, 69, 27, 12, false, true);
            return;
        }
        if (command == "settings")
        {
            using var pen = new Pen(Line);
            g.DrawLine(pen, 10, 4, RowWidth-10, 4);
            g.TranslateTransform(0,9);
        }
        if (hot) Box(g, command=="quit" ? Color.FromArgb(22,Danger) : Highlight, 2, 1, 282, 37, 9);
        var colorText = !enabled ? Color.FromArgb(145,Muted) : command=="quit" ? Danger : hot ? Primary : Ink;
        var icon = !enabled ? colorText : command=="quit" ? Danger : command=="gpu" ? Teal :
            command is "fans" or "full" or "modes" || hot ? Primary : Muted;
        DrawSymbol(g, command, icon, 12, 9);
        Label(g, text, colorText, 43, 0, 159, 39);
        var hint = command switch
        {
            "fans" => info is { Tachometers:>0 } ? $"{info.Spinning}/{info.Tachometers} 运转" : "",
            "modes" => info is { Ports:>0 } ? $"{info.Ports} 个通道" : "",
            "gpu" => info is { GpuPorts:>0 } ? $"{info.GpuPorts} 个通道" : "未识别",
            "full" => "100%",
            "boost" => info is { Remaining:>0 } ? $"{info.Remaining/60}:{info.Remaining%60:00}" : "临时全速",
            "reset" when info?.Active > 0 => $"{info.Active} 个通道",
            _ => ""
        };
        Label(g, hint, command=="full" && enabled ? Primary : enabled ? Muted : colorText, 186, 0, 84, 39, 12, command=="full", true);
    }

    internal static void DrawSymbol(Graphics g, string key, Color color, int xOffset = 0, int yOffset = 0)
    {
        var previous = g.Save();
        g.TranslateTransform(xOffset,yOffset);
        using var pen = new Pen(color,1.65f) {StartCap=LineCap.Round, EndCap=LineCap.Round, LineJoin=LineJoin.Round};
        switch(key)
        {
            case "fans":
                g.DrawArc(pen, 1.5f, 1.5f, 18, 18, 135, 270);
                g.DrawLine(pen, 10.5f, 11, 15, 6);
                g.DrawEllipse(pen, 8, 9, 4, 4);
                g.DrawLine(pen, 7, 18, 14, 18);
                break;
            case "modes":
                g.DrawPolygon(pen, new Point[]{new(12,1),new(3,12),new(10,12),new(9,20),new(18,9),new(11,9)});
                break;
            case "full":
                using (var brush = new SolidBrush(color))
                {
                    g.TranslateTransform(10.5f,10.5f);
                    g.FillEllipse(brush,-2,-2,4,4);
                    for (int i=0;i<6;i++) { g.FillEllipse(brush, -4,-9,5,6); g.RotateTransform(60); }
                }
                break;
            case "gpu":
                g.DrawRoundedRectangle(pen, new Rectangle(2,4,17,12),new Size(2,2));
                g.DrawEllipse(pen,5,7,6,6);
                g.DrawLine(pen,14,9,16,9); g.DrawLine(pen,14,12,16,12); g.DrawLine(pen,6,19,13,19);
                break;
            case "boost":
                g.DrawEllipse(pen,3,5,15,15);
                g.DrawLine(pen,8,1,13,1);g.DrawLine(pen,10,1,10,5);
                g.DrawLine(pen,10,9,10,13);g.DrawLine(pen,10,13,13,14);
                break;
            case "home":
                foreach (var x in new[] { 2, 12 })
                    foreach (var y in new[] { 2, 12 })
                        g.DrawRoundedRectangle(pen, new Rectangle(x,y,7,7), new Size(2,2));
                break;
            case "curve":
                g.DrawLines(pen, new Point[]{new(2,2),new(2,19),new(19,19)});
                g.DrawBezier(pen,5,15,16,15,7,5,19,5);
                g.DrawEllipse(pen,9,8,4,4);
                break;
            case "reset":
                g.DrawArc(pen,3,3,15,15,195,307);g.DrawLine(pen,3,4,3,9);g.DrawLine(pen,3,9,8,9);
                break;
            case "settings":
                for(int i=0;i<3;i++)
                {
                    int y=5+5*i,x=i==1?7:14;
                    g.DrawLine(pen,2,y,x-2,y);g.DrawLine(pen,x+2,y,19,y);g.DrawEllipse(pen,x-2,y-2,4,4);
                }
                break;
            case "quit":
                g.DrawArc(pen,3,3,15,15,310,280); g.DrawLine(pen,10.5f,1,10.5f,10);
                break;
        }
        g.Restore(previous);
    }

    public void Snapshot(string filename)
    {
        CreateControl();
        LayoutRows();
        PerformLayout();
        using var bitmap = new Bitmap(Width, Height);
        DrawToBitmap(bitmap, ClientRectangle);
        bitmap.Save(filename, ImageFormat.Png);
    }
}
