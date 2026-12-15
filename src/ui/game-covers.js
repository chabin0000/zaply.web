import { escapeMarkup as esc } from "./console-state.js";
import { assetUrl } from "../services/assets.js";

// Home entries use locally hosted publisher artwork. Archive entries retain their vector covers.
const cover = (content, color) => `<svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="300" height="300" fill="${color}"/>${content}</svg>`;
const text = (label, x, y, size, color = "white", extra = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-family="Arial,sans-serif" font-weight="900" ${extra}>${esc(label)}</text>`;
const designs = {
  suggestions: () => cover(`<path d="M89 43h122v146H89z" fill="#f5fffa"/><path d="M110 80h80m-80 25h80m-80 25h55" stroke="#126951" stroke-width="7"/><path d="m54 143 27-29h14v30h110v-30h14l27 29v63H54z" fill="#237c64"/><path d="M54 146h64l13 15h38l13-15h64v60H54z" fill="#155847"/>${text("건의함", 150, 265, 45, "#123c31", 'text-anchor="middle"')}`, "#a7e8d2"),
  minecraft: () => cover(`<path d="m0 0 300 0v160l-300 90Z" fill="#8acb56"/><path d="m0 160 300-80v220H0" fill="#473b29"/><path d="m0 160 300-80v40L0 210Z" fill="#63a445"/><path d="m0 230 80-20v45l-80 20m175-95 60-16v50l-60 16" fill="#6e5535"/><path d="M48 35h24v22H48m47-35h25v25H95m132-14h28v22h-28" fill="#b6df8d"/>${text("MINECRAFT", 21, 115, 36, "#fff", 'paint-order="stroke" stroke="#243722" stroke-width="5"')}${text("EAGLERCRAFT", 25, 250, 16, "#d7efbd")}${text("26.3", 25, 281, 30)}`, "#5c8e39"),
  gta: () => cover(`<path d="M0 260V130h35v-35h28v65h31V95h25v-38h22v103h28v-35h40V70h25v50h28V90h38v210H0" fill="#342b65"/><circle cx="240" cy="46" r="71" fill="#f8a3a0"/>${text("grand", 24, 82, 52, "white", 'paint-order="stroke" stroke="#26233f" stroke-width="6"')}${text("theft auto", 24, 131, 44, "white", 'paint-order="stroke" stroke="#26233f" stroke-width="6"')}${text("III", 92, 243, 118, "#fff5d9")}${text("LIBERTY CITY", 26, 280, 15, "#f5bcbd")}`, "#9e6eae"),
  pes: () => cover(`<path d="M0 140 300 62v238H0" fill="#00bbae"/><path d="m-80 240 480-140M-20 300 400 180" stroke="#fff" stroke-width="2" opacity=".2"/><circle cx="217" cy="207" r="65" fill="#f5fffa"/><path d="m217 167 27 20-10 32h-34l-10-32zM157 200l31-12M238 217l23 26M203 219l-6 44" stroke="#092d39" stroke-width="8" fill="#092d39"/>${text("PES", 22, 93, 72)}${text("6", 24, 232, 155)}${text("PRO EVOLUTION SOCCER", 24, 278, 14)}`, "#082d3c"),
  mario: () => cover(`<path d="M0 0h300v160L0 260" fill="#64cbf4"/><path d="m0 290 300-120v130H0" fill="#50af72"/><path d="m170 52 12 25 29 4-21 21 5 29-25-14-26 14 5-29-21-21 29-4Z" fill="#ffe26b" transform="rotate(12 170 90)"/><circle cx="71" cy="67" r="27" fill="#ef505b"/>${text("M", 51, 80, 37)}${text("SUPER", 20, 163, 41, "#fff", 'transform="rotate(-7 20 163)"')}${text("MARIO", 21, 215, 48, "#fff", 'transform="rotate(-7 21 215)"')}${text("64", 173, 281, 87, "#ffe36d")}`, "#4d9be4"),
  skate: () => cover(`<path d="M0 0h300v128L0 265" fill="#ceee57"/><path d="m-50 250 400-140M-30 295l400-140" stroke="#fff" opacity=".16" stroke-width="2"/><g transform="translate(224 179) rotate(27)"><rect x="-20" y="-71" width="40" height="142" rx="20" fill="#f3e2fa"/><path d="M-23-35h46M-23 35h46" stroke="#272338" stroke-width="8"/><path d="M0-58v116" stroke="#c0a2d0" stroke-width="2"/></g>${text("skate.", 18, 108, 71, "#302c3f")}${text("3", 23, 255, 132)}${text("FAN GAME", 25, 280, 13, "#d7e99a")}`, "#514469"),
  "half-life": () => cover(`<path d="M0 0h300v300H180L0 84" fill="#ed8729"/><circle cx="156" cy="149" r="94" fill="none" stroke="#f7c570" stroke-width="4"/>${text("λ", 85, 206, 159, "#302c27")}${text("HALF-LIFE", 26, 271, 34)}${text("XASH3D / WEB", 28, 291, 11, "#f7d5a1")}`, "#36332f"),
  zaplay: () => cover(`<circle cx="282" cy="18" r="150" fill="#ff7972"/><circle cx="40" cy="300" r="132" fill="#ab213e"/><rect x="65" y="61" width="170" height="112" rx="28" fill="white"/><path d="m137 91 47 26-47 27Z" fill="#eb4650"/>${text("ZAPLAY", 20, 242, 51)}${text("YOUR VIDEO SPACE", 23, 274, 13, "#ffe0ce")}`, "#ef4858"),
  tetris: () => cover(`<path d="M0 0h300v300H0" fill="#1746ac"/><g fill="#59e5de"><path d="M105 55h45v45h-45zM150 55h45v45h-45zM195 55h45v45h-45zM150 100h45v45h-45z"/></g><g fill="#ffc653"><path d="M22 100h40v40H22zM22 142h40v40H22zM64 142h40v40H64z"/></g><g fill="#ab8aff"><path d="M201 143h40v40h-40zM243 143h40v40h-40zM243 101h40v40h-40z"/></g>${text("TETRIS", 23, 251, 54)}${text("ZAPLY ORIGINAL", 25, 279, 13, "#b9e7ff")}`, "#1746ac"),
  flash: () => cover(`<circle cx="270" cy="18" r="145" fill="#ffc86c"/><g transform="translate(58 52) rotate(-13 88 72)"><rect x="-6" y="0" width="130" height="145" rx="9" fill="#fff0d3"/><rect x="17" y="10" width="130" height="145" rx="9" fill="#5b446f"/><rect x="39" y="22" width="130" height="145" rx="9" fill="#fbfaf1"/><path d="m105 40-36 58h27l-9 50 47-70h-30l15-38Z" fill="#f06d45"/></g>${text("FLASH", 21, 246, 53)}${text("GAMES COLLECTION", 24, 278, 14, "#fff0d3")}`, "#ef754b"),
};
export function gameCover(game) {
  if(game.cover) {
    const url=esc(assetUrl(game.cover));
    return `<span class="nx-real-cover" aria-hidden="true"><img src="${url}" alt="" draggable="false" decoding="async"></span>`;
  }
  if (designs[game.art]) return designs[game.art]();
  if (game.art === "minecraft-061") return designs.minecraft().replace("EAGLERCRAFT", "POCKET EDITION").replace("26.3", "0.6.1");
  if (game.id === "blocks") return designs.tetris();
  if (game.id === "minecraft") return designs.minecraft().replace("26.3", "1.12.2");
  const [a, b, c] = game.colors || ["#334155", "#64748b", "#facc15"];
  const drawings = {
    chess: '<path d="M7 43h35v-5H7Zm6-8V24l9-10-7-5 8-7 12 8 3 13-6 12Z"/><path d="M22 15h7" stroke="#22364f" stroke-width="3"/>',
    grid: '<path d="M2 2h12v12H2Zm16 0h12v12H18Zm16 0h12v12H34ZM2 18h12v12H2Zm16 0h12v12H18Zm16 0h12v12H34ZM2 34h12v12H2Zm16 0h12v12H18Z"/>',
    number: '<rect x="2" y="2" width="44" height="44" rx="7" fill="white"/><text x="24" y="29" text-anchor="middle" font-size="15" font-family="Arial" font-weight="900" fill="#8f7a66">2048</text>',
    mine: '<circle cx="24" cy="24" r="12"/><path d="M24 1v12m0 22v12M1 24h12m22 0h12M7 7l9 9m16 16 9 9M7 41l9-9M32 16l9-9" stroke="white" stroke-width="3"/>',
    snake: '<path d="M6 37h28V25H15V12h27" fill="none" stroke="white" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><circle cx="40" cy="10" r="1.5" fill="#165534"/>',
    ball: '<path d="M1 2h13v7H1Zm16 0h13v7H17Zm16 0h13v7H33ZM1 12h13v7H1Zm16 0h13v7H17Zm16 0h13v7H33ZM7 42h34v5H7Z"/><circle cx="28" cy="30" r="5"/>',
    card: '<rect x="6" y="2" width="34" height="44" rx="4"/><path d="m24 12 10 12c6 7-14 7-20 3-6-4 10-15 10-15Zm-4 19h8l3 6H17Z" fill="#19653c"/>',
    skull: '<path d="M7 23C-3 0 51-2 41 25l-7 7v11H14V32Z"/><path d="M11 18h10v9H11Zm16 0h10v9H27ZM18 36v8m6-8v8m6-8v8" stroke="#152744" stroke-width="3"/>',
    mario: '<circle cx="24" cy="24" r="22"/><text x="24" y="35" text-anchor="middle" font-size="32" font-family="Arial" font-weight="900" fill="#d62e36">M</text>',
    mario63: '<circle cx="24" cy="24" r="22"/><text x="24" y="32" text-anchor="middle" font-size="24" font-family="Arial" font-weight="900" fill="#d62e36">63</text>',
    tower: '<path d="M4 36h40v10H4Zm5-12h30v9H9Zm6-12h18v9H15Zm4-11h10v8H19Z"/>',
    war: '<path d="m7 3 4 1 31 33-8 7L4 11Zm32 0 5 8L14 44l-8-7Z"/><path d="m1 31 17 16m13-16 16 16" stroke="white" stroke-width="4"/>',
    raid: '<circle cx="24" cy="24" r="18" fill="none" stroke="white" stroke-width="3"/><circle cx="24" cy="24" r="8"/><path d="M24 0v10m0 28v10M0 24h10m28 0h10" stroke="white" stroke-width="3"/>',
    murder: '<path d="M7 18 4 5l11 8L24 2l9 11 11-8-3 13-4 15H11Zm4 19h26v8H11Z"/>',
    birds: '<path d="M4 28C0 3 40 2 43 28L24 44Zm14-15L16 3l11 8 9-6-4 13Z"/><path d="m19 25 14 3-14 7Z" fill="#edb72e"/><path d="m6 20 12 3m8 0 10-4" stroke="#803022" stroke-width="3"/>',
    drive: '<path d="m7 16 4-11h26l4 11 5 4v18h-7v7h-7v-7H16v7H9v-7H2V20Zm6-7-3 10h28L35 9Z"/><circle cx="11" cy="28" r="3" fill="#145b6a"/><circle cx="37" cy="28" r="3" fill="#145b6a"/>',
    gun: '<path d="M5 15h35v11H24l-3 12H10l4-12H5Z"/><path d="M39 17h5v6h-5"/><path d="m7 7 4 4m28-5-3 5M24 3v7" stroke="white" stroke-width="2" fill="none"/>',
    soccer: `<circle cx="24" cy="24" r="20"/><path d="m24 11 11 8-4 13H17l-4-13Z" fill="${a}"/><path d="M24 4v7M5 19l8 1m4 12-6 7m20-7 6 7m-2-19 8-1" stroke="${a}" stroke-width="3"/>`,
    dumpling: `<ellipse cx="24" cy="35" rx="23" ry="6" fill="#fff" opacity=".3"/><path d="M4 32c0-24 40-24 40 0q-20 10-40 0Z"/><path d="m14 16 3 13m7-17v16m10-12-3 13" stroke="${a}" stroke-width="2.5" fill="none"/><path d="m16 2-2 5m12-6-2 5m12-4-2 5" stroke="white" stroke-width="2" fill="none"/>`,
    fire: `<path d="M13 3c2 11 12 10 12 23a12 12 0 1 1-22-7c-1 7 4 8 5 3S10 8 13 3Z"/><path d="M36 6S25 22 25 29a11 11 0 0 0 22 0c0-7-11-23-11-23Z" fill="#90e7f7"/><circle cx="11" cy="30" r="2" fill="${a}"/><circle cx="17" cy="30" r="2" fill="${a}"/><circle cx="33" cy="31" r="2" fill="#1e6178"/><circle cx="39" cy="31" r="2" fill="#1e6178"/>`,
    prison: `<rect x="5" y="4" width="38" height="39" rx="2" fill="#fff" opacity=".22"/><circle cx="24" cy="22" r="9"/><path d="M12 43V33q12-8 24 0v10"/><path d="M10 4v39M20 4v39M30 4v39M40 4v39" stroke="${a}" stroke-width="3"/>`,
    dad: `<path d="M7 30V18q0-5 5-5h18q10 0 10 11v8l-9 9H15Z"/><rect x="12" y="4" width="6" height="17" rx="3"/><rect x="20" y="2" width="6" height="19" rx="3"/><rect x="28" y="5" width="6" height="16" rx="3"/><path d="m8 29 12-6 9 7" fill="none" stroke="${a}" stroke-width="3"/>`,
    zombie: `<rect x="2" y="10" width="20" height="23" rx="2"/><rect x="26" y="5" width="20" height="23" rx="2"/><path d="M5 37h14v7H5m24-12h14v12H29"/><path d="M6 19h5m4 0h4m11-5h5m4 0h4" stroke="${a}" stroke-width="3"/>`,
    fight: '<circle cx="11" cy="9" r="5"/><circle cx="37" cy="9" r="5"/><path d="m11 16 4 12-7 14m7-14 9 13M11 19l12 3m14-6-6 11 7 15m-7-15-9 12M36 19l-10 3" stroke="white" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
    sword: `<path d="m33 2 9 1 1 9-24 23-9-9Z"/><path d="m9 25 14 14M5 43l10-10" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="m24 10-5 3 1-5-4-3 6-1 3-5 2 5 5 2-5 3-1 5Z" fill="${c}" transform="translate(-9 3)"/>`,
    adventure: `<path d="M8 14 7 2l12 7h10l11-7-1 13q7 4 6 13-1 10-19 10S6 32 4 26q-3-8 4-12Z"/><path d="M10 38h11v7H10m19-7h11v7H29M12 22h5m13 0h5" stroke="${a}" stroke-width="3"/><path d="m21 27 4 4 4-4" fill="${a}"/>`,
  };
  const illustration = drawings[game.motif] || '<path d="m24 3 6 14 15 2-12 11 3 15-12-7-13 7 3-15L2 19l16-2Z"/>';
  return cover(`<path d="M0 0h300v140L0 270Z" fill="${b}"/><circle cx="258" cy="30" r="95" fill="${c}" opacity=".35"/><path d="m0 270 300-100v130H0" fill="${a}"/><g transform="translate(70 61) scale(3.4)" fill="#fff">${illustration}</g>${game.shortTitle && game.mode === "installed" ? text(game.shortTitle, 21, 269, 22) : text("ZAPLY ARCHIVE", 21, 276, 12, "#fff", 'letter-spacing="3"')}`, a);
}
