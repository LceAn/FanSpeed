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
    readonly TrayMenu menu;
    readonly bool capture;
    readonly bool demo;
    bool started, toTray, closing;
    string? pendingNavigation;
    protected override bool ShowWithoutActivation => capture;
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    public Dashboard(bool capture, bool demo)
    {
        this.capture = capture;
        this.demo = demo;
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
            ClientSize = new Size(1160, 840);
            StartPosition = FormStartPosition.Manual;
            Location = new Point(-9000, -9000);
            ShowInTaskbar = false;
        }
        Controls.Add(view);
        menu = new TrayMenu(Icon, demo || capture, command =>
        {
            if (command == "quit") ExitApp();
            else if (command == "reset") worker.Send(new("reset"));
            else Navigate(command);
        });
        tray.ContextMenuStrip = menu;
        tray.Icon = Icon;
        tray.Text = demo ? "FanSpeed · 演示" : "FanSpeed";
        tray.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) Restore(); };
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

    public void OnActivation(string command)
    {
        if (closing || !IsHandleCreated) return;
        try { BeginInvoke(() => Navigate(command)); }
        catch (InvalidOperationException) when (closing || !IsHandleCreated) { }
    }

    public void Navigate(string command)
    {
        if (closing) return;
        if (!capture) Restore();
        if (command == "show") return;
        if (!started) { pendingNavigation = command; return; }
        view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { shortcut = command }));
    }

    void ExitApp() { closing = true; Close(); }
    void Fail(Exception ex)
    {
        Environment.ExitCode = 1;
        if (!capture) MessageBox.Show(ex.Message, "FanSpeed");
        else Console.Error.WriteLine(ex);
        ExitApp();
    }

    void Post(string json, TrayState? info)
    {
        if (closing || !IsHandleCreated) return;
        try
        {
            BeginInvoke(() =>
            {
                if (closing) return;
                menu.SetState(info);
                tray.Text = info?.Tip ?? "FanSpeed · 采集失败";
                view.CoreWebView2?.PostWebMessageAsJson(json);
            });
        }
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
            "FanSpeed", capture ? "Preview" : demo ? "Demo" : "WebView");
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
                Home + "modes.js" => ("modes.js", "text/javascript"),
                Home + "telemetry.js" => ("telemetry.js", "text/javascript"),
                Home + "quick.js" => ("quick.js", "text/javascript"),
                Home + "fan-model.js" => ("fan-model.js", "text/javascript"),
                Home + "fans.js" => ("fans.js", "text/javascript"),
                Home + "fans.css" => ("fans.css", "text/css"),
                Home + "style.css" => ("style.css", "text/css"),
                Home + "quick.css" => ("quick.css", "text/css"),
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
                        if (pendingNavigation != null) Navigate(pendingNavigation);
                        break;
                    case "saveReport" when req.Report != null:
                        // Leave the WebView callback before opening a native dialog.
                        BeginInvoke(() => SaveReport(req.Report));
                        break;
                    case "theme":
                        BackColor = req.Id == "dark" ? Color.FromArgb(23, 26, 33) : Color.FromArgb(244, 246, 251);
                        menu.SetDark(req.Id == "dark");
                        break;
                    case "tray": toTray = !capture && req.Id == "yes"; break;
                    case "min": WindowState = FormWindowState.Minimized; break;
                    case "max":
                        MaximizedBounds = Screen.FromControl(this).WorkingArea;
                        WindowState = WindowState == FormWindowState.Normal ? FormWindowState.Maximized : FormWindowState.Normal;
                        break;
                    case "close": Close(); break;
                    case "quit": ExitApp(); break;
                    case "apply" or "stop" or "reset" or "scan" or "batch" or "endBoost": worker.Send(req); break;
                }
            }
            catch (JsonException) { Notify("请求格式错误"); }
        };
        web.Navigate(Home);
        if (capture) await CapturePages(web);
        else
        {
            await Task.Delay(15000);
            if (!closing && !started) Fail(new Exception("界面加载超时，请检查 WebView2 运行时。"));
        }
    }

    void Notify(string message)
    {
        if (!closing) view.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(new { message }));
    }

    bool savingReport;
    void SaveReport(SensorReport report)
    {
        if (savingReport || closing) return;
        savingReport = true;
        try
        {
            string json = SensorReportFile.Serialize(report, demo || capture);
            string path;
            if (capture) path = Path.GetFullPath("fanspeed-demo-sensors.json");
            else
            {
                using var dialog = new SaveFileDialog
                {
                    Title = "保存脱敏采样报告",
                    FileName = $"FanSpeed-{(demo ? "demo" : "monitor")}-{DateTime.Now:yyyyMMdd-HHmmss}.json",
                    Filter = "JSON 文件 (*.json)|*.json", DefaultExt = "json", AddExtension = true,
                    OverwritePrompt = true, RestoreDirectory = true, CheckPathExists = true
                };
                if (dialog.ShowDialog(this) != DialogResult.OK || closing) return;
                path = dialog.FileName;
            }
            SensorReportFile.Save(path, json);
            Notify("已保存脱敏采样报告");
        }
        catch (Exception e) when (e is ArgumentException or IOException or UnauthorizedAccessException or NotSupportedException)
        {
            Notify("报告未保存，请重新预览或选择可写入的 JSON 文件位置");
        }
        finally { savingReport = false; }
    }

    async Task CapturePages(CoreWebView2 web)
    {
        for (var n = 0; n < 100; n++)
        {
            await Task.Delay(120);
            if (started && await web.ExecuteScriptAsync("!!window.previewReady") == "true") break;
        }
        using var tests = new StreamReader(typeof(Dashboard).Assembly.GetManifestResourceStream("FanSpeed.Tests.Window.js")!);
        await web.ExecuteScriptAsync(await tests.ReadToEndAsync());
        string? report = null;
        for (int n = 0; n < 200 && report == null; n++)
        {
            await Task.Delay(80);
            report = JsonSerializer.Deserialize<string>(await web.ExecuteScriptAsync("window.fanSmoke || null"));
        }
        if (report?.StartsWith("PASS ") != true) throw new Exception(report ?? "UI test timed out");
        Console.WriteLine(report);
        var trayItems = tray.ContextMenuStrip!.Items.Cast<ToolStripItem>().Select(i => i.Text).ToList();
        foreach (string action in new[] { "风扇总览", "快捷模式", "全部风扇全速", "显卡风扇", "全速 5 分钟", "恢复全部自动控制", "退出 FanSpeed" })
            if (!trayItems.Contains(action)) throw new Exception($"Missing tray command: {action}");
        menu.SetDark(false);
        menu.Snapshot("fanspeed-tray.png");
        menu.SetDark(true);
        menu.Snapshot("fanspeed-trayDark.png");
        menu.SetDark(false);
        var firstRow = menu.Items[0].Bounds;
        var lastRow = menu.Items[menu.Items.Count - 1].Bounds;
        if (Math.Abs(firstRow.Left - (menu.Width - firstRow.Right)) > 2 ||
            Math.Abs(firstRow.Top - (menu.Height - lastRow.Bottom)) > 2)
            throw new Exception($"Tray padding uneven: {menu.Size}, {firstRow}, {lastRow}");
        Console.WriteLine("PASS native tray layout");
        if (!JumpTasks.TryInstall(preview:true)) throw new Exception("Jump List API test failed");
        var files = Directory.GetFiles("task-icons", "*.ico");
        if (files.Length != 7 || files.Select(f => Convert.ToHexString(File.ReadAllBytes(f))).Distinct().Count() != 7)
            throw new Exception("Expected seven distinct task icons.");
        foreach (var file in files)
        {
            using var icon = new Icon(file, 32, 32);
            if (icon.Width != 32) throw new Exception("Invalid task icon: " + file);
        }
        Console.WriteLine("PASS 7 distinct task icons");
        menu.Items["fans"]!.PerformClick();
        await Task.Delay(160);
        if (await web.ExecuteScriptAsync("page==='fans' && document.querySelectorAll('.fanCard').length===sample.fans.length") != "true")
            throw new Exception("Tray all-fan navigation failed.");
        menu.Items["gpu"]!.PerformClick();
        await Task.Delay(160);
        if (await web.ExecuteScriptAsync("page==='modes' && quick.scope==='gpu'") != "true")
            throw new Exception("Tray GPU navigation failed.");
        menu.Items["full"]!.PerformClick();
        await Task.Delay(160);
        if (await web.ExecuteScriptAsync("document.querySelector('dialog').open && state.active.p3.output===75") != "true")
            throw new Exception("Tray confirmation failed.");
        await web.ExecuteScriptAsync("document.querySelector('dialog').close()");
        Console.WriteLine("PASS native tray navigation and confirmation");
        // Keep simulated connection faults and mode changes from the smoke
        // tests out of the demo screenshots. Each request advances DemoSource.
        await web.ExecuteScriptAsync("samples.length=0");
        for (var n = 0; n < 60; n++) worker.Send(new("sample"));
        for (var n = 0; n < 150 && await web.ExecuteScriptAsync("samples.length===60") != "true"; n++)
            await Task.Delay(40);
        if (await web.ExecuteScriptAsync("samples.length===60 && samples.every(s=>s.fans.length===6)") != "true")
            throw new Exception("Expected 60 consecutive frames from the same demo configuration.");
        Console.WriteLine("PASS 60 consecutive frames of demo RPM history");
        foreach (var page in new[] { "fans", "organize", "modes", "gpu", "home", "curve", "dark", "fansDark", "modesDark",
            "sensors", "report", "settings", "compact", "compactFans", "compactModes", "compactCurve", "compactSensors" })
        {
            if (page == "compact")
            {
                ClientSize = new Size(800, 570);
                await Task.Delay(250);
            }
            var result = await web.ExecuteScriptAsync($"window.preview('{page}')");
            if (result != "true") throw new Exception($"Preview failed on {page}: {result}");
            if (page is "fans" or "fansDark" or "compactFans" &&
                await web.ExecuteScriptAsync("window.checkFanLayout()") != "true")
                throw new Exception($"Fan layout overflow: {page}");
            await Task.Delay(400);
            using var file = File.Create($"fanspeed-{page}.png");
            await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
        }
        foreach (var size in new[] { new Size(1132, 748), new Size(1032, 630), new Size(800, 570) })
        {
            ClientSize = size;
            await Task.Delay(250);
            if (await web.ExecuteScriptAsync("window.testBoardLayout() && window.checkFanLayout()") != "true")
                throw new Exception($"Unassigned fan layout overflow: {size}");
            await Task.Delay(250);
            using var file = File.Create($"fanspeed-board{size.Width}.png");
            await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
            if (await web.ExecuteScriptAsync("window.testWideValues() && window.checkFanLayout()") != "true")
                throw new Exception($"Five-digit RPM or long fan label overflow: {size}");
        }
        Console.WriteLine("PASS normal and compact six-card layouts and anonymous motherboard channels");
        Console.WriteLine("PASS WebView2 dashboard, curve, dark, sensors, settings, demo apply/reset");
        ExitApp();
    }
}
