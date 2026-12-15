// This function is serialized into the owned Minecraft srcdoc. Keep it self-contained.
export function installMinecraftControls() {
  const host = document.createElement('div');
  host.id = 'zp-mc-controls';
  host.innerHTML = `<div class="zp-mc-tools"><span data-mc-stats>크롬북 성능 모드</span><button data-mc-lock>마우스 잠금</button><button data-mc-mode>터치: 자동</button></div>
    <p class="zp-mc-hint" data-mc-hint>게임 화면을 누르면 조작할 수 있어요 · Esc 메뉴</p>
    <div class="zp-mc-touch" hidden>
      <div class="zp-mc-dpad" aria-label="이동"><button data-key="KeyW" aria-label="앞으로">▲</button><button data-key="KeyA" aria-label="왼쪽으로">◀</button><button data-key="KeyS" aria-label="뒤로">▼</button><button data-key="KeyD" aria-label="오른쪽으로">▶</button></div>
      <div class="zp-mc-actions"><button data-mouse="0">공격 / 파괴</button><button data-mouse="2">사용 / 설치</button><button data-key="Space">점프</button><button data-key="ShiftLeft">웅크리기</button></div>
      <div class="zp-mc-menu"><button data-key="KeyE">가방</button><button data-key="Escape">메뉴</button><button data-wheel="-1" aria-label="이전 슬롯">슬롯 ◀</button><button data-wheel="1" aria-label="다음 슬롯">슬롯 ▶</button></div>
    </div>`;
  document.body.append(host);
  const ui = host.querySelector('.zp-mc-touch');
  const stats = host.querySelector('[data-mc-stats]');
  const hint = host.querySelector('[data-mc-hint]');
  const modeButton = host.querySelector('[data-mc-mode]');
  const coarse = matchMedia('(pointer: coarse)');
  const noHover = matchMedia('(hover: none)');
  let mode = 'auto';
  try { mode = localStorage.getItem('zaply.minecraft.touch-mode') || 'auto'; } catch {}
  if (!['auto','on','off'].includes(mode)) mode = 'auto';
  let touchInput = coarse.matches || noHover.matches;
  let canvas, lastRight = -1000, lastLeft = -1000, lastLock = -10000;
  let point = null, inputKind = 'mouse', wasPlaying = false, lastTime = performance.now(), cancelled = false;
  const holds = new Map(), lookTouches = new Map(), legacyTouches = new Map(), mouseHeld = new Set();
  const engine = () => window.ZAPLY_MINECRAFT_ENGINE;
  // DOM insertion precedes engine initHooks; a MutationObserver alone can miss readiness.
  function ensureCanvas() {
    const target=engine()?.canvas;
    if(target && target!==canvas)connectCanvas(target);
    return canvas;
  }
  function surface(target) {
    const frame=document.getElementById('game_frame');
    return target===canvas || target===frame || !!frame?.contains?.(target);
  }
  const touchOn = () => mode === 'on' || (mode === 'auto' && touchInput);
  const codes = {KeyW:87,KeyA:65,KeyS:83,KeyD:68,Space:32,ShiftLeft:16,KeyE:69,Escape:27};
  function key(code, down) {
    const value = codes[code];
    const event = new KeyboardEvent(down?'keydown':'keyup',{key:code==='Space'?' ':code==='Escape'?'Escape':code==='ShiftLeft'?'Shift':code.slice(3).toLowerCase(),code,bubbles:true,cancelable:true,keyCode:value,which:value});
    // Legacy TeaVM key translation reads which/keyCode on ChromeOS.
    Object.defineProperty(event,'keyCode',{value}); Object.defineProperty(event,'which',{value});
    window.dispatchEvent(event);
  }
  function mouse(button, down, x, y) {
    const target = engine()?.canvas;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    target.dispatchEvent(new MouseEvent(down?'mousedown':'mouseup',{button,buttons:down?(button===2?2:1):0,
      clientX:x??rect.left+rect.width/2,clientY:y??rect.top+rect.height/2,bubbles:true,cancelable:true,view:window}));
    down ? mouseHeld.add(button) : mouseHeld.delete(button);
  }
  function releasePointer(id) {
    const held = holds.get(id);
    if (!held) return;
    holds.delete(id); held.element.classList.remove('is-held');
    // Two fingers may hold the same action: release only when the last one lifts.
    if (![...holds.values()].some(value=>value.kind===held.kind && value.value===held.value)) {
      held.kind==='key' ? key(held.value,false) : mouse(Number(held.value),false);
    }
  }
  function releaseAll() {
    for (const id of [...holds.keys()]) releasePointer(id);
    for (const button of [...mouseHeld]) mouse(button,false);
    lookTouches.clear(); legacyTouches.clear();point=null;
  }
  function setMode() {
    modeButton.textContent = '터치: '+({auto:'자동',on:'켜짐',off:'꺼짐'}[mode]);
    ui.hidden = !touchOn();
    host.dataset.touch = String(touchOn());
  }
  modeButton.addEventListener('click',()=>{
    releaseAll(); mode = ({auto:'on',on:'off',off:'auto'})[mode];
    try { localStorage.setItem('zaply.minecraft.touch-mode',mode); } catch {}
    setMode();
  });
  const mediaChange = () => { releaseAll(); touchInput = coarse.matches || noHover.matches; setMode(); };
  coarse.addEventListener('change',mediaChange); noHover.addEventListener('change',mediaChange);
  function requestLock() {
    const target = engine()?.canvas;
    if (!target || touchOn() || document.pointerLockElement || performance.now()-lastLock<1500) return;
    lastLock=performance.now();
    try { const pending=target.requestPointerLock?.(); pending?.catch?.(()=>{}); } catch {}
  }
  host.querySelector('[data-mc-lock]').addEventListener('click',requestLock);
  host.querySelectorAll('[data-key],[data-mouse]').forEach(button=>{
    button.addEventListener('pointerdown',event=>{
      if (event.pointerType==='mouse' && event.button!==0) return;
      event.preventDefault(); event.stopPropagation();
      if (!engine()?.playing && button.dataset.key!=='Escape') return;
      const kind=button.hasAttribute('data-key')?'key':'mouse',value=button.dataset[kind];
      if (holds.has(event.pointerId)) releasePointer(event.pointerId);
      const already=[...holds.values()].some(held=>held.kind===kind && held.value===value);
      holds.set(event.pointerId,{kind,value,element:button});
      button.classList.add('is-held'); button.setPointerCapture(event.pointerId);
      if (!already) kind==='key'?key(value,true):mouse(Number(value),true);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,event=>releasePointer(event.pointerId));
  });
  host.querySelectorAll('[data-wheel]').forEach(button=>button.addEventListener('pointerdown',event=>{
    event.preventDefault(); const target=engine()?.canvas;
    target?.dispatchEvent(new WheelEvent('wheel',{deltaY:Number(button.dataset.wheel)*100,bubbles:true,cancelable:true}));
  }));
  document.addEventListener('pointerdown',event=>{
    ensureCanvas();
    if (event.pointerType==='mouse')inputKind='mouse';
    if (event.pointerType==='touch') {
      inputKind='touch'; point=null;
      touchInput=true; setMode();
      if (surface(event.target) && engine()?.playing) {
        event.preventDefault(); event.stopPropagation();
        lookTouches.set(event.pointerId,{x:event.clientX,y:event.clientY});
        try{canvas.setPointerCapture(event.pointerId);}catch{}
        canvas.focus?.({preventScroll:true});
      }
    }
  },{capture:true,passive:false});
  document.addEventListener('pointermove',event=>{
    ensureCanvas();
    const previous=lookTouches.get(event.pointerId);
    if (previous) {
      event.preventDefault(); event.stopPropagation();
      engine()?.look((event.clientX-previous.x)*1.8,(event.clientY-previous.y)*1.8);
      previous.x=event.clientX; previous.y=event.clientY;
    } else if (event.pointerType==='mouse' && (surface(event.target) || point)) {
      inputKind='mouse';
      point={x:event.clientX,y:event.clientY};
      if (event.movementX || event.movementY) { touchInput=false; setMode(); }
    }
  },{capture:true,passive:false});
  // Some embedded ChromeOS input paths deliver MouseEvent/TouchEvent without PointerEvent.
  document.addEventListener('mousemove',event=>{
    ensureCanvas();
    if(event.sourceCapabilities?.firesTouchEvents || lookTouches.size || legacyTouches.size)return;
    if(surface(event.target) || point){inputKind='mouse';point={x:event.clientX,y:event.clientY};}
  },true);
  document.addEventListener('touchstart',event=>{
    ensureCanvas();
    if(lookTouches.size || !surface(event.target) || !engine()?.playing)return;
    inputKind='touch';touchInput=true;point=null;setMode();
    for(const touch of event.changedTouches)legacyTouches.set(touch.identifier,{x:touch.clientX,y:touch.clientY});
    event.preventDefault();canvas.focus?.({preventScroll:true});
  },{capture:true,passive:false});
  document.addEventListener('touchmove',event=>{
    let handled=false;
    for(const touch of event.changedTouches){const previous=legacyTouches.get(touch.identifier);if(!previous)continue;
      engine()?.look((touch.clientX-previous.x)*1.8,(touch.clientY-previous.y)*1.8);
      previous.x=touch.clientX;previous.y=touch.clientY;handled=true;}
    if(handled){event.preventDefault();event.stopPropagation();}
  },{capture:true,passive:false});
  for(const name of ['touchend','touchcancel'])document.addEventListener(name,event=>{
    for(const touch of event.changedTouches)legacyTouches.delete(touch.identifier);
  },true);
  for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,event=>{
    lookTouches.delete(event.pointerId); releasePointer(event.pointerId);
  },true);
  window.addEventListener('keydown',event=>{
    if (event.isTrusted) { touchInput=false; setMode(); }
  },true);
  function connectCanvas(target) {
    canvas=target; canvas.style.touchAction='none';canvas.tabIndex=0;
    canvas.dataset.zaplyInputReady='v2';
    canvas.addEventListener('mousedown',event=>{
      if (event.button===2) lastRight=performance.now(); else if(event.button===0)lastLeft=performance.now();
      if (event.isTrusted && event.altKey && event.button===0) {
        event.preventDefault(); event.stopImmediatePropagation(); mouse(2,true,event.clientX,event.clientY); return;
      }
      if(event.isTrusted && engine()?.playing) requestLock();
    },true);
    canvas.addEventListener('mouseup',event=>{
      // Long presses followed by click/contextmenu must not become a second action.
      if(event.button===2)lastRight=performance.now();else if(event.button===0)lastLeft=performance.now();
    },true);
    canvas.addEventListener('contextmenu',event=>{
      event.preventDefault();
      // A ChromeOS two-finger tap may provide contextmenu without a right mousedown.
      if (performance.now()-lastRight>250) {
        mouse(2,true,event.clientX,event.clientY); setTimeout(()=>mouse(2,false,event.clientX,event.clientY),70);
      }
    },true);
    canvas.addEventListener('click',event=>{
      if(event.isTrusted && performance.now()-lastLeft>250 && event.button===0) {
        mouse(0,true,event.clientX,event.clientY); setTimeout(()=>mouse(0,false,event.clientX,event.clientY),70);
      }
    },true);
    // Keep the last edge position when the OS cursor cannot move farther.
    // Blur, visibility, explicit UI use and menus still stop rotation.
    canvas.addEventListener('mouseleave',event=>{
      if(!point)return;
      const rect=canvas.getBoundingClientRect();
      const x=Number.isFinite(event.clientX)?event.clientX:point.x;
      const y=Number.isFinite(event.clientY)?event.clientY:point.y;
      point={x:Math.max(rect.left,Math.min(rect.right??rect.left+rect.width,x)),y:Math.max(rect.top,Math.min(rect.bottom??rect.top+rect.height,y))};
    });
    for (const name of ['touchstart','touchmove','touchend','touchcancel']) canvas.addEventListener(name,event=>{
      if(engine()?.playing && touchOn()){event.preventDefault();event.stopImmediatePropagation();}
    },{capture:true,passive:false});
  }
  window.addEventListener('mouseup',event=>{
    if(event.isTrusted && (event.altKey || mouseHeld.has(2))) mouse(2,false);
    if(event.target!==canvas && mouseHeld.has(event.button)) mouse(event.button,false);
  },true);
  host.addEventListener('pointerdown',()=>{point=null;},true);
  window.addEventListener('blur',()=>{releaseAll();engine()?.release();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseAll();engine()?.release();}});
  window.addEventListener('zaply-minecraft-input-ready',ensureCanvas);
  const observer=new MutationObserver(ensureCanvas);
  observer.observe(document.getElementById('game_frame'),{childList:true,subtree:true});
  ensureCanvas();
  function tick(now) {
    if(cancelled)return;
    ensureCanvas();
    const api=engine(),playing=api?.playing;
    const dt=Math.min(40,now-lastTime)/1000;lastTime=now;
    if(wasPlaying && !playing)releaseAll();wasPlaying=playing;
    // Native relative movement has no screen boundary. If GAS denies lock, pan at the edge.
    if(playing && canvas && point && inputKind==='mouse' && !document.hidden && !document.pointerLockElement) {
      const r=canvas.getBoundingClientRect(),edge=40;
      const axis=(p,start,size)=>p<start+edge?-Math.min(1,(start+edge-p)/edge):p>start+size-edge?Math.min(1,(p-(start+size-edge))/edge):0;
      api.look(axis(point.x,r.left,r.width)*450*dt,axis(point.y,r.top,r.height)*350*dt);
    }
    requestAnimationFrame(tick);
  }
  const timer=setInterval(()=>{
    ensureCanvas();
    const api=engine(),s=api?.stats;
    stats.textContent=s?.width?`성능 모드 · ${s.width}×${s.height} · ${s.fps||0} FPS`:'크롬북 성능 모드';
    hint.hidden=!api?.playing;
    hint.textContent=inputKind==='touch'?'왼쪽 버튼으로 이동 · 화면을 드래그해 시점 조작':document.pointerLockElement?'Esc로 마우스 잠금 해제':'커서를 화면 가장자리에 두면 계속 회전 · Esc 메뉴';
  },1000);
  window.addEventListener('pagehide',()=>{cancelled=true;clearInterval(timer);observer.disconnect();releaseAll();},{once:true});
  setMode();requestAnimationFrame(tick);
}

export const MINECRAFT_CONTROLS_CSS = `
#zp-mc-controls{position:fixed;inset:0;pointer-events:none;z-index:100;font:12px system-ui;color:#fff;user-select:none;-webkit-user-select:none}
#zp-mc-controls button{pointer-events:auto;touch-action:none;border:1px solid #ffffff66;border-radius:9px;background:#161d2acc;color:#fff;padding:10px 13px;font:inherit;min-height:42px}
#zp-mc-controls button.is-held{background:#557aa9e8;border-color:#fff}
.zp-mc-tools{position:absolute;top:8px;left:8px;right:8px;display:flex;gap:6px;align-items:center}
.zp-mc-tools span{padding:7px;background:#0009;border-radius:6px;margin-right:auto}
.zp-mc-tools button{min-height:32px!important;padding:6px 9px!important}
.zp-mc-hint{position:absolute;top:48px;left:50%;transform:translateX(-50%);margin:0;background:#0009;border-radius:7px;padding:7px 10px;white-space:nowrap}
.zp-mc-dpad{position:absolute;bottom:26px;left:max(14px,env(safe-area-inset-left));display:grid;grid-template:repeat(2,58px)/repeat(3,58px);gap:5px}
.zp-mc-dpad button{font-size:22px!important;padding:4px!important}
.zp-mc-dpad [data-key=KeyW]{grid-column:2}.zp-mc-dpad [data-key=KeyA]{grid-column:1;grid-row:2}.zp-mc-dpad [data-key=KeyS]{grid-column:2;grid-row:2}.zp-mc-dpad [data-key=KeyD]{grid-column:3;grid-row:2}
.zp-mc-actions{position:absolute;bottom:26px;right:max(14px,env(safe-area-inset-right));display:grid;grid-template-columns:repeat(2,minmax(64px,90px));gap:7px}
.zp-mc-actions button{min-height:54px!important}
.zp-mc-menu{position:absolute;right:12px;top:86px;display:flex;gap:5px}
@media(max-width:600px){.zp-mc-dpad{grid-template:repeat(2,47px)/repeat(3,47px);gap:3px;bottom:15px}.zp-mc-actions{grid-template-columns:repeat(2,68px);gap:4px;bottom:15px}.zp-mc-tools{font-size:10px}.zp-mc-menu{top:78px}.zp-mc-hint{font-size:10px;white-space:normal;width:max-content;max-width:85vw}}
`;
