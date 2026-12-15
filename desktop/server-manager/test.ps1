param([string]$OutputDirectory = (Join-Path $env:TEMP ('zaply-manager-tests-' + [guid]::NewGuid().ToString('N'))))
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$target = Join-Path $OutputDirectory 'ManagementTests.exe'
& $compiler '/nologo' '/target:exe' "/out:$target" '/reference:System.Net.Http.dll' '/reference:System.Web.Extensions.dll' (Join-Path $PSScriptRoot 'ManagementCore.cs') (Join-Path $PSScriptRoot 'ManagementTests.cs')
if ($LASTEXITCODE -ne 0) { throw 'Test build failed.' }
& $target
if ($LASTEXITCODE -ne 0) { throw 'Management tests failed.' }
