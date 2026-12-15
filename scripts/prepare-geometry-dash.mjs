import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {brotliDecompressSync,brotliCompressSync} from 'node:zlib';
export async function prepareGeometryDash(root){
 await prepareGeometryDashSaves(root);
 await prepareGeometryDashOnline(root);
 // Convert the original 256px square game icon.
 execFileSync('python',['-c',"from PIL import Image; Image.open('public/games/ports/geometry-dash/ref/favicon.ico').save('public/assets/game-covers/geometry-dash-square.png')"]);
}

export async function prepareGeometryDashOnline(root) {
 const path = root + '/index.html';
 const original = await fs.readFile(path, 'utf8');
 if (original.includes('src="gd-online.js"')) return;
 const html = original
   .replace(/      const nativeFetch = window\.fetch\.bind\(window\),[\s\S]*?(?=    \}\)\(\);\r?\n    var Module)/, '')
   .replace('<script src="gd-saves.js"></script>', '<script src="gd-saves.js"></script>\n    <script src="gd-online.js"></script>');
 if (!html.includes('src="gd-online.js"') || html.includes('buildCandidateUrls')) throw new Error('Geometry Dash network bootstrap changed');
 await fs.writeFile(path, html);
}

export async function prepareGeometryDashSaves(root) {
 const original = await fs.readFile(root+'/index.html','utf8');
 if (!original.includes('src="gd-saves.js"')) {
   const html = original
     .replace('<body>', '<body>\n    <script src="gd-saves.js"></script>')
     .replace('await restoreSaves();', 'await window.zaplyGeometryDashSaves.restore(Module.FS);')
     .replace(/          if \(!window\.zaplyPortSaves\) \{\s*setInterval[^\r\n]+\s*\}|          setInterval\(requestSave, 10000\);/, '          if (!window.zaplyPortSaves) setInterval(() => window.zaplyGeometryDashSaves.flush().catch(console.warn), 10000);')
     .replace(/    \/\/ The request posts work[\s\S]*?(?=    function requestSave\()/, '')
     .replace(/    window\.zaplyPortSaves\?\.register\(window\.zaplySaveGeometryDash\);\r?\n/, '')
     .replace(/    function savePath\(rawPath\)[\s\S]*?(?=    function startupError\()/, '');
   if (!html.includes('src="gd-saves.js"') || !html.includes('zaplyGeometryDashSaves.restore') || html.includes('function restoreSaves()')) throw new Error('Geometry Dash save bootstrap changed');
   await fs.writeFile(root+'/index.html',html);
 }
 let glue=brotliDecompressSync(await fs.readFile(root+'/gd_web.js.br')).toString();
 if(!glue.includes('window.zaplyGeometryDashSaves.write')){
 const start=glue.indexOf('function gd_js_persist_save('),end=glue.indexOf('gd_js_persist_save.sig=',start);if(start<0||end<0)throw Error('Save hook changed');
 glue=glue.slice(0,start)+'function gd_js_persist_save(name,data,len){window.zaplyGeometryDashSaves.write(UTF8ToString(name),HEAPU8.slice(data,data+len))}'+glue.slice(end);
 await fs.writeFile(root+'/gd_web.js.br',brotliCompressSync(Buffer.from(glue)));
 }
}
