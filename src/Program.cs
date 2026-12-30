using System.Security.Principal;
using System.Text.Json;

namespace FanSpeed;

static class Program
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public static bool Admin => new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator);

    [STAThread]
    static int Main(string[] args)
    {
        if (args is ["--probe"])
        {
            try
            {
                using var source = new MonitorSource();
                var sample = source.Read();
                Console.WriteLine(JsonSerializer.Serialize(new { admin = Admin, sample }, Json));
                return 0;
            }
            catch (Exception ex) { Console.Error.WriteLine(ex.Message); return 1; }
        }

        ApplicationConfiguration.Initialize();
        bool capture = args is ["--capture"];
        bool demo = args.Contains("--demo");
        var slot = "FanSpeed.Desktop" + (capture ? ".Capture" : demo ? ".Demo" : "");
        var pipe = $"{slot}.{System.Diagnostics.Process.GetCurrentProcess().SessionId}";
        var requested = Activation.Resolve(args);
        bool first;
        Mutex? instance;
        try { instance = new Mutex(true, @"Local\" + slot, out first); }
        catch (UnauthorizedAccessException) { instance = null; first = false; }
        using var mutex = instance;
        if (!first)
        {
            if (capture) return 2;
            if (Activation.Forward(pipe, requested)) return 0;
            MessageBox.Show("FanSpeed 已在运行，请从任务栏或托盘打开。", "FanSpeed");
            return 1;
        }
        using var window = new Dashboard(capture, demo);
        if (!capture)
        {
            window.Shown += (_, _) =>
            {
                if (!demo) JumpTasks.TryInstall(preview:false);
                if (requested != "show") window.Navigate(requested);
            };
        }
        using var listener = capture ? null : new Activation(pipe, window.OnActivation);
        Application.Run(window);
        return Environment.ExitCode;
    }
}
