param()
$ErrorActionPreference='Stop'
$serverRuntime = Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) '.local/minecraft-server'
if (!(Test-Path -LiteralPath (Join-Path $serverRuntime 'eula.txt')) -or !(Select-String -LiteralPath (Join-Path $serverRuntime 'eula.txt') -Pattern '^eula=true$' -Quiet)) { throw 'Minecraft EULA acceptance is required: https://aka.ms/MinecraftEULA' }
$serverJava = Get-ChildItem -LiteralPath (Join-Path $serverRuntime 'java') -Filter java.exe -Recurse | Select-Object -First 1
if (!$serverJava) { throw 'Run prepare.mjs and extract java.zip first.' }
Push-Location -LiteralPath $serverRuntime
try { & $serverJava.FullName '-Xms512M' '-Xmx2G' '-XX:ActiveProcessorCount=2' '-jar' 'paper.jar' '--nogui' } finally { Pop-Location }
