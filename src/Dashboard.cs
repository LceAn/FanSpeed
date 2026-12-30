using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace FanSpeed;

sealed class Dashboard : Form
{
    const string Home = "https://fanspeed.invalid/";
    readonly WebView2 view = new() { Dock = DockStyle.Fill, AllowExternalDrop = false };
    readonly NotifyIcon tray = new();
    readonly Worker worker;
    readonly bool capture;
    bool started, toTray, closing;
    protected override bool ShowWithoutActivation => capture;
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    public Dashboard(bool capture, bool demo)
    {
        this.capture = capture;
        worker = new Worker(Post, capture || demo, capture);
        Text = "FanSpeed";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(244, 246, 251);
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(800, 570);
        ClientSize = new Size(1140, 756);
        if (capture)
        {
            StartPosition = FormStartPosition.Manual;
            Location = new Point(-9000, -9000);
            ShowInTaskbar = false;
        }
        Controls.Add(view);
        var menu = new ContextMenuStrip();
        menu.Items.Add("打开 FanSpeed", null, (_, _) => Restore());
        menu.Items.Add("恢复全部自动控制", null, (_, _) => worker.Send(new("reset")));
        menu.Items.Add("退出", null, (_, _) => ExitApp());
        tray.ContextMenuStrip = menu;
        tray.Icon = Icon;
        tray.Text = demo ? "FanSpeed · 演示" : "FanSpeed";
        tray.DoubleClick += (_, _) => Restore();
        tray.Visible = !capture;
        Shown += async (_, _) =>
        {
            try { await Initialize(); }
            catch (Exception ex) { Fail(ex); }
        };
        FormClosing += (_, e) =>
        {
            if (!closing && toTray && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
                return;
            }
            closing = true;
        };
        FormClosed += (_, _) =>
        {
            tray.Dispose();
            menu.Dispose();
            worker.Dispose();
            if (worker.ResetFailed && !capture)
                MessageBox.Show("硬件复位未成功，请检查风扇状态并重启电脑。", "FanSpeed");
        };
    }

    void Restore()
    {
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
    }

    void ExitApp() { closing = true; Close(); }
    void Fail(Exception ex)
    {
        Environment.ExitCode = 1;
        if (!capture) MessageBox.Show(ex.Message, "FanSpeed");
        else Console.Error.WriteLine(ex);
        ExitApp();
    }

    void Post(string json)
    {
        if (closing || !IsHandleCreated) return;
        try { BeginInvoke(() => { if (!closing) view.CoreWebView2?.PostWebMessageAsJson(json); }); }
        catch (InvalidOperationException) when (closing || !IsHandleCreated) { }
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg != 0x84 || WindowState != FormWindowState.Normal) return;
        var p = PointToClient(Cursor.Position);
        int x = p.X < 9 ? -1 : p.X >= Width - 9 ? 1 : 0;
        int y = p.Y < 9 ? -1 : p.Y >= Height - 9 ? 1 : 0;
        m.Result = (x, y) switch
        {
            (-1,-1) => 13, (1,-1) => 14, (-1,1) => 16, (1,1) => 17,
            (-1,0) => 10, (1,0) => 11, (0,-1) => 12, (0,1) => 15, _ => m.Result
        };
    }

    async Task Initialize()
    {
        int round = 2;
        DwmSetWindowAttribute(Handle, 33, ref round, sizeof(int));
        if (!capture)
        {
            Padding = new Padding(4);
            var area = Screen.FromControl(this).WorkingArea;
            Size = new Size(Math.Min(Width, area.Width), Math.Min(Height, area.Height));
            CenterToScreen();
        }
        var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "FanSpeed", capture ? "Preview" : "WebView");
        var env = await CoreWebView2Environment.CreateAsync(null, folder);
        await view.EnsureCoreWebView2Async(env);
        var web = view.CoreWebView2;
        web.Settings.AreDefaultContextMenusEnabled = false;
        web.Settings.AreDevToolsEnabled = false;
        web.Settings.AreBrowserAcceleratorKeysEnabled = false;
        web.Settings.IsZoomControlEnabled = false;
        web.Settings.IsStatusBarEnabled = false;
        web.Settings.IsNonClientRegionSupportEnabled = true;
        web.Settings.AreHostObjectsAllowed = false;
        web.NewWindowRequested += (_, e) => e.Handled = true;
        web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        web.NavigationStarting += (_, e) => e.Cancel = e.Uri != Home || started;
        web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        web.WebResourceRequested += (_, e) =>
        {
            var (file, mime) = e.Request.Uri switch
            {
                Home => ("index.html", "text/html"),
                Home + "app.js" => ("app.js", "text/javascript"),
                Home + "style.css" => ("style.css", "text/css"),
                _ => ("", "")
            };
            if (file == "")
            {
                e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "");
                return;
            }
            var stream = typeof(Dashboard).Assembly.GetManifestResourceStream("FanSpeed.ui." + file);
            e.Response = env.CreateWebResourceResponse(stream, 200, "OK",
                $"Content-Type: {mime}; charset=utf-8\r\nCache-Control: no-store\r\n" +
                "Content-Security-Policy: default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src data:");
        };
        web.ProcessFailed += (_, e) =>
        {
            if (!closing && e.ProcessFailedKind is CoreWebView2ProcessFailedKind.RenderProcessExited
                or CoreWebView2ProcessFailedKind.BrowserProcessExited)
                Fail(new Exception("界面进程异常退出，正在释放风扇控制。"));
        };
        web.WebMessageReceived += (_, e) =>
        {
            if (e.Source != Home || closing) return;
            try
            {
                var req = JsonSerializer.Deserialize<Request>(e.WebMessageAsJson, Program.Json);
                switch (req?.Action)
                {
                    case "ready" when !started:
                        started = true;
                        worker.Start();
                        break;
                    case "theme":
                        BackColor = req.Id == "dark" ? Color.FromArgb(23, 26, 33) : Color.FromArgb(244, 246, 251);
                        break;
                    case "tray": toTray = !capture && req.Id == "yes"; break;
                    case "min": WindowState = FormWindowState.Minimized; break;
                    case "max":
                        MaximizedBounds = Screen.FromControl(this).WorkingArea;
                        WindowState = WindowState == FormWindowState.Normal ? FormWindowState.Maximized : FormWindowState.Normal;
                        break;
                    case "close": Close(); break;
                    case "quit": ExitApp(); break;
                    case "apply" or "stop" or "reset" or "scan": worker.Send(req); break;
                }
            }
            catch (JsonException) { Post("{\"message\":\"配置格式错误\"}"); }
        };
        web.Navigate(Home);
        if (capture) await CapturePages(web);
        else
        {
            await Task.Delay(15000);
            if (!closing && !started) Fail(new Exception("界面加载超时，请检查 WebView2 运行时。"));
        }
    }

    async Task CapturePages(CoreWebView2 web)
    {
        for (var n = 0; n < 100; n++)
        {
            await Task.Delay(120);
            if (started && await web.ExecuteScriptAsync("!!window.previewReady") == "true") break;
        }
        foreach (var page in new[] { "home", "curve", "dark", "sensors", "settings", "compact", "compactCurve", "test" })
        {
            if (page == "compact")
            {
                ClientSize = new Size(800, 570);
                await Task.Delay(250);
            }
            var result = await web.ExecuteScriptAsync($"window.preview('{page}')");
            if (result != "true") throw new Exception($"Preview failed on {page}: {result}");
            await Task.Delay(400);
            if (page == "test")
            {
                if (await web.ExecuteScriptAsync("window.testResult") != "true")
                    throw new Exception("Demo apply/reset failed");
                break;
            }
            using var file = File.Create($"fanspeed-{page}.png");
            await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
        }
        Console.WriteLine("PASS WebView2 dashboard, curve, dark, sensors, settings, demo apply/reset");
        ExitApp();
    }
}
