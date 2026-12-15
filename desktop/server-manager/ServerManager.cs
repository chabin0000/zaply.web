using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

partial class ServerManager : Form {
 internal static readonly Color Bg=Color.FromArgb(17,21,28),Card=Color.FromArgb(27,34,44),Ink=Color.FromArgb(235,241,248),Muted=Color.FromArgb(153,169,189),Accent=Color.FromArgb(69,218,174),Danger=Color.FromArgb(169,64,80),Amber=Color.FromArgb(245,188,94);
 readonly List<ManagedServer> servers=new List<ManagedServer>();
 readonly Dictionary<string,Panel> pages=new Dictionary<string,Panel>();
 readonly Dictionary<string,Button> navigation=new Dictionary<string,Button>();
 readonly Dictionary<string,Label> serverStates=new Dictionary<string,Label>();
 readonly Dictionary<string,List<Button>> serverButtons=new Dictionary<string,List<Button>>();
 readonly Panel rail=new Panel(),content=new Panel();
 readonly Label footer=new Label(),overviewSummary=new Label();
 readonly DataGridView overview=new DataGridView();
 readonly TextBox recent=new TextBox();
 readonly Timer refreshTimer=new Timer();
 readonly ServerBackend backend;
 readonly string dataFolder;
 readonly string mode;
 bool refreshing,batchBusy,closing;
 int refreshSeconds=10; bool polling=true,notifications=true,minimizeToTray=true;
 NotifyIcon tray;
 public ServerManager(string[] args) {
  mode=args.Length>0?args[0]:"";
  var root=AppDomain.CurrentDomain.BaseDirectory;
  var config=Core.Parse(File.ReadAllText(Path.Combine(root,"settings.json")));
  dataFolder=Path.Combine(root,"manager-data");LoadPreferences();LoadHistory();
  string runtime=Core.Value(config,"runtime"),launcher=Core.Value(config,"launcher");
  if(string.IsNullOrWhiteSpace(runtime)||string.IsNullOrWhiteSpace(launcher))throw new InvalidDataException("settings.json에 runtime과 launcher가 필요합니다.");
  backend=new ServerBackend(runtime,launcher);
  servers.Add(new ManagedServer{Id="minecraft",Name="마인크래프트",Description="월드 저장을 지원하는 게임 서버",Folder=runtime,Project=Path.GetDirectoryName(Path.GetDirectoryName(runtime)),Script=launcher});
  foreach(var id in new[]{"video","talk","orbit"}) {
   string script=Core.Value(config,id+"Script");if((id=="video"||id=="talk")&&string.IsNullOrWhiteSpace(script))continue;if(string.IsNullOrWhiteSpace(script))throw new InvalidDataException(id+"Script 경로가 필요합니다.");
   string project=Path.GetDirectoryName(Path.GetDirectoryName(script));
   servers.Add(new ManagedServer{Id=id,Name=id=="video"?"유튜브 서버":id=="talk"?"TALK 서버":"원격 컴퓨터",Description=id=="video"?"ZAPLAY VIDEO · 미디어와 외부 접속":id=="talk"?"TALK · 채팅과 파일 서버":"ORBIT · 가상 컴퓨터와 외부 접속",Script=script,Project=project,Folder=Path.Combine(project,id=="orbit"?".local":".runtime")});
  }
  LoadWindowsServers(root);
  Text="ZAPLY 서버 관리 · v2.2";ClientSize=new Size(1180,820);MinimumSize=new Size(1120,780);StartPosition=FormStartPosition.CenterScreen;BackColor=Bg;ForeColor=Ink;Font=new Font("맑은 고딕",10);AutoScaleMode=AutoScaleMode.Dpi;KeyPreview=true;
  footer.Dock=DockStyle.Bottom;footer.Height=32;footer.ForeColor=Muted;footer.BackColor=Card;footer.Padding=new Padding(16,6,0,0);footer.Font=new Font(Font.FontFamily,9);Controls.Add(footer);
  rail.Dock=DockStyle.Left;rail.Width=200;rail.BackColor=Color.FromArgb(22,27,35);Controls.Add(rail);
  content.Dock=DockStyle.Fill;Controls.Add(content);content.BringToFront();
  LabelAt(rail,"ZAPLY",24,25,165,40,23,Ink,true);LabelAt(rail,"SERVER MANAGER  /  2.2",26,71,170,24,8,Muted,false);
  AddNav("overview","전체 현황",115);int y=171;
  foreach(var server in servers.Where(s=>s.Target==null || s.Id=="cloudflare")) { AddNav(server.Id,server.Name,y);y+=47; }
  y+=14;AddNav("windows","이 PC 서버 찾기",y);AddNav("history","작업 이력",y+47);AddNav("tools","관리 도구 · 설정",y+94);
  var railHint=LabelAt(rail,"F5  새로고침\n\n앱을 닫아도\n서버는 계속 실행됩니다.",25,650,155,100,9,Muted,false);railHint.Anchor=AnchorStyles.Bottom|AnchorStyles.Left;
  BuildOverview();foreach(var s in servers)BuildServerPage(s);BuildWindowsPage();BuildHistoryPage();BuildToolsPage();SetupTray();
  refreshTimer.Interval=refreshSeconds*1000;refreshTimer.Tick+=async(s,e)=>{if(polling)await RefreshAll();};
  KeyDown+=async(s,e)=>{if(e.KeyCode==Keys.F5){e.Handled=true;await RefreshAll();}};
  Resize+=(s,e)=>{if(WindowState==FormWindowState.Minimized&&minimizeToTray&&tray!=null){Hide();tray.Visible=true;}};
  FormClosing+=(s,e)=>{if(batchBusy||servers.Any(v=>v.Busy)){e.Cancel=true;MessageBox.Show(this,"서버 작업을 처리 중입니다. 완료 후 앱을 닫아 주세요.","작업 진행 중");return;}closing=true;refreshTimer.Stop();if(tray!=null)tray.Dispose();};
  Shown+=async(s,e)=>{SelectPage(mode=="--capture-orbit"?"orbit":mode=="--capture-windows"?"windows":servers.Any(v=>"--"+v.Id==mode)?mode.Substring(2):"overview");Record("관리 앱","앱 열기","서버 상태 확인 시작");await RefreshAll();refreshTimer.Start();if(mode=="--capture"||mode=="--capture-orbit"||mode=="--capture-windows"){while(scanningWindows)await Task.Delay(100);await Task.Delay(500);using(var bitmap=new Bitmap(Width,Height)){DrawToBitmap(bitmap,new Rectangle(Point.Empty,Size));bitmap.Save(Path.Combine(root,"preview.png"));}Close();}};
 }
 void AddNav(string id,string text,int y) { var b=ButtonAt(rail,text,14,y,172,43,rail.BackColor);b.TextAlign=ContentAlignment.MiddleLeft;b.Padding=new Padding(12,0,0,0);b.Click+=(s,e)=>SelectPage(id);navigation[id]=b; }
 void SelectPage(string id) { foreach(var p in pages){p.Value.Visible=p.Key==id;if(p.Key==id)p.Value.BringToFront();}foreach(var n in navigation){n.Value.BackColor=n.Key==id?Card:rail.BackColor;n.Value.ForeColor=n.Key==id?Accent:Muted;}if(id=="history")RenderHistory();if(id=="windows")BeginWindowsScan(); }
 Panel NewPage(string id,string title,string subtitle) {
  var page=new Panel{Dock=DockStyle.Fill,BackColor=Bg,Visible=false,Padding=new Padding(26,0,26,16)};content.Controls.Add(page);pages[id]=page;
  var header=new Panel{Dock=DockStyle.Top,Height=105};page.Controls.Add(header);
  LabelAt(header,title,0,22,790,42,25,Ink,true);LabelAt(header,subtitle,3,70,850,29,10,Muted,false);return page;
 }
 static void Append(Control parent,Control child) { parent.Controls.Add(child);child.BringToFront(); }
 new static Panel Top(Control parent,int height) { var p=new Panel{Dock=DockStyle.Top,Height=height};Append(parent,p);return p; }
 static Label LabelAt(Control p,string text,int x,int y,int w,int h,int size,Color color,bool bold) {var l=new Label{Text=text,Left=x,Top=y,Width=w,Height=h,ForeColor=color,Font=new Font("맑은 고딕",size,bold?FontStyle.Bold:FontStyle.Regular)};p.Controls.Add(l);return l;}
 static Button ButtonAt(Control p,string text,int x,int y,int w=110,int h=36,Color? color=null) {var b=new Button{Text=text,Left=x,Top=y,Width=w,Height=h,BackColor=color??Color.FromArgb(43,54,69),ForeColor=Ink,FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand};b.FlatAppearance.BorderSize=0;p.Controls.Add(b);return b;}
 static TextBox ReadBox(Control p) {var t=new TextBox{Dock=DockStyle.Fill,Multiline=true,ReadOnly=true,ScrollBars=ScrollBars.Both,WordWrap=false,BackColor=Color.FromArgb(12,16,22),ForeColor=Muted,BorderStyle=BorderStyle.FixedSingle,Font=new Font("Consolas",9)};Append(p,t);return t;}
 static void StyleGrid(DataGridView grid) {
  grid.Dock=DockStyle.Fill;grid.BackgroundColor=Card;grid.BorderStyle=BorderStyle.None;grid.RowHeadersVisible=false;grid.AllowUserToAddRows=grid.AllowUserToDeleteRows=grid.AllowUserToResizeRows=false;grid.MultiSelect=false;grid.SelectionMode=DataGridViewSelectionMode.FullRowSelect;grid.AutoSizeColumnsMode=DataGridViewAutoSizeColumnsMode.Fill;grid.EnableHeadersVisualStyles=false;grid.ColumnHeadersHeight=42;grid.RowTemplate.Height=58;grid.GridColor=Color.FromArgb(44,54,66);
  grid.DefaultCellStyle=new DataGridViewCellStyle{BackColor=Card,ForeColor=Ink,SelectionBackColor=Color.FromArgb(42,64,73),SelectionForeColor=Ink,Padding=new Padding(5)};
  grid.ColumnHeadersDefaultCellStyle=new DataGridViewCellStyle{BackColor=Color.FromArgb(33,42,54),ForeColor=Muted,Padding=new Padding(5)};
 }
 void BuildOverview() {
  var page=NewPage("overview","서버 전체 현황","이 PC에 등록된 프로젝트, 원격 접속 서비스, Cloudflare 터널을 제어합니다.");
  var summary=Top(page,61);overviewSummary.SetBounds(0,4,850,53);overviewSummary.ForeColor=Ink;overviewSummary.Font=new Font(Font.FontFamily,13,FontStyle.Bold);summary.Controls.Add(overviewSummary);
  var table=Top(page,362);StyleGrid(overview);overview.RowTemplate.Height=35;table.Controls.Add(overview);
  overview.Columns.Add(new DataGridViewCheckBoxColumn{Name="pick",HeaderText="선택",FillWeight=40});
  foreach(var col in new[]{new[]{"name","서버","140"},new[]{"state","실행 상태","95"},new[]{"external","외부 연결","145"},new[]{"info","서버 정보","125"},new[]{"time","확인 시각","75"}})overview.Columns.Add(new DataGridViewTextBoxColumn{Name=col[0],HeaderText=col[1],FillWeight=int.Parse(col[2]),ReadOnly=true});
  foreach(var s in servers)AddOverviewRow(s);
  overview.CurrentCellDirtyStateChanged+=(s,e)=>{if(overview.IsCurrentCellDirty)overview.CommitEdit(DataGridViewDataErrorContexts.Commit);};
  overview.CellDoubleClick+=(s,e)=>{if(e.RowIndex>=0&&e.ColumnIndex!=0)SelectPage(((ManagedServer)overview.Rows[e.RowIndex].Tag).Id);};
  var actions=Top(page,52);var all=new CheckBox{Text="모두 선택",Left=0,Top=15,Width=115};actions.Controls.Add(all);all.CheckedChanged+=(s,e)=>{foreach(DataGridViewRow row in overview.Rows)row.Cells[0].Value=all.Checked;};
  int x=121;foreach(var action in new[]{"start","stop","restart"}){string a=action;ButtonAt(actions,"선택 "+ActionName(a),x,10,120,36,a=="start"?Color.FromArgb(28,109,87):a=="stop"?Danger:(Color?)null).Click+=async(s,e)=>await Batch(a);x+=130;}
  ButtonAt(actions,"새로고침  F5",x+10,10,145).Click+=async(s,e)=>await RefreshAll();
  var allActions=Top(page,51);
  ButtonAt(allActions,"모든 서버 시작",0,5,160,36,Color.FromArgb(28,109,87)).Click+=async(s,e)=>await Batch("start",true);
  ButtonAt(allActions,"모든 서버 끄기",170,5,160,36,Danger).Click+=async(s,e)=>await Batch("stop",true);
  ButtonAt(allActions,"이 PC 서버 찾기",340,5,163).Click+=(s,e)=>SelectPage("windows");
  LabelAt(Top(page,31),"최근 작업  ·  서버를 더블 클릭하면 상세 화면으로 이동합니다.",0,2,840,25,10,Muted,false);
  recent.Dock=DockStyle.Fill;recent.Multiline=true;recent.ReadOnly=true;recent.BackColor=Card;recent.ForeColor=Muted;recent.BorderStyle=BorderStyle.None;recent.Font=new Font(Font.FontFamily,10);Append(page,recent);RenderHistory();
 }
 void AddOverviewRow(ManagedServer s) {
  int row=overview.Rows.Add(false,s.Name,"확인 중","—","—","—");
  overview.Rows[row].Tag=s;
 }
 void BuildServerPage(ManagedServer server) {
  var page=NewPage(server.Id,server.Name,server.Description);
  var statusPanel=Top(page,86);statusPanel.BackColor=Card;var label=LabelAt(statusPanel,"확인 중",16,12,820,68,11,Ink,false);label.Anchor=AnchorStyles.Left|AnchorStyles.Top|AnchorStyles.Right;serverStates[server.Id]=label;
  var bar=Top(page,57);var buttons=new List<Button>();serverButtons[server.Id]=buttons;int x=0;
  foreach(var action in new[]{"start","stop","restart"}){string a=action;var b=ButtonAt(bar,server.Id=="cloudflare"?(a=="start"?"터널 켜기":a=="stop"?"터널 전부 끄기":ActionName(a)):ActionName(a),x,10,server.Id=="cloudflare"?125:100,36,a=="start"?Color.FromArgb(28,109,87):a=="stop"?Danger:(Color?)null);b.Click+=async(s,e)=>await Perform(server,a,true);buttons.Add(b);x+=server.Id=="cloudflare"?135:110;}
  if(server.Target==null) {
  ButtonAt(bar,"주소 복사",330,10,105).Click+=(s,e)=>Ui(()=>CopyAddress(server));
  ButtonAt(bar,"사이트 열기",445,10,110).Click+=(s,e)=>Ui(()=>OpenAddress(server));
  ButtonAt(bar,"로그 폴더",565,10,110).Click+=(s,e)=>Ui(()=>OpenFolder(server.Folder));
  ButtonAt(bar,"프로젝트",685,10,105).Click+=(s,e)=>Ui(()=>OpenFolder(server.Project));
  if(server.Id=="orbit")BuildOrbitSettings(page,server);
  BuildLogViewer(page,server);
  } else if(server.Id=="preview") {
   ButtonAt(bar,"사이트 열기",330,10,112).Click+=(s,e)=>Ui(()=>OpenAddress(server));
  } else if(server.Id=="cloudflare") {
   buttons[2].Visible=false;
   LabelAt(Top(page,70),"터널을 끄면 이 PC에서 연결 중인 MYPC·ORBIT·마인크래프트의 외부 접속이 끊길 수 있습니다.\n터널 켜기는 이 화면에서 중지한 서버와 등록된 터널 실행 설정을 복구합니다.",0,7,840,58,10,Muted,false);
  }
  UpdateServer(server);
 }
 string Info(ManagedServer s) { if(!s.HasData)return "—";if(s.Id=="cloudflare")return "커넥터 "+Core.Value(s.Data,"connectors")+"개";if(s.Target=="service"||s.Target=="task")return Core.Value(s.Data,"info");if(s.Id=="orbit")return Core.Value(s.Data,"connected")+" / "+Core.Value(s.Data,"capacity")+"명 · 준비 "+Core.Value(s.Data,"ready")+"대";if(s.Id=="minecraft")return "게임 포트 25565";return "포트 "+Core.Value(s.Data,"port")+(s.Id=="talk"?" · 자동 시작 "+(Core.Flag(s.Data,"autostart")?"켜짐":"꺼짐"):""); }
 void UpdateServer(ManagedServer s) {
  if(closing||IsDisposed)return;
  var label=serverStates[s.Id];label.Text=s.Status+"    /    "+s.External+"\n"+(s.Error.Length>0?Core.Redact(s.Error):Info(s)+"    ·    "+(s.CheckedAt==default(DateTime)?"확인 전":"확인 "+s.CheckedAt.ToString("HH:mm:ss")+"  ·  조회 "+(s.QueryMs/1000d).ToString("0.0")+"초"))+(s.Url.Length>0?"\n접속 주소: "+s.Url:"");label.ForeColor=s.Error.Length>0?Amber:Ink;
  foreach(var b in serverButtons[s.Id])b.Enabled=!s.Busy&&!batchBusy;
  serverButtons[s.Id][0].Enabled&=!s.Running||s.Error.Length>0;
  serverButtons[s.Id][1].Enabled&=s.Running||!s.HasData||!Core.Flag(s.Data,"paused")||s.Error.Length>0;
  serverButtons[s.Id][2].Enabled&=s.Running&&s.Error.Length==0;
  if(s.Id=="cloudflare"){serverButtons[s.Id][0].Enabled=!s.Busy&&!batchBusy;serverButtons[s.Id][1].Enabled=!s.Busy&&!batchBusy;serverButtons[s.Id][2].Enabled=false;}
  var row=overview.Rows.Cast<DataGridViewRow>().First(r=>r.Tag==s);row.Cells["state"].Value=s.Status;row.Cells["external"].Value=s.External;row.Cells["info"].Value=Info(s);row.Cells["time"].Value=s.CheckedAt==default(DateTime)?"—":s.CheckedAt.ToString("HH:mm:ss");row.Cells["state"].Style.ForeColor=s.Error.Length>0?Amber:s.Running?Accent:Muted;
  overviewSummary.Text="실행 중 "+servers.Count(v=>v.Running&&v.Error.Length==0)+"    /    전체 "+servers.Count+"대     ·     확인 필요 "+servers.Count(v=>v.Error.Length>0)+"\n"+(servers.Any(v=>v.Busy)?"서버 작업을 처리하고 있습니다.":"필요한 서버를 선택해 시작·종료·재시작할 수 있습니다.");
  if(s.Id=="orbit")UpdateOrbitSettings(s);UpdateLogViewer(s);UpdateFooter();
 }
 void UpdateFooter() { footer.Text=(polling?"자동 새로고침 "+refreshSeconds+"초":"자동 새로고침 일시 정지")+"    |    "+(refreshing?"상태 확인 중":"로컬 PC에서 관리")+"    |    "+(servers.Any(s=>s.Busy)?"작업 진행 중":"준비됨"); }
 async Task RefreshAll() {
  if(closing)return;if(refreshing){while(refreshing&&!closing)await Task.Delay(100);return;}refreshing=true;UpdateFooter();
  try { await Task.WhenAll(servers.Select(s=>RefreshOne(s)).ToArray()); if(pages["windows"].Visible)await ScanWindows(); }
  finally {refreshing=false;if(!closing)UpdateFooter();}
 }
 async Task RefreshOne(ManagedServer s) {
  if(s.Querying||s.Busy||closing)return;s.Querying=true;int revision=s.Revision;bool entered=false;
  try { entered=await s.Gate.WaitAsync(0);if(!entered)return;var watch=Stopwatch.StartNew();bool wasRunning=s.Running;bool known=s.HasData;string oldError=s.Error;
   try { var data=await backend.Query(s);if(closing||s.Revision!=revision)return;s.Data=data;s.HasData=true;s.Error="";s.CheckedAt=DateTime.Now;s.QueryMs=watch.ElapsedMilliseconds;
    if(known&&wasRunning!=s.Running){Record(s.Name,"상태 변화",s.Status);if(notifications)Notify(s.Name,s.Status);}else if(oldError.Length>0){Record(s.Name,"상태 조회","연결 복구");}
   } catch(Exception ex) { if(closing||s.Revision!=revision)return;s.Error=Core.Redact(ex.Message);s.CheckedAt=DateTime.Now;if(oldError.Length==0){Record(s.Name,"상태 조회","확인 실패: "+s.Error);if(known&&notifications)Notify(s.Name,"상태를 확인하지 못했습니다.");} }
   if(!closing)UpdateServer(s);
  } finally {if(entered)s.Gate.Release();s.Querying=false;}
 }
 static string ActionName(string action) {return action=="start"?"시작":action=="stop"?"서버 끄기":action=="restart"?"재시작":"설정 적용";}
 bool ConfirmChange(IEnumerable<ManagedServer> targets,string action) {
  if(action=="start")return true;
  var list=targets.ToArray();
  string names=string.Join(", ",list.Select(s=>s.Name).ToArray());
  string details="\n현재 연결된 사용자의 접속이 끊길 수 있습니다.";
  if(list.Any(s=>s.Id=="minecraft"))details+="\n마인크래프트는 월드를 저장하고 종료합니다.";
  if(list.Any(s=>s.Id=="orbit"))details+="\nORBIT의 접속과 임시 데이터는 초기화될 수 있습니다.";
  if(list.Any(s=>s.Id=="cloudflare"))details+="\nCloudflare를 쓰는 서버와 터널 자동 실행도 중지될 수 있습니다.";
  return MessageBox.Show(this,names+"\n\n"+ActionName(action)+" 작업을 진행할까요?"+details,"서버 작업 확인",MessageBoxButtons.OKCancel,MessageBoxIcon.Information,MessageBoxDefaultButton.Button2)==DialogResult.OK;
 }
 async Task<bool> Perform(ManagedServer s,string action,bool confirm) {
  if(s.Busy||(confirm&&(batchBusy||servers.Any(v=>v.Id=="cloudflare"&&v.Busy)||(s.Id=="cloudflare"&&servers.Any(v=>v.Busy)))))return false;
  if(confirm&&!ConfirmChange(new[]{s},action))return false;
  s.Busy=true;s.Revision++;s.Operation=ActionName(action)+" 중";UpdateServer(s);Record(s.Name,ActionName(action),"요청");bool success=false;
  await s.Gate.WaitAsync();
  try {
   bool skip=false;
   if(s.Id=="cloudflare")s.Data=await ChangeCloudflare(s,action);
   else {
    if(action=="start"){try{var latest=await backend.Query(s);if(Core.Flag(latest,"running")&&!Core.Flag(latest,"paused")){s.Data=latest;skip=true;}}catch{}}
    if(!skip)s.Data=await backend.Change(s,action);
   }
   s.HasData=true;s.Error="";s.CheckedAt=DateTime.Now;success=true;Record(s.Name,ActionName(action),skip?"이미 실행 중 · 유지":"완료");
  }
  catch(Exception ex){s.Error=Core.Redact(ex.Message);Record(s.Name,ActionName(action),"실패: "+s.Error);if(confirm)MessageBox.Show(this,s.Error,"작업 실패",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
  finally {s.Gate.Release();s.Busy=false;UpdateServer(s);}
  return success;
 }
 async Task Batch(string action,bool allServers=false) {
  if(batchBusy||servers.Any(s=>s.Busy))return;
  overview.EndEdit();var selected=overview.Rows.Cast<DataGridViewRow>().Where(r=>allServers||Convert.ToBoolean(r.Cells[0].Value)).Select(r=>(ManagedServer)r.Tag)
   .OrderBy(s=>s.Id=="cloudflare"?3:s.Id=="tightvnc"?(action=="stop"?2:0):1).ToArray();
  if(selected.Length==0){MessageBox.Show(this,"왼쪽 선택 상자에서 서버를 선택하세요.","서버 선택");return;}if(!ConfirmChange(selected,action))return;
  batchBusy=true;foreach(var s in servers)UpdateServer(s);int ok=0;
  try {foreach(var s in selected)if(await Perform(s,action,false))ok++;}
  finally{batchBusy=false;foreach(var s in servers)UpdateServer(s);}
  MessageBox.Show(this,"완료 "+ok+" / "+selected.Length+"대\n자세한 결과는 작업 이력에서 확인할 수 있습니다.","일괄 작업 결과");
 }
 void Ui(Action action){try{action();}catch(Exception ex){MessageBox.Show(this,Core.Redact(ex.Message),"ZAPLY 서버 관리",MessageBoxButtons.OK,MessageBoxIcon.Information);}}
 void CopyAddress(ManagedServer s) {if(string.IsNullOrWhiteSpace(s.Url))throw new InvalidOperationException("아직 접속 주소가 없습니다.");Clipboard.SetText(s.Url);footer.Text=s.Name+" 접속 주소를 복사했습니다.";}
 void OpenAddress(ManagedServer s) {Uri uri;if(!Uri.TryCreate(s.Url,UriKind.Absolute,out uri)||(uri.Scheme!="https"&&uri.Scheme!="http"))throw new InvalidOperationException("브라우저로 열 수 있는 주소가 없습니다. 게임 주소는 복사해서 사용하세요.");Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});}
 static void OpenFolder(string path){if(!Directory.Exists(path))throw new DirectoryNotFoundException("폴더가 없습니다: "+path);Process.Start(new ProcessStartInfo("explorer.exe","\""+path+"\""){UseShellExecute=true});}
 void SetupTray() {
  tray=new NotifyIcon{Icon=SystemIcons.Application,Text="ZAPLY 서버 관리",Visible=true};var menu=new ContextMenuStrip();menu.Items.Add("관리 앱 열기",null,(s,e)=>RestoreWindow());menu.Items.Add("상태 새로고침",null,async(s,e)=>await RefreshAll());menu.Items.Add("앱 종료 (서버 유지)",null,(s,e)=>Close());tray.ContextMenuStrip=menu;tray.DoubleClick+=(s,e)=>RestoreWindow();
 }
 void RestoreWindow(){Show();WindowState=FormWindowState.Normal;Activate();}
 void Notify(string name,string message){if(tray!=null&&!closing)tray.ShowBalloonTip(4000,name,message,ToolTipIcon.Info);}
 [STAThread]static void Main(string[] args) {
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  using(var mutex=new System.Threading.Mutex(false,"Local\\ZAPLY-ServerManager-v2")) {
   bool locked=false;try{try{locked=mutex.WaitOne(0);}catch(System.Threading.AbandonedMutexException){locked=true;}if(!locked){MessageBox.Show("서버 관리 앱이 이미 실행 중입니다. 작업 표시줄이나 트레이에서 열어 주세요.","ZAPLY");return;}Application.Run(new ServerManager(args));}catch(Exception ex){MessageBox.Show(Core.Redact(ex.Message),"ZAPLY 서버 관리");}finally{if(locked)mutex.ReleaseMutex();}
  }
 }
}
