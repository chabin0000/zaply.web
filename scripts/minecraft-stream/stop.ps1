param()
$ErrorActionPreference = 'Stop'
$workspace = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$runtime = Join-Path $workspace '.local\minecraft-stream'
$receipt = Join-Path $runtime 'processes.json'
if (!(Test-Path -LiteralPath $receipt)) { return }
foreach ($owned in (Get-Content -LiteralPath $receipt -Raw | ConvertFrom-Json)) {
    $process = Get-Process -Id $owned.id -ErrorAction SilentlyContinue
    if ($process -and $process.Path -eq $owned.path -and $process.Path.StartsWith($runtime + '\',[StringComparison]::OrdinalIgnoreCase)) {
        Stop-Process -Id $process.Id
    }
}
Write-Output 'Stopped the ZAPLY streaming processes.'
