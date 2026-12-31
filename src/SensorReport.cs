using System.Text;
using System.Text.Json;

namespace FanSpeed;

record SensorSummary(string Group, double? Current, double? Min, double? Mean, double? Max, int Valid);
record ControlSummary(string Group, double? Current, double? Min, double? Mean, double? Max, int Valid,
    int? Tach, string Pairing) : SensorSummary(Group, Current, Min, Mean, Max, Valid);

record SensorReport(int Span, int Slots, SensorSummary[] Temperatures, SensorSummary[] Fans, ControlSummary[] Ports);

// This is the only schema that may leave the live monitor. Never serialize the
// WebView request or a hardware Sample directly. Numbers are local to one report.
static class SensorReportFile
{
    public static string Serialize(SensorReport report, bool demo)
    {
        if (report.Span is not (60 or 180 or 300) || report.Slots < 1 || report.Slots > report.Span ||
            report.Temperatures is not { Length: <= 4096 } || report.Fans is not { Length: <= 4096 } ||
            report.Ports is not { Length: <= 4096 })
            throw new ArgumentException("采样范围无效");

        object Summary(SensorSummary row, double low, double high)
        {
            bool Valid(double? n) => n is double v && double.IsFinite(v) && v >= low && v <= high;
            if (row == null || row.Group is not ("cpu" or "gpu" or "board" or "other") ||
                row.Valid < 0 || row.Valid > report.Slots)
                throw new ArgumentException("采样来源或数量无效");

            bool empty = row.Current == null && row.Min == null && row.Mean == null && row.Max == null;
            if (row.Valid == 0 ? !empty :
                !Valid(row.Min) || !Valid(row.Max) || !Valid(row.Mean) ||
                row.Min > row.Mean || row.Mean > row.Max ||
                row.Current == null && row.Valid == report.Slots ||
                row.Current != null && (!Valid(row.Current) || row.Current < row.Min || row.Current > row.Max))
                throw new ArgumentException("读数范围无效");
            return new { row.Group, row.Current, row.Min, row.Mean, row.Max, row.Valid,
                missing = report.Slots - row.Valid };
        }

        var controls = report.Ports.Select((port, i) =>
        {
            if (port == null || port.Pairing is not ("auto" or "manual" or "demo" or "none" or "missing") ||
                port.Pairing == "demo" && !demo ||
                (port.Pairing is "none" or "missing") != (port.Tach == null) ||
                port.Tach < 1 || port.Tach > report.Fans.Length)
                throw new ArgumentException("转速配对无效");
            return new {
                channel = $"C{i+1}", tachometer = port.Tach is int r ? $"R{r}" : null,
                port.Pairing, percent = Summary(port, 0, 100)
            };
        }).ToArray();
        var output = new {
            schema = "fanspeed.sensors.v1", source = demo ? "demo" : "monitor",
            verification = "readings-only", windowSeconds = report.Span, report.Slots,
            temperatures = report.Temperatures.Select((s,i) => new { sensor = $"T{i+1}", celsius = Summary(s,-273.15,500) }),
            fans = report.Fans.Select((s,i) => new { sensor = $"R{i+1}", rpm = Summary(s,0,1000000) }),
            controls
        };
        return JsonSerializer.Serialize(output, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true });
    }

    public static void Save(string path, string json)
    {
        string target = Path.GetFullPath(path);
        if (!string.Equals(Path.GetExtension(target), ".json", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("请选择 JSON 文件");
        string stage = Path.Combine(Path.GetDirectoryName(target)!, $".fanspeed-{Guid.NewGuid():N}.tmp");
        try
        {
            using (var stream = new FileStream(stage, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                stream.Write(Encoding.UTF8.GetBytes(json));
                stream.Flush(true);
            }
            File.Move(stage, target, true);
        }
        finally { File.Delete(stage); }
    }
}
