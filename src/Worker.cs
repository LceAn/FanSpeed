using System.Collections.Concurrent;
using System.Text.Json;

namespace FanSpeed;

record Request(string Action, string Id = "", Rule? Rule = null);

sealed class Worker(Action<string> post, bool demo, bool capture) : IDisposable
{
    readonly BlockingCollection<Request> queue = new();
    Task? thread;
    public bool ResetFailed { get; private set; }
    public void Start() => thread = Task.Factory.StartNew(Loop, TaskCreationOptions.LongRunning);
    public void Send(Request request)
    {
        if (!queue.IsAddingCompleted) queue.TryAdd(request);
    }
    void Publish(object state) => post(JsonSerializer.Serialize(state, Program.Json));

    void Loop()
    {
        IHardwareSource? source = null;
        Controller? controller = null;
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
                    while (!queue.IsCompleted)
                    {
                        if (request?.Action == "scan") break;
                        if (request?.Action == "stop") controller.Stop(request.Id);
                        if (request?.Action == "reset") controller.StopAll();
                        var sample = source.Read();
                        controller.Tick(sample);
                        string? message = null;
                        if (request?.Action == "apply" && request.Rule != null)
                        {
                            try
                            {
                                controller.Apply(sample, request.Id, request.Rule);
                                message = demo ? "已应用到演示通道" : "已向硬件发送调速指令";
                            }
                            catch (Exception ex) { message = ex.Message; }
                        }
                        Publish(new
                        {
                            sample, controller.Active, message, controller.Warning,
                            pending = controller.PendingReset.Count, demo, capture, admin = Program.Admin, history
                        });
                        history.Clear();
                        queue.TryTake(out request, capture ? Timeout.Infinite : 1000);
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
