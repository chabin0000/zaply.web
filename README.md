# ZAPLY

## GitHub 저장소의 파일 범위

이 저장소에는 자플 웹앱과 게임 실행 연동, 실시간 방 서버, Apps Script 진입 화면, 배포 스크립트, 테스트, 서버 관리 도구가 포함되어 있습니다. 외부 게임의 패키지와 커버, 로컬 검증 결과와 실제 배포 설정 파일은 별도로 관리합니다. 게임 출처와 파일 목록은 `THIRD_PARTY_NOTICES.md` 및 각 포트의 `SOURCE.json`, `FILES.json`을 참고하세요. 전체 게임을 제공하는 운영판을 구축하려면 적법하게 사용할 수 있는 개별 게임 자산과 해당 환경의 배포 설정을 별도로 준비해야 합니다.

공식 사이트는 [Google Apps Script](https://script.google.com/macros/s/AKfycbxQ583ICyGhlRd_LgEOFzzOytYongwRrBhr99sfIUJIofWK_8xtiFv6xzaxyAUI5zKA/exec)입니다.

공식 진입점은 GAS이며, JavaScript·CSS·게임·엔진 파일은 Worker Static Assets에서 제공합니다. Firebase Hosting은 월간 대역폭 초과 시 HTTP 509를 반환하므로 정상 게임 실행에 의존하지 않습니다. 운영 배포는 파일이 없을 때도 Firebase로 재요청하지 않고 정상적인 404를 반환합니다.

2026-10-21 게임 파일 복구: `npm run deploy:worker`는 `scripts/build-recovery-assets.mjs`로 전체 게임 파일을 배포합니다. 12 MiB보다 큰 파일은 분할하고, `worker/src/large-assets.json`과 `chunked-assets.js`가 원래 URL의 전체 응답 및 HTTP Range를 스트리밍합니다. GAS 내부 게임의 base URL과 CSP도 Worker를 사용합니다. 홈 진입 시 패치 노트는 자동으로 열리지 않으며 뉴스 버튼으로만 엽니다. `node scripts/verify-game-recovery.mjs`는 실제 게임 진입 파일과 큰 파일의 경계 구간 바이트를 검사해 `output/game-recovery-live.json`에 저장합니다. 아래 초기 설치 기록의 Firebase 공급 경로는 이 복구로 대체되었습니다.

홈 화면 수정은 `public/index.html`, `public/styles.css`, `src/app.js`에서 작업합니다. `npm run gas:build`로 앱 번들과 GAS 화면을 생성하고, `npm run gas:validate`, `npm run typecheck`, `npm test`로 검증합니다.

2026-10-17: 홈은 Switch 스타일의 소프트웨어 선반과 프로필·뉴스·설정으로 구성됩니다. `src/ui/console-home.js`, `console-state.js`, `console-home.css`에서 관리합니다. CSS는 빌드 시 `public/styles.css` 끝의 생성 영역으로 합쳐집니다. 홈 항목은 `src/domain/console-catalog.js`에 정의하며, 원래의 28개 게임 레지스트리와 실행 파일은 유지합니다. 테트리스는 기존 `/game/blocks`, Flash Games 컬렉션은 `/collection/flash`에서 기존 게임 28개 전체를 표시합니다. 플래시 10개는 기존 Ruffle을, 웹/Unity/Minecraft/체스/테트리스는 각자의 기존 엔진을 그대로 사용합니다. 다른 기존 게임과 Minecraft 1.12.2의 월드 저장 origin도 유지합니다. 기존 목록의 HTML은 `#preserved-catalog` 템플릿과 `/library` 복구용 경로에 남아 있습니다.

최근 실행은 기존 `zaply.recentGames.v1` 키와 배열 형식을 유지하면서 64개까지 기억합니다. 홈은 최근 실행 순서로 정렬하며 홈의 테트리스를 제외한 기존 게임 ID는 하나의 `flash-games` 항목으로 묶습니다. Flash 내부도 최근 실행 순서이며, 게임 화면에서 컬렉션이나 홈으로 복귀할 수 있습니다. 다른 탭의 기록 변경은 `storage` 이벤트로 반영합니다. 게임 커버는 `src/ui/game-covers.js`의 자체 제작 SVG입니다.

게임은 공식 GAS 주소를 유지한 채 GAS 내부 `srcdoc` 문서에서 실행합니다. Minecraft 26.3, GTA III, PES 6, Super Mario 64, Half-Life, Skate 팬 게임의 엔진과 게임 데이터는 `public/games/ports/<id>/`에 설치하고 ZAPLY 소유 Firebase Hosting에서 파일로 제공합니다. 실행 중 제3자 게임 페이지나 게임 사이트 프록시를 사용하지 않습니다. `src/games/installed-document.js`의 CSP와 자체 리소스 로더가 다른 출처 요청 및 하위 페이지 탐색을 제한합니다. 기존 `/runtime/` 프록시는 폐기되어 410을 반환합니다. PES 6과 Half-Life는 설치된 데이터를 자동 로딩하며, 첫 실행의 다운로드 시간은 필요합니다. 자플레이만 사용자의 별도 요청에 따라 공식 GAS 사이트로 이동합니다. 기존 28개 게임과 기존 저장 경로는 유지합니다.

프로필과 설정은 각각 `zaply-console-profile-v1`, `zaply-console-preferences-v1`에 저장됩니다. 사진은 로컬에서 384px 정사각형 JPEG로 변환하고, 외부 서버로 업로드하지 않습니다. 사이트 데이터 삭제 시에는 프로필과 설정도 지워집니다. 효과음은 Web Audio 합성음이며 Nintendo의 원본 음원은 포함하지 않습니다. 방향키/Tab으로 선택하고 Enter/Space/A로 열며, 설정에서 Esc/B로 돌아갑니다. 프로필 창에서는 Esc 또는 취소로 닫습니다. 기기의 동작 줄이기 설정도 존중합니다.

참고 프로젝트로 [kirankunigiri/nintendo-switch-web-ui](https://github.com/kirankunigiri/nintendo-switch-web-ui)를 조사했습니다. 명시적 재사용 라이선스를 확인하지 못해 코드·이미지·폰트·음원은 가져오지 않고 별도로 구현했습니다. 프로필 이동은 Web Animations API, 선택 효과는 CSS로 처리합니다. `node scripts/preview-console.mjs`로 `http://127.0.0.1:4180`에서 미리 볼 수 있습니다. 변경 전 홈 파일과 보존 대상 해시는 `output/switch-home-backup-20261017`에 있습니다.

파일 배포는 `npm run deploy:hosting`, GAS 화면 반영은 `npm run gas:push` 후 기존 GAS deployment ID를 업데이트합니다. 새 공식 URL을 만들지 않고 위 주소를 유지합니다.

`docs/superpowers`의 초기 설계 문서는 과거 기록이며, 공식 주소와 현재 배포 구조는 이 문서를 기준으로 합니다.

2026-10-17 추가 수정: 기본 프로필은 사용자가 제공한 `public/assets/default-profile.png`를 사용하며 사용자 업로드 사진은 유지합니다. 설정과 컬렉션 뒤로 가기는 중앙 정렬 SVG 화살표를 사용합니다. 프로필 편집 카드는 고정된 위치에서 투명도만 전환하고, 아바타 이동·확대는 별도 레이어에서 진행합니다. 사용자의 요청에 따라 이후 게임 실행 검증은 사용자가 진행합니다.


설치 파일 출처는 각 게임의 `SOURCE.json`, 배포 파일 무결성은 `FILES.json`에 기록합니다. `node scripts/vendor-minecraft26.mjs`와 `node scripts/vendor-console-games.mjs <id>`는 개발 시점에 파일을 설치하는 도구이며, 사용자 실행 중 원 사이트를 긁어오지 않습니다. `node scripts/finalize-installed-games.mjs`로 최종 해시와 설치 검사를 갱신합니다. 실제 조직 환경의 접속 및 게임 플레이 확인은 사용자가 담당합니다.


GTA는 node scripts/pack-gta-world.mjs로 WASM에 명시된 오디오 참조를 보충하고, 전체 월드 파일을 검증 가능한 압축 묶음으로 생성합니다. 게임 시작 전 src/games/gta-world.js가 모델, 맵, 컷신 및 음성을 MEMFS에 넣으므로 첫 장면 진입에 추가 모델 요청을 기다리지 않습니다. 저장 파일은 이 묶음에 덮어쓰지 않습니다.


2026-10-21 복구: Firebase Hosting 월 전송량 초과로 GAS가 외부 app.js 대신 오류 문서를 받아 빈 화면이 발생했습니다. 홈 번들, 패치 내역 이미지, 체스 엔진, Minecraft 1.12.2 파일은 기존 Cloudflare Worker의 PUBLIC_ASSETS에서 우선 제공합니다. npm run deploy:worker는 scripts/build-recovery-assets.mjs로 필요한 파일을 구성합니다. 59 MB JavaScript 런타임은 gzip 파일로 올리고 원래 classes-u3.js URL에 Content-Encoding: gzip으로 반환합니다. 마크 홈 카드는 기존 ID와 최근 기록을 유지하며 /games/minecraft/js.html을 직접 열어 JSPI 요구 없이 실행합니다. 기존 zaply-minecraft-1-12 저장소 키를 유지하며, 26.3 저장소와 설치 파일은 삭제하지 않습니다. 패치 자동 표시와 다시 보지 않기 설정은 유지합니다. 다른 대용량 설치 게임은 아직 Firebase Hosting 파일에 의존하므로 전송량 한도의 영향을 받습니다.

2026-10-21 내부 삽입 수정: Minecraft 홈 실행은 원격 js.html 주소로 iframe을 이동하지 않습니다. src/games/minecraft-document.js가 보유한 1.12.2 실행 문서를 생성하고 GAS 소유 iframe.srcdoc에 직접 삽입합니다. 실행 코드와 리소스만 기존 파일 서버에서 받습니다. 저장 DB 키는 유지하지만 srcdoc의 저장 origin은 GAS로 바뀌므로 이전 Worker origin에 있던 월드가 자동 이동되지는 않습니다. 이전 저장소는 삭제하지 않습니다. 조직 관리 브라우저의 허용 정책은 변경하지 않으며 해당 환경의 최종 실행은 별도 확인이 필요합니다.

2026-10-21 크롬북 엔진 최적화: scripts/prepare-minecraft-chromebook.mjs가 보존된 u3 원본에서 classes-chromebook-v2.js를 재현 생성합니다. 실제 프레임버퍼 최대 1152x720, 렌더 거리 2청크, vsync 유지 및 30FPS 간격, 구름/그림자/입자/바이옴 블렌딩 축소를 적용합니다. src/games/minecraft-controls.js는 터치/키보드 입력과 pointer/hover 미디어 변경으로 자동 전환하며 수동 터치 모드를 제공합니다. 우클릭 contextmenu 단독 이벤트와 Alt+클릭을 지원하고, 마우스 잠금 거부 시 엔진 클릭을 버리지 않으며 화면 가장자리에서 연속 회전합니다. v2는 DOM 생성 이후 비동기로 준비되는 입력 엔진에 다시 연결하고 캔버스 생성부터 touch-action:none을 적용합니다. 플레이 중에는 카메라 이동량을 보존하면서 GUI 전용 마우스 이동 큐 할당을 생략합니다. 브라우저 임시 월드에서 가장자리 유지와 터치 드래그 전후 실제 플레이어 각도 변경을 확인했습니다(output/rea-camera/REPORT.md). 실제 브라우저 포인터 잠금 상태를 위조하거나 조직 정책을 변경하지 않습니다. hinge 각도는 웹에서 직접 읽지 않으며 실제 기기 전환 동작과 FPS는 크롬북에서 별도 확인해야 합니다. 원본 엔진과 월드 저장소는 삭제하지 않습니다.



2026-10-31: 접속·새로고침마다 빠른링크 홍보창을 표시합니다. 뉴스 버튼도 같은 홍보창을 엽니다. 문구는 사용자 지정 ‘크롬북 다 뚫리는 주소’이며 제공받은 이미지와 GAS 링크를 사용합니다. 구현은 src/ui/access-promotion.js에 있습니다. 기존 GAS 화면도 Worker 앱 번들 갱신으로 반영됩니다.
