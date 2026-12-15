using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
class ManagementTests {
 static int count;
 static void Check(bool success,string label){if(!success)throw new Exception("FAIL: "+label);count++;Console.WriteLine("PASS: "+label);}
 static Dictionary<string,object> Status(bool run,bool paused=false){return new Dictionary<string,object>{{"running",run},{"paused",paused}};}
 static async Task Tests() {
  var calls=new List<string>();bool running=true;
  Func<string,Task<Dictionary<string,object>>> send=a=>{calls.Add(a);running=a=="start";return Task.FromResult(Status(running,!running));};
  var d=await Core.Change("restart",send,()=>Task.FromResult(Status(running)));
  Check(Core.Flag(d,"running")&&calls.SequenceEqual(new[]{"stop","start"}),"Restart stops before starting");
  calls.Clear();bool failed=false;
  try {await Core.Change("restart",a=>{calls.Add(a);throw new IOException("stop failed");},()=>Task.FromResult(Status(true)));}catch(IOException){failed=true;}
  Check(failed&&calls.SequenceEqual(new[]{"stop"}),"Failed stop never starts server");
  calls.Clear();failed=false;
  try{await Core.Change("restart",a=>{calls.Add(a);return Task.FromResult(Status(true));},()=>Task.FromResult(Status(true)),0);}catch(TimeoutException){failed=true;}
  Check(failed&&calls.SequenceEqual(new[]{"stop"}),"Unconfirmed stop never starts server");
  int queries=0;calls.Clear();
  d=await Core.Change("start",a=>Task.FromResult(Status(false)),()=>{queries++;return Task.FromResult(Status(true));},1500);
  Check(Core.Flag(d,"running")&&queries==1,"Start waits for running state");
  failed=false;try{await Core.Change("start",a=>Task.FromResult(Status(true,true)),()=>Task.FromResult(Status(true,true)),0);}catch(TimeoutException){failed=true;}
  Check(failed,"Paused server is not a successful start");
  failed=false;try{await Core.Change("delete",send,()=>Task.FromResult(Status(false)));}catch(ArgumentException){failed=true;}Check(failed,"Unsupported actions rejected");
  string raw="Authorization: Bearer abc.def\n{\"token\":\"verysecret\",\"password\":\"p q\"}\nhttps://example.com/?key=hidden";
  var redacted=Core.Redact(raw);Check(!redacted.Contains("abc.def")&&!redacted.Contains("verysecret")&&!redacted.Contains("p q")&&!redacted.Contains("key=hidden"),"Export redaction masks credentials and query strings");
  Check(Core.FilterLogs("ready\nERROR hello\nwarn other","HELLO",true)=="ERROR hello","Case-insensitive search and error filter combine");
  var settings=Core.Parse("{\"capacity\":5,\"cpu\":2.5,\"memoryGb\":2,\"fps\":30,\"videoMbps\":6,\"unexpected\":\"ignored\"}");
  Check(Core.ValidateOrbit(settings).Count==5,"Backup allows only known setting keys");
  var expanded=new Dictionary<string,object>(settings);expanded["capacity"]=10;expanded["videoMbps"]=16;Check(Core.ValidateOrbit(expanded).Count==5,"Ten-seat Full HD settings accepted");
  foreach(var pair in new[]{new KeyValuePair<string,decimal>("capacity",11),new KeyValuePair<string,decimal>("capacity",1.5m),new KeyValuePair<string,decimal>("cpu",2.2m),new KeyValuePair<string,decimal>("fps",0),new KeyValuePair<string,decimal>("memoryGb",5),new KeyValuePair<string,decimal>("videoMbps",17)}) {
   var copy=new Dictionary<string,object>(settings);copy[pair.Key]=pair.Value;failed=false;try{Core.ValidateOrbit(copy);}catch(InvalidDataException){failed=true;}Check(failed,"Invalid "+pair.Key+" "+pair.Value+" rejected");
  }
  var server=new ManagedServer{Id="talk",HasData=true,Data=Status(true),Error="timeout"};Check(server.Status=="확인 실패"&&server.External=="확인 필요","Query failure cannot masquerade as stopped or connected");
  server.Error="";Check(server.External=="연결 준비 중","Local running does not imply external connectivity");
  var path=Path.Combine(Path.GetTempPath(),"zaply-test-"+Guid.NewGuid().ToString("N")+".txt");
  try{
   Core.WriteAtomic(path,"old");Core.WriteAtomic(path,"new");Check(File.ReadAllText(path)=="new","Atomic replacement retains new content");
   File.WriteAllText(path,new string('x',300000)+"\nlast line 한글",Encoding.UTF8);var tail=Core.Tail(path);Check(tail.Contains("last line 한글")&&tail.Length<263000&&!tail.Contains(new string('x',1000)),"Tail is bounded and drops partial first line");
  }finally{if(File.Exists(path))File.Delete(path);}
  await TestScriptAdapters();
  await TestInheritedOutput();
  Console.WriteLine("RESULT: "+count+" passed");
 }
 static async Task TestScriptAdapters() {
  var folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"fixtures");Directory.CreateDirectory(folder);
  string script=Path.Combine(folder,"fake-manager.ps1");
  File.WriteAllText(script,@"param([string]$Action='status',[switch]$Json,[string]$ResultFile,[string]$SettingsFile,[int]$AutoStart=-1)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object Text.UTF8Encoding($false)
$state=Join-Path $PSScriptRoot 'running'
if($Action -eq 'start'){[IO.File]::WriteAllText($state,'1')}
if($Action -eq 'stop' -and (Test-Path -LiteralPath $state)){Remove-Item -LiteralPath $state}
$settings=@{capacity=5;cpu=2.5;memoryGb=2;fps=30;videoMbps=6}
if($SettingsFile){$settings=Get-Content -LiteralPath $SettingsFile -Raw | ConvertFrom-Json}
$result=@{running=(Test-Path -LiteralPath $state);paused=!(Test-Path -LiteralPath $state);settings=$settings;autostart=($AutoStart -eq 1);logs='fixture ready'} | ConvertTo-Json -Compress
if($ResultFile){[IO.File]::WriteAllText($ResultFile,$result,(New-Object Text.UTF8Encoding($false)))}else{Write-Output $result}",new UTF8Encoding(true));
  using(var backend=new ServerBackend(folder,script)) {
   foreach(var id in new[]{"video","talk","orbit"}) {
    var s=new ManagedServer{Id=id,Script=script};
    var started=await backend.Change(s,"start");Check(Core.Flag(started,"running"),id+" actual process start adapter");
    var restarted=await backend.Change(s,"restart");Check(Core.Flag(restarted,"running"),id+" actual process restart adapter");
    var stopped=await backend.Change(s,"stop");Check(!Core.Flag(stopped,"running")&&Core.Flag(stopped,"paused"),id+" actual process stop adapter");
    var status=await backend.Query(s);Check(!Core.Flag(status,"running"),id+" read-only status leaves stopped state intact");
   }
   var orbit=new ManagedServer{Id="orbit",Script=script};
   var d=await backend.Configure(orbit,Core.Parse("{\"capacity\":3,\"cpu\":1.5,\"memoryGb\":2,\"fps\":20,\"videoMbps\":4}"),true);
   Check(Core.Flag(d,"autostart")&&Core.Number((Dictionary<string,object>)d["settings"],"capacity")==3,"ORBIT configure passes validated settings file and autostart");
   orbit.Script=Path.Combine(folder,"missing.ps1");bool failed=false;try{await backend.Query(orbit);}catch(FileNotFoundException){failed=true;}Check(failed,"Missing script returns a clear error");
  }
 }
 static async Task TestInheritedOutput() {
  var folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"inherited-output");Directory.CreateDirectory(folder);
  string script=Path.Combine(folder,"fake-manager.ps1"),childScript=Path.Combine(folder,"background.ps1"),pidFile=Path.Combine(folder,"child.pid");
  File.WriteAllText(childScript,"Start-Sleep -Seconds 60",new UTF8Encoding(true));
  File.WriteAllText(script,@"param([string]$Action,[string]$ResultFile)
$child=Start-Process powershell.exe -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File ""'+(Join-Path $PSScriptRoot 'background.ps1')+'""') -NoNewWindow -PassThru
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'child.pid'),[string]$child.Id)
$json='{'+ '""running"":true,""paused"":false,""logs"":""백그라운드 실행 중""'+'}'
if($ResultFile){[IO.File]::WriteAllText($ResultFile,$json,(New-Object Text.UTF8Encoding($false)))}else{Write-Output $json}",new UTF8Encoding(true));
  using(var backend=new ServerBackend(folder,script)) {
   foreach(var id in new[]{"orbit","video"}) {
    bool completed=false,childAlive=false;Task<Dictionary<string,object>> pending=null;
    try {
     pending=backend.Change(new ManagedServer{Id=id,Script=script},"start");
     completed=await Task.WhenAny(pending,Task.Delay(6000))==pending;
     if(completed) { var data=await pending;completed=Core.Flag(data,"running")&&Core.Value(data,"logs")=="백그라운드 실행 중"; }
     if(File.Exists(pidFile))using(var child=Process.GetProcessById(int.Parse(File.ReadAllText(pidFile))))childAlive=!child.HasExited;
    } finally {
     if(File.Exists(pidFile)) { try{using(var child=Process.GetProcessById(int.Parse(File.ReadAllText(pidFile))))child.Kill();}catch(ArgumentException){}File.Delete(pidFile); }
    }
    if(pending!=null) { await Task.WhenAny(pending,Task.Delay(2000));if(pending.IsFaulted){var ignored=pending.Exception;} }
    Check(completed&&childAlive,id+" start completes while background process retains output handles");
   }
  }
 }
 static int Main(){try{Tests().GetAwaiter().GetResult();return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}}
}
