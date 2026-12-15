param()
$ErrorActionPreference = 'Stop'
$workspace = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$runtime = Join-Path $workspace '.local\minecraft-stream'
$definitions = @(
    @{ Name='sunshine'; Directory='sunshine\Sunshine'; Exe='sunshine.exe'; Arguments=@('config/sunshine.conf') },
    @{ Name='moonlight'; Directory='moonlight\package'; Exe='web-server.exe'; Arguments=@('--config-path','server/config.json') }
)
$owned = @()
foreach ($definition in $definitions) {
    $directory = Join-Path $runtime $definition.Directory
    $executable = Join-Path $directory $definition.Exe
    if (!(Test-Path -LiteralPath $executable)) { throw 'Run setup.ps1 first.' }
    $process = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $executable } | Select-Object -First 1
    if (!$process) {
        $process = Start-Process -FilePath $executable -ArgumentList $definition.Arguments -WorkingDirectory $directory -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtime "$($definition.Name).stdout.log") -RedirectStandardError (Join-Path $runtime "$($definition.Name).stderr.log")
    }
    $owned += @{ name=$definition.Name; id=$process.Id; path=$executable }
}
$owned | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $runtime 'processes.json') -Encoding utf8
Write-Output 'Local client: http://127.0.0.1:47890 (authentication required).'
