using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

partial class ServerManager {
 readonly Dictionary<string,NumericUpDown> orbitNumbers=new Dictionary<string,NumericUpDown>();
 CheckBox orbitAuto;Label orbitEstimate;Button orbitApply,orbitRevert;
 bool orbitLoaded,orbitDirty,loadingOrbit;
 string orbitPool="";
 void BuildOrbitSettings(Control page,ManagedServer server) {
  var panel=Top(page,211);panel.BackColor=Card;
  LabelAt(panel,"원격 컴퓨터 설정",15,8,400,27,12,Ink,true);
  string[] keys={"capacity","cpu","memoryGb","fps","videoMbps"},labels={"동시 접속 수","CPU 상한 / 대","메모리 GB 상한 / 대","화면 FPS","화질 Mbps"};decimal[] min={1,1,1,15,2},max={10,4,4,30,16};
  for(int i=0;i<keys.Length;i++) {
   int x=15+(i%3)*270,y=i<3?46:84;LabelAt(panel,labels[i],x,y+3,150,25,9,Muted,false);
   var n=new NumericUpDown{Left=x+151,Top=y,Width=85,Minimum=min[i],Maximum=max[i],DecimalPlaces=i==1?1:0,Increment=i==1?.5m:1,AccessibleName=labels[i],BackColor=Bg,ForeColor=Ink};panel.Controls.Add(n);orbitNumbers[keys[i]]=n;n.ValueChanged+=(s,e)=>OrbitEdited();
  }
  orbitAuto=new CheckBox{Text="Windows 로그인 시 자동 시작",Left=15,Top=126,Width=320};panel.Controls.Add(orbitAuto);orbitAuto.CheckedChanged+=(s,e)=>OrbitEdited();
  orbitApply=ButtonAt(panel,"저장 · 적용",570,121,126,36,Color.FromArgb(28,109,87));orbitApply.Click+=async(s,e)=>await ApplyOrbit(server);
  orbitRevert=ButtonAt(panel,"변경 취소",706,121,115);orbitRevert.Click+=(s,e)=>{if(server.HasData)LoadOrbit(server);};
  orbitEstimate=LabelAt(panel,"설정을 읽는 중입니다.",15,163,820,24,9,Muted,false);
  LabelAt(panel,"실행 설정을 적용하면 접속과 임시 데이터가 초기화될 수 있습니다.",15,186,820,23,8,Muted,false);
 }
 void OrbitEdited(){if(!loadingOrbit){orbitDirty=true;UpdateOrbitEstimate();}}
 Dictionary<string,object> OrbitValues(){return orbitNumbers.ToDictionary(p=>p.Key,p=>(object)p.Value.Value);}
 void UpdateOrbitEstimate() {
  if(orbitEstimate==null)return;
  decimal count=orbitNumbers["capacity"].Value;
  orbitEstimate.Text=(orbitDirty?"● 적용 전 변경 있음   ·   ":"")+"화면 자동 맞춤 · "+(orbitPool.Length>0?orbitPool:"각 컴퓨터가 PC 자원을 공유합니다.");
  orbitEstimate.ForeColor=orbitDirty?Amber:Muted;
 }
 void LoadOrbit(ManagedServer s) {
  if(!s.Data.ContainsKey("settings"))return;var values=Core.ValidateOrbit(s.Data["settings"]);
  var pool=s.Data.ContainsKey("resources")?s.Data["resources"] as Dictionary<string,object>:null;
  orbitPool=pool!=null&&Core.Number(pool,"memoryGb")>0?"전체 공유 한도: CPU "+Core.Value(pool,"cpu")+" · 메모리 "+Core.Value(pool,"memoryGb")+" GB (대당 전용 할당 아님)":"";
  loadingOrbit=true;try{foreach(var p in values)orbitNumbers[p.Key].Value=Convert.ToDecimal(p.Value);orbitAuto.Checked=Core.Flag(s.Data,"autostart");orbitLoaded=true;orbitDirty=false;}finally{loadingOrbit=false;}UpdateOrbitEstimate();
 }
 void UpdateOrbitSettings(ManagedServer s) {
  if(orbitApply==null)return;
  if(s.HasData&&!orbitDirty) {try{LoadOrbit(s);}catch(Exception ex){orbitEstimate.Text=ex.Message;}}
  bool enabled=!s.Busy&&!batchBusy;
  foreach(var n in orbitNumbers.Values)n.Enabled=enabled;
  orbitAuto.Enabled=enabled;orbitApply.Enabled=enabled&&s.HasData&&s.Error.Length==0&&(orbitLoaded||orbitDirty);orbitRevert.Enabled=enabled&&s.HasData;
 }
 async Task ApplyOrbit(ManagedServer s) {
  if(s.Busy||batchBusy)return;
  Dictionary<string,object> values;
  try{values=Core.ValidateOrbit(OrbitValues());}catch(Exception ex){MessageBox.Show(this,ex.Message);return;}
  string preview="접속 "+values["capacity"]+"명 / CPU "+values["cpu"]+" / 메모리 "+values["memoryGb"]+" GB\nFPS "+values["fps"]+" / 화질 "+values["videoMbps"]+" Mbps\n자동 시작: "+(orbitAuto.Checked?"켜짐":"꺼짐");
  if(MessageBox.Show(this,preview+"\n\n실행 설정이 바뀌면 서버가 재시작됩니다.\n현재 접속과 임시 데이터가 초기화될 수 있습니다.\n적용할까요?","ORBIT 설정 확인",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return;
  bool auto=orbitAuto.Checked;s.Busy=true;s.Revision++;s.Operation="설정 적용 중";UpdateServer(s);Record(s.Name,"설정 적용","요청");await s.Gate.WaitAsync();
  try{s.Data=await backend.Configure(s,values,auto);s.HasData=true;s.Error="";s.CheckedAt=DateTime.Now;LoadOrbit(s);Record(s.Name,"설정 적용","완료");}
  catch(Exception ex){s.Error=Core.Redact(ex.Message);Record(s.Name,"설정 적용","실패: "+s.Error);MessageBox.Show(this,s.Error,"설정 적용 실패");}
  finally{s.Gate.Release();s.Busy=false;UpdateServer(s);}
 }
 void ExportOrbit() {
  var s=servers.First(v=>v.Id=="orbit");if(!s.HasData||!s.Data.ContainsKey("settings"))throw new InvalidOperationException("ORBIT 상태를 먼저 새로고침하세요.");
  SaveText("orbit-settings.json",Core.Serialize(new{format="zaply-orbit-settings-v1",createdAt=DateTimeOffset.Now.ToString("o"),settings=Core.ValidateOrbit(s.Data["settings"]),autostart=Core.Flag(s.Data,"autostart")}),"JSON|*.json");
 }
 void ImportOrbit() {
  var s=servers.First(v=>v.Id=="orbit");if(s.Busy||batchBusy)throw new InvalidOperationException("현재 작업이 끝난 뒤 불러오세요.");
  using(var dialog=new OpenFileDialog{Filter="ORBIT 설정 JSON|*.json",CheckFileExists=true}) {
   if(dialog.ShowDialog(this)!=DialogResult.OK)return;if(new FileInfo(dialog.FileName).Length>65536)throw new InvalidDataException("설정 파일이 너무 큽니다.");
   var d=Core.Parse(File.ReadAllText(dialog.FileName));if(Core.Value(d,"format")!="zaply-orbit-settings-v1"||!d.ContainsKey("settings")||!d.ContainsKey("autostart")||!(d["autostart"] is bool))throw new InvalidDataException("지원하는 ORBIT 백업 파일이 아닙니다.");
   var values=Core.ValidateOrbit(d["settings"]);loadingOrbit=true;try{foreach(var p in values)orbitNumbers[p.Key].Value=Convert.ToDecimal(p.Value);orbitAuto.Checked=Core.Flag(d,"autostart");orbitDirty=true;}finally{loadingOrbit=false;}
   UpdateOrbitEstimate();SelectPage("orbit");footer.Text="백업을 입력칸에 불러왔습니다. 저장 · 적용 전에는 서버가 변경되지 않습니다.";
  }
 }
}
