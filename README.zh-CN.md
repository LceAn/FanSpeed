# FanSpeed

[![Windows](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml/badge.svg)](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4.svg)

[English](README.md) · 简体中文

一个独立的 Windows 风扇控制台。实时查看 CPU、GPU 温度和风扇转速，给每个通道单独设置固定占空比或温控曲线。

[下载 Windows x64 便携版](https://github.com/LceAn/FanSpeed/releases/latest) · [查看源码](https://github.com/LceAn/FanSpeed) · [反馈兼容性问题](https://github.com/LceAn/FanSpeed/issues)

![浅色仪表盘，使用演示数据](docs/dashboard.png)

## 快速开始

1. 从 Release 下载 `FanSpeed-v0.1.0-win-x64.zip`，解压后运行 `FanSpeed.exe`。程序包含 .NET 10 桌面运行时，还需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
2. 首次启动只监测。看不到 CPU 温度或主板通道时，可以退出后以管理员身份重新打开。硬件是否支持调速取决于主板、显卡、固件及驱动。
3. 打开「风扇控制」，按实际接线选择控制通道和转速传感器。两者编号可能不同。转速配对仅用于显示，没有配对的通道显示「—」。
4. 退出其他调速工具，再选择温度源和策略。点击「保存到本机」会保留参数。点击「应用设置」并确认后才会发送调速指令。检查实际转速和温度是否符合预期。
5. 「恢复自动」释放当前通道。「设置 → 恢复全部」或托盘菜单可释放所有已接管通道。正常退出也会请求恢复硬件默认控制。开启关闭到托盘后，需要使用托盘中的「退出」。

程序不会读取或迁移其他风扇工具的配置。应用偏好保存在 `%LOCALAPPDATA%\FanSpeed`。每次启动都需要手动应用调速策略。

## 温度与控制

![温控曲线编辑器](docs/curve.png)

- 提供静音、均衡、性能三组起点。拖动六个节点或输入数值即可编辑。节点之间线性插值，超出范围采用最近端点。降温回差可设为 0–6 °C。
- 仪表盘优先显示 CPU Package / Core Max 和 GPU Core 等读数。曲线的「CPU / GPU 最高温度」会选取可用 CPU 和 GPU 绝对温度中的最大值，可能包含显卡热点。单独选择其他温度源时，主板通道仍检查 CPU，显卡通道仍检查对应显卡。
- 固定转速指固定占空比，并非闭环恒定 RPM。下限取 30% 与设备下限中的较高者，实际起转值因风扇而异。请先确认最低稳定转速，不要将未确认用途的接口当作风扇调节。
- 所选温度或保护温度达到 85 °C 时请求 100% 输出，降至 80 °C 以下时退出高温状态。这些值是软件默认值，不能替代硬件温度保护。
- 缺少必要温度、读数持续偏离目标、出现控制冲突或驱动异常时，程序尝试释放通道。占空比反馈连续 6 次缺失或与上一条指令相差超过 8 个百分点，会触发释放。
- 程序检测到 FanControl 或其服务时会锁定写入。其他控制工具仍需自行关闭。驱动可能忽略命令，进程被强制结束时也可能来不及复位。若控制未能恢复，请检查风扇并重启机器。

![深色仪表盘，使用演示数据](docs/dark.png)

## 开发与验证

使用 Windows x64、.NET 10 SDK 和 PowerShell 7。Web 界面作为资源嵌入可执行文件，运行时无需本地服务器或 Node.js。

```powershell
dotnet run --project src -- --demo
dotnet run --project tests -c Release
./scripts/Package.ps1
```

- `FanSpeed.exe --demo` 使用独立的模拟后端，可以试用编辑、应用和恢复操作。
- `FanSpeed.exe --probe | Out-String` 只读采样，向标准输出写入 JSON 后退出。结果可能包含设备名称，分享前请检查。
- `FanSpeed.exe --capture | Out-String` 在演示后端跑 WebView2 界面测试，并在当前目录生成截图。建议在空目录执行。
- 发布产物位于 `artifacts/`。校验时将 `Get-FileHash <ZIP路径> -Algorithm SHA256` 的结果与 Release 附带的 `.sha256` 文件对照。

首版覆盖 LibreHardwareMonitor 暴露的 Super I/O 和部分显卡风扇通道。不同机型上的真实写入与复位需要分别验证。截图全部来自演示模式。

## 开源

原始代码按 [MIT](LICENSE) 发布。硬件访问使用 [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)，依赖说明见 [THIRD-PARTY.md](THIRD-PARTY.md)。功能设计参考 [Fan Control](https://getfancontrol.com/)，桌面布局参考 [FlClash](https://github.com/concord-net/FlClash)。本项目独立开发。

[更新日志](CHANGELOG.md) · [维护计划](ROADMAP.md)
