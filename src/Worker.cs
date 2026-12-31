using System.Collections.Concurrent;
using System.Text.Json;

namespace FanSpeed;

record Request(string Action, string Id = "", Rule? Rule = null, FanSetting[]? Items = null, bool Boost = false, SensorReport? Report = null);

sealed class Worker(Action<string, TrayState?> post, bool demo, bool capture) : IDisposable
{
    readonly BlockingCollection<Request> queue = new();
    Task? thread;
    public bool ResetFailed { get; private set; }
    public void Start() => thread = Task.Factory.StartNew(Loop, TaskCreationOptions.LongRunning);
    public void Send(Request request)
    {
        if (!queue.IsAddingCompleted) queue.TryAdd(request);
    }
    void Publish(object state, TrayState? info = null) => post(JsonSerializer.Serialize(state, Program.Json), info);

    void Loop()
    {
        IHardwareSource? source = null;
        Controller? controller = null;
        int session = 0;
        void Close()
        {
            controller?.StopAll();
            ResetFailed |= controller?.PendingReset.Count > 0;
            try { source?.Dispose(); }
            catch { ResetFailed = true; }
            source = null;
            controller = null;
        }
        try
        {
            while (!queue.IsCompleted)
            {
                try
                {
                    source = demo ? new DemoSource() : new MonitorSource();
                    controller = new Controller(source);
                    List<Sample> history = [];
                    if (demo)
                        for (var i = 0; i < 60; i++) history.Add(source.Read());
                    Request? request = null;
                    session++;
                    var clock = System.Diagnostics.Stopwatch.StartNew();
                    // The isolated screenshot backend advances on request, one simulated second per frame.
                    long captureFrame = 0;
                    while (!queue.IsCompleted)
                    {
                        if (request?.Action == "scan") break;
                        var frameStart = clock.ElapsedMilliseconds;
                        if (request?.Action == "stop") controller.Stop(request.Id);
                        if (request?.Action == "reset") controller.StopAll();
                        var sample = source.Read();
                        controller.Tick(sample);
                        string? message = null;
                        string? completed = null;
                        if (request?.Action is "batch" or "endBoost")
                        {
                            completed = request.Id;
                            try
                            {
                                var items = request.Items ?? [];
                                if (request.Action == "endBoost")
                                {
                                    controller.EndBoost(sample, items.Select(x => x.Id));
                                    message = controller.Warning ?? "已结束临时全速";
                                }
                                else
                                {
                                    controller.ApplyBatch(sample, items, request.Boost);
                                    message = items.All(x => x.Rule == null)
                                        ? $"已请求 {items.Length} 个通道恢复自动控制"
                                        : demo ? $"已切换 {items.Length} 个演示通道" : $"已向 {items.Length} 个通道发送指令";
                                }
                                if (controller.PendingReset.Count > 0) message = "部分通道复位失败，正在重试。";
                            }
                            catch (Exception ex) { message = ex.Message; }
                        }
                        if (request?.Action == "apply" && request.Rule != null)
                        {
                            try
                            {
                                controller.Apply(sample, request.Id, request.Rule);
                                message = demo ? "已应用到演示通道" : "已向硬件发送调速指令";
                            }
                            catch (Exception ex) { message = ex.Message; }
                        }
                        // Simulator writes are instantaneous. Real drivers report the measured
                        // duty on the next poll, independently of the requested percentage.
                        if (source is DemoSource simulator) sample = simulator.ReadBack();
                        Publish(new
                        {
                            sample, controller.Active, controller.BoostSeconds, message, completed, controller.Warning,
                            pending = controller.PendingReset.Count, demo, capture, admin = Program.Admin, history,
                            session, elapsedMs = capture ? captureFrame++ * 1000 : clock.ElapsedMilliseconds
                        }, TrayState.From(sample, controller));
                        history.Clear();
                        queue.TryTake(out request, capture ? Timeout.Infinite : Sampling.Delay(clock.ElapsedMilliseconds - frameStart));
                    }
                }
                catch (Exception ex)
                {
                    Close();
                    Publish(new { error = ex.Message, demo, pending = ResetFailed ? 1 : 0 });
                    if (ResetFailed) return;
                    while (!queue.IsCompleted && queue.TryTake(out var next, Timeout.Infinite))
                        if (next.Action == "scan") break;
                }
                finally { Close(); }
                if (ResetFailed)
                {
                    Publish(new { error = "扫描已停止，请检查风扇并重启电脑。", demo, pending = 1 });
                    break;
                }
            }
        }
        finally { Close(); }
    }

    public void Dispose()
    {
        queue.CompleteAdding();
        thread?.GetAwaiter().GetResult();
        queue.Dispose();
    }
}
