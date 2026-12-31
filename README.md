# FanSpeed

[![Windows](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml/badge.svg)](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4.svg)

English · [简体中文](README.zh-CN.md)

FanSpeed shows live fan speeds and CPU and GPU temperatures together on Windows. Switch the whole PC to a preset, adjust just the graphics card, or draw a custom curve for each channel. The app interface is in Simplified Chinese.

[Download for Windows x64](https://github.com/LceAn/FanSpeed/releases/latest) · [Source](https://github.com/LceAn/FanSpeed) · [Report a compatibility issue](https://github.com/LceAn/FanSpeed/issues)

![Fan overview with a blue CPU cooler, two green GPU fans and three orange case fans](docs/fans.png)

## Quick start

1. Download `FanSpeed-v0.3.0-win-x64.zip` from Releases, extract it and run `FanSpeed.exe`. The package includes the .NET 10 Desktop Runtime. Install the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if needed.
2. FanSpeed starts in monitoring mode. If CPU temperatures or motherboard channels are missing, exit and try running as administrator. Control support depends on the motherboard, graphics card, firmware and drivers.
3. Exit other fan utilities. Check the wiring and the minimum stable speed for each fan. Some motherboard headers can be unused or connected to pumps. Use Custom selection (自选通道) to exclude them.
4. On Quick modes (快捷模式), select a group, choose a preset, review the channels and confirm. Check the measured values against the requested duty. Moving a slider or switching tabs leaves the hardware alone.
5. Restore automatic control (恢复自动) releases the selected group. Use Settings → Restore all (设置 → 恢复全部) or the tray menu to release every channel. A normal exit also requests a return to hardware control. If closing the window minimizes it to the tray, choose Exit (退出) from the tray menu.

FanSpeed stores preferences in `%LOCALAPPDATA%\FanSpeed`. It leaves other fan utilities’ settings alone. Apply your policy manually each time you start the app.

## Read all fans at once

The default view (风扇总览) shows a card for each RPM sensor and separate temperatures for each CPU and GPU. Rotor motion gives a relative indication of speed. Hover over a 60-second trend to see the lowest and highest RPM and the number of valid seconds. Choose Settings → Startup page (设置 → 启动页面) to start on Quick modes instead.

| On the card | Meaning |
| --- | --- |
| Blue fins, green shroud, orange mesh | CPU, GPU and case fans respectively. Unidentified motherboard headers keep names such as `Fan #1` and use a violet card. |
| 零转速 | The sensor reported 0 RPM. The fan may be idle or the header unused. |
| 无读数, 已离线 | The sensor returned no valid reading or disappeared. A dash replaces the speed and the chart shows a gap. Rescan to refresh the list. |
| 未配对, 仅测速 | The tachometer and control can have different numbers. Unpaired outputs appear separately with their duty readings. Devices exposing only controls get cards without RPM values. |

Open Organize fans (整理风扇) to set locations and display names in one place. Leave a name blank to retain its original label or choose 自动 to restore automatic classification. Expand 关联转速与控制通道 to link sensors to outputs after verifying the wiring. Labels stay local and links only affect the displayed readings. On a paired card, 调节 opens the individual editor.

![Review fan locations, names and tachometer links together](docs/organize.png)

The chart uses bars when readings are too far apart for a continuous line. Each bar represents a measured second. Missing seconds stay blank.

[Dark fan overview](docs/fans-dark.png) · [Unidentified headers with slower polling](docs/board.png)

## Quick modes

![Quick modes with a balanced motherboard curve and 75% GPU duty](docs/modes.png)

| Goal | Steps |
| --- | --- |
| Set every channel to 100% | Choose 全部风扇 → 全速 and confirm. |
| Cool down after gaming | Choose 全速 5 分钟. Each channel returns to its previous rule or firmware control at timeout or when you end the boost. |
| Set GPU fans to 75% together | Choose 显卡风扇 → 75% → 应用到显卡风扇. Motherboard fans keep their current settings. |
| Run a temperature curve | Choose Quiet (静音), Balanced (均衡) or Performance (性能). Board channels use the highest CPU or GPU temperature. Each graphics card follows its own temperature. |
| Reuse a mixed configuration | Set the groups separately and choose 保存当前组合 to name the combination. Recall it from 我的组合 and confirm. |

![Two GPU channels controlled together](docs/gpu.png)

- The GPU group covers all exposed graphics fan channels. On multi-GPU systems you can also select one card. Several physical fans may share one driver channel.
- A card with exactly one control and one tachometer is paired automatically unless you choose a different pairing. Use Fan control (风扇控制) to match other channels to sensors by wiring. Control and sensor numbers can differ. Pairing affects only the display.
- A saved combination includes every channel's rule, including hardware-managed channels. A missing or changed device blocks recall. Saving is unavailable during a timed boost. Manually overriding a channel cancels its timer.

## Taskbar and tray

Right-click the **taskbar button** for seven Windows Jump List tasks. Open the fan overview, quick modes, GPU fans, dashboard or individual editor, or review a full-speed or five-minute boost request. Windows controls Jump List availability and appearance. Both full-speed actions wait for confirmation in the main window.

Right-click the **notification area icon** for the number of spinning fans, temperatures and control status. Open the overview or modes, restore automatic control or exit. The menu follows the app's light or dark theme.

| Light | Dark |
| --- | --- |
| ![Light tray menu](docs/tray.png) | ![Dark tray menu](docs/tray-dark.png) |

## Temperature and control

![Temperature curve editor](docs/curve.png)

- Open a channel row to edit its temperature source, fixed duty or curve. Save locally (保存到本机) stores the parameters. Apply settings (应用设置) asks you to confirm control. Drag six points or enter their values. The curve interpolates linearly between points and uses the nearest endpoint outside the range. Cooling hysteresis is adjustable from 0 to 6 °C.
- The dashboard prioritizes CPU Package / Core Max and GPU Core. The maximum CPU/GPU option uses the highest available absolute CPU or GPU temperature, which may include a GPU hotspot. Even with a different source selected, motherboard channels still check the CPU and graphics channels still check their own GPU.
- Fixed mode sets a duty cycle. Actual RPM can vary. The lower limit is the greater of 30% and the device minimum. Check that each fan starts and runs reliably at the intended minimum. Identify each header before adjusting it.
- At 85 °C or higher on the selected or protective sensor, FanSpeed requests 100% output. It leaves high-temperature mode below 80 °C. These software defaults are no substitute for hardware thermal protection.
- FanSpeed attempts to release the channel if a required temperature is missing, feedback remains off target, another controller conflicts or a driver fails. Six consecutive feedback readings that are missing or differ from the previous command by more than eight percentage points trigger a release.
- FanSpeed validates the whole group before sending commands. The driver writes to one channel at a time. If a write fails, FanSpeed attempts to restore the affected channels to their previous rules.
- FanSpeed blocks writes if it detects FanControl or its service. Close other controllers yourself. A driver may ignore a command, and forced termination can prevent a reset. If automatic control does not resume, check the fans and restart the computer.

![Dark quick modes in demo mode](docs/modes-dark.png)

[Light dashboard](docs/dashboard.png) · [Dark dashboard](docs/dark.png)

## Review and share sensor readings

Open **传感器** and select the last 1, 3 or 5 minutes.
Read the current, minimum, mean and maximum values alongside the number of valid
seconds. Zero RPM counts as a real observation. Missing seconds leave gaps in the
trend. Rescanning starts a new window.

**脱敏报告** freezes all three groups for preview, including rows hidden by the
missing-readings filter. Review the snapshot before choosing **保存 JSON**. The file
uses report-local labels such as `T1` for a temperature, `R2` for a tachometer and
`C1` for a control channel. `C1` only refers to `R2` when the mapping says so.
The export excludes device names, hardware paths, raw identifiers and saved rules.
It records observations only. Verify physical speed changes and return to automatic
control separately. `--demo` labels the export as simulated data. Raw `--probe`
output can still include hardware details.

![Preview of an anonymized demo report](docs/sensor-report.png)

## Development and verification

Use Windows x64, the .NET 10 SDK and PowerShell 7. The JavaScript tests use Node.js 22 or later. The executable embeds the web UI. Running it requires neither a local server nor Node.js.

```powershell
dotnet run --project src -- --demo
node --test tests/modes.test.cjs tests/fans.test.cjs
dotnet run --project tests -c Release
./scripts/Package.ps1
```

- `FanSpeed.exe --demo` uses an isolated simulation to try editing, applying and restoring settings.
- `FanSpeed.exe --probe | Out-String` takes a read-only sample, writes JSON to standard output and exits. Check for device names before sharing it.
- `FanSpeed.exe --fans` opens the fan overview in the running instance or launches a new one.
- `FanSpeed.exe --capture | Out-String` runs WebView2, native tray and Jump List tests with demo data. It writes screenshots, a demo sensor report and task icons to the current directory. Use an empty directory.
- Find packages in `artifacts/`. Compare `Get-FileHash <ZIP-path> -Algorithm SHA256` with the `.sha256` file attached to the release.

FanSpeed covers Super I/O and some GPU fan channels exposed by LibreHardwareMonitor. Each hardware model needs separate checks for control and restoration. All screenshots use demo data.

## License and credits

Original code is available under the [MIT license](LICENSE). Hardware access uses [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor). See [THIRD-PARTY.md](THIRD-PARTY.md) for dependencies. [Fan Control](https://getfancontrol.com/) inspired the feature set, and [FlClash](https://github.com/concord-net/FlClash) inspired the desktop layout. FanSpeed is an independent project.

[CoolerControl modes](https://docs.coolercontrol.org/cooling/modes) and [profiles](https://docs.coolercontrol.org/cooling/profiles) informed the design of saved combinations and shared curves. [G-Helper](https://github.com/seerge/g-helper) and [LACT](https://github.com/ilya-zlobintsev/LACT) inspired the preset choices and GPU controls.

[Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)
