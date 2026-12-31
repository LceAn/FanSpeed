using System.Runtime.InteropServices;

namespace FanSpeed;

// Taskbar Jump Lists belong to Explorer. Register navigation links under the
// current process's implicit AppID, preserving the user's existing shortcut.
static class JumpTasks
{
    static readonly (string Command, string Title)[] Tasks =
    [
        ("fans", "风扇总览"),
        ("modes", "快捷模式"),
        ("full", "全部风扇全速 · 100%…"),
        ("gpu", "调节显卡风扇"),
        ("boost", "全速 5 分钟…"),
        ("home", "查看仪表盘"),
        ("curve", "单独调节风扇")
    ];

    public static bool TryInstall(bool preview)
    {
        var owned = new Stack<object>();
        T Create<T>(string id)
        {
            object item = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid(id), true)!)!;
            owned.Push(item);
            return (T)item;
        }

        try
        {
            var list = Create<IDestinationList>("77f10cf0-3db5-4966-b520-b7c54fd35ed6");
            var links = Create<ICollection>("2d3468c1-36a7-43b6-ac24-d3f02fd9607a");
            var title = new PropertyKey(new Guid("F29F85E0-4FF9-1068-AB91-08002B27B3D9"), 2);
            foreach (var (command, caption) in Tasks)
            {
                string arg = "--" + command;
                if (Activation.Resolve([arg]) != command) return false;
                var link = Create<ILink>("00021401-0000-0000-c000-000000000046");
                link.SetPath(Application.ExecutablePath);
                link.SetWorkingDirectory(AppContext.BaseDirectory);
                link.SetArguments(arg);
                link.SetIconLocation(TaskIcons.Location(command, preview), 0);
                link.SetDescription(caption);
                var properties = (IProperties)link;
                var value = new PropVariant { Type = (ushort)VarEnum.VT_LPWSTR, Text = Marshal.StringToCoTaskMemUni(caption) };
                try
                {
                    properties.SetValue(ref title, ref value);
                    properties.Commit();
                }
                finally { Marshal.FreeCoTaskMem(value.Text); }
                links.AddObject(link);
            }
            links.GetCount(out var count);
            if (count != Tasks.Length) return false;
            Guid arrayId = new("92CA9DCD-5622-4bba-A805-5E9F541BD8C9");
            list.BeginList(out _, ref arrayId, out var removed);
            if (removed != null) owned.Push(removed);
            bool committed = false;
            try
            {
                list.AddUserTasks(links);
                if (!preview)
                {
                    list.CommitList();
                    committed = true;
                }
            }
            finally { if (!committed) list.AbortList(); }
            Console.WriteLine($"Jump List: {count} tasks {(preview ? "validated" : "installed")}");
            return true;
        }
        catch (Exception ex) when (ex is COMException or UnauthorizedAccessException or InvalidCastException or ArgumentException)
        {
            // Some Windows policies disable Jump Lists. Tray and fan control remain independent.
            Console.Error.WriteLine($"Jump List unavailable: {ex.Message} (0x{ex.HResult:X8})");
            return false;
        }
        finally { foreach (var item in owned) Marshal.ReleaseComObject(item); }
    }

    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    readonly record struct PropertyKey(Guid Format, uint Id);

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    struct PropVariant
    {
        [FieldOffset(0)] public ushort Type;
        [FieldOffset(8)] public IntPtr Text;
    }

    // shobjidl_core.h / objectarray.h / propsys.h. Unused slots preserve COM vtable order.
    [ComImport, Guid("6332debf-87b5-4670-90c0-5e57b408a49e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDestinationList
    {
        void SetAppID([MarshalAs(UnmanagedType.LPWStr)] string id);
        void BeginList(out uint max, ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object removed);
        void AppendCategory();
        void AppendKnownCategory();
        void AddUserTasks(ICollection tasks);
        void CommitList();
        void GetRemovedDestinations();
        void DeleteList();
        void AbortList();
    }

    [ComImport, Guid("5632b1a4-e38a-400a-928a-d4cd63230295"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICollection
    {
        void GetCount(out uint count);
        void GetAt();
        void AddObject([MarshalAs(UnmanagedType.IUnknown)] object item);
    }

    [ComImport, Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IProperties
    {
        void GetCount();
        void GetAt();
        void GetValue();
        void SetValue(ref PropertyKey key, ref PropVariant value);
        void Commit();
    }

    [ComImport, Guid("000214f9-0000-0000-c000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ILink
    {
        void GetPath();
        void GetIDList();
        void SetIDList();
        void GetDescription();
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string text);
        void GetWorkingDirectory();
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string directory);
        void GetArguments();
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string arguments);
        void GetHotkey();
        void SetHotkey();
        void GetShowCmd();
        void SetShowCmd();
        void GetIconLocation();
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
        void SetRelativePath();
        void Resolve();
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string path);
    }
}
