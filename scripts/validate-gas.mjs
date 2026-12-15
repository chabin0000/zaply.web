import { readFile } from "node:fs/promises";

const [code, index, manifest, firebase] = await Promise.all([
  readFile("gas/Code.js", "utf8"),
  readFile("gas/Index.html", "utf8"),
  readFile("gas/appsscript.json", "utf8"),
  readFile("firebase.json", "utf8"),
]);

const parsedManifest = JSON.parse(manifest);
const parsedFirebase = JSON.parse(firebase);
const csp = parsedFirebase.hosting.headers[0].headers.find(({ key }) => key === "Content-Security-Policy")?.value || "";

if (!code.includes('createHtmlOutputFromFile("Index")')) throw new Error("GAS HTML output is not configured.");
if (!index.includes('window.ZAPLY_ASSET_ORIGIN="https://zaply-access.suhang-moa-2026.workers.dev"')) throw new Error("GAS frontend does not configure the Worker execution origin.");
if (!/<script type="module" crossorigin="anonymous" src="https:\/\/zaply-access\.suhang-moa-2026\.workers\.dev\/app\.js"><\/script>/.test(index)) throw new Error("GAS frontend does not execute the application bundle from the Worker.");
if ((index.match(/<script/g) || []).length !== 2) throw new Error("GAS frontend unexpectedly contains a large inline application bundle.");
if (!index.includes('class="video-banner"') || /src=["']\/assets\//.test(index) || !index.includes('src="https://zaply-access.suhang-moa-2026.workers.dev/assets/zaply-video-banner.png"')) throw new Error("Archived catalog images must load from the Worker asset origin.");
if (Buffer.byteLength(index) > 100000) throw new Error("GAS home shell must stay below 100 KB.");
if (index.includes("zaplyhub.web.app") || index.includes("<iframe")) throw new Error("GAS frontend must not use a Firebase iframe.");
if (parsedManifest.webapp?.access !== "ANYONE_ANONYMOUS") throw new Error("GAS web app must be publicly accessible.");
if (!csp.includes("frame-ancestors 'self' https://script.google.com https://*.googleusercontent.com")) throw new Error("Firebase CSP does not allow the GAS launcher.");

console.log("ZAPLY Google Apps Script launcher validation passed.");
