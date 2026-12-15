import {assetUrl} from '../services/assets.js';
import {CONSOLE_ENTRIES} from '../domain/console-catalog.js';
import {gameCover} from './game-covers.js';
import {escapeMarkup as esc} from './console-state.js';
import {PATCH_GAMES,MULTIPLAYER_STEPS,MINECRAFT_SERVER_ADDRESS,PATCH_VERSION,patchShouldAutoOpen,dismissPatchVersion} from '../services/patch-notes.js';

let consideredThisVisit=false;
let activeClose=null;
const artwork=id=>gameCover(CONSOLE_ENTRIES.find(game=>game.id===id));
const arrow='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function patchNotesMarkup(){
 return `<dialog class="zp-patch" aria-labelledby="zp-patch-title" data-patch-version="${PATCH_VERSION}">
  <div class="zp-patch-shell">
   <header class="zp-patch-top"><div class="zp-patch-brand">ZAPLY <span>NEWSROOM</span></div><span class="zp-patch-edition">PLAY UPDATE <i></i> 2026.10.18</span><button class="zp-patch-x" data-patch-close aria-label="패치 노트 닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.6"/></svg></button><div class="zp-patch-progress" aria-hidden="true"><i></i></div></header>
   <div class="zp-patch-scroll" tabindex="0" aria-label="패치 노트 본문">
    <header class="zp-patch-hero"><div class="zp-patch-intro"><p class="zp-patch-eyebrow"><span></span> THE NEXT PLAY STARTS HERE</p><h1 id="zp-patch-title">플레이할 세계가<br><em>더 넓어졌어요.</em></h1><p class="zp-patch-lead">새로운 게임, 친구와 함께하는 월드.<br>이번 Zaply 업데이트를 만나보세요.</p><button class="zp-patch-explore" data-patch-jump="zp-new-games">업데이트 살펴보기 ${arrow}</button></div><div class="zp-patch-collage" aria-hidden="true"><div class="zp-patch-orbit"></div><div class="zp-patch-hero-card zp-card-a">${artwork('gta-iii')}</div><div class="zp-patch-hero-card zp-card-b">${artwork('geometry-dash')}</div><div class="zp-patch-hero-card zp-card-c">${artwork('minecraft-26-3')}</div><span class="zp-patch-stamp">NEW<br><b>WORLDS.</b></span></div><div class="zp-patch-hero-bottom"><span>2026년 10월 18일 업데이트</span><span>스크롤해서 확인하세요 <b>↓</b></span></div></header>
    <div class="zp-patch-layout"><aside class="zp-patch-index" aria-label="패치 노트 목차"><p>이번 업데이트</p><button class="is-active" data-patch-jump="zp-new-games"><span>01</span> 새롭게 만나는 게임</button><button data-patch-jump="zp-multiplayer"><span>02</span> 이전 26.3 멀티 안내</button><button data-patch-jump="zp-improvements"><span>03</span> 더 편해진 Zaply</button><small>언제든 홈의 뉴스 버튼에서<br>다시 읽을 수 있어요.</small></aside>
     <article class="zp-patch-article">
      <section id="zp-new-games" class="zp-patch-section"><header class="zp-patch-section-title zp-reveal"><span>01 / NEW GAMES</span><h2>다음 모험을 골라보세요.</h2><p>홈에 추가된 게임들을 하나씩 소개합니다.</p></header>
       ${PATCH_GAMES.map((game,index)=>`<section class="zp-patch-game zp-reveal" style="--game-color:${game.color}"><figure class="zp-patch-game-art">${artwork(game.id)}<figcaption>${String(index+1).padStart(2,'0')} <span>ADDED TO ZAPLY</span></figcaption></figure><div class="zp-patch-game-copy"><span class="zp-patch-kicker">${game.tag}</span><h3>${esc(game.title)}</h3><p>${game.body}</p><small>${game.note}</small>${game.id==='minecraft-26-3'?'<button class="zp-patch-inline" data-patch-jump="zp-multiplayer">이전 26.3 멀티 안내 '+arrow+'</button>':''}</div></section>`).join('')}
      </section>
      <section id="zp-multiplayer" class="zp-patch-section"><header class="zp-patch-section-title zp-reveal"><span>02 / PLAY TOGETHER</span><h2>마인크래프트,<br>친구와 같은 월드에서.</h2><p>아래는 이전 26.3 버전의 안내입니다. 크롬북용 1.12.2는 이 서버와 호환되지 않습니다.</p></header><div class="zp-patch-server zp-reveal"><span class="zp-patch-kicker">ZAPLY MINECRAFT 26.3 SERVER</span><p>한 번 저장하면 다음부터는 서버 목록에서 바로 접속할 수 있어요.</p><div class="zp-patch-address"><code>${MINECRAFT_SERVER_ADDRESS}</code><button data-copy-server>주소 복사 ${arrow}</button></div><small>서버 PC가 켜져 있고 서버가 실행 중일 때 접속할 수 있습니다. 최대 8명이 함께 플레이할 수 있어요.</small><span class="zp-copy-status" role="status" aria-live="polite"></span></div>
       ${MULTIPLAYER_STEPS.map((step,index)=>`<section class="zp-patch-step zp-reveal"><header><span>${String(index+1).padStart(2,'0')}</span><div><p>STEP ${index+1}</p><h3>${step.title}</h3></div></header><figure><img src="${assetUrl(`/assets/patch-notes/2026-10-18/multiplayer-${index+1}.png`)}" alt="${esc(step.title)} — 빨간 표시가 있는 사용자 안내 사진 ${index+1}" width="${step.width}" height="${step.height}" loading="lazy" decoding="async"><figcaption>${step.body}</figcaption></figure>${index===3?`<div class="zp-patch-step-address"><span>Server Address에 입력할 전체 주소</span><code>${MINECRAFT_SERVER_ADDRESS}</code><button data-copy-server>서버 주소 복사</button></div>`:''}</section>`).join('')}
       <div class="zp-patch-tip zp-reveal"><b>접속이 안 된다면</b><p>주소를 처음부터 끝까지 다시 붙여 넣고 Refresh를 눌러보세요. 서버가 꺼져 있을 때는 접속할 수 없습니다. 업데이트 전부터 열어둔 게임이라면 Zaply 페이지를 새로고침한 뒤 다시 들어가세요.</p></div>
      </section>
      <section id="zp-improvements" class="zp-patch-section"><header class="zp-patch-section-title zp-reveal"><span>03 / BETTER TOGETHER</span><h2>익숙한 즐거움도,<br>그대로 이곳에.</h2><p>새로운 게임과 함께 홈 화면의 편의성도 다듬었습니다.</p></header><div class="zp-patch-kept zp-reveal"><div class="zp-patch-mini-art">${artwork('flash-games')}</div><div><h3>Flash Games, 하나의 컬렉션으로</h3><p>기존 Zaply의 게임 28개를 한곳에 모았습니다. 테트리스와 기존 게임 데이터도 그대로 보존했습니다.</p></div></div><div class="zp-patch-kept zp-reveal"><div class="zp-patch-mini-art">${artwork('zaplay')}</div><div><h3>자플레이로 바로 이동</h3><p>홈의 자플레이 카드를 누르면 공식 자플레이 사이트로 이동합니다.</p></div></div><ul class="zp-patch-changes zp-reveal"><li><span>01</span><div><b>최근 플레이한 게임부터</b><p>실행한 게임이 홈의 가장 왼쪽으로 이동합니다.</p></div></li><li><span>02</span><div><b>나에게 맞는 플레이 공간</b><p>프로필 사진·이름, 라이트·다크 테마, 효과음과 애니메이션 설정을 유지합니다.</p></div></li><li><span>03</span><div><b>게임 파일 로딩 개선</b><p>GTA III의 파일 준비를 병렬로 처리하고, Skate 3의 ZIP 로더와 누락된 분할 데이터를 보완했습니다.</p></div></li></ul></section>
      <div class="zp-patch-finale zp-reveal"><span>READY WHEN YOU ARE.</span><h2>이제, 플레이할 시간.</h2><p>다음 소식도 홈의 뉴스에서 만나요.</p><div aria-hidden="true">ZAPLY<span>✦</span></div></div>
     </article>
    </div>
   </div>
   <footer class="zp-patch-footer"><div><button class="zp-patch-mute" data-patch-dismiss>다시 보지 않기</button><span>뉴스에서 언제든 다시 볼 수 있어요</span></div><button class="zp-patch-done" data-patch-close>닫기 ${arrow}</button></footer>
  </div></dialog>`;
}

export function openPatchNotes({storage=globalThis.localStorage,auto=false}={}){
 if(auto){if(consideredThisVisit||!patchShouldAutoOpen(storage))return ()=>{};consideredThisVisit=true;}
 if(activeClose)return activeClose;
 document.body.insertAdjacentHTML('beforeend',patchNotesMarkup());
 const dialog=document.querySelector('.zp-patch'),scroller=dialog.querySelector('.zp-patch-scroll');
 const prior=document.activeElement,abort=new AbortController(),signal=abort.signal;
 const reduced=()=>document.documentElement.dataset.consoleMotion==='reduced'||matchMedia('(prefers-reduced-motion: reduce)').matches;
 const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
 let observer,frame,closing=false;
 const clean=()=>{abort.abort();observer?.disconnect();cancelAnimationFrame(frame);dialog.close();dialog.remove();document.body.style.overflow=overflow;activeClose=null;if(prior?.isConnected)prior.focus({preventScroll:true});};
 const close=(immediate=false)=>{if(closing)return;closing=true;if(immediate||reduced()){clean();return;}dialog.classList.add('zp-is-closing');setTimeout(clean,230);};
 activeClose=()=>close(true);
 dialog.querySelectorAll('[data-patch-close]').forEach(button=>button.addEventListener('click',()=>close(),{signal}));
 dialog.querySelector('[data-patch-dismiss]').addEventListener('click',event=>{
  if(dismissPatchVersion(storage))close();else{event.currentTarget.textContent='저장할 수 없습니다';dialog.querySelector('.zp-copy-status').textContent='브라우저 저장 공간을 사용할 수 없어 자동 표시 설정을 저장하지 못했습니다. 닫기 버튼으로 나갈 수 있습니다.';}
 },{signal});
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();},{signal});
 dialog.querySelectorAll('[data-patch-jump]').forEach(button=>button.addEventListener('click',()=>dialog.querySelector('#'+button.dataset.patchJump)?.scrollIntoView({behavior:reduced()?'instant':'smooth',block:'start'}),{signal}));
 dialog.querySelectorAll('[data-copy-server]').forEach(button=>button.addEventListener('click',async()=>{
  let copied=false;try{await navigator.clipboard.writeText(MINECRAFT_SERVER_ADDRESS);copied=true;}catch{const area=document.createElement('textarea');area.value=MINECRAFT_SERVER_ADDRESS;area.style.cssText='position:fixed;left:0;top:0;opacity:0';dialog.append(area);area.select();try{copied=document.execCommand('copy');}catch{}area.remove();button.focus({preventScroll:true});}
  dialog.querySelector('.zp-copy-status').textContent=copied?'서버 주소를 복사했습니다. Server Address에 붙여 넣으세요.':'주소를 길게 누르거나 선택한 뒤 복사해 주세요.';
  button.textContent=copied?'복사 완료':'주소를 선택해 복사';
 },{signal}));
 const headings=[...dialog.querySelectorAll('.zp-patch-section')];
 function update(){const total=scroller.scrollHeight-scroller.clientHeight;dialog.style.setProperty('--patch-progress',total>0?scroller.scrollTop/total:1);const top=scroller.getBoundingClientRect().top+100;let current=headings[0];for(const heading of headings)if(heading.getBoundingClientRect().top<=top)current=heading;dialog.querySelectorAll('.zp-patch-index [data-patch-jump]').forEach(button=>button.classList.toggle('is-active',button.dataset.patchJump===current.id));}
 scroller.addEventListener('scroll',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update);},{signal,passive:true});
 dialog.showModal();scroller.focus({preventScroll:true});
 if(!reduced()&&'IntersectionObserver'in window){dialog.classList.add('zp-reveals-enabled');observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('zp-is-visible');observer.unobserve(entry.target);}},{root:scroller,threshold:.08});dialog.querySelectorAll('.zp-reveal').forEach(element=>observer.observe(element));}
 update();return activeClose;
}
