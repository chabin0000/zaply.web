(() => {
  const { id,base,workers,parentOrigin }=window.ZAPLY_INSTALLED_GAME;
  const own=new URL(base).origin;
  function resource(value){
    if(typeof value!=="string"&&!(value instanceof URL))return value;
    const input=String(value);if(/^(?:blob:|data:|#)/.test(input))return input;
    let url;
    if(input.startsWith("/")&&!input.startsWith("//"))url=new URL(input.slice(1),base);
    else url=new URL(input,base);
    if(url.origin===parentOrigin&&!url.href.startsWith(base))url=new URL(url.pathname.slice(1)+url.search,base);
    if(url.origin!==own||!url.href.startsWith(base))throw Error("이 게임에 설치되지 않은 외부 리소스 요청을 차단했습니다.");
    return url.href;
  }
  const offlineUnity = ["among-us","angry-birds-2","granny","subway-surfers-las-vegas","raft","block-blast"].includes(id);
  function unityAnalyticsReply(url){
    if(!offlineUnity)return undefined;
    const host=new URL(String(url),base).hostname;
    if(host==="config.uca.cloud.unity3d.com")return '{"analytics":{"enabled":false}}';
    if(host==="cdp.cloud.unity3d.com")return '{}';
  }
  function amongUsRoomList(url, method) {
    if (id !== "among-us" || String(method).toUpperCase() !== "GET") return null;
    const target = new URL(String(url), base);
    if (target.origin !== "https://nostaligafun.pages.dev" || target.pathname !== "/among") return null;
    return target.href;
  }
  const fetch0=window.fetch.bind(window);
  window.fetch=(input,init)=>{
    const url = input instanceof Request ? input.url : input;
    const reply=unityAnalyticsReply(url);
    if(reply!==undefined)return Promise.resolve(new Response(reply,{headers:{"Content-Type":"application/json"}}));
    if(amongUsRoomList(url, init?.method ?? (input instanceof Request ? input.method : "GET")))return fetch0(input,init);
    return fetch0(input instanceof Request?new Request(resource(input.url),input):resource(input),init);
  };
  const open0=XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open=function(method,url,...rest){
    const reply=unityAnalyticsReply(url);
    if(reply!==undefined)return open0.call(this,"GET","data:application/json,"+encodeURIComponent(reply),...rest);
    return open0.call(this,method,amongUsRoomList(url,method) ?? resource(url),...rest);
  };
  for(const [proto,key]of [[HTMLScriptElement.prototype,"src"],[HTMLLinkElement.prototype,"href"],[HTMLImageElement.prototype,"src"]]){
    const descriptor=Object.getOwnPropertyDescriptor(proto,key);
    if(descriptor?.set)Object.defineProperty(proto,key,{...descriptor,set(value){descriptor.set.call(this,resource(value));}});
  }
  const Worker0=window.Worker;
  window.Worker=class extends Worker0{
    constructor(url,options){
      if(/^(?:blob:|data:)/.test(String(url))){super(url,options);return;}
      const absolute=resource(url),relative=absolute.slice(base.length).split("?")[0];
      if(!workers[relative])throw Error("설치되지 않은 게임 워커: "+relative);
      const object=URL.createObjectURL(new Blob([workers[relative]],{type:"text/javascript"}));
      super(object,options);this.addEventListener("error",()=>URL.revokeObjectURL(object),{once:true});
    }
  };
  window.open=()=>null;
  document.addEventListener("click",event=>{
    const link=event.target.closest?.("a[href]");if(!link)return;
    if(!/^(?:#|blob:|data:)/.test(link.getAttribute("href")||""))event.preventDefault();
  },true);
  const send=payload=>parent.postMessage({source:"zaply-runtime",...payload},parentOrigin);
  window.addEventListener("DOMContentLoaded",()=>send({type:"ready"}));
  window.addEventListener("error",event=>send({type:"error",message:event.message}));
  window.addEventListener("message",async event=>{
    if(event.source!==parent||event.origin!==parentOrigin||event.data?.source!=="zaply-shell"||event.data.type!=="prepare-exit")return;
    try{
      if(id==="minecraft-26-3"&&globalThis.__eaglerSingleplayer?.debug){
        const singleplayer=globalThis.__eaglerSingleplayer;
        await singleplayer.debug.stopWorld("zaply-home");
        const state=singleplayer.debug.state();
        if(state.lastSave?.ok===false)throw Error("월드를 저장하지 못했습니다. "+state.lastSave.error);
      }
      if(id==="gta-iii")globalThis.Module?.persistRe3Ini?.();
      await window.zaplyPortSaves?.flush();
      send({type:"exit-ready",requestId:event.data.requestId});
    }catch(error){send({type:"exit-error",requestId:event.data.requestId,message:String(error.message||error)});}
  });
})();
