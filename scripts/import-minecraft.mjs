import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Input: the two offline archives linked by https://dev.eaglercraft.com/downloads,
// extracted into tmp/minecraft-browser/{wasm,js}. Keep the engine code intact;
// externalize the embedded payloads so browsers can cache them independently.
const destination = 'public/games/minecraft';
await mkdir(destination, { recursive: true });
const manifest = { version: '1.12.2 u3', source: 'https://dev.eaglercraft.com/downloads', files: [] };
for (const kind of ['wasm', 'js']) {
  const directory = `tmp/minecraft-browser/${kind}`;
  const name = (await readdir(directory)).find(name => name.endsWith('.html'));
  const original = await readFile(`${directory}/${name}`, 'utf8');
  const scripts = [...original.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
  if (scripts.length !== 3 || !scripts[0].includes('eaglercraftXOpts')) throw new Error('Unexpected upstream format');
  const assets = [...scripts[2].matchAll(/data:application\/octet-stream;base64,([A-Za-z0-9+/=]+)/g)];
  if (assets.length !== (kind === 'wasm' ? 1 : 2)) throw new Error('Unexpected asset count');
  const names = kind === 'wasm' ? ['assets-u3.epw'] : ['assets-u3.epk', 'languages-u3.epk'];
  for (const [index, match] of assets.entries()) await writeFile(`${destination}/${names[index]}`, Buffer.from(match[1], 'base64'));
  await writeFile(`${destination}/${kind === 'wasm' ? 'bootstrap-u3.js' : 'classes-u3.js'}`, scripts[1]);
  const options = scripts[0].replace(/worldsDB:\s*"worlds"/, 'worldsDB: "zaply-minecraft-1-12"');
  const assetsCode = kind === 'wasm' ? '"./assets-u3.epw"' : '[{url:"./assets-u3.epk"},{url:"./languages-u3.epk",path:"assets/minecraft/lang/"}]';
  await writeFile(`${destination}/${kind}.html`, `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Minecraft 1.12.2 · ZAPLY</title>
<style>html,body{width:100%;height:100%;margin:0;overflow:hidden;background:#111;color:#fff;font:16px system-ui}.loading{height:100%;display:grid;place-content:center;text-align:center}</style>
<script>${options}\nwindow.eaglercraftXOpts.assetsURI=${assetsCode};</script>
<script src="./${kind === 'wasm' ? 'bootstrap-u3.js' : 'classes-u3.js'}"></script>
<script>addEventListener('load',()=>{try{main()}catch(error){document.getElementById('game_frame').textContent='실행하지 못했습니다. 위의 실행 방식 변경 버튼으로 호환 모드를 선택하세요.';console.error(error)}});</script>
</head><body id="game_frame"><div class="loading"><p>Minecraft 1.12.2 준비 중…</p><small>처음 실행할 때 게임 파일을 불러옵니다.</small></div></body></html>`);
  manifest.files.push({ source: name, sha256: createHash('sha256').update(original).digest('hex'), build: kind });
}
await writeFile(`${destination}/SOURCE.json`, JSON.stringify(manifest, null, 2) + '\n');
console.log('Imported Eaglercraft 1.12.2 u3: intact engines, external assets, shared browser world database.');
