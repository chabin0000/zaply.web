import { GAMES } from "./games.js";
import { readRecentlyPlayed } from "../blocks/services/recent.js";
import { SUGGESTIONS_ROUTE } from "./suggestions.js";

export const FLASH_GAMES = Object.freeze(GAMES.filter(game => game.type === "flash"));
export const COLLECTION_GAMES = GAMES;
export const REMOTE_GAMES = Object.freeze([
  { id: "among-us", title: "어몽어스", shortTitle: "어몽어스", edition: "LEGACY / ONLINE", cover: "/assets/game-covers/among-us-online.jpg", note: "Legacy 온라인판입니다. 친구와 하려면 같은 Legacy판에서 ONLINE을 열고 방 코드를 입력하세요." },
  { id: "angry-birds-2", title: "앵그리버드 2", shortTitle: "앵그리버드 2", edition: "ANGRY BIRDS 2", cover: "/assets/game-covers/angry-birds-2-square.png", note: "새를 뒤로 당겼다 놓아 발사하세요. 날아가는 도중 클릭하면 특수 능력을 쓸 수 있습니다." },
  { id: "baldi-birthday-bash", title: "발디의 수학교실 · Birthday Bash", shortTitle: "발디의 수학교실", edition: "BIRTHDAY BASH", cover: "/assets/game-covers/baldi-birthday-bash-square.png", note: "WASD로 이동하고 터치패드로 시점을 돌립니다. 클릭해서 문과 공책을 열 수 있습니다." },
  { id: "buckshot-roulette", title: "벅샷 룰렛", shortTitle: "벅샷 룰렛", edition: "BUCKSHOT ROULETTE", cover: "/games/ports/buckshot-roulette/buckshot-roulette.icon.png", note: "화면의 항목을 클릭해 선택하세요. 처음 시작할 때 게임 파일을 불러오는 데 시간이 걸릴 수 있습니다." },
  { id: "fnaf-1", title: "프레디의 피자가게 1", shortTitle: "프레디의 피자가게", edition: "FIVE NIGHTS AT FREDDY’S", cover: "/assets/game-covers/fnaf-1-square.png", note: "커서를 화면 가장자리로 옮겨 좌우를 보고, 문·조명·카메라 버튼을 클릭하세요." },
  { id: "granny", title: "그래니", shortTitle: "그래니", edition: "GRANNY", cover: "/assets/game-covers/granny-square.png", note: "WASD로 이동하고 터치패드로 시점을 돌립니다. 게임 화면을 클릭하면 시점 조작이 시작됩니다." },
  { id: "sonic-cd", title: "소닉 CD", shortTitle: "소닉 CD", edition: "SONIC CD", cover: "/assets/game-covers/sonic-cd-square.png", note: "키보드로 플레이하며 게임 메뉴에서 조작을 확인할 수 있습니다." },
  { id: "subway-surfers-las-vegas", title: "서브웨이 서퍼 · 라스베이거스", shortTitle: "서브웨이 서퍼", edition: "LAS VEGAS", cover: "/assets/game-covers/subway-surfers-las-vegas-square.jpg", note: "방향키로 이동하고 점프하거나 구르세요." },
  { id: "animal-crossing", title: "동물의 숲", shortTitle: "동물의 숲", edition: "GAMECUBE WEB PORT", cover: "/games/ports/animal-crossing/icon-192.png", note: "GameCube판입니다. 설정에서 키보드 조작을 확인할 수 있습니다. 나가기 전에 게임에서 저장해 주세요." },
  { id: "geometry-dash", title: "Geometry Dash", shortTitle: "GEOMETRY DASH", edition: "2.2081 / WEBPORT", entry: "/games/ports/geometry-dash/index.html", mode: "installed", art: "geometry-dash", note: "Geometry Dash 2.2081 비공식 웹포트 · 클릭 또는 스페이스로 점프하세요. Search에서 온라인 레벨을 찾아 플레이할 수 있습니다." },
  { id: "minecraft-26-3", title: "Minecraft 1.12.2", shortTitle: "MINECRAFT", edition: "1.12.2 / CHROMEBOOK", entry: "/games/minecraft/js.html", mode: "native", art: "minecraft", note: "Minecraft 1.12.2 · 크롬북 성능 모드 · 터치 조작 자동 전환. 나가기 전에 게임 메뉴에서 저장해 주세요." },
  { id: "gta-iii", title: "Grand Theft Auto III", shortTitle: "grand theft auto", edition: "III", entry: "/games/ports/gta-iii/index.html", mode: "installed", art: "gta", note: "GTA III 웹 엔진 · 아래 게임 시작 버튼으로 실행합니다. 첫 실행에는 대용량 파일 로딩이 필요합니다." },
  { id: "pes-6", title: "Pro Evolution Soccer 6", shortTitle: "PES", edition: "6 / PSP WEB EDITION", entry: "/games/ports/pes-6/index.html", mode: "installed", art: "pes", note: "게임 데이터를 자동으로 불러와 시작합니다. 키보드 또는 게임패드로 플레이하세요." },
  { id: "super-mario-64", title: "Super Mario 64", shortTitle: "SUPER MARIO", edition: "64", entry: "/games/ports/super-mario-64/index.html", mode: "installed", art: "mario", note: "Super Mario 64 PC WebGL · 외부 사이트로 전환하지 않고 이 화면에서 바로 실행합니다." },
  { id: "skate-3", title: "Skate 3 · 팬 게임", shortTitle: "skate.", edition: "3 / FAN GAME", entry: "/games/ports/skate-3/index.html", mode: "installed", art: "skate", note: "EA의 공식 포트가 아닌 팬 게임입니다. 설치된 게임 데이터를 이 화면에서 불러옵니다." },
  { id: "half-life", title: "Half-Life", shortTitle: "HALF-LIFE", edition: "XASH3D WEB", entry: "/games/ports/half-life/index.html", mode: "installed", art: "half-life", note: "Xash3D 웹판 · 설치된 Half-Life 데이터를 자동으로 불러옵니다." },
  { id: "block-blast", cover: "/assets/game-covers/block-blast-square.jpg", title: "Block Blast", shortTitle: "BLOCK BLAST", edition: "FAN WEB PORT", motif: "grid", colors: ["#142b59", "#2469bb", "#49d9f3"], note: "Block Blast 퍼즐 팬 웹판입니다. 블록을 보드 위로 끌어 놓고 가로줄과 세로줄을 채우세요." },
  { id: "minecraft-0-6-1", cover: "/assets/game-covers/minecraft-0-6-1-square.jpg", title: "Minecraft 0.6.1", shortTitle: "MINECRAFT", edition: "POCKET EDITION 0.6.1", art: "minecraft-061", note: "마인크래프트 포켓 에디션 0.6.1 웹 포트입니다." },
  { id: "plants-vs-zombies-goty", cover: "/assets/game-covers/plants-vs-zombies-goty-square.jpg", title: "Plants vs Zombies: GOTY Edition", shortTitle: "PLANTS VS ZOMBIES", edition: "GOTY EDITION", motif: "zombie", colors: ["#224029", "#498c35", "#ead566"], note: "햇빛을 모아 식물을 배치하고 좀비로부터 집을 지키세요." },
  { id: "pokemon-emerald-3d", cover: "/assets/game-covers/pokemon-emerald-3d-square.jpg", title: "Pokémon Emerald 3D", shortTitle: "POKÉMON EMERALD", edition: "3D WEB PORT", motif: "adventure", colors: ["#0c493d", "#16976a", "#d0ee77"], note: "포켓몬 에메랄드 3D 웹 포트입니다. 게임 메뉴에서 저장할 수 있습니다." },
  { id: "raft", cover: "/assets/game-covers/raft-square.jpg", title: "RAFT", shortTitle: "RAFT", edition: "WEB PORT", motif: "sword", colors: ["#0a3c58", "#137b98", "#e6bc79"], note: "갈고리로 표류물을 모으고 뗏목을 확장하세요." },
  { id: "scp-containment-breach", cover: "/assets/game-covers/scp-containment-breach-square.jpg", title: "SCP: Containment Breach", shortTitle: "SCP", edition: "CONTAINMENT BREACH", motif: "prison", colors: ["#271b24", "#613036", "#e4857b"], note: "WebGPU 지원이 필요합니다. 처음 실행할 때 게임 파일을 불러오는 데 시간이 걸릴 수 있습니다." },
  { id: "zaplay", title: "자플레이 · ZAPLAY", shortTitle: "ZAPLAY", edition: "VIDEO", url: "https://script.google.com/macros/s/AKfycbxtRLEb6JFMJYWOrb4EUJWUOz5A3XF30JFTTnBZO8-J0DKZhon5XIpf_YLNw6IPd4QZSQ/exec", mode: "navigation", art: "zaplay", note: "공식 자플레이 사이트로 이동합니다." },
  { id: "all-site", title: "All SITE", shortTitle: "All SITE", edition: "ALL SITE", url: "https://script.google.com/macros/s/AKfycbwioTK1MfqVh64L0vmwY2RuG9oFGRpHDgb64tMUH6H2evE8BkktxB5U5GPiL9leIuvz/exec", mode: "navigation", cover: "/assets/game-covers/all-site.svg", note: "All SITE로 이동합니다." },
].map(game => Object.freeze({
  ...(game.mode ? {} : { mode: "installed", entry: `/games/ports/${game.id}/index.html` }),
  ...game, route: `/play/${game.id}`,
})));

const HOME_COVERS = Object.freeze({
  "geometry-dash": "/assets/game-covers/geometry-dash-square.png",
  "minecraft-26-3": "/assets/game-covers/minecraft-26-3-square.jpg",
  "gta-iii": "/assets/game-covers/gta-iii-user-square.png",
  "pes-6": "/assets/game-covers/pes-6-square.jpg",
  "super-mario-64": "/assets/game-covers/super-mario-64-square.png",
  "skate-3": "/assets/game-covers/skate-3-square.jpg",
  "half-life": "/assets/game-covers/half-life-square.png",
  blocks: "/assets/game-covers/blocks-square.jpg",
});

export const CONSOLE_ENTRIES = Object.freeze([
  { id: "suggestions", title: "건의함", art: "suggestions", route: SUGGESTIONS_ROUTE },
  ...REMOTE_GAMES,
  { id: "blocks", title: "TETRIS", shortTitle: "TETRIS", edition: "ZAPLY ORIGINAL", art: "tetris", route: "/game/blocks" },
  { id: "flash-games", title: "Flash Games", shortTitle: "FLASH", edition: "GAMES COLLECTION", art: "flash", route: "/collection/flash" },
].map(entry => Object.freeze({...entry, cover: entry.cover ?? HOME_COVERS[entry.id]})));
export function getRemoteGame(pathname) { return REMOTE_GAMES.find(game => game.route === pathname) || null; }
export function homeRecentId(id) {
  if (id === "talk") return "suggestions";
  return id !== "blocks" && COLLECTION_GAMES.some(game => game.id === id) ? "flash-games" : id;
}
export function orderedConsoleEntries(storage) {
  const recent = [...new Set(readRecentlyPlayed(storage).map(homeRecentId))];
  const rank = id => { const index = recent.indexOf(id); return index < 0 ? Infinity : index; };
  return [...CONSOLE_ENTRIES].sort((a, b) => rank(a.id) - rank(b.id));
}
export function orderedFlashGames(storage) {
  const recent = readRecentlyPlayed(storage);
  const rank = id => { const index = recent.indexOf(id); return index < 0 ? Infinity : index; };
  return [...FLASH_GAMES].sort((a, b) => rank(a.id) - rank(b.id));
}
export function orderedCollectionGames(storage) {
  const recent = readRecentlyPlayed(storage);
  const rank = id => { const index = recent.indexOf(id); return index < 0 ? Infinity : index; };
  return [...COLLECTION_GAMES].sort((a, b) => rank(a.id) - rank(b.id));
}

