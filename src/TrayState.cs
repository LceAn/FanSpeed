namespace FanSpeed;

// Immutable UI summary so that the tray never enumerates live driver objects.
public sealed record TrayState(int? Cpu, int? Gpu, int Ports, int GpuPorts, int Active,
    bool Blocked, int Pending, int Remaining, int Spinning, int Tachometers)
{
    public static TrayState From(Sample sample, Controller controller)
    {
        int? Peak(string group)
        {
            var valid = sample.Temperatures.Where(t => t.Group == group && t.Value is > 0 and <= 125);
            var preferred = valid.Where(t => group == "gpu"
                ? t.Name is "GPU Core" or "GPU Temperature"
                : t.Name is "Core Max" or "CPU Package" || t.Name.Contains("Tctl"));
            return (preferred.Any() ? preferred : valid).Max(t => (int?)Math.Round(t.Value!.Value));
        }
        return new(Peak("cpu"), Peak("gpu"), sample.Ports.Length,
            sample.Ports.Count(p => p.Group == "gpu"), controller.Active.Count,
            sample.Blocked, controller.PendingReset.Count,
            controller.BoostSeconds.Values.DefaultIfEmpty().Max(),
            sample.Fans.Count(f => f.Value is >= .5 and < double.PositiveInfinity), sample.Fans.Length);
    }

    public static string Degrees(int? t) => t is null ? "—" : $"{t}°";
    public string Status => Pending > 0 ? "复位异常" : Blocked ? "仅监测" : Active > 0 ? $"{Active} 路调速" : "监测中";
    public string Tip => $"FanSpeed · {Status}\nCPU {Degrees(Cpu)}   GPU {Degrees(Gpu)}";
}
