param()
$ErrorActionPreference = 'Stop'
$workspace = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$runtime = Join-Path $workspace '.local\minecraft-stream'
$credential = Import-Clixml -LiteralPath (Join-Path $runtime 'admin.credential.xml')
$base = 'http://127.0.0.1:47890'
$login = @{ name=$credential.UserName; password=$credential.GetNetworkCredential().Password } | ConvertTo-Json
Invoke-WebRequest "$base/api/login" -Method Post -ContentType 'application/json' -Body $login -SessionVariable session | Out-Null
$hostFile = Join-Path $runtime 'host.json'
if (Test-Path -LiteralPath $hostFile) {
    $hostId = (Get-Content -LiteralPath $hostFile -Raw | ConvertFrom-Json).host.host_id
    $hostData = Invoke-RestMethod "$base/api/host?host_id=$hostId" -WebSession $session
} else {
    $hostData = Invoke-RestMethod "$base/api/host" -Method Post -ContentType 'application/json' -Body '{"address":"127.0.0.1","http_port":47989}' -WebSession $session
}
$hostData | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $hostFile -Encoding utf8
$hostId = $hostData.host.host_id
if ($hostData.host.paired -ne 'Paired') {
    $handler = [System.Net.Http.HttpClientHandler]::new()
    $handler.CookieContainer = $session.Cookies
    $client = [System.Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds(30)
    $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post,"$base/api/pair")
    $request.Content = [System.Net.Http.StringContent]::new((@{host_id=$hostId}|ConvertTo-Json),[Text.Encoding]::UTF8,'application/json')
    try {
        $response = $client.SendAsync($request,[System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        $response.EnsureSuccessStatusCode() | Out-Null
        $reader = [IO.StreamReader]::new($response.Content.ReadAsStream())
        $initial = $reader.ReadLine() | ConvertFrom-Json
        if (!$initial.Pin) { throw 'No pairing challenge returned' }
        # Sunshine uses a self-signed certificate on its loopback-only management API.
        $pinResponse = Invoke-RestMethod 'https://127.0.0.1:47990/api/pin' -Method Post -Authentication Basic -Credential $credential -SkipCertificateCheck -ContentType 'application/json' -Body (@{pin=$initial.Pin;name='ZAPLY Browser'}|ConvertTo-Json)
        if (!$pinResponse.status) { throw 'Sunshine rejected pairing' }
        $result = $reader.ReadLine() | ConvertFrom-Json
        if (!$result.Paired) { throw 'Pairing did not complete' }
    } finally { $request.Dispose(); $client.Dispose(); $handler.Dispose() }
}
$role = (Invoke-RestMethod "$base/api/role" -WebSession $session).role
$settings = @{bitrate=15000;fps=60;videoSize='1080p';videoCodec='h264';videoFrameQueueSize=1;audioSampleQueueSize=10;mouseMode='relative';dataTransport='webrtc';canvasVsync=$false;hdr=$false}
$patch = @{id=$role.id;ty=$role.ty;default_settings=$settings} | ConvertTo-Json -Depth 5
Invoke-WebRequest "$base/api/role" -Method Patch -WebSession $session -ContentType 'application/json' -Body $patch | Out-Null
$verified = (Invoke-RestMethod "$base/api/host?host_id=$hostId" -WebSession $session).host
if ($verified.paired -ne 'Paired') { throw 'Host is not paired' }
Write-Output "Paired $($verified.name). Profile: H.264, 1080p, 60 fps, 15 Mbps, WebRTC, relative mouse."
