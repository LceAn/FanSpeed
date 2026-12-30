#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $version = ([xml](Get-Content src/FanSpeed.csproj -Raw)).Project.PropertyGroup.Version
    $name = "FanSpeed-v$version-win-x64"
    $dir = "artifacts/build-$([guid]::NewGuid().ToString('N'))"
    # The installed app and local previews may have left extra files in a prior
    # output folder. Always assemble the ZIP in an empty staging directory.
    $out = "$dir/portable"
    New-Item -ItemType Directory -Force -Path "$out/licenses" | Out-Null
    dotnet run --project tests -c Release
    dotnet publish src -c Release -r win-x64 --self-contained true -o "$dir/publish" -p:ContinuousIntegrationBuild=true
    Copy-Item "$dir/publish/FanSpeed.exe" -Destination $out
    Copy-Item LICENSE,README.md,README.zh-CN.md,CHANGELOG.md,ROADMAP.md,THIRD-PARTY.md -Destination $out
    New-Item -ItemType Directory -Path "$out/docs" | Out-Null
    $guides = @('README.md', 'README.zh-CN.md')
    $screens = foreach ($guide in $guides) {
        $text = Get-Content $guide -Raw
        if (!$text.Contains("$name.zip")) { throw "Outdated download name in $guide" }
        foreach ($match in [regex]::Matches($text, '\((docs/[a-z-]+\.png)\)')) { $match.Groups[1].Value }
    }
    foreach ($image in ($screens | Sort-Object -Unique)) {
        Copy-Item -LiteralPath $image -Destination "$out/docs"
    }
    Copy-Item licenses/*.txt -Destination "$out/licenses"
    $assets = Get-Content src/obj/project.assets.json -Raw | ConvertFrom-Json -AsHashtable
    $packages = $assets.packageFolders.Keys | Select-Object -First 1
    $web = $assets.libraries.Keys | Where-Object { $_ -like 'Microsoft.Web.WebView2/*' }
    $runtime = $assets.project.frameworks.Values.downloadDependencies |
        Where-Object name -eq Microsoft.NETCore.App.Runtime.win-x64 | Select-Object -First 1
    $rtVersion = $runtime.version.TrimStart('[').Split(',')[0]
    $base = Join-Path $packages "microsoft.netcore.app.runtime.win-x64/$rtVersion"
    Copy-Item "$packages/$web/LICENSE.txt" -Destination "$out/licenses/WebView2-LICENSE.txt"
    Copy-Item "$packages/$web/NOTICE.txt" -Destination "$out/licenses/WebView2-NOTICE.txt"
    Copy-Item "$base/LICENSE.TXT" -Destination "$out/licenses/dotnet-LICENSE.txt"
    Copy-Item "$base/THIRD-PARTY-NOTICES.TXT" -Destination "$out/licenses/dotnet-NOTICES.txt"
    Copy-Item "$packages/microsoft.windowsdesktop.app.runtime.win-x64/$rtVersion/LICENSE" -Destination "$out/licenses/WindowsDesktop-LICENSE.txt"
    $zip = "artifacts/$name.zip"
    if (Test-Path $zip) { Remove-Item -LiteralPath $zip }
    [IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path $out), (Join-Path $PWD $zip))
    $sha = (Get-FileHash -Algorithm SHA256 $zip).Hash.ToLowerInvariant()
    "$sha  $name.zip" | Set-Content "$zip.sha256" -Encoding ascii
    Get-Content "$zip.sha256"
} finally {
    Pop-Location
}
