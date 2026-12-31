using System.Diagnostics;
using LibreHardwareMonitor.Hardware;

namespace FanSpeed;

interface IHardwareSource : IOutput, IDisposable
{
    Sample Read();
}

sealed class MonitorSource : IHardwareSource
{
    // LHM changes mode before setting the new value. Seed the first transition with full duty.
    // Never persist software mode or restore it implicitly when the monitor opens.
    sealed class SessionSettings : ISettings
    {
        public bool Contains(string name) => false;
        public void Remove(string name) { }
        public void SetValue(string name, string value) { }
        public string GetValue(string name, string value) =>
            name.EndsWith("/control/value", StringComparison.Ordinal) ? "100" : value;
    }

    readonly Computer computer = new(new SessionSettings())
    {
        IsCpuEnabled = true, IsMotherboardEnabled = true, IsGpuEnabled = true
    };
    readonly Dictionary<string, IControl> handles = new();
    public MonitorSource()
    {
        try { computer.Open(); }
        catch { computer.Close(); throw; }
    }

    static bool Conflict()
    {
        foreach (var name in new[] { "FanControl", "FanControl.Service" })
        {
            var processes = Process.GetProcessesByName(name);
            foreach (var p in processes) p.Dispose();
            if (processes.Length > 0) return true;
        }
        return false;
    }

    public Sample Read()
    {
        List<Reading> temps = [], fans = [];
        List<Port> ports = [];
        void Visit(IHardware hw)
        {
            hw.Update();
            string group = hw.HardwareType switch
            {
                HardwareType.Cpu => "cpu",
                HardwareType.GpuNvidia or HardwareType.GpuAmd or HardwareType.GpuIntel => "gpu",
                _ => "board"
            };
            var device = hw.Name + " · " + hw.Identifier;
            foreach (var s in hw.Sensors)
            {
                string id = s.Identifier.ToString();
                double? value = s.Value is float f && float.IsFinite(f) ? Math.Round(f, 1) : null;
                var reading = new Reading(id, s.Name, device, group, value);
                // Distance to TjMax is headroom, not an absolute temperature.
                if (s.SensorType == SensorType.Temperature &&
                    !s.Name.Contains("Distance", StringComparison.OrdinalIgnoreCase)) temps.Add(reading);
                if (s.SensorType == SensorType.Fan) fans.Add(reading);
                if (s.SensorType == SensorType.Control && s.Control is { } c &&
                    (hw.HardwareType == HardwareType.SuperIO ||
                     group == "gpu" && s.Name.Contains("Fan", StringComparison.OrdinalIgnoreCase)))
                {
                    handles[id] = c;
                    ports.Add(new(id, s.Name, device, group, value, (int)Math.Ceiling(c.MinSoftwareValue),
                        (int)Math.Floor(c.MaxSoftwareValue)));
                }
            }
            foreach (var child in hw.SubHardware) Visit(child);
        }
        foreach (var hw in computer.Hardware) Visit(hw);
        return new([.. temps], [.. fans], [.. ports], Conflict());
    }

    public void Write(string id, int duty)
    {
        if (Conflict()) throw new InvalidOperationException("FanControl 正在运行。");
        handles[id].SetSoftware(duty);
    }

    public void Release(string id) => handles[id].SetDefault();
    public void Dispose() => computer.Close();
}

// A fully separate backend for the interactive sandbox, screenshots and regression tests.
sealed class DemoSource : IHardwareSource
{
    readonly Dictionary<string, int> duty = new();
    int tick;
    readonly string[] names = ["CPU 风扇", "机箱前置", "机箱后置", "显卡风扇 1", "显卡风扇 2"];
    public Sample Read() => At(++tick);
    public Sample ReadBack() => At(tick);
    Sample At(int t)
    {
        double Wave(double x) => Math.Sin(x * .23) * 3.2 + Math.Sin(x * .51) * 1.7 + Math.Cos(x * .09) * 2;
        Reading[] temps = [
            new("cpu", "CPU Package", "CPU", "cpu", Math.Round(49 + Wave(t), 1)),
            new("gpu", "GPU Core", "GPU", "gpu", Math.Round(43 + Wave(t + 12) * .8, 1)),
            new("board", "主板", "Super I/O", "board", 35),
            new("vrm", "供电模块", "Super I/O", "board", 39)
        ];
        int[] defaults = [56, 42, 46, 35, 35];
        int[] rates = [23, 21, 22, 26, 25];
        List<Port> ports = [];
        List<Reading> fans = [];
        for (var i = 0; i < names.Length; i++)
        {
            string id = $"p{i}", device = i >= 3 ? "GPU" : "Super I/O", group = i >= 3 ? "gpu" : "board";
            int percent = duty.GetValueOrDefault(id, defaults[i]);
            ports.Add(new(id, names[i], device, group, percent, 30, 100));
            fans.Add(new($"f{i}", names[i], device, group, percent * rates[i] + Math.Round(Wave(t + i * 5) * 6)));
        }
        // A tachometer without a speed controller, idle in the demo.
        fans.Add(new("f5", "机箱顶部", "Super I/O", "board", 0));
        return new(temps, [.. fans], [.. ports]);
    }
    public void Write(string id, int percent) => duty[id] = percent;
    public void Release(string id) => duty.Remove(id);
    public void Dispose() { }
}
