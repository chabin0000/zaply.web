export const PATCH_VERSION = 'play-update-2026-10-18-geometry-dash';
export const PATCH_DISMISS_KEY = 'zaply.patch-notes.dismissed';
export const MINECRAFT_SERVER_ADDRESS = 'wss://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/multiplayer';
export function patchShouldAutoOpen(storage, version = PATCH_VERSION) {
  try { return storage?.getItem(PATCH_DISMISS_KEY) !== version; } catch { return true; }
}
export function dismissPatchVersion(storage, version = PATCH_VERSION) {
  try { storage.setItem(PATCH_DISMISS_KEY, version); return true; } catch { return false; }
}
export const PATCH_GAMES = Object.freeze([
  {id:'geometry-dash',tag:'NEW · JUMP INTO THE RHYTHM',title:'Geometry Dash 추가!',body:'리듬에 맞춰 점프하고 장애물을 넘어보세요. Geometry Dash 2.2081 비공식 웹포트를 Zaply에 추가했습니다. 홈에서 지메 카드를 선택하면 기본 레벨과 온라인 레벨을 플레이할 수 있습니다.',note:'클릭 / 스페이스로 점프 · Search에서 온라인 레벨 검색',color:'#96db36'},
  {id:'minecraft-26-3',tag:'CHROMEBOOK COMPATIBLE',title:'Minecraft 1.12.2',body:'크롬북 호환성을 위해 1.12.2 JavaScript 버전으로 낮췄습니다. 이전 실행 경로의 월드는 삭제하지 않습니다. 저장 위치가 달라 자동으로 옮겨지지는 않습니다. 26.3 월드는 별도로 보존되며 이 버전에서 열 수 없습니다.',note:'싱글플레이 · 26.3 전용 서버와는 호환되지 않습니다',color:'#81bd63'},
  {id:'gta-iii',tag:'WELCOME TO LIBERTY CITY',title:'Grand Theft Auto III',body:'리버티 시티의 거리로 떠나 보세요. 홈에서 게임을 선택하면 Zaply 안에서 게임 엔진과 데이터를 불러옵니다.',note:'첫 실행에는 게임 파일 로딩이 필요해요',color:'#d1b477'},
  {id:'pes-6',tag:'BACK ON THE PITCH',title:'Pro Evolution Soccer 6',body:'다시 그라운드로. PSP 웹판에 필요한 게임 데이터를 함께 준비했습니다. 키보드나 게임패드로 경기를 시작해 보세요.',note:'PSP 웹판 · 키보드 / 게임패드',color:'#25aaa4'},
  {id:'super-mario-64',tag:'A CLASSIC ADVENTURE',title:'Super Mario 64',body:'익숙한 얼굴과 함께하는 입체적인 모험. 성 안의 여러 코스를 탐험하고 파워 스타를 찾아보세요.',note:'WebGL 웹판',color:'#df765e'},
  {id:'skate-3',tag:'FIND YOUR OWN LINE',title:'Skate 3 · 팬 게임',body:'보드를 타고 나만의 라인을 찾아보세요. 게임 시작에 필요한 분할 데이터와 맵, 오디오, UI 팩을 Zaply에 함께 설치했습니다.',note:'EA의 공식 포트가 아닌 팬 게임입니다',color:'#a4b858'},
  {id:'half-life',tag:'ENTER BLACK MESA',title:'Half-Life',body:'블랙 메사에서 시작되는 이야기. Xash3D 웹 엔진으로 게임 데이터를 불러와 플레이합니다.',note:'Xash3D 웹판',color:'#e29a46'},
]);
export const MULTIPLAYER_STEPS = Object.freeze([
  {width:1407,height:767,title:'Multiplayer를 선택하세요',body:'Minecraft를 실행한 뒤 메인 화면에서 빨간색으로 표시한 Multiplayer를 누르세요.'},
  {width:1805,height:768,title:'안내를 읽고 Proceed를 누르세요',body:'처음 멀티플레이에 들어가면 온라인 플레이 안내가 표시됩니다. 내용을 확인한 뒤 Proceed를 선택하세요. 이 화면이 나오지 않으면 다음 단계로 넘어가세요.'},
  {width:1821,height:767,title:'Add Server를 누르세요',body:'서버 목록 화면의 오른쪽 아래에 있는 Add Server를 선택하세요. 서버를 추가하는 화면이 열립니다.'},
  {width:1609,height:752,title:'서버 주소를 붙여 넣으세요',body:'Server Name은 원하는 이름으로 정하세요. Server Address에는 아래 전체 주소를 붙여 넣으세요. Java 옵션은 사진처럼 Disabled로 두면 됩니다.'},
  {width:1620,height:757,title:'Done으로 저장하세요',body:'주소를 모두 입력했다면 Done을 눌러 서버를 목록에 저장하세요. 이 과정은 새 서버를 만드는 것이 아니라 Zaply 서버의 접속 정보를 저장하는 과정입니다.'},
  {width:1485,height:759,title:'서버를 선택하고 접속하세요',body:'목록에 추가된 서버를 두 번 클릭하거나, 한 번 선택한 뒤 Join Server를 누르세요. 친구들도 같은 주소를 추가하면 같은 서버에서 만날 수 있습니다.'},
]);
