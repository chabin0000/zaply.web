import { readFile, writeFile } from "node:fs/promises";

const assetOrigin = "https://zaply-access.suhang-moa-2026.workers.dev";
const applicationScript = `${assetOrigin}/app.js`;

const [sourceHtml, stylesheet] = await Promise.all([
  readFile("public/index.html", "utf8"),
  readFile("public/styles.css", "utf8"),
]);

const safeStylesheet = stylesheet.replace(/<\/style/gi, "<\\/style");
const boot = `<script>window.ZAPLY_ASSET_ORIGIN=${JSON.stringify(assetOrigin)};</script>\n    <script type="module" crossorigin="anonymous" src="${applicationScript}"></script>`;
const html = sourceHtml
  .replace(/<head>/i, '<head>\n    <base target="_top" />')
  .replace(/\s*<link\s+rel=["']stylesheet["']\s+href=["']\/styles\.css["']\s*\/?>/i, "")
  .replace(/<\/head>/i, `    <style>${safeStylesheet}</style>\n  </head>`)
  // The archived catalog must not inflate every home load with a 1 MB banner.
  .replaceAll('src="/assets/', `src="${assetOrigin}/assets/`)
  .replace(/\s*<script\s+type=["']module["']\s+src=["']\/app\.js["']><\/script>/i, `\n    ${boot}`);

if (!html.includes(`src="${applicationScript}"`)) throw new Error("GAS shell does not load the Worker application bundle.");
if (/<link[^>]+href=["']\/styles\.css/i.test(html)) throw new Error("GAS shell still depends on an external stylesheet.");
if (/srcset?=["']\/assets\//i.test(html)) throw new Error("GAS shell still contains local image paths.");

await writeFile("gas/Index.html", html, "utf8");
console.log("Built GAS-owned ZAPLY screen with Worker-hosted application execution.");
