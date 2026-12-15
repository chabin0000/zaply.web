import fs from 'node:fs/promises';
import {prepareGeometryDash} from './prepare-geometry-dash.mjs';
const root='public/games/ports/geometry-dash';await fs.mkdir(root+'/ref',{recursive:true});
const headers={'User-Agent':'Zaply-installer'};
const meta=await (await fetch('https://api.github.com/repos/Ale7208/geometry-dash-main/commits/main',{headers})).json();
const commit=meta.sha;if(!commit)throw Error('Missing commit');
const files=['gd_web.wasm.br','gd_web.js.br',...Array.from({length:13},(_,i)=>'gd_web.data.br.part'+(i+1)),'ref/favicon.ico','ref/fondo_gd.jpg','ref/load.png','ref/logo.png'];
let next=0;const records=[];
await Promise.all(Array.from({length:4},async()=>{while(next<files.length){const file=files[next++];const source=`https://raw.githubusercontent.com/Ale7208/geometry-dash-main/${commit}/${file}`;const res=await fetch(source);if(!res.ok)throw Error(file+' '+res.status);const bytes=Buffer.from(await res.arrayBuffer());await fs.writeFile(root+'/'+file,bytes);records.push({file,source});console.log(file+' '+bytes.length);}}));
let html=await fs.readFile('output/geometry-dash/upstream.html','utf8');
html=html.replace(/<base\b[^>]*>/i,'').replaceAll('https://cdn.jsdelivr.net/gh/Ale7208/geometry-dash-main@main/','');

html=html.replace('window.location.reload();','startupError(new Error("게임 파일을 읽지 못했습니다. 홈으로 돌아간 뒤 다시 실행해 주세요."));');

await fs.writeFile(root+'/index.html',html);
await fs.writeFile(root+'/SOURCE.json',JSON.stringify({project:'https://github.com/Ale7208/Geometry-Dash-webport',version:'2.2081',assetCommit:commit,notes:'Unofficial webport. Original credits preserved. Locally installed engine, packaged levels, audio and artwork. Online level search and downloads use the Zaply relay.',files:[{file:'index.html',source:'https://raw.githubusercontent.com/Ale7208/Geometry-Dash-webport/main/index.html'},...records]},null,2));

await prepareGeometryDash(root);
