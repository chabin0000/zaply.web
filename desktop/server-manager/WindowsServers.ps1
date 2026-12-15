param(
    [ValidateSet('status','start','stop')][string]$Action = 'status',
    [ValidateSet('inventory','mypc','service','task','cloudflare','preview')][string]$Target,
    [string]$Resource,
    [string]$ResultFile,
    [switch]$Elevated
)
$ErrorActionPreference = 'Stop'
$stateFile = Join-Path $PSScriptRoot 'manager-data\cloudflare-launchers.json'

function TaskByName([string]$Name) {
    $path = $Name.Substring(0, $Name.LastIndexOf('\') + 1)
    $nameOnly = $Name.Substring($path.Length)
    Get-ScheduledTask -TaskPath $path -TaskName $nameOnly
}

function CloudServices {
    Get-CimInstance Win32_Service | Where-Object {
        $_.PathName -match '(?i)(?:^|[\\/"])cloudflared(?:\.exe)?(?:"|\s|$)'
    }
}

function CloudTasks {
    Get-ScheduledTask | Where-Object {
        ($_.TaskPath -eq '\' -and $_.TaskName -eq 'WebGPT-Tunnel') -or
        @($_.Actions | Where-Object {
            [IO.Path]::GetFileName(([string]$_.Execute).Trim('"')) -in @('cloudflared.exe','cloudflared')
        }).Count -gt 0
    }
}

function CloudProcesses {
    Get-Process -Name cloudflared -ErrorAction SilentlyContinue
}

function ChangeService([string]$Name, [string]$Change) {
    $service = Get-Service -Name $Name
    if ($Change -eq 'start') { Start-Service -InputObject $service }
    else { Stop-Service -InputObject $service }
    $state = if ($Change -eq 'start') { 'Running' } else { 'Stopped' }
    $service.WaitForStatus($state, [TimeSpan]::FromSeconds(20))
}

function ReadCloudState {
    if (Test-Path -LiteralPath $stateFile) {
        Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    }
}

function SaveCloudState($State) {
    [IO.Directory]::CreateDirectory((Split-Path $stateFile -Parent)) | Out-Null
    $temporary = $stateFile + '.' + [guid]::NewGuid().ToString('N')
    try {
        [IO.File]::WriteAllText($temporary, ($State | ConvertTo-Json -Depth 5))
        if (Test-Path -LiteralPath $stateFile) {
            [IO.File]::Replace($temporary,$stateFile,[System.Management.Automation.Language.NullString]::Value)
        }
        else { [IO.File]::Move($temporary,$stateFile) }
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
    }
}

function StopCloud {
    $services = @(CloudServices)
    $tasks = @(CloudTasks)
    $previous = ReadCloudState
    $savedServices = @{}
    foreach ($item in @($previous.services | Where-Object { $_ })) { $savedServices[$item.name] = $item }
    foreach ($service in $services) {
        if ($savedServices.ContainsKey($service.Name) -or $service.StartMode -eq 'Disabled') { continue }
        $key = 'HKLM:\SYSTEM\CurrentControlSet\Services\' + $service.Name
        $delayed = (Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue).DelayedAutoStart -eq 1
        $savedServices[$service.Name] = @{
            name=$service.Name; mode=$service.StartMode; delayed=$delayed; running=($service.State -ne 'Stopped')
        }
    }
    $savedTasks = @{}
    foreach ($item in @($previous.tasks | Where-Object { $_ })) { $savedTasks[$item.name] = $item }
    foreach ($task in $tasks) {
        $name = $task.TaskPath + $task.TaskName
        if (!$savedTasks.ContainsKey($name) -and $task.State -ne 'Disabled') {
            $savedTasks[$name] = @{name=$name; running=($task.State -eq 'Running')}
        }
    }
    SaveCloudState @{services=@($savedServices.Values); tasks=@($savedTasks.Values)}
    $failures = New-Object 'System.Collections.Generic.List[string]'
    foreach ($task in $tasks) {
        try {
            $wasRunning = $task.State -eq 'Running'
            if ($task.State -ne 'Disabled') { Disable-ScheduledTask -InputObject $task | Out-Null }
            if ($wasRunning) { Stop-ScheduledTask -InputObject $task }
        } catch { $failures.Add($task.TaskName) }
    }
    foreach ($service in $services) {
        try {
            Set-Service -Name $service.Name -StartupType Disabled
            if ($service.State -ne 'Stopped') { ChangeService $service.Name 'stop' }
        } catch { $failures.Add($service.Name) }
    }
    foreach ($process in @(CloudProcesses)) {
        try {
            if (!$process.HasExited) { $process.Kill() }
        } catch {
            if (Get-Process -Id $process.Id -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'cloudflared' }) {
                $failures.Add('cloudflared ' + $process.Id)
            }
        } finally { $process.Dispose() }
    }
    if ($failures.Count) { throw ('Cloudflare stop failed: ' + ($failures -join ', ')) }
}

function StartCloud([bool]$StartByDefault) {
    $state = ReadCloudState
    $services = @(CloudServices)
    $tasks = @(CloudTasks)
    $started = $false
    foreach ($service in $services) {
        $saved = @($state.services | Where-Object { $_.name -eq $service.Name }) | Select-Object -First 1
        if ($saved) {
            $mode = switch ($saved.mode) { Auto { if ($saved.delayed) { 'delayed-auto' } else { 'auto' } }; Manual { 'demand' }; default { throw 'Invalid service startup mode.' } }
            & sc.exe config $service.Name 'start=' $mode | Out-Null
            if ($LASTEXITCODE) { throw ('Cannot restore service ' + $service.Name) }
        }
        if (($saved -and $saved.running) -or ($StartByDefault -and !$started -and $service.StartMode -ne 'Disabled')) {
            ChangeService $service.Name 'start'
            $started = $true
        }
    }
    foreach ($task in $tasks) {
        $name = $task.TaskPath + $task.TaskName
        $saved = @($state.tasks | Where-Object { $_.name -eq $name }) | Select-Object -First 1
        if ($saved -and $task.State -eq 'Disabled') { Enable-ScheduledTask -InputObject $task | Out-Null }
        if (($saved -and $saved.running) -or ($StartByDefault -and !$started -and ($saved -or $task.State -ne 'Disabled'))) {
            Start-ScheduledTask -InputObject $task
            $started = $true
        }
    }
    if ($StartByDefault -and !$started -and !@(CloudProcesses).Count) {
        throw 'No Cloudflare launcher is registered. Start its origin server or register its launcher.'
    }
    if ($state) { Remove-Item -LiteralPath $stateFile }
}

function CloudStatus {
    $processes = @(CloudProcesses)
    $state = ReadCloudState
    $launchers = @($state.services | Where-Object { $_ }) + @($state.tasks | Where-Object { $_ })
    @{
        running=($processes.Count -gt 0); paused=($processes.Count -eq 0)
        connectors=$processes.Count; restorePending=($launchers.Count -gt 0)
        managed=($launchers.Count -gt 0 -or @(CloudServices).Count -gt 0 -or @(CloudTasks).Count -gt 0)
    }
}

function InvokePrivileged([string]$Operation) {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    $arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $PSCommandPath +
        '" -Action ' + $Action + ' -Target ' + $Target + ' -Resource "' + $Operation + '" -Elevated'
    $options = @{FilePath=(Join-Path $PSHOME 'powershell.exe'); ArgumentList=$arguments; WindowStyle='Hidden'; PassThru=$true}
    if (!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { $options.Verb = 'RunAs' }
    $child = Start-Process @options
    if (!$child.WaitForExit(120000)) { throw 'Windows administrator operation is still pending.' }
    if ($child.ExitCode) { throw 'Windows administrator operation failed. Check the current server state and retry.' }
}

function GetMypc {
    $local = Join-Path $env:ProgramFiles 'MYPC Private\.local'
    if (!(Test-Path -LiteralPath $local)) { throw 'MYPC Private is not installed.' }
    $pause = Join-Path $local 'paused'
    if ($Action -eq 'stop') { [IO.File]::WriteAllText($pause, 'Stopped by server manager.') }
    elseif ($Action -eq 'start') {
        if ((Get-Service -Name tvnserver).Status -ne 'Running') {
            Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "' + $PSCommandPath + '" -Action start -Target service -Resource tvnserver -Elevated') -Verb RunAs -WindowStyle Hidden -Wait
            if ((Get-Service -Name tvnserver).Status -ne 'Running') { throw 'TightVNC could not start.' }
        }
        $supervisor = Get-Content -LiteralPath (Join-Path $local 'supervisor.json') -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json
        if (!(Get-Process -Id ([int]$supervisor.pid) -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'powershell' })) {
            InvokePrivileged 'scheduled'
        }
        if (Test-Path -LiteralPath $pause) { Remove-Item -LiteralPath $pause }
    }
    $tunnel = $null
    $tunnelState = Join-Path $local 'tunnel.json'
    if (Test-Path -LiteralPath $tunnelState) {
        $id = (Get-Content -LiteralPath $tunnelState -Raw | ConvertFrom-Json).pid
        $tunnel = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'cloudflared' }
    }
    $listening = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    $gate = @($listening | Where-Object { $_.Port -eq 47861 }).Count -gt 0
    @{
        running=($gate -or [bool]$tunnel); paused=(Test-Path -LiteralPath $pause)
        gate=$gate; tunnel=[bool]$tunnel; port=47861; vnc=((Get-Service -Name tvnserver).Status -eq 'Running')
    }
}

function PreviewProcess([string]$Script) {
    $connections = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 4180 -State Listen -ErrorAction SilentlyContinue)
    if (!$connections.Count) { return }
    $id = $connections[0].OwningProcess
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
    $scriptPattern = [regex]::Escape($Script)
    $relativePattern = '(?:\.\\)?scripts[\\/]preview-console\.mjs'
    if (!$process -or $process.Name -ne 'node.exe' -or
        $process.CommandLine -notmatch ('(?i)^\s*(?:"[^"]+"|\S+)\s+"?(?:' + $scriptPattern + '|' + $relativePattern + ')"?\s*$')) {
        throw 'Port 4180 belongs to a different process.'
    }
    $live = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($live -and [Math]::Abs(($live.StartTime - $process.CreationDate).TotalSeconds) -lt 1) { $live }
}

function GetPreview {
    $config = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'settings.json') -Raw | ConvertFrom-Json
    $root = Split-Path (Split-Path $config.launcher -Parent) -Parent | Split-Path -Parent
    $script = Join-Path $root 'scripts\preview-console.mjs'
    if (!(Test-Path -LiteralPath $script -PathType Leaf)) { throw 'Console preview script was not found.' }
    $preview = PreviewProcess $script
    if ($Action -eq 'stop' -and $preview) {
        $preview.Kill()
        if (!$preview.WaitForExit(10000)) { throw 'Preview server did not exit.' }
    } elseif ($Action -eq 'start' -and !$preview) {
        $node = (Get-Command 'node.exe' -CommandType Application).Source
        Start-Process -FilePath $node -ArgumentList ('"' + $script + '"') -WorkingDirectory $root -WindowStyle Hidden
    }
    if ($preview) { $preview.Dispose() }
    $live = PreviewProcess $script
    $result = @{running=[bool]$live; paused=!$live; port=4180; url='http://127.0.0.1:4180/'}
    if ($live) { $live.Dispose() }
    $result
}

function Inventory {
    $processes = @{}
    Get-Process | ForEach-Object { $processes[[int]$_.Id] = $_.ProcessName }
    $services = @{}
    Get-CimInstance Win32_Service -Filter 'ProcessId > 0' | Group-Object ProcessId | ForEach-Object {
        $services[[int]$_.Name] = @($_.Group.Name) -join ', '
    }
    $rows = @(Get-NetTCPConnection -State Listen | Group-Object OwningProcess | ForEach-Object {
        $id = [int]$_.Name
        @{
            pid=$id; name=[string]$processes[$id]; services=[string]$services[$id]
            ports=@($_.Group.LocalPort | Sort-Object -Unique)
            endpoints=(@($_.Group | ForEach-Object { '[' + $_.LocalAddress + ']:' + $_.LocalPort } | Sort-Object -Unique) -join ', ')
        }
    })
    @{ running=$true; listeners=$rows }
}

try {
    if ($Elevated) {
        if ($Action -eq 'status') { throw 'Invalid elevated operation.' }
        switch ($Target) {
            mypc { Start-ScheduledTask -TaskName 'MYPC Private Windows' -TaskPath '\' }
            service {
                if ($Resource -notmatch '^[\w .$-]+$') { throw 'Invalid service name.' }
                ChangeService $Resource $Action
            }
            cloudflare {
                if ($Action -eq 'stop') { StopCloud }
                else { StartCloud ($Resource -eq 'start-default') }
            }
            default { throw 'Invalid elevated target.' }
        }
        return
    }
    switch ($Target) {
        inventory {
            if ($Action -ne 'status') { throw 'Invalid inventory operation.' }
            $result = Inventory
        }
        mypc { $result = GetMypc }
        preview { $result = GetPreview }
        service {
            if ($Resource -notmatch '^[\w .$-]+$') { throw 'Invalid service name.' }
            if ($Action -ne 'status') { InvokePrivileged $Resource }
            $state = (Get-Service -Name $Resource).Status
            $result = @{running=($state -ne 'Stopped'); paused=($state -eq 'Stopped'); info=$Resource}
        }
        task {
            if ($Resource -notmatch '^\\[\w .\\$-]+$') { throw 'Invalid task name.' }
            $task = TaskByName $Resource
            if ($Action -eq 'start') {
                if ($task.State -eq 'Disabled') { Enable-ScheduledTask -InputObject $task | Out-Null }
                Start-ScheduledTask -InputObject $task
            } elseif ($Action -eq 'stop') {
                $wasRunning = $task.State -eq 'Running'
                if ($task.State -ne 'Disabled') { Disable-ScheduledTask -InputObject $task | Out-Null }
                if ($wasRunning) { Stop-ScheduledTask -InputObject $task }
            }
            $state = (TaskByName $Resource).State
            $result = @{running=($state -eq 'Running'); paused=($state -eq 'Disabled'); info=$Resource}
        }
        cloudflare {
            $result = CloudStatus
            if ($Action -ne 'status' -and ($result.running -or $result.managed)) {
                InvokePrivileged $Resource
                $result = CloudStatus
            }
        }
        default { throw 'Unknown management target.' }
    }
} catch {
    if ($Elevated) { exit 1 }
    $result = @{error=$_.Exception.Message}
}

$json = $result | ConvertTo-Json -Depth 6 -Compress
if ($ResultFile) { [IO.File]::WriteAllText($ResultFile,$json) }
else { Write-Output $json }
if ($result.ContainsKey('error')) { exit 1 }
