import { readFile, writeFile } from "node:fs/promises";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

const base = "public/games/ports/";
const unityMount = /FS\.mount\(IDBFS,\{[^}]*\},"\/idbfs"\);/;
const browserSaveMounts = [
  ["among-us/Build/AmongUSWebPortByTSProllyFinalBuild9.wasm.framework.unityweb", unityMount, '"/idbfs"'],
  ["angry-birds-2/Build/angry.wasm.framework.unityweb", unityMount, '"/idbfs"'],
  ["baldi-birthday-bash/Build/BirthdayBashWeb.framework.js", unityMount, '"/idbfs"'],
  ["block-blast/Build/BlockBlast1.1-8.framework.js.unityweb", unityMount, '"/idbfs"'],
  ["granny/Build/GrannyPortButBetter.wasm.framework.unityweb", unityMount, '"/idbfs"'],
  ["raft/Build/Raft-WEBGL.asm.framework.unityweb", unityMount, '"/idbfs"'],
  ["subway-surfers-las-vegas/Build/Las-Vegas.framework.js.unityweb", unityMount, '"/idbfs"'],
  ["buckshot-roulette/buckshot-roulette.js", "FS.mount(IDBFS,{},path)", "path", ";"],
  ["minecraft-0-6-1/index.js", 'FS.mount(IDBFS,{},"/games");', '"/games"'],
];

function frameworkSource(bytes) {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return gunzipSync(bytes).toString();
  if (bytes[0] === 0x6b && bytes[1] === 0x8d) return brotliDecompressSync(bytes).toString();
  return bytes.toString();
}

await Promise.all(browserSaveMounts.map(async ([entry, mount, path, separator = ""]) => {
  const file = base + entry;
  const source = frameworkSource(await readFile(file));
  const hook = `window.zaplyPortSaves?.watchMount(FS,${path});`;
  if (source.includes(hook)) return;
  const modified = source.replace(mount, match => match + separator + hook);
  if (modified === source) throw new Error(`Missing save mount in ${entry}`);
  // Unity's loaders accept raw framework JS at these URLs, alongside compressed builds.
  await writeFile(file, modified);
}));
