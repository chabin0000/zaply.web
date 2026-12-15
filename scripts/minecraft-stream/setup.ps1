param()
$ErrorActionPreference = 'Stop'
$workspace = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$runtime = Join-Path $workspace '.local\minecraft-stream'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
$packages = @(
    @{ Repository='LizardByte/Sunshine'; Version='v2026.914.233613'; Asset='Sunshine-Windows-AMD64-lite.zip'; Folder='sunshine'; Hash='233008e46f4c0e501a586cbfd6c4fd4a4c0d414a0b5fc7f13c070eb92ec3824b' },
    @{ Repository='MrCreativ3001/moonlight-web-stream'; Version='v2.10.0'; Asset='moonlight-web-x86_64-pc-windows-gnu.zip'; Folder='moonlight'; Hash='1dc3019952c610fbd7deb76dc84e3c4c6f26458ebb44823ea1f02ad883a36da9' }
)
foreach ($package in $packages) {
    $archive = Join-Path $runtime $package.Asset
    if (!(Test-Path -LiteralPath $archive)) {
        Invoke-WebRequest "https://github.com/$($package.Repository)/releases/download/$($package.Version)/$($package.Asset)" -OutFile $archive
    }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $package.Hash) {
        throw "Invalid checksum: $($package.Asset)"
    }
    $destination = Join-Path $runtime $package.Folder
    if (!(Test-Path -LiteralPath $destination)) { Expand-Archive -LiteralPath $archive -DestinationPath $destination }
}
$sunshine = Join-Path $runtime 'sunshine\Sunshine'
$moonlight = Join-Path $runtime 'moonlight\package'
New-Item -ItemType Directory -Force -Path (Join-Path $sunshine 'config'),(Join-Path $moonlight 'server') | Out-Null
$sunshineConfig = Join-Path $sunshine 'config\sunshine.conf'
if (!(Test-Path -LiteralPath $sunshineConfig)) {
    @'
sunshine_name = ZAPLY Minecraft
bind_address = 127.0.0.1
origin_web_ui_allowed = pc
upnp = disabled
encoder = nvenc
capture = ddx
nvenc_preset = 1
nvenc_twopass = disabled
nvenc_latency_over_power = enabled
gamepad = disabled
install_steam_audio_drivers = disabled
dd_configuration_option = disabled
'@ | Set-Content -LiteralPath $sunshineConfig -Encoding utf8
}
$apps = Join-Path $sunshine 'config\apps.json'
if (!(Test-Path -LiteralPath $apps)) {
    @{ env=@{}; apps=@() } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $apps -Encoding utf8
}
$moonlightConfig = Join-Path $moonlight 'server\config.json'
if (!(Test-Path -LiteralPath $moonlightConfig)) {
    $config = (& (Join-Path $moonlight 'web-server.exe') --config-path (Join-Path $runtime 'defaults-unused.json') print-config | Out-String | ConvertFrom-Json)
    if ($LASTEXITCODE) { throw 'Cannot generate Moonlight configuration' }
    $config.web_server.bind_address = '127.0.0.1:47890'
    $config.webrtc.port_range = @{min=48000;max=48020}
    $config.webrtc.network_types = @('udp4')
    $config.streamer_path = './streamer.exe'
    $config.default_settings = @{ bitrate=15000; fps=60; videoSize='1080p'; videoCodec='h264'; videoFrameQueueSize=1; audioSampleQueueSize=10; mouseMode='relative'; dataTransport='webrtc'; canvasVsync=$false; hdr=$false }
    $config | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $moonlightConfig -Encoding utf8
}
$credentialPath = Join-Path $runtime 'admin.credential.xml'
if (!(Test-Path -LiteralPath $credentialPath)) {
    $secret = [Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
    $credential = [pscredential]::new('zaply-owner',(ConvertTo-SecureString $secret -AsPlainText -Force))
    $credential | Export-Clixml -LiteralPath $credentialPath
    Push-Location $sunshine
    try { & .\sunshine.exe 'config/sunshine.conf' --creds $credential.UserName $secret | Out-Null; if ($LASTEXITCODE) { throw 'Sunshine credential setup failed' } }
    finally { Pop-Location; $secret=$null }
}
Write-Output 'Installed verified Sunshine and Moonlight Web packages. Local-only configuration is ready.'
