using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

internal sealed class ManagedServer {
 public string Id, Name, Description, Script, Folder, Project, Target, Resource;
 public Dictionary<string,object> Data = new Dictionary<string,object>();
 public string Error = "", Operation = "";
 public DateTime CheckedAt; public long QueryMs; public int Revision;
 public bool Busy, Querying, HasData;
 public readonly SemaphoreSlim Gate = new SemaphoreSlim(1,1);
 public bool Running { get { return HasData && Core.Flag(Data,"running"); } }
 public string Status { get { return Busy ? Operation : Error.Length>0 ? "확인 실패" : !HasData ? "확인 중" : Running ? "실행 중" : Core.Flag(Data,"paused") ? "정지됨" : Core.Flag(Data,"supervising") ? "시작 준비 중" : "꺼짐"; } }
 public string External { get {
  if (!HasData || Error.Length>0) return "확인 필요";
  if (!Running) return "—";
  if (Id=="orbit") return Core.Flag(Data,"tunnel") ? "터널 실행 중" : "터널 확인 필요";
  if (Id=="talk") return Core.Flag(Data,"externalReady") ? "연결 준비됨" : "연결 준비 중";
  if (Id=="cloudflare" || Id=="mypc") return Core.Flag(Data,"tunnel") || Id=="cloudflare" ? "커넥터 실행 중" : "터널 확인 필요";
  if (Target=="service" || Target=="task") return "—";
  if (Id=="minecraft") return Core.Number(Data,"registeredAt")>0 ? "주소 등록됨" : "등록 확인 필요";
  if (Id=="video") {
   if (Core.Flag(Data,"externalReady")) return "Apps Script 연결됨";
   if (Core.Flag(Data,"localOnly")) return "이 PC에서만 접속";
  }
  return Core.Value(Data,"url").Length>0 ? "주소 있음 · 연결 미검증" : "주소 준비 중";
 } }
 public string Url { get { return Id=="minecraft" ? Core.MinecraftAddress : Core.Value(Data,"url"); } }
}

internal static class Core {
 public const string MinecraftAddress="wss://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/multiplayer";
 public static string Value(IDictionary<string,object> d,string key) { object v; return d.TryGetValue(key,out v) ? Convert.ToString(v) : ""; }
 public static bool Flag(IDictionary<string,object> d,string key) { bool v; return bool.TryParse(Value(d,key),out v)&&v; }
 public static decimal Number(IDictionary<string,object> d,string key) { decimal v; return decimal.TryParse(Value(d,key),out v)?v:0; }
 public static Dictionary<string,object> Parse(string text) {
  var value=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(text.TrimStart('\uFEFF'));
  if(value==null)throw new InvalidDataException("서버 응답이 비어 있습니다.");
  if(value.ContainsKey("error"))throw new InvalidOperationException(Value(value,"error"));
  return value;
 }
 public static string Serialize(object value) { return new JavaScriptSerializer().Serialize(value); }
 public static void WriteAtomic(string file,string content) {
  Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(file)));
  var temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
  try { File.WriteAllText(temp,content,new UTF8Encoding(false)); if(File.Exists(file))File.Replace(temp,file,null);else File.Move(temp,file); }
  finally { if(File.Exists(temp))File.Delete(temp); }
 }
 public static string Tail(string path,int maxBytes=262144) {
  using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)) {
   bool truncated=stream.Length>maxBytes;
   if(truncated)stream.Seek(-maxBytes,SeekOrigin.End);
   using(var reader=new StreamReader(stream,Encoding.UTF8,true)) { if(truncated)reader.ReadLine();return (truncated?"[최근 256KB만 표시]\r\n":"")+reader.ReadToEnd(); }
  }
 }
 public static string Redact(string text) {
  text=Regex.Replace(text??"",@"(?i)(Bearer\s+)[a-z0-9._~+/=\-]+","$1[숨김]");
  text=Regex.Replace(text,@"(?i)([""']?(?:password|passwd|secret|token|api[_-]?key|authorization|cookie|host[_-]?key)[""']?\s*[:=]\s*)(?:""[^""]*""|'[^']*'|[^\s,;}]+)","$1[숨김]");
  return Regex.Replace(text,@"(?i)(https?://[^\s?]+)\?[^\s]+","$1?[숨김]");
 }
 public static string FilterLogs(string text,string query,bool errors) {
  var lines=(text??"").Replace("\r\n","\n").Split('\n');
  return string.Join(Environment.NewLine,lines.Where(line=>(string.IsNullOrWhiteSpace(query)||line.IndexOf(query,StringComparison.OrdinalIgnoreCase)>=0)&&(!errors||Regex.IsMatch(line,@"error|warn|exception|fail|fatal|오류|실패|경고",RegexOptions.IgnoreCase))).ToArray());
 }
 public static Dictionary<string,object> ValidateOrbit(object source) {
  var d=source as Dictionary<string,object>;if(d==null)throw new InvalidDataException("ORBIT 설정이 없습니다.");
  var result=new Dictionary<string,object>();string[] keys={"capacity","cpu","memoryGb","fps","videoMbps"};decimal[] mins={1,1,1,15,2},maxs={10,4,4,30,16};
  for(int i=0;i<keys.Length;i++) { decimal v; if(!d.ContainsKey(keys[i])||!decimal.TryParse(Value(d,keys[i]),out v)||v<mins[i]||v>maxs[i]||(i==1?v*2!=decimal.Truncate(v*2):v!=decimal.Truncate(v)))throw new InvalidDataException("유효하지 않은 설정: "+keys[i]);result[keys[i]]=v; }
  return result;
 }
 public static async Task<Dictionary<string,object>> Change(string action,Func<string,Task<Dictionary<string,object>>> send,Func<Task<Dictionary<string,object>>> query,int timeoutMs=90000) {
  if(action!="start"&&action!="stop"&&action!="restart")throw new ArgumentException("지원하지 않는 작업");
  Dictionary<string,object> data;
  if(action=="restart") {
   data=await send("stop");await WaitState(false,data,query,timeoutMs);
   data=await send("start");return await WaitState(true,data,query,timeoutMs);
  }
  data=await send(action);return await WaitState(action=="start",data,query,timeoutMs);
 }
 static async Task<Dictionary<string,object>> WaitState(bool running,Dictionary<string,object> data,Func<Task<Dictionary<string,object>>> query,int timeoutMs) {
  var watch=Stopwatch.StartNew();
  while(true) {
   if(data.ContainsKey("running")&&Flag(data,"running")==running&&(!running||!Flag(data,"paused")))return data;
   if(watch.ElapsedMilliseconds>=timeoutMs)throw new TimeoutException("요청 후 서버 상태를 확인하지 못했습니다. 새로고침과 로그를 확인하세요.");
   await Task.Delay(1000);data=await query();
  }
 }
}

internal sealed class ServerBackend : IDisposable {
 sealed class ScriptOutput {
  readonly StringBuilder text=new StringBuilder();
  public readonly TaskCompletionSource<bool> Closed=new TaskCompletionSource<bool>();
  public void Receive(object sender,DataReceivedEventArgs e) {
   if(e.Data==null){Closed.TrySetResult(true);return;}
   lock(text)text.AppendLine(e.Data);
  }
  public string Text { get { lock(text)return text.ToString(); } }
 }
 readonly HttpClient http=new HttpClient(){Timeout=TimeSpan.FromSeconds(115)};
 readonly string runtime,launcher;
 public ServerBackend(string runtime,string launcher) { this.runtime=runtime;this.launcher=launcher; }
 public async Task<Dictionary<string,object>> Query(ManagedServer server) {
  var d=await Send(server,"status",null,false);
  if(!d.ContainsKey("running"))throw new InvalidDataException("상태 응답에 running 값이 없습니다.");
  return d;
 }
 public Task<Dictionary<string,object>> Change(ManagedServer server,string action) {
  return Core.Change(action,a=>Send(server,a,null,false),()=>Query(server),server.Id=="orbit"?180000:90000);
 }
 public Task<Dictionary<string,object>> Configure(ManagedServer server,Dictionary<string,object> settings,bool auto) {
  return Send(server,"configure",Core.ValidateOrbit(settings),auto);
 }
 public Task<Dictionary<string,object>> SendLocal(ManagedServer server,string action) {
  return Send(server,action,null,false);
 }
 async Task<Dictionary<string,object>> Minecraft(string action) {
  if(action=="start") {
   bool online=true;try { await Minecraft("status"); } catch { online=false; }
   if(!online) {
    if(!File.Exists(launcher))throw new FileNotFoundException("마인크래프트 실행 스크립트가 없습니다.",launcher);
    Process.Start(new ProcessStartInfo("wscript.exe","\""+launcher+"\""){UseShellExecute=false,CreateNoWindow=true});
    bool available=false;for(int i=0;i<20;i++){await Task.Delay(500);try{await Minecraft("status");available=true;break;}catch{}}
    if(!available)throw new InvalidOperationException("마인크래프트 관리자에 연결할 수 없습니다.");
   }
  }
  using(var request=new HttpRequestMessage(action=="status"?HttpMethod.Get:HttpMethod.Post,"http://127.0.0.1:25676/"+action))
  using(var timeout=new CancellationTokenSource(action=="status"?4000:110000)) {
   if(action!="status")request.Headers.TryAddWithoutValidation("Authorization","Bearer "+File.ReadAllText(Path.Combine(runtime,"host-key.txt")).Trim());
   using(var response=await http.SendAsync(request,timeout.Token)) { var body=await response.Content.ReadAsStringAsync();if(!response.IsSuccessStatusCode)throw new InvalidOperationException("관리 API 오류 "+(int)response.StatusCode+": "+Core.Redact(body));return Core.Parse(body); }
  }
 }
 async Task<Dictionary<string,object>> Send(ManagedServer s,string action,Dictionary<string,object> settings,bool auto) {
  if(s.Id=="minecraft")return await Minecraft(action);
  if(!File.Exists(s.Script))throw new FileNotFoundException("관리 스크립트가 없습니다.",s.Script);
  string result=Path.GetTempFileName(),input=null;
  try {
   string args="-NoProfile -ExecutionPolicy Bypass -File \""+s.Script+"\" -Action "+action;
   if(s.Id=="talk")args+=" -Json";
   if(!string.IsNullOrEmpty(s.Target)) {
    args+=" -Target "+s.Target;
    if(!string.IsNullOrEmpty(s.Resource))args+=" -Resource \""+s.Resource+"\"";
   }
   if(s.Id!="video")args+=" -ResultFile \""+result+"\"";
   if(settings!=null) { input=Path.GetTempFileName();File.WriteAllText(input,Core.Serialize(settings),new UTF8Encoding(false));args+=" -SettingsFile \""+input+"\" -AutoStart "+(auto?"1":"0"); }
   var info=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),"WindowsPowerShell\\v1.0\\powershell.exe"),args){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8};
   using(var p=Process.Start(info)) {
    var stdout=new ScriptOutput();var stderr=new ScriptOutput();
    p.OutputDataReceived+=stdout.Receive;p.ErrorDataReceived+=stderr.Receive;
    p.BeginOutputReadLine();p.BeginErrorReadLine();
    try {
     int timeout=action=="status"?20000:s.Id=="orbit"?300000:!string.IsNullOrEmpty(s.Target)?135000:65000;
     // The parameterless WaitForExit also waits for pipe EOF. Background services
     // can inherit those handles and keep them open after the script has exited.
     if(!await Task.Run(()=>p.WaitForExit(timeout))) { try{p.Kill();}catch{}throw new TimeoutException("관리 요청 시간이 초과되었습니다. 서버 작업이 남아 있을 수 있으니 상태를 다시 확인하세요."); }
     await Task.WhenAny(Task.WhenAll(stdout.Closed.Task,stderr.Closed.Task),Task.Delay(1000));
     var response=s.Id=="video"?stdout.Text:File.ReadAllText(result,Encoding.UTF8);
     if(string.IsNullOrWhiteSpace(response))throw new InvalidOperationException("관리 스크립트 응답 없음. "+Core.Redact(stderr.Text));
     var data=Core.Parse(response);if(p.ExitCode!=0)throw new InvalidOperationException("관리 스크립트 실패. "+Core.Redact(stderr.Text));return data;
    } finally {
     p.OutputDataReceived-=stdout.Receive;p.ErrorDataReceived-=stderr.Receive;
     try{p.CancelOutputRead();}catch(InvalidOperationException){}
     try{p.CancelErrorRead();}catch(InvalidOperationException){}
    }
   }
  } finally { try{File.Delete(result);}catch{}if(input!=null)try{File.Delete(input);}catch{} }
 }
 public void Dispose(){http.Dispose();}
}
