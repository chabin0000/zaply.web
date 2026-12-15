param([string]$Destination)
$ErrorActionPreference = 'Stop'
$workspace = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
if (!$Destination) { $Destination = Join-Path $workspace 'output\server-manager' }
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$settings = @{ runtime=(Join-Path $workspace '.local\minecraft-server'); launcher=(Join-Path $workspace 'scripts\minecraft-server\hidden-start.vbs') }
$settings.orbitScript = Join-Path (Split-Path $workspace -Parent) '크롬북 대혁명\scripts\manage-server.ps1'
$videoScript = Join-Path (Split-Path $workspace -Parent) '유튜브 짭\scripts\manage-server.ps1'
if (Test-Path -LiteralPath $videoScript) { $settings.videoScript = $videoScript }
if (!(Test-Path -LiteralPath (Join-Path $Destination 'settings.json'))) {
  $settings | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $Destination 'settings.json')
}
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$sources = @('ServerManager.cs','ManagementCore.cs','ServerTools.cs','OrbitTab.cs','WindowsServerPage.cs') | ForEach-Object { Join-Path $PSScriptRoot $_ }
& $compiler '/nologo' '/target:winexe' '/optimize+' "/out:$(Join-Path $Destination 'ZaplyServerManager.exe')" '/reference:System.Windows.Forms.dll' '/reference:System.Drawing.dll' '/reference:System.Net.Http.dll' '/reference:System.Web.Extensions.dll' $sources
if ($LASTEXITCODE -ne 0) { throw 'Windows app build failed.' }
$windowsScript = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'WindowsServers.ps1') -Raw -Encoding UTF8
[IO.File]::WriteAllText((Join-Path $Destination 'WindowsServers.ps1'), $windowsScript, (New-Object Text.UTF8Encoding($true)))
Write-Output (Join-Path $Destination 'ZaplyServerManager.exe')
