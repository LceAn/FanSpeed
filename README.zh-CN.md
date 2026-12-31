# FanSpeed

[![Windows](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml/badge.svg)](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4.svg)

[English](README.md) · 简体中文

Windows 上的风扇监测与调速工具。在一个页面看所有风扇的实时转速，也能给整机切换散热模式、只调显卡或给单个通道画温控曲线。

[下载 Windows x64 便携版](https://github.com/LceAn/FanSpeed/releases/latest) · [查看源码](https://github.com/LceAn/FanSpeed) · [反馈兼容性问题](https://github.com/LceAn/FanSpeed/issues)

![风扇总览，蓝色 CPU 散热器、绿色显卡风扇与橙色机箱风扇](docs/fans.png)

## 开始使用

1. 从 Release 下载 `FanSpeed-v0.3.0-win-x64.zip`，解压并运行 `FanSpeed.exe`。程序自带 .NET 10 桌面运行时，系统还需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
2. 每次启动只监测。看不到 CPU 温度或主板通道时，可以退出后以管理员身份重新打开。建议先通过 `FanSpeed.exe --demo` 体验所有操作，演示模式使用独立的模拟设备。
3. 调速前请退出其他风扇控制工具，核对接线和最低稳定转速。主板接口可能接了水泵，也可能没有连接风扇。只想调部分接口时用「自选通道」。
4. 在「快捷模式」顶部选择范围，点击模式卡，核对通道和目标后点「确认应用」。拖动滑块、切换范围和保存组合都不会向硬件写入。
5. 查看「通道状态」中的硬件读数和控制目标。点击「恢复自动」将所选范围交回硬件。「设置 → 恢复全部」和托盘的「恢复全部自动控制」会释放全部接管通道。

## 一眼看全风扇

启动后默认打开「风扇总览」。每个转速传感器各有一张卡片，扇叶随读数变化，动画速度仅作示意。悬停在近 60 秒的趋势线上可以看最低、最高 RPM 和有效秒数。顶部会分开显示各颗 CPU 和各张显卡的温度。「设置 → 启动页面」可切回快捷模式。

| 卡片上的信息 | 含义 |
| --- | --- |
| 蓝色散热片、绿色导风罩、橙色网孔 | 分别表示 CPU、显卡、机箱。用途不明的主板接口保留 `Fan #1` 等原名，使用淡紫色。 |
| 零转速 | 本次读数是 0 RPM，可能是停转或空接口。 |
| 无读数、已离线 | 前者表示本次没有有效值，后者表示此前存在的传感器暂时消失。两者都显示 —，曲线留空。重新扫描会刷新列表。 |
| 未配对、仅测速 | 转速与控制通道可能编号不同。未关联的控制接口单独列在下方，百分比为占空比。只有控制通道的设备也会显示卡片。 |

点「整理风扇」可以批量标注位置和显示名称。名称留空会保留原名，位置选「自动」可恢复初始分类。确认接线后再展开「关联转速与控制通道」手动配对。标注保存在本机，配对用于显示读数。点击已配对卡片的「调节」会打开对应的单通道编辑器。

![同一窗口整理所有风扇的用途、名称和转速关联](docs/organize.png)

硬件采样较慢时，趋势图会切换为短柱。每根柱代表有读数的一秒，缺失的秒数留空。

[深色风扇总览](docs/fans-dark.png) · [主板原名与慢速采样示例](docs/board.png)

## 选一个模式

![快捷模式，主板使用均衡曲线，显卡保持 75%](docs/modes.png)

| 想做什么 | 在「快捷模式」里这样操作 |
| --- | --- |
| 整机持续全速 | 全部风扇 → 全速 → 确认应用，目标为 100% |
| 打完游戏快速降温 | 全部风扇 → 全速 5 分钟，到时或提前结束时恢复各通道之前的规则或硬件自动控制 |
| 显卡风扇一起调到 75% | 显卡风扇 → 75% → 应用到显卡风扇，主板保持原样 |
| 日常使用或高负载 | 选好范围，点静音、均衡或性能。主板跟随 CPU / GPU 最高温度，显卡跟随各自的最高温度 |
| 给几路风扇单独调速 | 自选通道 → 勾选目标，然后点模式卡或设置统一转速 |
| 以后复用混合设置 | 先分别设好主板和显卡，点「保存当前组合」命名。下次从「我的组合」选择并确认即可 |

![同时调节同一显卡上的两个驱动通道](docs/gpu.png)

- 「显卡风扇」包含驱动开放的所有显卡调速通道。多张显卡可以进一步选定某张卡。一张卡上的多个实体风扇可能共用一个通道，实际能力取决于驱动和固件。
- 百分比表示目标占空比，实际 RPM 随风扇而异。最低输出取 30% 与设备下限中的较高者。一个显卡控制通道只对应一个同卡转速读数时会自动配对。主板编号可能错位，可在「风扇控制」中手动配对，配对只影响显示。
- 组合记录保存时整机各通道的规则，包括交给硬件自动管理的通道。连接的设备或通道发生变化时，请检查后重新保存。临时全速期间不保存组合。单独改动某个通道会取消该通道的计时。
- 偏好、单通道参数和组合保存在 `%LOCALAPPDATA%\FanSpeed`，每次重启都需要手动应用调速策略。程序不会读取其他调速工具的配置。

## 任务栏与托盘

右键点击**任务栏上的窗口图标**，可从 Windows 跳转列表直达风扇总览、快捷模式、全部风扇全速、显卡风扇、全速 5 分钟、仪表盘和单独调节。跳转列表的外观与可用性取决于 Windows 设置。全速操作会先打开确认窗口。

右键点击**通知区域的托盘图标**，可查看运转路数、实时温度和接管状态，或打开总览、切换模式、恢复自动和退出。菜单跟随应用主题。打开「关闭时最小化到托盘」后，关闭窗口会继续调速，需要从托盘或设置里退出。

| 浅色 | 深色 |
| --- | --- |
| ![浅色托盘菜单](docs/tray.png) | ![深色托盘菜单](docs/tray-dark.png) |

## 精细调节与硬件保护

![独立曲线编辑器](docs/curve.png)

- 点击通道行进入「风扇控制」。可设置固定占空比，也可以拖动六个温控节点或输入数值。节点之间线性插值，超出范围采用最近端点。降温回差可设为 0–6 °C。「保存到本机」只保存参数，「应用设置」并确认后才开始接管。
- 仪表盘优先显示 CPU Package / Core Max 和 GPU Core 等读数。曲线选择「CPU / GPU 最高温度」时会取所有可用 CPU 和 GPU 绝对温度中的最大值，可能包含显卡热点。自定义温度源时，主板通道仍检查 CPU，显卡通道仍检查对应显卡。
- 所选温度或保护温度达到 85 °C 时请求 100% 输出，降至 80 °C 以下时退出高温状态。这是软件保护，实际工作温度请参照设备厂商说明。
- 批量命令在写入前统一检查设备、温度源和调速范围。驱动逐路写入，中途报错时程序尝试恢复此前设置。若占空比读数连续 6 次缺失或与上一条指令偏差超过 8 个百分点，程序尝试释放相应通道。
- 程序检测到 FanControl 或其服务时会锁定写入。缺少必要温度、出现控制冲突或驱动异常时会尝试释放接管。正常退出会请求恢复硬件默认控制。驱动可能忽略指令，进程被强制结束时也可能来不及复位。若自动控制未恢复，请检查风扇并重启机器。

![深色快捷模式](docs/modes-dark.png)

[浅色仪表盘](docs/dashboard.png) · [深色仪表盘](docs/dark.png)

## 检查读数与分享采样

打开「传感器」，查看近 1、3 或 5 分钟的当前值、最低值、平均值、最高值与有效秒数。
转速为 0 时仍计入统计。缺失的秒数会在趋势图上留空，可勾选「仅看缺读」排查。重新扫描后重新计时。

点击「脱敏报告」固定一份预览，核对后选择「保存 JSON」。导出包含三类读数的汇总，也包含被筛选隐藏的行。
`T1` 表示温度，`R2` 表示转速，`C1` 表示控制通道。编号仅在这份报告中有效，按配对栏核对对应关系。
报告省略设备名称、硬件路径、原始编号和已保存的调速规则。演示报告标记为 `demo`。
报告只反映采样，调速和恢复自动控制仍需分别验证。`--probe` 原始输出仍可能包含设备标识。

![演示设备的脱敏报告预览](docs/sensor-report.png)

## 开发与验证

使用 Windows x64、.NET 10 SDK 和 PowerShell 7，JavaScript 测试使用 Node.js 22 或更高版本。Web 界面内嵌在程序中，运行时无需本地服务器或 Node.js。

```powershell
dotnet run --project src -- --demo
node --test tests/modes.test.cjs tests/fans.test.cjs
dotnet run --project tests -c Release
./scripts/Package.ps1
```

- `FanSpeed.exe --fans` 打开风扇总览。若程序已启动，将在原窗口中切换。
- `FanSpeed.exe --probe | Out-String` 进行只读采样，向标准输出写入 JSON 后退出。结果可能包含设备名称，分享前请检查。
- `FanSpeed.exe --capture | Out-String` 使用演示后端执行 WebView2、原生托盘和跳转列表测试，在当前目录生成截图、演示采样报告和任务图标。建议在空目录执行。
- 发布产物位于 `artifacts/`。校验时将 `Get-FileHash <ZIP路径> -Algorithm SHA256` 的结果与 Release 附带的 `.sha256` 文件对照。

硬件支持范围包括 LibreHardwareMonitor 暴露的 Super I/O 和部分显卡风扇通道。不同机型上的真实写入与复位需要分别验证。本页截图全部来自演示模式。

## 开源与设计参考

原始代码按 [MIT](LICENSE) 发布。硬件访问使用 [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)，依赖说明见 [THIRD-PARTY.md](THIRD-PARTY.md)。

单通道调节参考 [Fan Control](https://getfancontrol.com/)，桌面布局参考 [FlClash](https://github.com/concord-net/FlClash)。组合和共享曲线的交互参考 [CoolerControl Modes](https://docs.coolercontrol.org/cooling/modes) 与 [Profiles](https://docs.coolercontrol.org/cooling/profiles)，预设与自定义并存的设计参考 [G-Helper](https://github.com/seerge/g-helper)，显卡风扇操作参考 [LACT](https://github.com/ilya-zlobintsev/LACT)。界面、图标和控制逻辑均独立实现。

[更新日志](CHANGELOG.md) · [维护计划](ROADMAP.md)
