using FanSpeed;
using static System.Console;

int checks = 0;
Check(Sampling.Delay(0) == 1000 && Sampling.Delay(310) == 690, "sampling wait includes sensor read time");
Check(Sampling.Delay(750) == 250 && Sampling.Delay(1200) == 400, "slow devices keep a rest period");
Check(Sampling.Delay(15_000) == 1000 && Sampling.Delay(long.MaxValue) == 1000, "no catch-up bursts after a pause");
void Check(bool ok, string name)
{
    if (!ok) throw new Exception(name);
    WriteLine("PASS " + name);
    checks++;
}
void Reject(Action action, string name)
{
    try { action(); }
    catch (Exception e) when (e is ArgumentException or InvalidOperationException)
    {
        Check(true, name);
        return;
    }
    throw new Exception("Accepted: " + name);
}

Rule curve = new("curve", "max", 50, [new(30, 30), new(60, 60), new(80, 100)], "test", 3);
Rule fixedRule = curve with { Mode = "fixed", Percent = 35 };
Sample Data(double? cpu = 50, double? gpu = 40) => new(
    [new("cpu","CPU","CPU","cpu",cpu), new("gpu","GPU","GPU","gpu",gpu)], [],
    [new("case","Case","Board","board",40,40,100), new("card","Card","GPU","gpu",35,20,100)]);
var fake = new Fake();
var c = new Controller(fake);
c.Tick(Data());
Check(fake.Log.Count == 0, "startup never writes");
Check(Controller.Interpolate(curve.Points, 10) == 30, "clamp cold end");
Check(Controller.Interpolate(curve.Points, 70) == 80, "linear interpolation");
Check(Controller.Interpolate(curve.Points, 99) == 100, "clamp hot end");
Reject(() => c.Apply(Data(), "case", curve with { Points = [new(50, 40),new(50, 50)] }), "reject duplicate temperature");
Reject(() => c.Apply(Data(), "case", curve with { Points = [new(40, 60),new(50, 50)] }), "reject descending duty");
Reject(() => c.Apply(Data() with { Blocked = true }, "case", fixedRule), "block concurrent control");
Reject(() => c.Apply(Data(null), "case", fixedRule), "require CPU guard");
Reject(() => c.Apply(Data(40, null), "card", fixedRule), "require GPU guard");
Reject(() => c.Apply(Data(), "bad", fixedRule), "reject missing control");
Check(fake.Log.Count == 0, "no writes after rejected commands");
c.Apply(Data(), "case", curve);
Check(fake.Log.Last() == "case 50", "mixed temperature maximum");
c.Tick(Data(48));
Check(fake.Log.Count == 1, "falling dead band");
c.Tick(Data(40, 70));
Check(fake.Log.Last() == "case 80", "immediate ramp up");
c.Apply(Data(), "case", fixedRule);
Check(fake.Log.Last() == "case 40", "respect hardware minimum");
c.Tick(Data(85));
Check(fake.Log.Last() == "case 100", "override fixed duty when hot");
c.Tick(Data(81));
Check(c.Active["case"].Hot, "hold hot state");
c.Tick(Data(79));
Check(fake.Log.Last() == "case 40", "return from hot state");
c.Tick(Data(null));
Check(fake.Log.Last() == "case auto" && c.Active.Count == 0, "release on sensor loss");
c.Apply(Data(), "card", curve with { Source = "cpu" });
c.Tick(Data(45, 87));
Check(fake.Log.Last() == "card 100", "GPU guard independent of source");
c.Tick(Data() with { Blocked = true });
Check(fake.Log.Last() == "card auto", "release on conflict");
fake.FailWrite = true;
Reject(() => c.Apply(Data(), "case", fixedRule), "report driver failure");
Check(fake.Log.Last() == "case auto" && c.Active.Count == 0, "reset after partial write");
fake.FailWrite = false;
c.Apply(Data(), "case", curve);
c.Apply(Data(), "card", curve);
fake.FailReset = true;
c.StopAll();
Check(c.PendingReset.Count == 2, "track failed resets");
fake.FailReset = false;
c.Tick(Data());
Check(c.PendingReset.Count == 0 && c.Active.Count == 0, "retry failed resets");
c.Apply(Data(), "card", fixedRule with { Percent = 80 });
for (int i = 0; i < 5; i++) c.Tick(Data());
Check(c.Active.ContainsKey("card"), "allow brief response lag");
c.Tick(Data());
Check(!c.Active.ContainsKey("card") && fake.Log.Last() == "card auto", "stop on persistent duty mismatch");
c.Apply(Data(), "card", fixedRule);
for (int i = 0; i < 10; i++) c.Tick(Data());
Check(c.Active.ContainsKey("card"), "keep control with matching feedback");
c.StopAll();
var multi = new Sample(
    [new("socket", "CPU Package", "CPU", "cpu", 67),
     new("g1", "GPU Core", "GPU A", "gpu", 49),
     new("g1hot", "Hot Spot", "GPU A", "gpu", 56),
     new("g2", "GPU Core", "GPU B", "gpu", 79)],
    [],
    [new("sys", "System", "SuperIO", "board", 55, 30, 100),
     new("left", "GPU Fan 1", "GPU A", "gpu", 45, 30, 100),
     new("right", "GPU Fan 2", "GPU A", "gpu", 45, 30, 100),
     new("other", "GPU Fan", "GPU B", "gpu", 70, 30, 100)]);
Rule gpuCurve = curve with { Source = "device" };
c.Apply(multi, "left", gpuCurve);
Check(c.Active["left"].Output == 56, "device source uses only the selected GPU, including its hot spot");
c.StopAll();
Rule full = fixedRule with { Percent = 100 };
FanSetting[] All(Rule? rule) => multi.Ports.Select(p => new FanSetting(p.Id, p.Device, rule)).ToArray();
FanSetting[] onCard = All(gpuCurve).Where(x => x.Device == "GPU A").ToArray();
fake.Log.Clear();
c.ApplyBatch(multi, All(full));
Check(c.Active.Count == 4 && c.Active.Values.All(x => x.Output == 100), "full speed on all four channels");
c.ApplyBatch(multi, onCard);
Check(c.Active["left"].Output == 56 && c.Active["right"].Output == 56 &&
      c.Active["sys"].Output == 100 && c.Active["other"].Output == 100, "one card, both fans, other devices untouched");
c.ApplyBatch(multi, onCard.Select(x => x with { Rule = null }).ToArray());
Check(c.Active.Keys.Order().SequenceEqual(["other","sys"]), "release only selected card");
var mixed = All(null);
mixed[0] = mixed[0] with { Rule = curve };
mixed[1] = mixed[1] with { Rule = fixedRule with { Percent = 75 } };
c.ApplyBatch(multi, mixed);
Check(c.Active.Count == 2 && c.Active["sys"].Output == 98 && c.Active["left"].Output == 75,
      "scene can combine automatic, curve and fixed duty");
fake.Log.Clear();
Reject(() => c.ApplyBatch(multi, []), "reject empty scope");
Reject(() => c.ApplyBatch(multi, [onCard[0],onCard[0]]), "reject duplicate port");
Reject(() => c.ApplyBatch(multi, [onCard[0],onCard[1] with { Device = "replaced" }]), "reject stale device identity");
Reject(() => c.ApplyBatch(multi, [onCard[0],onCard[1] with { Id = "gone" }]), "reject missing port");
Reject(() => c.ApplyBatch(multi, [onCard[0],onCard[1] with { Rule = full with { Percent = 101 } }]), "prevalidate every rule");
Reject(() => c.ApplyBatch(multi with { Temperatures = [multi.Temperatures[0]] }, All(full)), "no partial takeover on missing GPU sensor");
Reject(() => c.ApplyBatch(multi with { Blocked = true }, All(full)), "batch respects external controller lock");
Check(fake.Log.Count == 0 && c.Active.Count == 2, "failed preflight leaves all prior targets intact");
fake.FailOnce = "right";
Reject(() => c.ApplyBatch(multi, All(full)), "surface hardware error in middle of batch");
Check(c.Active.Count == 2 && c.Active["sys"].Output == 98 && c.Active["left"].Output == 75 &&
      !fake.Log.Any(x => x.StartsWith("other ")), "restore prior rules, leave untouched channels alone");
Check(fake.Log.Contains("right auto") && fake.Log.Contains("sys 98") && fake.Log.Contains("left 75"),
      "attempt physical rollback on all changed outputs");
c.StopAll();
fake.FailOnce = "left";
fake.FailReset = true;
Reject(() => c.ApplyBatch(multi, All(full)), "partial failure with unavailable reset");
Check(c.PendingReset.SetEquals(["sys","left"]) && c.Active.Count == 0, "record every port awaiting reset");
Reject(() => c.ApplyBatch(multi, All(full)), "block new batch during pending recovery");
fake.FailReset = false;
c.Tick(multi);
Check(c.PendingReset.Count == 0, "retry every pending reset");
c.ApplyBatch(multi, All(full));
var reportMismatch = multi with { Ports = multi.Ports.Select(p => p with { Value = p.Id=="right"?45:100 }).ToArray() };
for(int i=0;i<6;i++) c.Tick(reportMismatch);
Check(c.Active.Count == 3 && !c.Active.ContainsKey("right") && c.Warning?.Contains("GPU Fan 2") == true,
    "one bad fan is identified and released without stopping the rest");
c.StopAll();
c.ApplyBatch(multi, onCard);
c.Tick(multi with { Ports = multi.Ports.Select(p => p.Id=="left"?p with { Device="GPU B" }:p).ToArray() });
Check(!c.Active.ContainsKey("left") && c.Active.ContainsKey("right"), "changed device cannot inherit another card's command");
c.StopAll();
var clock = new TestTime();
var timed = new Controller(fake, clock);
FanSetting[] gpuFull = All(full).Where(x => x.Device == "GPU A").ToArray();
timed.Apply(multi, "left", gpuCurve);
Reject(() => timed.ApplyBatch(multi, onCard, boost: true), "timed override only accepts full speed");
timed.ApplyBatch(multi, gpuFull, boost: true);
Check(timed.BoostSeconds.Count == 2 && timed.BoostSeconds["left"] == 300, "start a five minute group boost");
clock.Seconds += 299;
timed.Tick(multi);
Check(timed.BoostSeconds["left"] == 1 && timed.Active["right"].Output == 100, "full speed until deadline");
clock.Seconds++;
timed.Tick(multi);
Check(timed.Active.Count == 1 && timed.Active["left"].Output == 56 && !timed.BoostSeconds.Any(),
      "timeout restores each channel to its previous rule or firmware");
timed.ApplyBatch(multi, gpuFull, boost: true);
timed.ApplyBatch(multi, gpuFull, boost: true);
timed.Apply(multi, "right", fixedRule);
timed.EndBoost(multi, ["left", "right"]);
Check(timed.Active["left"].Output == 56 && timed.Active["right"].Output == 35,
      "end early preserves original state across extensions and explicit overrides");
timed.ApplyBatch(multi, gpuFull, boost: true);
timed.ApplyBatch(multi, [onCard[0]]);
timed.Stop("right");
clock.Seconds += 310;
timed.Tick(multi);
Check(timed.Active.Count == 1 && timed.Active["left"].Output == 56 && !timed.BoostSeconds.Any(),
      "cancelled boosts never overwrite later changes or resurrect released channels");
timed.ApplyBatch(multi, gpuFull, boost: true);
clock.Seconds += 301;
timed.Tick(multi with { Blocked = true });
Check(timed.Active.Count == 0 && !timed.BoostSeconds.Any(), "never resume a previous curve during conflict");
timed.ApplyBatch(multi, gpuFull, boost: true);
timed.StopAll();
Check(!timed.BoostSeconds.Any(), "reset cancels all timers");
timed.ApplyBatch(multi, gpuFull, boost:true);
fake.FailOnce = "right";
Reject(()=>timed.ApplyBatch(multi,onCard),"rollback preserves timing after a failed replacement");
Check(timed.BoostSeconds.Count==2, "both boost timers restored after rollback");
clock.Seconds += 300;
timed.Tick(multi);
Check(timed.Active.Count==0, "both restored timers still expire");
var idleTray = TrayState.From(multi, timed);
Check(idleTray.Cpu == 67 && idleTray.Gpu == 79 && idleTray.GpuPorts == 3 &&
      idleTray.Ports == 4 && idleTray.Active == 0, "tray summarizes group counts and temperatures");
timed.ApplyBatch(multi, gpuFull, boost: true);
var boostTray = TrayState.From(multi, timed);
Check(boostTray.Active == 2 && boostTray.Remaining == 300, "tray shows running boost");
timed.StopAll();
Check(TrayState.From(multi with { Blocked = true },timed).Blocked, "tray respects external controller lock");
Check(TrayState.From(Data(null,null),timed).Cpu == null, "tray missing CPU sensor stays unknown");
var fanTray = TrayState.From(multi with { Fans = [
    new("a","Fan #1","board","board",1234), new("b","Fan #2","board","board",0),
    new("c","Fan #3","board","board",null),new("d","Fan","GPU","gpu",876)
] }, timed);
Check(fanTray.Spinning == 2 && fanTray.Tachometers == 4, "tray counts RPM feedback independently of control channels");
Check(Activation.Resolve(["--fans"])=="fans","taskbar opens the all-fan monitor");
Check(Activation.Resolve(["--gpu"])=="gpu" && Activation.Resolve(["--boost"])=="boost", "jump tasks route to the requested page");
Check(Activation.Resolve(["--reset"])=="show" && Activation.Resolve(["--quit"])=="show",
      "activation cannot issue hardware or process commands");
var pipeName = $"FanSpeed.Test.{Guid.NewGuid():N}";
var received = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
using (var listener = new Activation(pipeName, command => received.TrySetResult(command)))
{
    Check(Activation.Forward(pipeName,"gpu"), "second instance forwards the selected task");
    Check(received.Task.Wait(3000) && received.Task.Result=="gpu", "existing instance receives the task");
    Check(!Activation.Forward(pipeName,"reset"), "reject unlisted operations");
}
var navigation = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
using (var listener = new Activation(pipeName, command => navigation.TrySetResult(command)))
{
    // A taskbar client must only need read access, even if the monitor is elevated.
    using var reader = new System.IO.Pipes.NamedPipeClientStream(".", pipeName + ".gpu",
        System.IO.Pipes.PipeDirection.In, System.IO.Pipes.PipeOptions.Asynchronous);
    reader.Connect(1200);
    Check(navigation.Task.Wait(2500) && navigation.Task.Result=="gpu", "read-only task selects the fixed route");
    Check(reader.CanRead && !reader.CanWrite, "task activation requires read access only");
    Check(reader.ReadByte() == -1, "task navigation completes without relying on a buffered reply");
    Check(!Activation.Forward(pipeName, "gpu.extra"), "task name cannot alter the route");
}
var visits = new System.Collections.Concurrent.ConcurrentQueue<string>();
using (var listener = new Activation(pipeName, visits.Enqueue))
{
    var destinations = Enumerable.Repeat(new[] { "show","fans","modes","gpu","full","boost","home","curve","settings" },15)
        .SelectMany(x=>x).ToArray();
    Check(destinations.All(route => Activation.Forward(pipeName, route)), "repeated task activations are accepted");
    Check(SpinWait.SpinUntil(() => visits.Count == destinations.Length, 2000) &&
          destinations.Distinct().All(r => visits.Count(v => v == r) == 15), "no repeated task activation is lost");
}
{
    var stats = new SensorSummary("gpu", 60, 40, 50, 60, 2);
    var port = new ControlSummary("gpu", 60, 40, 50, 60, 2, 2, "manual");
    var report = new SensorReport(60, 3, [stats], [stats,stats], [port]);
    string json = SensorReportFile.Serialize(report, demo:true);
    using var parsed = System.Text.Json.JsonDocument.Parse(json);
    var fields = parsed.RootElement;
    Check(fields.GetProperty("source").GetString()=="demo" && fields.GetProperty("slots").GetInt32()==3,
        "demo labelled and sample count retained");
    var c1 = fields.GetProperty("controls")[0];
    Check(c1.GetProperty("channel").GetString()=="C1" && c1.GetProperty("tachometer").GetString()=="R2",
        "independent control and tachometer numbers");
    Check(fields.GetProperty("fans")[0].GetProperty("rpm").GetProperty("missing").GetInt32()==1, "export counts missing samples");
    Check(!json.Contains("private") && !json.Contains("device") && !json.Contains("rule"), "only aggregate fields exported");
    Reject(()=>SensorReportFile.Serialize(report with { Ports=[port with { Tach=3 }] },false),"reject unknown tachometer");
    Reject(()=>SensorReportFile.Serialize(report with { Ports=[port with { Pairing="private" }] },false),"reject unknown pairing");
    Reject(()=>SensorReportFile.Serialize(report with { Temperatures=[stats with { Group="private" }] },false),"reject custom label");
    Reject(()=>SensorReportFile.Serialize(report with { Slots=0 },false),"reject empty range");
    Reject(()=>SensorReportFile.Serialize(report with { Fans=[stats with { Valid=4 }] },false),"reject impossible count");
    Reject(()=>SensorReportFile.Serialize(report with { Fans=[stats with { Mean=double.NaN }] },false),"reject non-finite readings");
    Reject(()=>SensorReportFile.Serialize(report with { Ports=[port with { Max=101 }] },false),"reject out of range controls");
    Reject(()=>SensorReportFile.Serialize(report with { Fans=[stats with { Valid=0 }] },false),"reject missing/readable mismatch");
    var empty = new SensorSummary("other", null, null, null, null, 0);
    Check(SensorReportFile.Serialize(report with { Ports=[], Fans=[empty] },false).Contains("monitor"),
        "monitor-only device with a missing sample");
    string dir = Directory.CreateTempSubdirectory("FanSpeed-tests").FullName;
    try {
        var path = Path.Combine(dir,"telemetry.json");
        File.WriteAllText(path,"original");
        SensorReportFile.Save(path,json);
        Check(File.ReadAllText(path)==json && Directory.GetFiles(dir).Length==1,"atomic report save with no staging file left");
    } finally {
        File.Delete(Path.Combine(dir,"telemetry.json"));
        Directory.Delete(dir);
    }
}
WriteLine($"{checks} checks passed");

sealed class TestTime : TimeProvider
{
    public long Seconds;
    public override long TimestampFrequency => 1;
    public override long GetTimestamp() => Seconds;
}

sealed class Fake : IOutput
{
    public List<string> Log { get; } = [];
    public bool FailWrite, FailReset;
    public string? FailOnce;
    public void Write(string id, int duty)
    {
        Log.Add($"{id} {duty}");
        if (FailOnce == id)
        {
            FailOnce = null;
            throw new InvalidOperationException("simulated mid-batch error");
        }
        if (FailWrite) throw new InvalidOperationException();
    }
    public void Release(string id)
    {
        if (FailReset) throw new InvalidOperationException();
        Log.Add($"{id} auto");
    }
}
