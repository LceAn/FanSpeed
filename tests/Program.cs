using FanSpeed;
using static System.Console;

int checks = 0;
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
WriteLine($"{checks} checks passed");

sealed class Fake : IOutput
{
    public List<string> Log { get; } = [];
    public bool FailWrite, FailReset;
    public void Write(string id, int duty)
    {
        Log.Add($"{id} {duty}");
        if (FailWrite) throw new InvalidOperationException();
    }
    public void Release(string id)
    {
        if (FailReset) throw new InvalidOperationException();
        Log.Add($"{id} auto");
    }
}
