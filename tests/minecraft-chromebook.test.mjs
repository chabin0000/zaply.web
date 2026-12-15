import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {patchMinecraftRuntime} from '../scripts/lib/minecraft-chromebook.mjs';
import {createMinecraftDocument} from '../src/games/minecraft-document.js';
import {installMinecraftControls} from '../src/games/minecraft-controls.js';

const source=await readFile('public/games/minecraft/classes-u3.js','utf8');
const patched=patchMinecraftRuntime(source);
function fn(name){const start=patched.indexOf('function '+name+'(');assert.ok(start>=0);return patched.slice(start,patched.indexOf('\n    }',start+20)+6);}
test('engine caps the actual framebuffer on both high-DPI and rotated Chromebook screens',()=>{
  const ratio=vm.runInNewContext('('+fn('nlei_PlatformInput_getDevicePixelRatio$js_body$_29')+')');
  for(const [w,h,dpr] of [[1280,720,2],[2560,1600,1],[1600,2560,2],[640,480,1]]){
    const r=ratio({innerWidth:w,innerHeight:h,devicePixelRatio:dpr});
    assert.ok(w*r<=1152.001);assert.ok(h*r<=720.001);assert.ok(r<=1);
  }
  assert.equal(ratio({innerWidth:1280,innerHeight:720,devicePixelRatio:2}),.9);
});
test('performance settings apply after saved options, before renderer initialization without editing world storage',()=>{
  const ctor=fn('nmcs_GameSettings__init_');
  assert.ok(ctor.lastIndexOf('$this.$renderDistanceChunks = 2')>ctor.indexOf('nmcs_GameSettings_loadOptions($this)'));
  assert.ok(ctor.lastIndexOf('$this.$renderDistanceChunks = 2')<ctor.indexOf('no_Config_initGameSettings($this)'));
  for(const setting of ['$limitFramerate = 30','$enableVsync = 1','$particleSetting = 2','$sodiumBiomeBlendRadius = 0','$entityShadows = 0'])assert.ok(ctor.includes(setting));
  assert.throws(()=>patchMinecraftRuntime(patched),/patch anchor changed/);
  assert.doesNotMatch(patched.slice(patched.indexOf('ZAPLY_MINECRAFT_ENGINE'),patched.indexOf('function nlei_PlatformInput_update0')),/indexedDB\.deleteDatabase|localStorage\.clear/);
});
test('GAS virtual camera capture accepts mouse presses while respecting menu/paused state',()=>{
  const context={nlei_PlatformInput_pointerLockSupported:1,nlei_PlatformInput_canvas:{},nlei_PlatformInput_win:{document:{pointerLockElement:null}},$rt_globals:{ZAPLY_MINECRAFT_ENGINE:{virtualGrab:true,playing:true}}};
  const locked=vm.runInNewContext('('+fn('nlei_PlatformInput_isPointerLockedImpl')+')',context);
  assert.equal(locked(),1);
  context.$rt_globals.ZAPLY_MINECRAFT_ENGINE.playing=false;
  assert.equal(locked(),0);
  context.nlei_PlatformInput_win.document.pointerLockElement=context.nlei_PlatformInput_canvas;
  assert.equal(locked(),1);
  // The browser's real capture state remains untouched.
  assert.equal(context.nlei_PlatformInput_win.document.pointerLockElement,context.nlei_PlatformInput_canvas);
});
test('engine frame pacing limits a 60Hz display to 30 render callbacks without disabling vsync',()=>{
  const pending=[],delivered=[];
  const context={$rt_globals:{requestAnimationFrame:callback=>pending.push(callback)}};
  const start=patched.indexOf('$rt_globals.ZAPLY_MINECRAFT_ENGINE = {');
  const end=patched.indexOf('function nlei_PlatformInput_update0',start);
  vm.runInNewContext(patched.slice(start,end),context);
  const api=context.$rt_globals.ZAPLY_MINECRAFT_ENGINE;
  function again(time){delivered.push(time);api.scheduleFrame(again);}
  api.scheduleFrame(again);
  for(let frame=1;frame<=60;frame++){const callbacks=pending.splice(0);for(const cb of callbacks)cb(frame*1000/60);}
  assert.equal(delivered.length,30);
  assert.ok(delivered.every((time,i)=>i===0||time-delivered[i-1]>=32));
});
test('generated srcdoc has parseable controls, retains world key and loads the optimized engine',()=>{
  const html=createMinecraftDocument('https://assets.test');
  for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
  assert.match(html,/classes-chromebook-v2\.js/);assert.match(html,/worldsDB:"zaply-minecraft-1-12"/);
  assert.match(html,/data-mouse="0"/);assert.match(html,/data-mouse="2"/);
  assert.match(html,/pointercancel/);assert.match(html,/visibilitychange/);assert.match(html,/\(pointer: coarse\)/);
});

function controlHarness({delayedCanvas=false}={}) {
  class Element {
    constructor(dataset={}){this.dataset=dataset;this.handlers={};this.hidden=false;this.style={};this.classList={add(){},remove(){}};}
    addEventListener(type,cb){(this.handlers[type]??=[]).push(cb);}
    fire(type,extra={}){const event={type,target:this,pointerType:'touch',pointerId:1,button:0,clientX:50,clientY:50,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){},...extra};for(const cb of this.handlers[type]||[])cb(event);}
    setPointerCapture(){} hasAttribute(name){return name==='data-key'?!!this.dataset.key:!!this.dataset.mouse;}
    getBoundingClientRect(){return {left:0,top:0,width:1280,height:720};}
    dispatchEvent(event){events.push(event);return true;}
  }
  const events=[],looks=[],frames=[],media=[];
  const dpad=new Element({key:'KeyW'}),jump=new Element({key:'Space'}),attack=new Element({mouse:'0'}),use=new Element({mouse:'2'});
  const buttons=[dpad,jump,attack,use];
  const ui=new Element(),mode=new Element(),canvas=new Element(),doc=new Element(),win=new Element();
  win.ZAPLY_MINECRAFT_ENGINE={canvas:delayedCanvas?null:canvas,playing:true,look:(x,y)=>looks.push([x,y]),release(){}};
  const host=new Element();
  const selectors={'.zp-mc-touch':ui,'[data-mc-stats]':new Element(),'[data-mc-hint]':new Element(),'[data-mc-mode]':mode,'[data-mc-lock]':new Element()};
  host.querySelector=s=>selectors[s];host.querySelectorAll=s=>s==='[data-key],[data-mouse]'?buttons:[];
  doc.body={append(){}};doc.createElement=()=>host;doc.getElementById=()=>new Element();doc.hasFocus=()=>true;
  class InputEvent{constructor(type,options){this.type=type;Object.assign(this,options);}}
  const context={document:doc,window:win,MouseEvent:InputEvent,KeyboardEvent:InputEvent,WheelEvent:InputEvent,
    localStorage:{getItem(){return null;},setItem(){}},matchMedia:()=>{const m=new Element();m.matches=false;media.push(m);return m;},
    performance:{now:()=>10000},requestAnimationFrame:cb=>frames.push(cb),setInterval(){},clearInterval(){},setTimeout:cb=>cb(),MutationObserver:class{observe(){}disconnect(){}}};
  vm.runInNewContext('('+installMinecraftControls.toString()+')()',context);
  return {doc,win,canvas,dpad,jump,attack,use,ui,mode,events,looks,frames,media};
}
test('touch input supports movement plus jumping and releases all held actions on cancellation/blur',()=>{
  const h=controlHarness();assert.equal(h.ui.hidden,true);
  h.doc.fire('pointerdown',{target:h.canvas,clientX:40,clientY:50,pointerId:5});assert.equal(h.ui.hidden,false);
  h.dpad.fire('pointerdown',{pointerId:1});h.jump.fire('pointerdown',{pointerId:2});
  assert.deepEqual(h.events.filter(e=>e.type==='keydown').map(e=>e.code),['KeyW','Space']);
  h.dpad.fire('pointercancel',{pointerId:1});
  assert.deepEqual(h.events.filter(e=>e.type==='keyup').map(e=>e.code),['KeyW']);
  h.win.fire('blur');assert.deepEqual(h.events.filter(e=>e.type==='keyup').map(e=>e.code),['KeyW','Space']);
});
test('two-finger touch look feeds engine-relative deltas independently of attack/use buttons',()=>{
  const h=controlHarness();
  h.doc.fire('pointerdown',{target:h.canvas,pointerId:3,clientX:100,clientY:100});
  h.doc.fire('pointermove',{target:h.canvas,pointerId:3,clientX:120,clientY:110});
  assert.deepEqual(h.looks,[[36,18]]);
  h.attack.fire('pointerdown',{pointerId:1});h.use.fire('pointerdown',{pointerId:2});
  assert.deepEqual(h.events.filter(e=>e.type==='mousedown').map(e=>e.button),[0,2]);
  h.win.fire('blur');assert.deepEqual(h.events.filter(e=>e.type==='mouseup').map(e=>e.button),[0,2]);
});
test('ChromeOS context-menu-only right taps are translated and edge panning stops in menus',()=>{
  const h=controlHarness();h.canvas.fire('contextmenu',{clientX:1278,clientY:350});
  assert.deepEqual(h.events.map(e=>[e.type,e.button]),[['mousedown',2],['mouseup',2]]);
  h.doc.fire('pointermove',{target:h.canvas,pointerType:'mouse',clientX:1278,clientY:350,movementX:1});
  h.frames.shift()(10016);assert.ok(h.looks[0][0]>0);
  h.win.ZAPLY_MINECRAFT_ENGINE.playing=false;h.frames.shift()(10032);assert.equal(h.looks.length,1);
});

test('engine readiness after the DOM observer ran still connects touch and edge camera input',()=>{
  const h=controlHarness({delayedCanvas:true});
  assert.equal(h.canvas.dataset.zaplyInputReady,undefined);
  h.win.ZAPLY_MINECRAFT_ENGINE.canvas=h.canvas;
  h.win.fire('zaply-minecraft-input-ready');
  assert.equal(h.canvas.dataset.zaplyInputReady,'v2');assert.equal(h.canvas.style.touchAction,'none');
  h.doc.fire('pointerdown',{target:h.canvas,pointerId:4,clientX:100,clientY:100});
  h.doc.fire('pointermove',{target:h.canvas,pointerId:4,clientX:150,clientY:110});
  assert.deepEqual(h.looks,[[90,18]]);
  h.doc.fire('pointerup',{pointerId:4});
  // Manual touch UI must not disable mouse edge rotation; focus can belong to an ancestor iframe.
  h.mode.fire('click');h.doc.hasFocus=()=>false;
  h.doc.fire('pointermove',{target:h.canvas,pointerType:'mouse',clientX:1279,clientY:350,movementX:1});
  h.canvas.fire('mouseleave',{clientX:1280,clientY:350});
  h.frames.shift()(10016);h.frames.shift()(10032);
  assert.ok(h.looks[1][0]>0);assert.ok(h.looks[2][0]>0);
});
test('first interaction repairs missed readiness, and TouchEvent-only drag still reaches the engine',()=>{
  const h=controlHarness({delayedCanvas:true});h.win.ZAPLY_MINECRAFT_ENGINE.canvas=h.canvas;
  h.doc.fire('touchstart',{target:h.canvas,changedTouches:[{identifier:8,clientX:200,clientY:100}]});
  h.doc.fire('touchmove',{target:h.canvas,changedTouches:[{identifier:8,clientX:240,clientY:120}]});
  assert.equal(h.canvas.dataset.zaplyInputReady,'v2');assert.deepEqual(h.looks,[[72,36]]);
  h.doc.fire('touchcancel',{changedTouches:[{identifier:8}]});
  h.doc.fire('touchmove',{target:h.canvas,changedTouches:[{identifier:8,clientX:290,clientY:130}]});
  assert.equal(h.looks.length,1);
});

function moveContext(playing) {
  const queue=[];let allocations=0;
  const context={$rt_resuming:()=>false,$rt_suspending:()=>false,$rt_globals:{ZAPLY_MINECRAFT_ENGINE:{playing}},
    nlei_PlatformInput_mouseX:0,nlei_PlatformInput_mouseY:0,nlei_PlatformInput_mouseDX:0,nlei_PlatformInput_mouseDY:0,
    nlei_PlatformInput_windowDPI:1,nlei_PlatformInput_windowHeight:720,nlei_PlatformInput_pointerLockFlag:1,
    nlei_PlatformInput_touchOffsetXTeaVM:0,nlei_PlatformInput_touchOffsetYTeaVM:0,nlei_PlatformInput_hasShownPressAnyKey:1,
    nlei_PlatformInput_mouseEvents:queue,nlei_PlatformInput_getOffsetX$js_body$_14:event=>event.offsetX,nlei_PlatformInput_getOffsetY$js_body$_15:event=>event.offsetY,
    jl_Object_monitorEnter(){},jl_Object_monitorExit(){},nlei_PlatformInput$VMouseEvent__init_:(...args)=>{allocations++;return args;},
    ju_AbstractList_add:(q,e)=>q.push(e),ju_LinkedList_size:q=>q.length,ju_AbstractSequentialList_remove:q=>q.shift(),
    nle_Mouse_$callClinit(){},nmum_MathHelper_clamp:(v,min,max)=>Math.max(min,Math.min(max,v))};
  return {context,queue,get allocations(){return allocations;}};
}
test('real engine mouse handler preserves camera deltas while skipping in-world GUI queue allocations',()=>{
  const h=moveContext(true);const move=vm.runInNewContext('('+fn('nlei_PlatformInput$4_handleEvent$exported$0')+')',h.context);
  const event={preventDefault(){},stopPropagation(){},offsetX:500,offsetY:200,movementX:3,movementY:-2};
  for(let i=0;i<2000;i++)move(null,event);
  assert.equal(h.context.nlei_PlatformInput_mouseDX,6000);assert.equal(h.context.nlei_PlatformInput_mouseDY,4000);
  assert.equal(h.allocations,0);assert.equal(h.queue.length,0);
  h.context.$rt_globals.ZAPLY_MINECRAFT_ENGINE.playing=false;move(null,event);
  assert.equal(h.allocations,1);assert.equal(h.queue.length,1);
});
test('look bridge is consumed by the actual MouseHelper and changes actual Entity yaw and pitch',()=>{
  const h=moveContext(true);h.context.nmc_Minecraft_theMinecraft={$world:{},$inGameHasFocus:1,$currentScreen:null};
  const start=patched.indexOf('$rt_globals.ZAPLY_MINECRAFT_ENGINE = {'),end=patched.indexOf('function nlei_PlatformInput_update0',start);
  vm.runInNewContext(patched.slice(start,end),h.context);
  const api=h.context.$rt_globals.ZAPLY_MINECRAFT_ENGINE;
  const consume=vm.runInNewContext('('+fn('nmu_MouseHelper_mouseXYChange')+')',h.context);
  const angles=vm.runInNewContext('('+fn('nme_Entity_setAngles')+')',h.context);
  const mouse={},player={$rotationYaw:0,$rotationPitch:0,$prevRotationYaw:0,$prevRotationPitch:0,$ridingEntity:null};
  api.look(96,24);consume(mouse);angles(player,mouse.$deltaX,mouse.$deltaY);
  assert.equal(player.$rotationYaw,14.399999999999999);assert.equal(player.$rotationPitch,3.5999999999999996);
  api.look(10,0);consume(mouse);angles(player,mouse.$deltaX,mouse.$deltaY);
  assert.ok(player.$rotationYaw>15);assert.equal(h.context.nlei_PlatformInput_mouseDX,0);
});
