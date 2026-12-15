import http from 'node:http';import https from 'node:https';import {randomBytes} from 'node:crypto';
export function probe(address){return new Promise((resolve,reject)=>{
 const url=new URL(address.replace(/^ws/,'http'));const transport=url.protocol==='https:'?https:http;
 const req=transport.request(url,{headers:{Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':randomBytes(16).toString('base64'),Origin:'https://script.google.com'}});
 const timer=setTimeout(()=>{req.destroy();reject(Error('MOTD timeout'));},15000);
 req.on('response',response=>{clearTimeout(timer);response.resume();reject(Error('HTTP '+response.statusCode));});req.on('error',error=>{clearTimeout(timer);reject(error);});
 req.on('upgrade',(response,socket,head)=>{
  const body=Buffer.from('Accept: MOTD');const mask=randomBytes(4);const frame=Buffer.alloc(6+body.length);frame[0]=0x81;frame[1]=0x80|body.length;mask.copy(frame,2);for(let i=0;i<body.length;i++)frame[i+6]=body[i]^mask[i%4];socket.write(frame);
  let pending=head;
  const parse=()=>{if(pending.length<2)return;let size=pending[1]&127,offset=2;if(size===126){if(pending.length<4)return;size=pending.readUInt16BE(2);offset=4;}if(size===127)return;if(pending.length<offset+size)return;
   const opcode=pending[0]&15;const data=pending.subarray(offset,offset+size);pending=pending.subarray(offset+size);
   if(opcode===1){clearTimeout(timer);socket.destroy();try{resolve(JSON.parse(data.toString()));}catch{reject(Error('Invalid MOTD'));}}else if(opcode===8){clearTimeout(timer);socket.destroy();reject(Error('Server closed connection'));}else parse();};socket.on('data',chunk=>{pending=Buffer.concat([pending,chunk]);parse();});socket.on('error',error=>{clearTimeout(timer);reject(error);});parse();
 });req.end();
});}
if(process.argv[2]){console.log(JSON.stringify(await probe(process.argv[2]),null,2));}
