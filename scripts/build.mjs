import { access, copyFile, readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import './prepare-minecraft-chromebook.mjs';
import './prepare-port-saves.mjs';

const requiredFiles = [
  "public/index.html",
  "public/styles.css",
  "src/app.js",
  "worker/src/index.js",
  "firebase.json",
];

await Promise.all(requiredFiles.map((file) => access(file)));

// Replace the generated section on every build so styles never accumulate.
const stylesheet = (await readFile("public/styles.css", "utf8")).split("/* ZAPLY CONSOLE HOME */")[0].trimEnd();
await writeFile("public/styles.css", `${stylesheet}\n\n/* ZAPLY CONSOLE HOME */\n${await readFile("src/ui/console-home.css", "utf8")}
${await readFile("src/ui/patch-notes.css", "utf8")}`);

await build({ entryPoints: ["src/app.js"], outfile: "public/app.js", bundle: true, format: "esm", minify: true, sourcemap: false, target: ["chrome110"], external: ["/blocks.js", "/game-page.js", "/chess.js"] });
await build({ entryPoints: ["src/games/gta-world.js"], outfile: "public/games/ports/gta-iii/installed-world.js", bundle: true, format: "iife", minify: true, target: ["chrome110"] });
await build({ entryPoints: ["src/blocks/page.js"], outfile: "public/blocks.js", bundle: true, format: "esm", minify: true, sourcemap: false, target: ["chrome110"] });
await build({ entryPoints: ["src/games/page.js"], outfile: "public/game-page.js", bundle: true, format: "esm", minify: true, sourcemap: false, target: ["chrome110"] });
await build({ entryPoints: ["src/chess/page.js"], outfile: "public/chess.js", bundle: true, format: "esm", minify: true, sourcemap: false, target: ["chrome110"] });
await copyFile("src/blocks/blocks.css", "public/blocks.css");
await copyFile("src/games/game-page.css", "public/game-page.css");
await copyFile("src/games/gun-mayhem-multiplayer.css", "public/gun-mayhem-multiplayer.css");
await copyFile("src/chess/chess.css", "public/chess.css");

const html = await readFile("public/index.html", "utf8");
const js = await readFile("public/app.js", "utf8");
const blocksJs = await readFile("public/blocks.js", "utf8");
const gamePageJs = await readFile("public/game-page.js", "utf8");
const chessJs = await readFile("public/chess.js", "utf8");

if (!html.includes('id="home"') || html.includes('id="access-gate"')) {
  throw new Error("필수 화면 컨테이너가 없습니다.");
}

if (js.includes("ZP7K-26QX")) {
  throw new Error("추천인 코드는 클라이언트 번들에 포함할 수 없습니다.");
}

if (!js.includes("zaply-access.suhang-moa-2026.workers.dev")) {
  throw new Error("운영 인증 API 주소가 설정되지 않았습니다.");
}

if (js.includes("class BlocksEngine") || !blocksJs.includes("blocks-1")) {
  throw new Error("BLOCKS 엔진은 Home과 분리된 lazy bundle이어야 합니다.");
}

if (js.includes("RufflePlayer.newest") || gamePageJs.includes("/games/2048/js/game_manager.js")) {
  throw new Error("신규 게임과 Ruffle은 Home 번들에 포함할 수 없습니다.");
}

if (js.includes("UCI_LimitStrength") || js.includes("class Chess") || !chessJs.includes("UCI_LimitStrength")) {
  throw new Error("CHESS 규칙과 Stockfish 제어 코드는 Home과 분리된 lazy bundle이어야 합니다.");
}

console.log("ZAPLY static build validation passed.");
