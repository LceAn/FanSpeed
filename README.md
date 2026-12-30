# FanSpeed

[![Windows](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml/badge.svg)](https://github.com/LceAn/FanSpeed/actions/workflows/windows.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4.svg)

English · [简体中文](README.zh-CN.md)

A standalone Windows dashboard for CPU and GPU temperatures and fan speeds. Set a fixed duty cycle or a temperature curve for each control channel.

[Download for Windows x64](https://github.com/LceAn/FanSpeed/releases/latest) · [Source](https://github.com/LceAn/FanSpeed) · [Report a compatibility issue](https://github.com/LceAn/FanSpeed/issues)

![Light dashboard in demo mode](docs/dashboard.png)

## Quick start

1. Download `FanSpeed-v0.1.0-win-x64.zip` from Releases, extract it and run `FanSpeed.exe`. The package includes the .NET 10 Desktop Runtime. Install the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if needed.
2. FanSpeed starts in monitoring mode. If CPU temperatures or motherboard channels are missing, exit and try running as administrator. Control support depends on the motherboard, graphics card, firmware and drivers.
3. Open Fan Control (风扇控制). Match each channel to its RPM sensor using the physical wiring. The numbers may differ. The pairing only affects the display. Unpaired channels show “—”.
4. Exit other fan utilities. Select the temperature source and control policy. Save locally (保存到本机) stores the parameters. FanSpeed sends commands only after you select Apply settings (应用设置) and confirm. Check the resulting temperatures and RPM.
5. Restore automatic control (恢复自动) releases the selected channel. Use Settings → Restore all (设置 → 恢复全部) or the tray menu to release every channel. A normal exit also requests a return to hardware control. If closing the window minimizes it to the tray, choose Exit (退出) from the tray menu.

FanSpeed stores preferences in `%LOCALAPPDATA%\FanSpeed`. It leaves other fan utilities’ settings alone. Apply your policy manually each time you start the app.

## Temperature and control

![Temperature curve editor](docs/curve.png)

- Start from the Quiet, Balanced or Performance preset. Drag six points or enter their values. The curve interpolates linearly between points and uses the nearest endpoint outside the range. Cooling hysteresis is adjustable from 0 to 6 °C.
- The dashboard prioritizes CPU Package / Core Max and GPU Core. The maximum CPU/GPU option uses the highest available absolute CPU or GPU temperature, which may include a GPU hotspot. Even with a different source selected, motherboard channels still check the CPU and graphics channels still check their own GPU.
- Fixed mode sets a duty cycle. Actual RPM can vary. The lower limit is the greater of 30% and the device minimum. Check that each fan starts and runs reliably at the intended minimum. Identify each header before adjusting it.
- At 85 °C or higher on the selected or protective sensor, FanSpeed requests 100% output. It leaves high-temperature mode below 80 °C. These software defaults are no substitute for hardware thermal protection.
- FanSpeed attempts to release the channel if a required temperature is missing, feedback remains off target, another controller conflicts or a driver fails. Six consecutive feedback readings that are missing or differ from the previous command by more than eight percentage points trigger a release.
- FanSpeed blocks writes if it detects FanControl or its service. Close other controllers yourself. A driver may ignore a command, and forced termination can prevent a reset. If automatic control does not resume, check the fans and restart the computer.

![Dark dashboard in demo mode](docs/dark.png)

## Development and verification

Use Windows x64, the .NET 10 SDK and PowerShell 7. The executable embeds the web UI. Running it requires neither a local server nor Node.js.

```powershell
dotnet run --project src -- --demo
dotnet run --project tests -c Release
./scripts/Package.ps1
```

- `FanSpeed.exe --demo` uses an isolated simulation to try editing, applying and restoring settings.
- `FanSpeed.exe --probe | Out-String` takes a read-only sample, writes JSON to standard output and exits. Check for device names before sharing it.
- `FanSpeed.exe --capture | Out-String` runs WebView2 UI tests against the demo backend and writes screenshots to the current directory. Use an empty directory.
- Find packages in `artifacts/`. Compare `Get-FileHash <ZIP-path> -Algorithm SHA256` with the `.sha256` file attached to the release.

The first release covers Super I/O and some GPU fan channels exposed by LibreHardwareMonitor. Each hardware model needs separate checks for control and restoration. All screenshots use demo data.

## License and credits

Original code is available under the [MIT license](LICENSE). Hardware access uses [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor). See [THIRD-PARTY.md](THIRD-PARTY.md) for dependencies. [Fan Control](https://getfancontrol.com/) inspired the feature set, and [FlClash](https://github.com/concord-net/FlClash) inspired the desktop layout. FanSpeed is an independent project.

[Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)
