import {spawn} from 'node:child_process';import {createServer} from 'node:http';import {createConnection} from 'node:net';
import {readFile,writeFile,readdir,appendFile,stat,unlink} from 'node:fs/promises';import {openSync,closeSync} from 'node:fs';import {fileURLToPath} from 'node:url';import path from 'node:path';import {uptime} from 'node:os';
const root=fileURLToPath(new URL('../../.local/minecraft-server/',import.meta.url));
const secret=(await readFile(path.join(root,'host-key.txt'),'utf8')).trim();
const endpoint='https://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/host';
let javaChild,tunnelChild,stopping=false,busy=false,lastRegistered=0,lastUpstream='',javaStarted=0,paused=false;
const log=message=>appendFile(path.join(root,'autostart.log'),new Date().toISOString()+' '+message+'\n').catch(()=>{});
const alive=pid=>{try{process.kill(Number(pid),0);return Number(pid)>0;}catch{return false;}};
const pid=async name=>{try{const file=path.join(root,name+'.pid');if((await stat(file)).mtimeMs<Date.now()-uptime()*1000-5000)return 0;return Number((await readFile(file,'utf8')).trim());}catch{return 0;}};
const portOpen=()=>new Promise(resolve=>{const socket=createConnection({host:'127.0.0.1',port:25565});socket.setTimeout(1000);socket.on('connect',()=>{socket.destroy();resolve(true);});socket.on('error',()=>resolve(false));socket.on('timeout',()=>{socket.destroy();resolve(false);});});
function launch(exe,args,name){const out=openSync(path.join(root,name+'-stdout.log'),'a'),err=openSync(path.join(root,name+'-stderr.log'),'a');const child=spawn(exe,args,{cwd:root,windowsHide:true,stdio:['pipe',out,err]});closeSync(out);closeSync(err);child.on('error',e=>log(name+' launch failed: '+e.message));child.on('exit',code=>log(name+' exited: '+code));if(child.pid)writeFile(path.join(root,name+'.pid'),String(child.pid));return child;}
async function tick(){if(stopping||paused||busy)return;busy=true;try{
 const javaPid=javaChild?.pid||await pid('server');
 if(!alive(javaPid)&&!await portOpen()){
  if(!/^eula=true$/m.test(await readFile(path.join(root,'eula.txt'),'utf8')))throw Error('Minecraft EULA is not accepted');
  const folder=(await readdir(path.join(root,'java'))).find(name=>name.includes('jdk'));
  javaChild=launch(path.join(root,'java',folder,'bin','java.exe'),['-Xms512M','-Xmx2G','-XX:ActiveProcessorCount=2','-jar','paper.jar','--nogui'],'server');javaStarted=Date.now();await log('Minecraft server started');
 }
 if(!alive(tunnelChild?.pid||await pid('tunnel'))){
  await writeFile(path.join(root,'tunnel-stderr.log'),'');await writeFile(path.join(root,'tunnel-stdout.log'),'');
  tunnelChild=launch('C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',['tunnel','--url','http://127.0.0.1:25565','--no-autoupdate'],'tunnel');await log('Minecraft tunnel started');lastRegistered=0;
 }
 const text=await readFile(path.join(root,'tunnel-stderr.log'),'utf8').catch(()=>'');const match=text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);const upstream=match?.[0]+'/';
 if(match&&(upstream!==lastUpstream||Date.now()-lastRegistered>300000)){
  const response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({upstream}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Address registration HTTP '+response.status);lastRegistered=Date.now();lastUpstream=upstream;await log('Public Minecraft address refreshed');
 }
 await writeFile(path.join(root,'autostart-status.json'),JSON.stringify({updatedAt:new Date().toISOString(),supervisorPid:process.pid,serverPid:javaChild?.pid||await pid('server'),tunnelPid:tunnelChild?.pid||await pid('tunnel'),registeredAt:lastRegistered,address:'wss://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/multiplayer',javaStarted},null,2));
 }catch(error){await log(error.message);}finally{busy=false;}}
async function status(){
 const serverPid=javaChild?.pid||await pid('server'),tunnelPid=tunnelChild?.pid||await pid('tunnel');
 return {updatedAt:new Date().toISOString(),supervisorPid:process.pid,serverPid,tunnelPid,running:alive(serverPid)&&await portOpen(),paused,stopping,busy,registeredAt:lastRegistered,address:'wss://zaply-access.suhang-moa-2026.workers.dev/v1/minecraft/multiplayer'};
}
async function stopServer(){
 paused=true;await writeFile(path.join(root,'manual-stop.flag'),'User stopped server');
 while(busy)await new Promise(resolve=>setTimeout(resolve,100));
 const serverPid=javaChild?.pid||await pid('server');
 if(alive(serverPid)){
  if(!javaChild?.stdin?.writable)throw Error('Server belongs to an earlier supervisor. Restart management safely before stopping.');
  await log('Saving world and stopping Minecraft');javaChild.stdin.write('stop\n');
  for(let attempt=0;attempt<180&&alive(serverPid);attempt++)await new Promise(resolve=>setTimeout(resolve,500));
  if(alive(serverPid))throw Error('World save is still running; server was not force terminated.');
 }
 const tunnelPid=tunnelChild?.pid||await pid('tunnel');if(alive(tunnelPid))process.kill(tunnelPid);
 await log('Minecraft stopped safely');
}
const lock=createServer(async(req,res)=>{
 try{
  if(req.url==='/status'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(await status()));return;}
  if(req.method!=='POST'||!['/start','/stop'].includes(req.url)){res.writeHead(404);res.end();return;}
  if(req.headers.authorization!=='Bearer '+secret){res.writeHead(401);res.end('Unauthorized');return;}
  if(req.url==='/stop')await stopServer();
  else {paused=false;await unlink(path.join(root,'manual-stop.flag')).catch(()=>{});await tick();}
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(await status()));
 }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:error.message}));}
});
lock.on('error',error=>{if(error.code==='EADDRINUSE')process.exit(0);else{log(error.message);process.exit(1);}});
lock.listen(25676,'127.0.0.1',async()=>{paused=await stat(path.join(root,'manual-stop.flag')).then(()=>true,()=>false);await writeFile(path.join(root,'supervisor.pid'),String(process.pid));await log('Automatic Minecraft supervision active');await tick();setInterval(tick,10000);});
process.on('SIGINT',()=>{stopping=true;javaChild?.stdin.write('stop\n');tunnelChild?.kill();setTimeout(()=>process.exit(0),15000).unref();});
