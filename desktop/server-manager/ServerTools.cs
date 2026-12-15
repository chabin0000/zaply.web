using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Windows.Forms;

partial class ServerManager {
 sealed class LogView {
  public ComboBox Source; public TextBox Search,Text; public CheckBox Errors,Pause,Follow; public Label Count;
  public string Raw=""; public ManagedServer Server;
 }
 readonly Dictionary<string,LogView> logViews=new Dictionary<string,LogView>();
 readonly List<Dictionary<string,object>> history=new List<Dictionary<string,object>>();
 TextBox historyText,historySearch;
 string preferenceWarning="";
 void BuildLogViewer(Control page,ManagedServer server) {
  var bar=Top(page,75);
  var view=new LogView{Server=server};logViews[server.Id]=view;
  view.Source=new ComboBox{Left=0,Top=8,Width=198,DropDownStyle=ComboBoxStyle.DropDownList,AccessibleName="로그 파일"};bar.Controls.Add(view.Source);view.Source.Items.Add("최근 서버 로그");
  if(Directory.Exists(server.Folder))foreach(var file in Directory.GetFiles(server.Folder,"*.log",SearchOption.TopDirectoryOnly).OrderBy(f=>f).Take(40))view.Source.Items.Add(Path.GetFileName(file));
  view.Source.SelectedIndex=0;
  view.Search=new TextBox{Left=208,Top=10,Width=220,AccessibleName="로그 검색",BackColor=Card,ForeColor=Ink};bar.Controls.Add(view.Search);
  view.Errors=new CheckBox{Text="오류·경고",Left=440,Top=10,Width=108};bar.Controls.Add(view.Errors);
  view.Pause=new CheckBox{Text="일시 정지",Left=554,Top=10,Width=110};bar.Controls.Add(view.Pause);
  view.Follow=new CheckBox{Text="끝 따라가기",Left=670,Top=10,Width=126,Checked=true};bar.Controls.Add(view.Follow);
  ButtonAt(bar,"로그 복사",0,40,105,29).Click+=(s,e)=>Ui(()=>{if(view.Text.TextLength>0)Clipboard.SetText(view.Text.Text);});
  ButtonAt(bar,"로그 저장",115,40,105,29).Click+=(s,e)=>Ui(()=>SaveText(server.Id+"-logs.txt",view.Text.Text,"텍스트|*.txt"));
  ButtonAt(bar,"다시 읽기",230,40,105,29).Click+=(s,e)=>{ReadLog(view,true);};
  view.Count=LabelAt(bar,"검색어 입력 · 최대 최근 256KB",350,44,440,26,9,Muted,false);
  view.Text=ReadBox(page);view.Text.AccessibleName=server.Name+" 로그";
  view.Source.SelectedIndexChanged+=(s,e)=>ReadLog(view,true);view.Search.TextChanged+=(s,e)=>RenderLog(view);view.Errors.CheckedChanged+=(s,e)=>RenderLog(view);view.Pause.CheckedChanged+=(s,e)=>{if(!view.Pause.Checked)ReadLog(view,true);else RenderLog(view);};
 }
 void UpdateLogViewer(ManagedServer s){LogView view;if(logViews.TryGetValue(s.Id,out view))ReadLog(view,false);}
 void ReadLog(LogView view,bool force) {
  if(view.Pause.Checked&&!force)return;
  try {
   if(view.Source.SelectedIndex==0) {
    view.Raw=Core.Value(view.Server.Data,"logs");
    if(view.Server.Id=="minecraft") {var path=Path.Combine(view.Server.Folder,"server-stdout.log");view.Raw=File.Exists(path)?Core.Tail(path):"로그 파일이 아직 없습니다.";}
   } else view.Raw=Core.Tail(Path.Combine(view.Server.Folder,Convert.ToString(view.Source.SelectedItem)));
  }catch(Exception ex){view.Raw="로그를 읽을 수 없습니다: "+ex.Message;}
  view.Raw=Core.Redact(view.Raw);RenderLog(view);
 }
 void RenderLog(LogView view) {
  string text=Core.FilterLogs(view.Raw,view.Search.Text,view.Errors.Checked);
  if(view.Text.Text!=text){int selection=view.Text.SelectionStart;view.Text.Text=text;view.Text.SelectionStart=view.Follow.Checked?view.Text.TextLength:Math.Min(selection,view.Text.TextLength);view.Text.ScrollToCaret();}
  view.Count.Text=(string.IsNullOrEmpty(text)?0:text.Split('\n').Length)+"줄 표시  ·  "+(view.Pause.Checked?"일시 정지":"자동 갱신")+"  ·  검색어로 필터링";
 }
 void LoadPreferences() {
  string path=Path.Combine(dataFolder,"preferences.json");if(!File.Exists(path))return;
  try{var d=Core.Parse(File.ReadAllText(path));refreshSeconds=(int)Core.Number(d,"refreshSeconds");if(!new[]{5,10,20,30,60}.Contains(refreshSeconds))refreshSeconds=10;notifications=Core.Flag(d,"notifications");minimizeToTray=Core.Flag(d,"minimizeToTray");}
  catch{preferenceWarning="저장된 앱 설정을 읽지 못해 기본값을 사용합니다.";}
 }
 void SavePreferences() {Core.WriteAtomic(Path.Combine(dataFolder,"preferences.json"),Core.Serialize(new{refreshSeconds,notifications,minimizeToTray}));refreshTimer.Interval=refreshSeconds*1000;UpdateFooter();}
 void LoadHistory() {
  string path=Path.Combine(dataFolder,"history.json");if(!File.Exists(path))return;
  try{var entries=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<List<Dictionary<string,object>>>(File.ReadAllText(path));if(entries!=null)history.AddRange(entries.Take(500));}catch{preferenceWarning="이전 작업 이력을 읽지 못했습니다.";}
 }
 void Record(string server,string action,string result) {
  history.Insert(0,new Dictionary<string,object>{{"time",DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")},{"server",server},{"action",action},{"result",Core.Redact(result)}});if(history.Count>500)history.RemoveRange(500,history.Count-500);
  try{Core.WriteAtomic(Path.Combine(dataFolder,"history.json"),Core.Serialize(history));}catch{footer.Text="작업 이력을 파일에 저장하지 못했습니다.";}
  RenderHistory();
 }
 string HistoryLines(){return string.Join(Environment.NewLine,history.Select(h=>Core.Value(h,"time")+"  ["+Core.Value(h,"server")+"]  "+Core.Value(h,"action")+" · "+Core.Value(h,"result")).ToArray());}
 void RenderHistory() {if(recent!=null)recent.Text=string.Join(Environment.NewLine,HistoryLines().Split(new[]{Environment.NewLine},StringSplitOptions.None).Take(7).ToArray());if(historyText!=null)historyText.Text=Core.FilterLogs(HistoryLines(),historySearch.Text,false);}
 void BuildHistoryPage() {
  var page=NewPage("history","작업 이력","최근 500건의 요청·완료·실패와 상태 변화를 이 PC에 저장합니다.");var bar=Top(page,58);
  historySearch=new TextBox{Left=0,Top=11,Width=360,BackColor=Card,ForeColor=Ink,AccessibleName="작업 이력 검색"};bar.Controls.Add(historySearch);historySearch.TextChanged+=(s,e)=>RenderHistory();
  ButtonAt(bar,"이력 내보내기",375,7,150).Click+=(s,e)=>Ui(()=>SaveText("zaply-history.txt",historyText.Text,"텍스트|*.txt"));LabelAt(bar,"서버 이름·결과로 검색",540,15,280,27,9,Muted,false);
  historyText=ReadBox(page);RenderHistory();
 }
 void BuildToolsPage() {
  var page=NewPage("tools","관리 도구 · 설정","상태 확인 주기와 알림을 조절하고, 진단 자료를 저장하세요.");
  var prefs=Top(page,203);prefs.BackColor=Card;LabelAt(prefs,"모니터링",18,12,400,32,14,Ink,true);
  LabelAt(prefs,"자동 새로고침 간격",18,58,180,27,10,Muted,false);
  var interval=new ComboBox{Left=205,Top=54,Width=120,DropDownStyle=ComboBoxStyle.DropDownList};foreach(var v in new[]{5,10,20,30,60})interval.Items.Add(v);interval.SelectedItem=refreshSeconds;prefs.Controls.Add(interval);
  var poll=new CheckBox{Text="자동 새로고침",Left=360,Top=55,Width=190,Checked=polling};prefs.Controls.Add(poll);
  var alert=new CheckBox{Text="서버 상태 변화 알림",Left=18,Top=100,Width=300,Checked=notifications};prefs.Controls.Add(alert);
  var minimize=new CheckBox{Text="최소화하면 트레이로 숨기기",Left=360,Top=100,Width=340,Checked=minimizeToTray};prefs.Controls.Add(minimize);
  LabelAt(prefs,"X 버튼은 앱만 종료합니다. 서버는 계속 실행됩니다.",18,147,750,30,10,Muted,false);
  interval.SelectedIndexChanged+=(s,e)=>Ui(()=>{refreshSeconds=(int)interval.SelectedItem;SavePreferences();});poll.CheckedChanged+=(s,e)=>{polling=poll.Checked;UpdateFooter();};alert.CheckedChanged+=(s,e)=>Ui(()=>{notifications=alert.Checked;SavePreferences();});minimize.CheckedChanged+=(s,e)=>Ui(()=>{minimizeToTray=minimize.Checked;SavePreferences();});
  var diagnostic=Top(page,188);LabelAt(diagnostic,"연결 진단",0,24,700,32,15,Ink,true);
  LabelAt(diagnostic,"등록된 서버의 최신 상태, 조회 소요 시간, 관리 스크립트·폴더 존재 여부를 저장합니다.\n진단 파일에는 원본 로그, 비밀키, 채팅 데이터가 포함되지 않습니다.",0,66,850,55,10,Muted,false);
  var diag=ButtonAt(diagnostic,"진단 새로고침 · 저장",0,129,210);diag.Click+=async(s,e)=>{diag.Enabled=false;try{await RefreshAll();Ui(()=>SaveText("zaply-diagnostics.json",Core.Serialize(Diagnostics()),"JSON|*.json"));}finally{diag.Enabled=true;}};
  ButtonAt(diagnostic,"관리 데이터 폴더",225,129,180).Click+=(s,e)=>Ui(()=>{Directory.CreateDirectory(dataFolder);OpenFolder(dataFolder);});
  var backup=Top(page,169);LabelAt(backup,"ORBIT 설정 백업",0,15,700,32,15,Ink,true);
  LabelAt(backup,"접속 수·CPU·메모리·FPS·화질·자동 시작 설정을 JSON 파일로 백업합니다.\n복원은 설정 입력칸에 먼저 불러옵니다. 원격 컴퓨터 탭에서 확인 후 적용하세요.\n가상 컴퓨터의 파일이나 다른 서버의 데이터베이스를 백업하는 기능은 아닙니다.",0,54,850,75,10,Muted,false);
  ButtonAt(backup,"설정 백업",0,130,140).Click+=(s,e)=>Ui(ExportOrbit);ButtonAt(backup,"설정 불러오기",155,130,160).Click+=(s,e)=>Ui(ImportOrbit);
  LabelAt(Top(page,70),preferenceWarning.Length>0?preferenceWarning:"로그 파일은 공유 전에 내용을 확인하세요. 알려진 비밀값 형식은 자동으로 가립니다.\n외부 연결 표시는 관리자가 보고한 상태이며, 실제 사용자 접속 성공을 보장하지 않습니다.",0,19,850,50,9,Muted,false);
 }
 object Diagnostics() {
  return new{format="zaply-diagnostics-v1",createdAt=DateTimeOffset.Now.ToString("o"),appVersion="2.2",automaticRefresh=polling,refreshSeconds=refreshSeconds,servers=servers.Select(s=>new{id=s.Id,name=s.Name,status=s.Status,external=s.External,checkedAt=s.CheckedAt==default(DateTime)?null:s.CheckedAt.ToString("o"),queryMilliseconds=s.QueryMs,scriptExists=File.Exists(s.Script),logFolderExists=Directory.Exists(s.Folder),running=s.Error.Length>0||!s.HasData?(bool?)null:s.Running,paused=s.Error.Length>0||!s.HasData?(bool?)null:Core.Flag(s.Data,"paused"),error=Core.Redact(s.Error)}).ToArray()};
 }
 void SaveText(string name,string text,string filter) {
  using(var dialog=new SaveFileDialog{FileName=Path.GetFileNameWithoutExtension(name)+"-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+Path.GetExtension(name),Filter=filter,OverwritePrompt=true,InitialDirectory=Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)}) {
   if(dialog.ShowDialog(this)!=DialogResult.OK)return;Core.WriteAtomic(dialog.FileName,text);footer.Text="저장 완료: "+dialog.FileName;
  }
 }
}
