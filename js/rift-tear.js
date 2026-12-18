/* RIFTBOUND — LIGHTWEIGHT RIFT TEAR SUMMON PRESENTATION
   Presentation only. Pull results and rewards are completed before this runs. */
(() => {
 "use strict";
 const PALETTE={
  COMMON:"#9AA0A6",RARE:"#4DA3FF",EPIC:"#B866FF",LEGENDARY:"#FFD34D",MYTHIC:"#FF3B4D"
 };
 const RANK={COMMON:0,RARE:1,EPIC:2,LEGENDARY:3,MYTHIC:4};
 const PHASES=[
  ["PRESS",220,"THE SEAL IS BREAKING"],
  ["CRACK",380,"THE FIRST FRACTURE"],
  ["TENSION",450,"SOMETHING ANSWERS"],
  ["SILENCE",180,"…"],
  ["IMPACT",120,"THE RIFT OPENS"],
  ["SILHOUETTE",400,"A SHAPE EMERGES"],
  ["REVEAL",0,"REVEALED"]
 ];
 const state={overlay:null,timer:0,phaseIndex:0,results:[],ordered:[],revealed:false};
 const rankOf=r=>RANK[String(r?.tower?.rarity||r?.rarity||"RARE").toUpperCase()]??1;
 const rarityOf=r=>Object.keys(RANK)[rankOf(r)]||"RARE";
 const colorOf=r=>PALETTE[rarityOf(r)]||PALETTE.RARE;
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const imageOf=r=>r?.tower?.evolvedImage&&r?.unit?.evolved?r.tower.evolvedImage:r?.tower?.image||"";
 function play(name){try{window.riftboundPlayRiftTearSfx?.(name);}catch(_){}}
 function primary(){return state.ordered[state.ordered.length-1]||state.results[0]||{};}
 function sortResults(results){return results.map((r,i)=>({r,i})).sort((a,b)=>rankOf(a.r)-rankOf(b.r)||a.i-b.i).map(x=>x.r);}
 function card(r,i,last){
  const rarity=rarityOf(r),tower=r.tower||{},unit=r.unit,img=imageOf(r);
  return '<article class="rt-card rarity-'+rarity.toLowerCase()+(last?' rt-card-highest':'')+'" style="--rt-order:'+i+';--rt-color:'+colorOf(r)+'"><div class="rt-card-art">'+(img?'<img src="'+esc(img)+'" alt="" draggable="false" decoding="async">':'<span>'+esc(tower.icon||"✦")+'</span>')+'</div><p>'+rarity+'</p><strong>'+esc(tower.name||tower.short||"Unknown Unit")+'</strong><small>'+(r.sold?'AUTO SOLD · +◈ '+Number(r.gold||0).toLocaleString()+' GOLD':unit?'UNIT #'+esc(String(unit.uid||"").replace("unit-","")):'REWARD')+'</small>'+(r.isFeatured?'<b class="rt-featured">FEATURED</b>':'')+'</article>';
 }
 function makeOverlay(){
  const o=document.createElement("div");
  o.className="rt-overlay";
  o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");o.setAttribute("aria-label","Rift Tear summon reveal");
  o.innerHTML='<div class="rt-backdrop"></div><section class="rt-stage"><header class="rt-header"><p>THE RIFTBOUND SUMMONING GATE</p><h2>RIFT TEAR</h2></header><div class="rt-gate" aria-hidden="true"><i></i><b></b><span class="rt-particle rt-particle-one"></span><span class="rt-particle rt-particle-two"></span><span class="rt-particle rt-particle-three"></span></div><div class="rt-status" aria-live="polite">THE SEAL IS BREAKING</div><div class="rt-single-reveal"></div><div class="rt-grid" hidden></div><div class="rt-controls"><button type="button" class="rt-skip">SKIP</button><button type="button" class="rt-skip-all" hidden>SKIP ALL</button></div><p class="rt-hint">THE RIFT REMEMBERS EVERY OFFERING</p></section>';
  document.body.appendChild(o);state.overlay=o;o.style.setProperty("--rt-rarity",colorOf(primary()));
  return o;
 }
 function showReveal(){
  const o=state.overlay;if(!o)return;
  state.revealed=true;o.classList.add("rt-revealed");
  if(state.results.length===1){
   const r=state.results[0],tower=r.tower||{},img=imageOf(r),rarity=rarityOf(r);
   o.querySelector(".rt-single-reveal").innerHTML='<div class="rt-result-card rarity-'+rarity.toLowerCase()+'" style="--rt-color:'+colorOf(r)+'"><div class="rt-result-art">'+(img?'<img src="'+esc(img)+'" alt="" decoding="async">':'<span>'+esc(tower.icon||"✦")+'</span>')+'</div><p>'+rarity+'</p><h3>'+esc(tower.name||tower.short||"UNKNOWN UNIT")+'</h3>'+(r.isFeatured?'<b class="rt-featured">FEATURED</b>':'')+'<small>'+(r.sold?'AUTO SOLD · +◈ '+Number(r.gold||0).toLocaleString()+' GOLD':r.unit?'UNIT #'+esc(String(r.unit.uid||"").replace("unit-","")):'')+'</small></div>';
  }else{
   const grid=o.querySelector(".rt-grid");grid.hidden=false;
   grid.innerHTML=state.ordered.map((r,i)=>card(r,i,i===state.ordered.length-1)).join("");
  }
  o.querySelector(".rt-status").textContent="REVEALED";
  o.querySelector(".rt-hint").textContent="TAP ANYWHERE TO CONTINUE";
  o.querySelector(".rt-skip").textContent="CONTINUE";
  o.querySelector(".rt-skip-all").hidden=true;
  play("reveal-"+rarityOf(primary()).toLowerCase());play("collapse");
 }
 function setPhase(index){
  if(!state.overlay)return;
  state.phaseIndex=index;
  const [name,,label]=PHASES[index];
  state.overlay.dataset.phase=name.toLowerCase();
  state.overlay.querySelector(".rt-status").textContent=label;
  const r=rarityOf(primary());
  if(name==="CRACK")play("crack");
  if(name==="TENSION")play("tension");
  if(name==="SILENCE")play("silence");
  if(name==="IMPACT")play("impact-"+r.toLowerCase());
  if(name==="REVEAL"){showReveal();return;}
  const next=PHASES[index][1];
  state.timer=window.setTimeout(()=>setPhase(index+1),next);
 }
 function stop(){
  if(state.timer)window.clearTimeout(state.timer);
  state.timer=0;play("silence");
  if(state.overlay){state.overlay.remove();state.overlay=null;}
  state.results=[];state.ordered=[];state.revealed=false;state.phaseIndex=0;
  window.__riftTearActive=false;
 }
 function skipAll(){
  if(!state.overlay)return;
  if(state.revealed){stop();return;}
  if(state.timer)window.clearTimeout(state.timer);
  state.timer=0;state.overlay.dataset.phase="reveal";
  showReveal();
 }
 function skip(){
  if(!state.overlay)return;
  if(state.revealed){stop();return;}
  if(state.timer)window.clearTimeout(state.timer);
  state.timer=0;
  const rank=rankOf(primary());
  if(rank>=3){
   state.overlay.dataset.phase="impact";
   play("impact-"+rarityOf(primary()).toLowerCase());
   state.timer=window.setTimeout(()=>{if(!state.overlay)return;state.overlay.dataset.phase="reveal";showReveal();},260);
  }else{
   state.overlay.dataset.phase="reveal";showReveal();
  }
 }
 function start(results){
  if(!Array.isArray(results)||!results.length)return;
  if(window.riftboundSettings?.skipSummonAnimation)return;
  stop();
  state.results=results.map(r=>({...r}));
  state.ordered=sortResults(state.results);
  const o=makeOverlay();window.__riftTearActive=true;
  o.querySelector(".rt-skip").addEventListener("click",e=>{e.stopPropagation();skip();});
  const skipAllBtn=o.querySelector(".rt-skip-all");
  if(results.length===10){
   skipAllBtn.hidden=false;
   skipAllBtn.addEventListener("click",e=>{e.stopPropagation();skipAll();});
  }
  o.addEventListener("click",e=>{if(e.target.closest("button"))return;if(state.revealed)stop();});
  o.dataset.phase="press";play("press");setPhase(0);
 }
 window.riftboundShowRiftTear=start;
 window.riftboundRiftTearConfig={style:"low-cost-dom",particles:3,canvas:false,phases:PHASES.map(p=>p[0])};
})();