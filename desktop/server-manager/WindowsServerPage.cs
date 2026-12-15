using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

partial class ServerManager {
 readonly DataGridView windowsGrid=new DataGridView();
 readonly List<ServerRegistration> registrations=new List<ServerRegistration>();
 string windowsScript;
 Label inventoryStatus;
 Button registerService;
 bool scanningWindows;

 sealed class ServerRegistration {
  public string Id { get; set; }
  public string Name { get; set; }
  public string Type { get; set; }
  public string Resource { get; set; }
 }

 string RegistrationFile { get { return Path.Combine(dataFolder,"registered-servers.json"); } }
 string CloudOwnersFile { get { return Path.Combine(dataFolder,"cloudflare-servers.json"); } }

 void LoadWindowsServers(string root) {
  windowsScript=Path.Combine(root,"WindowsServers.ps1");
  if(Directory.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"MYPC Private",".local")))
   servers.Add(WindowsServer("mypc","MYPC Private","mypc",null,"Windows PC 원격 접속과 MYPC 전용 터널을 제어합니다."));
  AddInstalledService("tightvnc","TightVNC 서버","tvnserver");
  AddInstalledService("chrome-remote","Chrome 원격 데스크톱","chromoting");
  if(File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),".config","webgpt","start-worker.ps1")))
   servers.Add(WindowsServer("webgpt","WebGPT 워커","task","\\WebGPT-Worker","예약 작업으로 실행되는 WebGPT 워커입니다."));
  servers.Add(WindowsServer("preview","콘솔 미리보기","preview",null,"내 PC에서 열리는 ZAPLY 콘솔 미리보기 서버입니다."));
  servers.Add(WindowsServer("cloudflare","Cloudflare 터널","cloudflare",null,"이 PC의 cloudflared 커넥터와 등록된 자동 시작을 제어합니다."));
  if(!File.Exists(RegistrationFile))return;
  try {
   var saved=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<List<ServerRegistration>>(File.ReadAllText(RegistrationFile));
   foreach(var entry in saved) {
    if(!ValidRegistration(entry) || servers.Any(s=>s.Id==entry.Id))continue;
    registrations.Add(entry);
    servers.Add(CreateRegisteredServer(entry));
   }
  } catch { preferenceWarning="추가 서버 목록을 읽을 수 없습니다. 관리 데이터 폴더의 registered-servers.json을 확인하세요."; }
 }

 void AddInstalledService(string id,string name,string service) {
  using(var key=Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\"+service)) {
   if(key!=null)servers.Add(WindowsServer(id,name,"service",service,"Windows 서비스의 시작과 종료를 제어합니다."));
  }
 }

 ManagedServer WindowsServer(string id,string name,string target,string resource,string description) {
  return new ManagedServer {Id=id,Name=name,Script=windowsScript,Target=target,Resource=resource,Description=description};
 }

 static bool ValidRegistration(ServerRegistration entry) {
  if(entry==null || !Regex.IsMatch(entry.Id??"", @"^local-[a-f0-9]{32}$") ||
   string.IsNullOrWhiteSpace(entry.Name) || string.IsNullOrWhiteSpace(entry.Resource))return false;
  if(entry.Type=="service")return Regex.IsMatch(entry.Resource,@"^[\w .$-]+$");
  if(entry.Type=="task")return Regex.IsMatch(entry.Resource,@"^\\[\w .\\$-]+$");
  return entry.Type=="script" && Path.IsPathRooted(entry.Resource) &&
   string.Equals(Path.GetExtension(entry.Resource),".ps1",StringComparison.OrdinalIgnoreCase);
 }

 ManagedServer CreateRegisteredServer(ServerRegistration entry) {
  if(entry.Type!="script")return WindowsServer(entry.Id,entry.Name,entry.Type,entry.Resource,"이 PC에 등록한 Windows 서버입니다.");
  string project=Path.GetDirectoryName(entry.Resource);
  return new ManagedServer {Id=entry.Id,Name=entry.Name,Script=entry.Resource,Folder=project,Project=project,
   Description="등록된 관리 스크립트로 시작·종료·재시작합니다."};
 }

 void BuildWindowsPage() {
  var page=NewPage("windows","이 PC 서버 찾기","현재 TCP 포트를 열어 둔 프로세스를 표시합니다. 새 서버는 관리 방법을 지정해 등록할 수 있습니다.");
  var actions=Top(page,56);
  ButtonAt(actions,"다시 검색",0,5,112).Click+=async(s,e)=>await ScanWindows();
  registerService=ButtonAt(actions,"선택 서비스 등록",121,5,155);
  registerService.Enabled=false;
  registerService.Click+=async(s,e)=>{
   var row=windowsGrid.CurrentRow;
   if(row!=null)await RegisterServer(Convert.ToString(row.Cells["process"].Value),Convert.ToString(row.Cells["service"].Value));
  };
  ButtonAt(actions,"다른 서버 등록",287,5,150).Click+=async(s,e)=>await RegisterServer("","");
  inventoryStatus=LabelAt(Top(page,46),"검색 대기 중",1,5,840,35,10,Muted,false);
  StyleGrid(windowsGrid);
  windowsGrid.ReadOnly=true;windowsGrid.RowTemplate.Height=38;
  foreach(var col in new[]{new[]{"process","프로세스","100"},new[]{"pid","PID","44"},new[]{"listen","수신 주소","190"},new[]{"service","서비스 또는 등록 서버","165"}})
   windowsGrid.Columns.Add(new DataGridViewTextBoxColumn{Name=col[0],HeaderText=col[1],FillWeight=int.Parse(col[2])});
  windowsGrid.SelectionChanged+=(s,e)=>{
   var row=windowsGrid.CurrentRow;
   string value=row==null?"":Convert.ToString(row.Cells["service"].Value);
   registerService.Enabled=row!=null&&row.Tag==null&&!string.IsNullOrWhiteSpace(value)&&value.IndexOf(',')<0;
  };
  windowsGrid.CellDoubleClick+=(s,e)=>{
   if(e.RowIndex>=0&&windowsGrid.Rows[e.RowIndex].Tag is ManagedServer)SelectPage(((ManagedServer)windowsGrid.Rows[e.RowIndex].Tag).Id);
  };
  Append(page,windowsGrid);
 }

 ManagedServer ListenerServer(Dictionary<string,object> entry) {
  var service=Core.Value(entry,"services");
  var registered=servers.FirstOrDefault(s=>s.Target=="service"&&string.Equals(s.Resource,service,StringComparison.OrdinalIgnoreCase));
  if(registered!=null)return registered;
  string name=Core.Value(entry,"name");
  if(name=="cloudflared")return servers.First(s=>s.Id=="cloudflare");
  if(name!="node"&&name!="java")return null;
  var ports=((IEnumerable)entry["ports"]).Cast<object>().Select(Convert.ToInt32).ToArray();
  var id=ports.Contains(47861)?"mypc":ports.Contains(47831)?"orbit":ports.Contains(4173)?"video":ports.Contains(4180)?"preview":
   ports.Contains(25565)||ports.Contains(25676)?"minecraft":"";
  return servers.FirstOrDefault(s=>s.Id==id);
 }

 async Task ScanWindows() {
  if(scanningWindows||closing)return;
  scanningWindows=true;
  inventoryStatus.Text="열린 TCP 포트 확인 중…";
  try {
   var data=await backend.Query(WindowsServer("inventory","이 PC","inventory",null,""));
   if(closing)return;
   var selected=windowsGrid.CurrentRow==null?"":Convert.ToString(windowsGrid.CurrentRow.Cells["pid"].Value);
   windowsGrid.Rows.Clear();
   var entries=((IEnumerable)data["listeners"]).Cast<Dictionary<string,object>>()
    .Select(entry=>new {Entry=entry,Server=ListenerServer(entry)})
    .OrderBy(item=>item.Server==null).ThenBy(item=>item.Server==null?Core.Value(item.Entry,"name"):item.Server.Name);
   foreach(var item in entries) {
    var entry=item.Entry;
    string pid=Core.Value(entry,"pid"),name=Core.Value(entry,"name");
    int index=windowsGrid.Rows.Add(name.Length>0?name:"확인 필요",pid,Core.Value(entry,"endpoints"),
     item.Server==null?Core.Value(entry,"services"):item.Server.Name);
    windowsGrid.Rows[index].Tag=item.Server;
    if(pid==selected)windowsGrid.CurrentCell=windowsGrid.Rows[index].Cells[0];
   }
   var selectedRow=windowsGrid.CurrentRow;
   string selectedService=selectedRow==null?"":Convert.ToString(selectedRow.Cells["service"].Value);
   registerService.Enabled=selectedRow!=null&&selectedRow.Tag==null&&!string.IsNullOrWhiteSpace(selectedService)&&selectedService.IndexOf(',')<0;
   inventoryStatus.Text="수신 중인 프로세스 "+windowsGrid.Rows.Count+"개 · "+DateTime.Now.ToString("HH:mm:ss");
  } catch(Exception ex) { if(!closing)inventoryStatus.Text="검색 실패 · "+Core.Redact(ex.Message); }
  finally {scanningWindows=false;}
 }

 async void BeginWindowsScan() { await ScanWindows(); }

 async Task RegisterServer(string name,string service) {
  if(batchBusy||servers.Any(s=>s.Busy))return;
  using(var dialog=new Form {Text="이 PC 서버 등록",ClientSize=new Size(560,255),FormBorderStyle=FormBorderStyle.FixedDialog,
   StartPosition=FormStartPosition.CenterParent,MaximizeBox=false,MinimizeBox=false,BackColor=Bg,ForeColor=Ink,Font=Font}) {
   LabelAt(dialog,"서버 이름",16,18,130,29,10,Muted,false);
   LabelAt(dialog,"관리 방법",16,61,130,29,10,Muted,false);
   var resourceLabel=LabelAt(dialog,"",16,106,137,34,10,Muted,false);
   var display=new TextBox{Left=155,Top=17,Width=380,Text=service==""?name:service,MaxLength=64};
   var kind=new ComboBox{Left=155,Top=59,Width=380,DropDownStyle=ComboBoxStyle.DropDownList};
   var source=new TextBox{Left=155,Top=104,Width=380,Text=service};
   var hint=LabelAt(dialog,"",16,145,525,52,9,Muted,false);
   dialog.Controls.AddRange(new Control[]{display,kind,source});
   kind.Items.AddRange(new object[]{"Windows 서비스","예약 작업","PowerShell 관리 스크립트"});
   kind.SelectedIndexChanged+=(s,e)=>{
    resourceLabel.Text=new[]{"서비스 이름","작업 경로","스크립트 경로"}[kind.SelectedIndex];
    hint.Text=new[]{"예: tvnserver","예: \\WebGPT-Worker","스크립트는 -Action status/start/stop과 -ResultFile을 받아 running 상태를 JSON으로 써야 합니다."}[kind.SelectedIndex];
   };
   kind.SelectedIndex=0;
   var accept=ButtonAt(dialog,"등록",345,207,90,32,Color.FromArgb(28,109,87));var cancel=ButtonAt(dialog,"취소",445,207,90,32);
   cancel.DialogResult=DialogResult.Cancel;dialog.AcceptButton=accept;dialog.CancelButton=cancel;
   accept.Click+=(s,e)=>{
    var entry=new ServerRegistration{Id="local-"+Guid.NewGuid().ToString("N"),Name=display.Text.Trim(),
     Type=new[]{"service","task","script"}[kind.SelectedIndex],Resource=source.Text.Trim().Trim('"')};
    if(!ValidRegistration(entry)||(entry.Type=="script"&&!File.Exists(entry.Resource))) {
     MessageBox.Show(dialog,"서버 이름과 관리 경로를 확인하세요.","등록 확인");return;
    }
    if(servers.Any(v=>string.Equals(v.Resource??v.Script,entry.Resource,StringComparison.OrdinalIgnoreCase)||
                      string.Equals(v.Name,entry.Name,StringComparison.OrdinalIgnoreCase))) {
     MessageBox.Show(dialog,"이미 등록된 서버입니다.","등록 확인");return;
    }
    try {
     Core.WriteAtomic(RegistrationFile,Core.Serialize(registrations.Concat(new[]{entry}).ToArray()));
     registrations.Add(entry);
     var server=CreateRegisteredServer(entry);servers.Add(server);AddOverviewRow(server);BuildServerPage(server);
     dialog.Tag=server;dialog.DialogResult=DialogResult.OK;
    } catch(Exception ex) { MessageBox.Show(dialog,Core.Redact(ex.Message),"등록 실패"); }
   };
   if(dialog.ShowDialog(this)==DialogResult.OK) {
    var server=(ManagedServer)dialog.Tag;
    SelectPage(server.Id);
    await RefreshOne(server);
   }
  }
 }

 static bool TunnelRunning(ManagedServer server,Dictionary<string,object> status,bool connectorOnly=false) {
  if(server.Id!="minecraft")return Core.Flag(status,"tunnel") || (!connectorOnly&&server.Id=="mypc"&&Core.Flag(status,"running"));
  int pid=(int)Core.Number(status,"tunnelPid");
  if(pid<=0)return false;
  try { using(var process=Process.GetProcessById(pid))return !process.HasExited&&process.ProcessName=="cloudflared"; }
  catch(ArgumentException) { return false; }
  catch(InvalidOperationException) { return false; }
 }

 async Task<Dictionary<string,object>> ChangeCloudflare(ManagedServer cloud,string action) {
  if(action=="restart") {
   await ChangeCloudflare(cloud,"stop");
   return await ChangeCloudflare(cloud,"start");
  }
  var saved=new HashSet<string>(StringComparer.Ordinal);
  if(File.Exists(CloudOwnersFile))saved.UnionWith(new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<string[]>(File.ReadAllText(CloudOwnersFile)));
  var owners=servers.Where(s=>s.Id=="mypc"||s.Id=="orbit"||s.Id=="minecraft").ToArray();
  var failures=new List<string>();
  if(action=="stop") {
   foreach(var owner in owners) {
    Dictionary<string,object> status;
    try { status=await backend.Query(owner); }
    catch { continue; }
    if(!TunnelRunning(owner,status))continue;
    saved.Add(owner.Id);
    Core.WriteAtomic(CloudOwnersFile,Core.Serialize(saved.ToArray()));
    if(!await Perform(owner,"stop",false))failures.Add(owner.Name);
   }
   cloud.Resource=null;
   await backend.Change(cloud,"stop");
   await Task.Delay(17000);
   var verified=await backend.Query(cloud);
   if(Core.Flag(verified,"running"))failures.Add("cloudflared가 자동으로 다시 시작됨");
   if(failures.Count>0)throw new InvalidOperationException("중지 확인 필요 · "+string.Join(", ",failures));
   return verified;
  }
  foreach(var owner in owners.Where(s=>saved.Contains(s.Id))) {
   if(!await Perform(owner,"start",false)) { failures.Add(owner.Name);continue; }
   var watch=Stopwatch.StartNew();
   bool restored=false;
   while(watch.Elapsed<TimeSpan.FromSeconds(25)) {
    try { if(TunnelRunning(owner,await backend.Query(owner),true)) { restored=true;break; } }
    catch { }
    await Task.Delay(1500);
   }
   if(!restored) { failures.Add(owner.Name+" 터널");continue; }
   saved.Remove(owner.Id);
   Core.WriteAtomic(CloudOwnersFile,Core.Serialize(saved.ToArray()));
  }
  var statusAfterOwners=await backend.Query(cloud);
  cloud.Resource=Core.Flag(statusAfterOwners,"running")||failures.Count>0?"restore":"start-default";
  if(Core.Flag(statusAfterOwners,"managed") && (!Core.Flag(statusAfterOwners,"running")||Core.Flag(statusAfterOwners,"restorePending"))) {
   statusAfterOwners=Core.Flag(statusAfterOwners,"running")||failures.Count>0
    ? await backend.SendLocal(cloud,"start") : await backend.Change(cloud,"start");
  }
  if(failures.Count>0)throw new InvalidOperationException("시작 확인 필요 · "+string.Join(", ",failures));
  if(!Core.Flag(statusAfterOwners,"running"))throw new InvalidOperationException("실행 중인 커넥터가 없습니다. 해당 터널을 사용하는 서버나 예약 작업을 시작하세요.");
  return statusAfterOwners;
 }
}
