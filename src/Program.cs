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
        using var mutex = new Mutex(true, @"Local\FanSpeed.Desktop" + (capture ? ".Capture" : ""), out var first);
        if (!first)
        {
            MessageBox.Show("FanSpeed 已在运行，请从任务栏或托盘打开。", "FanSpeed");
            return 1;
        }
        using var window = new Dashboard(capture, args.Contains("--demo"));
        Application.Run(window);
        return Environment.ExitCode;
    }
}
