using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;

namespace FanSpeed;

// Each route has a read-only endpoint. A client can request one fixed page by
// opening it, but can never send bytes, settings or driver commands to the UI.
public sealed class Activation : IDisposable
{
    static readonly string[] Routes = ["show", "modes", "gpu", "full", "boost", "home", "curve", "settings"];
    readonly CancellationTokenSource stop = new();
    readonly Task listening;

    public Activation(string pipeName, Action<string> callback) =>
        listening = Task.WhenAll(Routes.Select(route => Listen(pipeName, route, callback, stop.Token)));

    public static string Resolve(string[] args) =>
        Routes.FirstOrDefault(route => args.Contains("--" + route)) ?? "show";

    public static bool Forward(string pipeName, string command)
    {
        if (!Routes.Contains(command)) return false;
        try
        {
            using var pipe = new NamedPipeClientStream(".", pipeName + "." + command, PipeDirection.In,
                PipeOptions.Asynchronous, TokenImpersonationLevel.Anonymous);
            using var deadline = new CancellationTokenSource(2500);
            pipe.Connect(2000);
            var ack = new byte[1];
            return pipe.ReadAsync(ack.AsMemory(), deadline.Token).AsTask().GetAwaiter().GetResult() == 1 && ack[0] == 1;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or TimeoutException or OperationCanceledException)
        {
            return false;
        }
    }

    static NamedPipeServerStream Open(string name)
    {
        if (!OperatingSystem.IsWindows()) throw new PlatformNotSupportedException();
        // CurrentUserOnly also requires matching elevation. Explorer is usually
        // unelevated. Restrict access to this account on the local machine.
        using var identity = WindowsIdentity.GetCurrent();
        var user = identity.User ?? throw new UnauthorizedAccessException();
        var acl = new PipeSecurity();
        acl.SetOwner(user);
        acl.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid, null),
            PipeAccessRights.FullControl, AccessControlType.Deny));
        acl.AddAccessRule(new PipeAccessRule(user, PipeAccessRights.Read | PipeAccessRights.Synchronize, AccessControlType.Allow));
        return NamedPipeServerStreamAcl.Create(name, PipeDirection.Out, 1, PipeTransmissionMode.Byte,
            PipeOptions.Asynchronous | PipeOptions.FirstPipeInstance, 0, 1, acl);
    }

    static async Task Listen(string name, string route, Action<string> callback, CancellationToken token)
    {
        byte[] ack = [1];
        try
        {
            using var server = Open(name + "." + route);
            while (!token.IsCancellationRequested)
            {
                await server.WaitForConnectionAsync(token).ConfigureAwait(false);
                try
                {
                    if (!token.IsCancellationRequested)
                    {
                        callback(route);
                        await server.WriteAsync(ack.AsMemory(), token).ConfigureAwait(false);
                    }
                }
                catch (IOException) { }
                finally { server.Disconnect(); }
            }
        }
        catch (OperationCanceledException) when (token.IsCancellationRequested) { }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine("Task activation unavailable: " + ex.Message);
        }
    }

    public void Dispose()
    {
        stop.Cancel();
        listening.GetAwaiter().GetResult();
        stop.Dispose();
    }
}
