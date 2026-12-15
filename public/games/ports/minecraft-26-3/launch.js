(async () => {
  const base = new URL("./", document.baseURI);
  const metadata = await fetch(new URL("metadata.json", base)).then(response => { if(!response.ok) throw Error("게임 파일 목록을 읽지 못했습니다."); return response.json(); });
  const tag = document.createElement("script"); tag.id="eagler26-offline-meta"; tag.type="application/json"; tag.textContent=JSON.stringify(metadata); document.head.append(tag);
  await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=new URL("offline-bootstrap.js",base);script.onload=resolve;script.onerror=reject;document.head.append(script);});
  const files=Object.entries(metadata.resources);
  const total=files.reduce((sum,[,resource])=>sum+resource.stored,0);
  let completed=0,next=0;
  async function loadFiles(){
    while(next<files.length){
      const [name,resource]=files[next++];
      const response=await fetch(new URL("payload/"+name+".zpb",base));
      if(!response.ok)throw Error("게임 파일 로딩 실패: "+name);
      const blob=await response.blob();if(blob.size!==resource.stored)throw Error("게임 파일 크기 불일치: "+name);
      globalThis.__eaglerOffline.parts[name]=[blob];completed+=blob.size;
      document.getElementById("boot-status").textContent="ZAPLY 게임 파일 준비 중";
      document.getElementById("boot-pct").textContent=Math.floor(completed/total*100)+"%";
      document.getElementById("boot-detail").textContent=Math.round(completed/1048576)+" / "+Math.round(total/1048576)+" MB";
      document.getElementById("boot-bar-fill").style.width=(completed/total*100)+"%";
    }
  }
  await Promise.all([loadFiles(),loadFiles(),loadFiles(),loadFiles()]);
  globalThis.__eaglerOffline.finish();
})().catch(error=>{
  document.getElementById("boot-status").textContent="게임 파일을 불러오지 못했습니다.";
  const detail=document.getElementById("boot-error");detail.hidden=false;detail.textContent=error.message;
});
