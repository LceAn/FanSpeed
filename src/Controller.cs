namespace FanSpeed;

public record Reading(string Id, string Name, string Device, string Group, double? Value);
public record Port(string Id, string Name, string Device, string Group, double? Value, int Min, int Max);
public record Sample(Reading[] Temperatures, Reading[] Fans, Port[] Ports, bool Blocked = false);
public record Knot(int X, int Y);
public record Rule(string Mode, string Source, int Percent, Knot[] Points, string Profile, int Hysteresis);
public record Running(Rule Rule, double Temperature, int Output, bool Hot, string Device);
public record FanSetting(string Id, string Device, Rule? Rule);

public interface IOutput
{
    void Write(string id, int duty);
    void Release(string id);
}

// The worker is the only owner of the controller and hardware. No command is restored on startup.
public sealed class Controller(IOutput device, TimeProvider? clock = null)
{
    sealed record Boost(long Start, string Device, Rule? Prior);
    readonly TimeProvider time = clock ?? TimeProvider.System;
    readonly Dictionary<string, Boost> boosts = new();
    public Dictionary<string, int> BoostSeconds => boosts.ToDictionary(x => x.Key,
        x => Math.Max(0, 300 - (int)time.GetElapsedTime(x.Value.Start).TotalSeconds));
    readonly Dictionary<string, int> mismatches = new();
    public Dictionary<string, Running> Active { get; } = new();
    public HashSet<string> PendingReset { get; } = new();
    public string? Warning { get; private set; }

    public static double Interpolate(Knot[] points, double t)
    {
        if (t <= points[0].X) return points[0].Y;
        for (int i = 1; i < points.Length; i++)
        {
            var a = points[i - 1];
            var b = points[i];
            if (t <= b.X) return a.Y + (t - a.X) * (b.Y - a.Y) / (b.X - a.X);
        }
        return points[^1].Y;
    }

    static void Validate(Rule r)
    {
        if (r.Mode is not ("fixed" or "curve") || r.Hysteresis is < 0 or > 6 ||
            r.Percent is < 30 or > 100 || string.IsNullOrWhiteSpace(r.Source))
            throw new ArgumentException("请检查温度源和转速范围。");
        if (r.Mode != "curve") return;
        if (r.Points is not { Length: >= 2 and <= 12 })
            throw new ArgumentException("请设置 2 到 12 个曲线节点。");
        int x = -1, y = 30;
        foreach (var p in r.Points)
        {
            if (p.X <= x || p.X is < 0 or > 100 || p.Y < y || p.Y > 100)
                throw new ArgumentException("温度必须递增，转速须在 30–100% 之间且不得下降。");
            (x, y) = (p.X, p.Y);
        }
    }

    static Running Target(Sample sample, string id, Rule rule, Running? last)
    {
        if (sample.Blocked) throw new InvalidOperationException("请先完全退出 FanControl 及其服务。");
        var port = sample.Ports.FirstOrDefault(p => p.Id == id)
            ?? throw new InvalidOperationException("控制通道已离线。");
        if (last != null && last.Device != port.Device)
            throw new InvalidOperationException("设备已变化，已停止接管。");
        if (port.Min < 0 || port.Min > 100 || port.Max != 100)
            throw new InvalidOperationException("通道没有完整的调速范围，已禁用写入。");

        var valid = sample.Temperatures.Where(t => t.Value is > 0 and <= 125).ToList();
        var guard = valid.Where(t => port.Group == "gpu" ? t.Group == "gpu" && t.Device == port.Device
                                                        : t.Group == "cpu").ToList();
        if (guard.Count == 0)
            throw new InvalidOperationException(port.Group == "gpu" ? "缺少本卡温度读数。" : "缺少 CPU 温度读数，请尝试以管理员身份启动。");
        var selected = rule.Source switch
        {
            "max" => valid.Where(t => t.Group is "cpu" or "gpu").ToList(),
            "device" => guard,
            _ => valid.Where(t => t.Id == rule.Source).ToList()
        };
        if (selected.Count == 0) throw new InvalidOperationException("温度源不可用，已停止接管。");

        double t = selected.Max(s => s.Value!.Value);
        double hottest = Math.Max(t, guard.Max(s => s.Value!.Value));
        bool hot = hottest >= (last?.Hot == true ? 80 : 85);
        // A falling edge must cross the dead band. Rising temperatures take effect immediately.
        if (last != null && t < last.Temperature && last.Temperature - t < rule.Hysteresis)
            t = last.Temperature;
        int requested = rule.Mode == "fixed" ? rule.Percent : (int)Math.Round(Interpolate(rule.Points, t));
        int output = hot ? 100 : Math.Clamp(requested, Math.Max(30, port.Min), port.Max);
        return new(rule, t, output, hot, port.Device);
    }

    public void Apply(Sample sample, string id, Rule rule)
    {
        Validate(rule);
        if (PendingReset.Count != 0) throw new InvalidOperationException("请先恢复硬件自动控制。");
        var last = Active.GetValueOrDefault(id);
        var target = Target(sample, id, rule, last?.Hot == true ? last : null);
        mismatches.Remove(id);
        Set(id, target, true);
        boosts.Remove(id);
        Warning = null;
    }

    public void ApplyBatch(Sample sample, FanSetting[] settings, bool boost = false)
    {
        if (settings is not { Length: > 0 } || settings.Length > sample.Ports.Length ||
            settings.Any(x => x == null || string.IsNullOrEmpty(x.Id)) ||
            settings.Select(x => x.Id).Distinct().Count() != settings.Length)
            throw new ArgumentException("请检查所选通道，列表为空、重复或已变化。");
        if (boost && settings.Any(x => x.Rule is not { Mode: "fixed", Percent: 100 }))
            throw new ArgumentException("临时全速要求所有目标为 100%。");
        bool releasing = settings.All(x => x.Rule == null);
        if (!releasing && PendingReset.Count > 0)
            throw new InvalidOperationException("有通道正在恢复自动控制，请稍后重试。");

        // Validate every identity and rule against one fresh sample before touching any output.
        var plan = new List<(string Id, Running? Before, Running? After)>();
        foreach (var entry in settings)
        {
            var port = sample.Ports.SingleOrDefault(p => p.Id == entry.Id);
            if (port == null || port.Device != entry.Device)
                throw new InvalidOperationException("硬件已变化，请重新选择通道。");
            var before = Active.GetValueOrDefault(port.Id);
            Running? after = null;
            if (entry.Rule != null)
            {
                Validate(entry.Rule);
                try { after = Target(sample, port.Id, entry.Rule, before?.Hot == true ? before : null); }
                catch (InvalidOperationException e) { throw new InvalidOperationException($"{port.Name} · {e.Message}", e); }
            }
            plan.Add((port.Id, before, after));
        }
        if (releasing)
        {
            foreach (var item in plan) Stop(item.Id);
            Warning = null;
            return;
        }

        var oldTimers = new Dictionary<string, Boost>(boosts);
        int attempted = 0;
        try
        {
            foreach (var (id, _, after) in plan)
            {
                attempted++;
                if (after == null)
                {
                    Stop(id);
                    if (PendingReset.Contains(id)) throw new InvalidOperationException("释放通道失败。");
                }
                else
                {
                    mismatches.Remove(id);
                    Set(id, after, true);
                }
            }
            long start = time.GetTimestamp();
            foreach (var entry in settings)
            {
                if (!boost) boosts.Remove(entry.Id);
                else
                {
                    var prior = oldTimers.TryGetValue(entry.Id, out var timer)
                        ? timer.Prior : plan.First(x => x.Id == entry.Id).Before?.Rule;
                    boosts[entry.Id] = new(start, entry.Device, prior);
                }
            }
            Warning = null;
        }
        catch (Exception error)
        {
            // Driver calls are not atomic. Re-evaluate prior rules with current temperatures.
            bool degraded = false;
            for (int i = attempted - 1; i >= 0; i--)
            {
                var (id, before, _) = plan[i];
                if (PendingReset.Contains(id)) { degraded = true; continue; }
                if (before == null) Stop(id);
                else
                {
                    try
                    {
                        Set(id, Target(sample, id, before.Rule, before), true);
                        if (oldTimers.TryGetValue(id, out var timer)) boosts[id] = timer;
                    }
                    catch { Stop(id); degraded = true; }
                }
            }
            Warning = degraded || PendingReset.Count > 0
                ? "批量调速失败，部分通道未恢复原设置，请检查转速。"
                : "批量调速失败，已请求恢复此前设置。";
            throw new InvalidOperationException(Warning, error);
        }
    }

    void Set(string id, Running value, bool force)
    {
        bool changed = !Active.TryGetValue(id, out var old) || value.Output != old.Output;
        Active[id] = value; // Track the port before the driver call in case a partial write throws.
        try
        {
            if (force || changed) device.Write(id, value.Output);
        }
        catch
        {
            Stop(id);
            throw;
        }
    }

    public void Tick(Sample sample)
    {
        foreach (var id in PendingReset.ToArray()) Stop(id);
        EndBoost(sample, BoostSeconds.Where(x => x.Value == 0).Select(x => x.Key));
        foreach (var (id, old) in Active.ToArray())
        {
            try
            {
                var next = Target(sample, id, old.Rule, old);
                var actual = sample.Ports.First(p => p.Id == id).Value;
                // Compare the readback with the preceding command, before sending the next one.
                if (actual is null || Math.Abs(actual.Value - old.Output) > 8)
                {
                    mismatches[id] = mismatches.GetValueOrDefault(id) + 1;
                    if (mismatches[id] >= 6)
                        throw new InvalidOperationException("硬件占空比持续偏离目标，已停止接管。请检查驱动与转速。");
                }
                else mismatches.Remove(id);
                Set(id, next, false);
            }
            catch (Exception ex)
            {
                Stop(id);
                var label = sample.Ports.FirstOrDefault(p => p.Id == id)?.Name ?? id;
                Warning = $"{label} · {ex.Message}";
            }
        }
    }

    public void EndBoost(Sample sample, IEnumerable<string> ids)
    {
        foreach (var id in ids)
        {
            if (!boosts.Remove(id, out var timer)) continue;
            if (timer.Prior == null || PendingReset.Count > 0 ||
                !sample.Ports.Any(p => p.Id == id && p.Device == timer.Device))
            {
                Stop(id);
                continue;
            }
            try { Apply(sample, id, timer.Prior); }
            catch
            {
                Stop(id);
                Warning = "临时全速结束，原规则不可用，已请求恢复自动控制。";
            }
        }
    }

    public void Stop(string id)
    {
        boosts.Remove(id);
        if (!Active.Remove(id) && !PendingReset.Contains(id)) return;
        mismatches.Remove(id);
        try
        {
            device.Release(id);
            PendingReset.Remove(id);
        }
        catch { PendingReset.Add(id); }
    }

    public void StopAll()
    {
        foreach (var id in Active.Keys.Concat(PendingReset).ToArray()) Stop(id);
        Warning = null;
    }
}
