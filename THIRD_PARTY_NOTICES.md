# Third-Party Notices

ZAPLY에 포함된 게임 원본은 플레이 규칙과 런타임을 유지한 채 자체 Hosting용 경로로 복사했으며, ZAPLY 연동 이벤트와 보안상 필요한 최소 수정만 적용했다.

| 프로젝트 | 원 출처 | 라이선스 | 보존 위치 | ZAPLY 수정 |
|---|---|---|---|---|
| Eaglercraft 1.12.2 u3 (WASM-GC / JS) | https://dev.eaglercraft.com/downloads 의 CDN offline 배포본 | 배포 ZIP에 별도 라이선스 파일 없음. Minecraft 권리는 Mojang/Microsoft에 있음 | `public/games/minecraft/SOURCE.json` 원본 해시 및 출처, 엔진 내부 고지 보존 | 게임 엔진 그대로, base64 자산 파일 분리, 한국어 실행 화면, ZAPLY 월드 DB 이름 |
| 2048 | https://github.com/gabrielecirulli/2048 | MIT | `public/games/2048/LICENSE.txt` | 시드 및 결과 이벤트 |
| JavaScript Snake | https://github.com/patorjk/JavaScript-Snake | MIT | `public/games/snake/LICENSE` | 결과 이벤트 |
| Solitaire | https://github.com/AashishChakravarty/solitaire | MIT | `public/games/solitaire/LICENSE` | 타이머, 이동 수, 결과 이벤트 |
| Breakout | Ania Kubow JavaScript Games course source | MIT (README에 전문 포함) | `public/games/breakout/README.md` | 결과 이벤트, 재시작 버튼 |
| Minesweeper | Ania Kubow JavaScript Games course source | MIT (README에 전문 포함) | `public/games/minesweeper/README.md` | 타이머, 시드, 결과 이벤트 |
| GRID BLAST | 제공된 `blockblast-esmodules-v2` 소스 | 명시적 라이선스 파일 없음 | `public/games/grid-blast/README.md` | 시드, 행동 로그, 결과 이벤트 |
| SANS FIGHT | https://github.com/sans-simulator/c2-sans-fight | 명시적 라이선스 파일 없음 | `public/games/sans-fight/README.md` | 외부 광고/분석 제거, 자체 Hosting 경로 보정 |
| Ruffle 0.5.0 | https://github.com/ruffle-rs/ruffle | Apache-2.0 또는 MIT | `public/ruffle/LICENSE_APACHE`, `public/ruffle/LICENSE_MIT` | 공식 self-hosted 배포물 그대로 사용 |
| chess.js 1.4.0 | https://github.com/jhlywa/chess.js | BSD-2-Clause | `licenses/chess.js/LICENSE` | 수정 없이 규칙 엔진으로 번들 |
| Stockfish.js 18.0.8 / Stockfish 18 | https://github.com/nmrugg/stockfish.js | GPL-3.0 | `licenses/stockfish/Copying.txt`, `licenses/stockfish/SOURCE.md` | lite single-threaded WASM 배포물 그대로 사용 |
| Tower Building Game | https://github.com/iamkun/tower_game | MIT | `public/games/tower-building/LICENSE` | ZAPLY 로컬 TOP 5 결과 이벤트 |
| Super Mario / Super Mario 63 Redux / Age of War / Radius Raid / Murder / Angry Birds Chrome / Boxhead 2Play / Superfighters | 사용자가 제공한 Flashpoint archive | archive에 별도 라이선스 정보 없음 | `public/games/`, `public/flash/` | 자체 Hosting 경로 등록 및 외부 로더 제거 |
| 검 강화하기 | 사용자가 제공한 SWF | 별도 라이선스 정보 없음 | `public/flash/weapon-upgrade/weapon-upgrade.swf` | 자체 Hosting 경로 등록 |
| (DON'T) DRINK & DRIVE SIMULATOR 2018 | 사용자가 다운로드한 Flashpoint archive `0e6022a6-7662-46be-9dcc-c973495a60d3-1679155201017.zip` | archive에 별도 라이선스 정보 없음 | `public/games/drink-drive-simulator-2018/Build/` | Unity 빌드 그대로 보존, 반응형 실행 페이지 및 자체 Hosting 경로 등록, 외부 itch.io 로더 제거 |

명시적 라이선스가 없는 두 소스는 공개 배포 권한을 이 파일만으로 보장할 수 없다. Production 운영자는 원 저작권자에게 별도 허가 여부를 확인해야 한다.

## 2026-10-18 installed game artifacts

The discovery list is https://github.com/SubmitGame/awesome-decomp-games. Engine code and game data are now installed under public/games/ports/ and included in the ZAPLY Firebase release. No live third-party game website proxy is used. GAS creates the local game document with srcdoc; Firebase supplies only owned files. Original engine code notices are retained. SOURCE.json records acquisition provenance; FILES.json records the final deployed file hashes, including adaptations. Original game content remains subject to its owners' rights; an available download does not itself grant redistribution rights or make a fan engine an official port.

| Installed game | Artifact source | Adaptations |
|---|---|---|
| Eagler26 Minecraft 26.3 | client.goldhq.net recommended offline release, build V0.99-3a9034f12594 | Offline release SHA256 verified; encoded resources extracted and decoded with original bootstrap; same 26.3 client and singleplayer server; own progress loader |
| GTA III / re3 | wasmarcade.com published engine, package and model/audio artifacts | Own canvas launcher; fixed owned asset base; complete package and additional files installed |
| PES 6 PSP recomp | pes6.optijuegos.net published engine and its configured game.pak package | Owned PAK and compressed WASM/data; no-commentary auto-start; external chat/ads/relay disabled |
| Super Mario 64 | github.com/NotAn127/SM64-PC-Port-WebGL, corresponding GitHub Pages build | Own WASM, JS, configuration and styles; preserves game and save controls |
| Half-Life / Xash3D | pixelsuft.github.io/hl published Xash engine and halva_en package | Original ZIP pieces assembled to one owned ZIP; auto-load after engine modules initialize; old WebSocket relay disabled |
| Skate 3 fan game | skate.aaddpp.lol published fan engine; configured gamedata.xposed.wtf data/audio/UI/dropper ZIPs | Own files and WASM, relative resource base, local worker; no third-party page embedding; online relay is not provided |

ZAPLAY is an intentional navigation link to its official Google Apps Script site, as requested separately by the user.

## Home artwork (2026-10-18)

Home tiles use actual Minecraft publisher key art, GTA III and Half-Life Steam library covers, PES 6 / Super Mario 64 / Skate 3 cover images displayed by Wikipedia, and the Tetris logo. These images remain copyrighted/trademarked by their respective owners and are not original ZAPLY artwork. Acquisition URLs are recorded in public/assets/game-covers/SOURCES.json. ZAPLAY uses the existing user-supplied ZAPLY VIDEO banner. The Flash Games collection artwork remains unchanged.


## Geometry Dash webport (2.2081)

- Integration reference: https://github.com/Ale7208/Geometry-Dash-webport
- Packaged engine/data reference: https://github.com/Ale7208/geometry-dash-main
- Original game: RobTop Games. This is an unofficial community webport, not an official RobTop release.
- Upstream does not declare a redistribution license. No ownership or additional license rights are asserted by Zaply. Original upstream credits are preserved; acquisition provenance is recorded in `public/games/ports/geometry-dash/SOURCE.json`.
- Zaply installs the engine and packaged assets on its asset host. External community level/account services are not enabled by the installed-game sandbox.

## Additional installed browser ports (2026-12-12)

Angry Birds 2, Baldi's Basics Birthday Bash, Buckshot Roulette, Five Nights at Freddy's 1, Granny, Sonic CD, Subway Surfers: Las Vegas and Animal Crossing (GameCube) are installed browser builds from the community catalog. The pinned build and artifact locations for each game are recorded in its `SOURCE.json` under `public/games/ports/`. ZAPLY uses local URLs for the game launchers and their assets.

The eight square cover images are existing app or port artwork. Their sources are recorded in `public/assets/game-covers/PORT-COVER-SOURCES.json`. The port packaging and cover attribution do not change ownership of the original games or artwork.

Among Us uses the wasm.rip Legacy web build by ts. ZAPLY hosts the game files and the original port's server handles the online lobby. Artifact hashes and the source of Innersloth's square app icon are recorded in `public/games/ports/among-us/SOURCE.json`.

## TETRIS audio

- Kenney, Interface Sounds, CC0 1.0. Pack: https://kenney.nl/assets/interface-sounds
- The drop_003, glass_004, error_005, confirmation_001 and tick_001 OGG files are renamed for use in the game. The warning plays a short excerpt of error_005 twice. Download mirror: https://cc0-sounds.exi.software/download/kenney_interfacesounds/
