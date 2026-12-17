/* RIFTBOUND — RIFT TEAR SUMMON PRESENTATION
   Presentation only: receives completed results and never touches summon state. */
(() => {
 "use strict";
 const CONFIG={
  duration:{PRESS:400,CRACK:600,TENSION:800,SILENCE:200,IMPACT:150,SILHOUETTE:650,REVEAL:800},
  shake:{EPIC:4,LEGENDARY:8,MYTHIC:12},
  particles:{COMMON:20,RARE:28,EPIC:38,LEGENDARY:48,MYTHIC:60,max:80},
  palette:{
   COMMON:["#E6E8EB","#9AA0A6","#5F6368","#2B2D31"],
   RARE:["#BFE0FF","#4DA3FF","#1F5FBF","#0B2A5B"],
   EPIC:["#E8C7FF","#B866FF","#6A2BBF","#2E0F5B"],
   LEGENDARY:["#FFF3B0","#FFD34D","#D18A00","#6B3A00"],
   MYTHIC:["#FFFFFF","#FF3B4D","#9C1030","#2A0010"]
  },
  rarityOrder:["COMMON","RARE","EPIC","LEGENDARY","MYTHIC"],
  frames:{crack:6,open:2,loop:4,collapse:4,burst:5},
  colors:{void:"#07070D",ink:"#09070D",silhouette:"#000000",white:"#FFFFFF",gold:"#FFD34D",crimson:"#FF3B4D"},
  blackoutMs:300,skipSilhouetteMs:200,tensionParticleRate:18,tensionParticleBatch:4,cardRevealMs:200,cardStaggerMs:70,particleLifeMin:.55,particleLifeRange:.7,
  lowEffectsFactor:.5,mobileFactor:.5,hitstopFrames:3,mythicHitstopFrames:6
 };
 const RANK=Object.fromEntries(CONFIG.rarityOrder.map((r,i)=>[r,i]));
 const state={overlay:null,raf:0,last:0,lastDraw:0,lastStatusPhase:"",elapsed:0,phase:"PRESS",phaseTime:0,results:[],ordered:[],index:0,particles:[],pool:[],skipAll:false,revealed:false,hidden:false,shortSkip:false,hitstop:0,hitstopFrame:0,ctx:null,canvas:null,dpr:1,width:0,height:0,stageEl:null,statusEl:null,shakeActive:false,renderFailed:false,rafActive:false,startedAt:0};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
 const reduced=()=>{const s=window.riftboundSettings||{};return !!(s.lowEffects||s.reducedEffects||s.reduceEffects||s.lowPerformance||s.effectsQuality==="low"||s.effects==="low"||(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches));};
 const mobile=()=>!!(window.matchMedia&&window.matchMedia("(max-width: 700px), (pointer: coarse)").matches);
 const factor=()=> (reduced()?CONFIG.lowEffectsFactor:1)*(mobile()?CONFIG.mobileFactor:1);
 const palette=r=>CONFIG.palette[RANK[r]===undefined?"RARE":r]||CONFIG.palette.RARE;
 function play(name){try{window.riftboundPlayRiftTearSfx?.(name);}catch(_){}}
 function rarityOf(result){return String(result?.tower?.rarity||result?.rarity||"RARE").toUpperCase();}
 function primaryResult(){return state.results.length===10?(state.ordered[state.ordered.length-1]||state.results[0]):state.results[0];}
 function getImage(result){return result?.tower?.evolvedImage&&result?.unit?.evolved?result.tower.evolvedImage:result?.tower?.image||"";}
 function safeText(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
 function resultCard(result,index,total,emphasis){
  const rarity=rarityOf(result),tower=result.tower||{},unit=result.unit;
  const image=getImage(result);
  return '<article class="rt-card rarity-'+rarity.toLowerCase()+(emphasis?' rt-card-highest':'')+'" style="--rt-card-order:'+index+'"><div class="rt-card-art">'+(image?'<img src="'+safeText(image)+'" alt="" draggable="false" decoding="async">':'<span>'+safeText(tower.icon||"✦")+'</span>')+'</div><p class="rt-card-rarity">'+rarity+'</p><strong>'+safeText(tower.name||tower.short||"Unknown Unit")+'</strong><small>'+(result.sold?'AUTO SOLD · +◈ '+Number(result.gold||0).toLocaleString()+' GOLD':unit?'UNIT #'+safeText(String(unit.uid||"").replace("unit-","")):'REWARD')+'</small>'+(result.isFeatured?'<b class="rt-featured">FEATURED</b>':'')+'</article>';
 }
 function makeOverlay(results){
  const overlay=document.createElement("div");overlay.className="rt-overlay";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Rift Tear summon reveal");
  overlay.innerHTML='<div class="rt-backdrop"></div><div class="rt-stage"><header class="rt-header"><p>THE RIFTBOUND SUMMONING GATE</p><h2>RIFT TEAR</h2></header><canvas class="rt-canvas" aria-hidden="true"></canvas><div class="rt-status" aria-live="polite">THE VEIL IS THINNING</div><div class="rt-single-reveal"></div><div class="rt-grid" hidden></div><div class="rt-controls"><button type="button" class="rt-skip">SKIP</button><button type="button" class="rt-skip-all" hidden>SKIP ALL</button></div><p class="rt-hint">THE RIFT REMEMBERS EVERY OFFERING</p></div>';
  document.body.appendChild(overlay);state.overlay=overlay;overlay.style.setProperty("--rt-card-reveal-ms",CONFIG.cardRevealMs+"ms");overlay.style.setProperty("--rt-card-stagger-ms",CONFIG.cardStaggerMs+"ms");state.stageEl=overlay.querySelector(".rt-stage");state.statusEl=overlay.querySelector(".rt-status");state.canvas=overlay.querySelector("canvas");state.ctx=state.canvas.getContext("2d",{alpha:true,desynchronized:true});resize();
  return overlay;
 }
 function resize(){if(!state.canvas||!state.overlay)return;const rect=state.overlay.getBoundingClientRect(),area=Math.max(1,rect.width*rect.height),mobileMode=mobile(),pixelBudget=1800000,dpr=Math.min(mobileMode?1:1.25,window.devicePixelRatio||1,Math.sqrt(pixelBudget/area));state.width=rect.width;state.height=rect.height;state.dpr=Math.max(.5,dpr);state.canvas.width=Math.max(1,Math.floor(rect.width*state.dpr));state.canvas.height=Math.max(1,Math.floor(rect.height*state.dpr));state.canvas.style.width=rect.width+"px";state.canvas.style.height=rect.height+"px";state.ctx.setTransform(state.dpr,0,0,state.dpr,0,0);state.ctx.imageSmoothingEnabled=false;}
 function spawnParticles(rarity,countOverride){
  const c=state.canvas,ctx=state.ctx;if(!c||!ctx)return;
  const w=state.width,h=state.height,cx=w/2,cy=h*.49;
  const amount=Math.min(CONFIG.particles.max,Math.floor((countOverride??CONFIG.particles[rarity]??28)*factor()));
  for(let i=0;i<amount;i++){
   let p=state.pool.pop()||{};const angle=Math.random()*Math.PI*2,dist=Math.min(w,h)*(.28+Math.random()*.22);
   Object.assign(p,{x:Math.round(cx+Math.cos(angle)*dist),y:Math.round(cy+Math.sin(angle)*dist),vx:0,vy:0,size:2+Math.floor(Math.random()*4),life:CONFIG.particleLifeMin+Math.random()*CONFIG.particleLifeRange,max:CONFIG.particleLifeMin+Math.random()*CONFIG.particleLifeRange,color:palette(rarity)[1+Math.floor(Math.random()*3)]});
   p.vx=(cx-p.x)/p.life;p.vy=(cy-p.y)/p.life;state.particles.push(p);
  }
  if(state.particles.length>CONFIG.particles.max)state.particles.splice(0,state.particles.length-CONFIG.particles.max);
 }
 function drawShards(dt){
  const ctx=state.ctx,w=state.width,h=state.height;
  ctx.save();ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
  for(let i=state.particles.length-1;i>=0;i--){const p=state.particles[i];p.life-=dt;if(p.life<=0){state.particles.splice(i,1);state.pool.push(p);continue;}p.x=Math.round(p.x+p.vx*dt);p.y=Math.round(p.y+p.vy*dt);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}
  ctx.restore();
 }
 function drawPortal(time,rarity,phase){
  const ctx=state.ctx,w=state.width,h=state.height,cx=Math.round(w/2),cy=Math.round(h*.49),colors=palette(rarity);
  const p=clamp(time,0,1),frame=phase==="CRACK"?Math.min(CONFIG.frames.crack-1,Math.floor(p*CONFIG.frames.crack)):phase==="TENSION"?Math.floor(p*CONFIG.frames.loop):phase==="SILENCE"?CONFIG.frames.open-1:phase==="SILHOUETTE"?Math.min(CONFIG.frames.collapse-1,Math.floor(p*CONFIG.frames.collapse)):phase==="IMPACT"?Math.min(CONFIG.frames.burst-1,Math.floor(p*CONFIG.frames.burst)):0,open=phase==="CRACK"?p*.35:phase==="TENSION"?.35+p*.55:phase==="SILENCE"?.9:phase==="IMPACT"?1:phase==="SILHOUETTE"?1-p*.45:phase==="REVEAL"?1:0;
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
  if(phase==="PRESS"){ctx.fillStyle=CONFIG.colors.silhouette;ctx.fillRect(cx-2,cy-2,4,4);pixelLine(ctx,cx-12,cy-12,cx+12,cy-12,colors[2],2);pixelLine(ctx,cx-12,cy+12,cx+12,cy+12,colors[2],2);pixelLine(ctx,cx-12,cy-12,cx-12,cy+12,colors[2],2);pixelLine(ctx,cx+12,cy-12,cx+12,cy+12,colors[2],2);}
  else{
   const radius=Math.round(8+Math.min(w,h)*.25*ease(open));
   ctx.fillStyle=CONFIG.colors.void;ctx.fillRect(cx-radius,cy-radius,radius*2,radius*2);
   pixelRing(ctx,cx,cy,radius,colors[2],4);pixelRing(ctx,cx,cy,Math.max(3,radius-7),colors[1],2);
   const spokes=phase==="CRACK"?6+frame:phase==="TENSION"?10+frame:phase==="SILHOUETTE"?Math.max(4,14-frame*2):14;
   for(let i=0;i<spokes;i++){const a=i*Math.PI*2/spokes+time*1.4,x1=Math.round(cx+Math.cos(a)*(radius-4)),y1=Math.round(cy+Math.sin(a)*(radius-4)),x2=Math.round(cx+Math.cos(a+0.12)*(radius+7)),y2=Math.round(cy+Math.sin(a+0.12)*(radius+7));pixelLine(ctx,x1,y1,x2,y2,colors[0],2);}
   if(phase==="SILHOUETTE"||phase==="REVEAL"){ctx.fillStyle=CONFIG.colors.void;ctx.fillRect(cx-2,cy-radius+3,4,radius*2-6);}
   if(phase==="CRACK"){ctx.fillStyle=colors[0];for(let i=0;i<frame+1;i++){const a=i*Math.PI*2/6;ctx.fillRect(Math.round(cx+Math.cos(a)*(radius+5)),Math.round(cy+Math.sin(a)*(radius+5)),3,3);}}
  }
  ctx.restore();
 }
 function drawUnit(result,black,scale){
  const ctx=state.ctx;const src=getImage(result);if(!src)return;
  // Images are cached per result; the actual sprite is painted without smoothing.
  let cached=result.__rtImage;if(!cached){cached=new Image();cached.src=src;result.__rtImage=cached;}if(!cached.complete||!cached.naturalWidth)return;
  const w=state.width,h=state.height,cx=w/2,cy=h*.49,max=Math.min(w*.42,h*.55)*scale,ratio=cached.naturalWidth/cached.naturalHeight,dw=Math.round(Math.min(max,max*ratio)),dh=Math.round(dw/ratio);
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.filter="none";ctx.drawImage(cached,Math.round(cx-dw/2),Math.round(cy-dh/2),dw,dh);
  if(black){ctx.globalCompositeOperation="source-in";ctx.fillStyle="#000";ctx.fillRect(Math.round(cx-dw/2),Math.round(cy-dh/2),dw,dh);}
  ctx.restore();
 }
 function flash(ctx,w,h,alpha,color){ctx.save();ctx.globalAlpha=clamp(alpha,0,1);ctx.globalCompositeOperation="source-over";ctx.fillStyle=color;ctx.fillRect(0,0,w,h);ctx.restore();}
 function pixelLine(ctx,x0,y0,x1,y1,color,size){ctx.fillStyle=color;let dx=Math.abs(x1-x0),sx=x0<x1?1:-1,dy=-Math.abs(y1-y0),sy=y0<y1?1:-1,err=dx+dy;while(true){ctx.fillRect(x0,y0,size,size);if(x0===x1&&y0===y1)break;const e2=2*err;if(e2>=dy){err+=dy;x0+=sx;}if(e2<=dx){err+=dx;y0+=sy;}}}
 function pixelRing(ctx,cx,cy,r,color,size){ctx.fillStyle=color;const steps=Math.min(56,Math.max(12,Math.floor(r*.72)));for(let i=0;i<steps;i++){const a=i*Math.PI*2/steps,x=Math.round(cx+Math.cos(a)*r),y=Math.round(cy+Math.sin(a)*r);ctx.fillRect(x,y,size,size);}}
 function ring(ctx,cx,cy,r,color,width){pixelRing(ctx,cx,cy,r,color,Math.max(2,Math.round(width)));}
 function drawMultiRifts(time,phase,rarity){
  const ctx=state.ctx,w=state.width,h=state.height,colors=palette(rarity),count=10;
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalCompositeOperation="source-over";
  for(let i=0;i<count;i++){const col=i%5,row=Math.floor(i/5),cx=Math.round(w*(.1+col*.2)),cy=Math.round(h*(.39+row*.2)),p=clamp(time,0,1),r=Math.round(5+p*Math.min(w/14,h/5));ctx.fillStyle=CONFIG.colors.void;ctx.fillRect(cx-r,cy-r,r*2,r*2);pixelRing(ctx,cx,cy,r,colors[1],2);ctx.fillStyle=colors[0];const frame=Math.floor(p*CONFIG.frames.open);for(let k=0;k<frame+1;k++)ctx.fillRect(cx-1,cy-r-3-k*2,3,3);}
  ctx.restore();
 }
 function drawFrame(dt){
  const ctx=state.ctx,w=state.width,h=state.height;if(!w||!h)return;
  ctx.save();ctx.setTransform(state.dpr,0,0,state.dpr,0,0);ctx.clearRect(0,0,w,h);ctx.restore();
  const result=primaryResult()||{},rarity=rarityOf(result),phase=state.phase,t=state.phaseTime/durationFor(phase),colors=palette(rarity),cx=w/2,cy=h*.49;
  if(state.results.length===10){if(phase==="PRESS"||phase==="CRACK"||phase==="TENSION"||phase==="SILENCE")drawMultiRifts(t,phase,rarity);}
  else if(phase==="PRESS"){drawPortal(t,rarity,phase);}
  if(phase==="CRACK"||phase==="TENSION"||phase==="SILENCE"){if(state.results.length!==10)drawPortal(t,rarity,phase);if(phase==="CRACK"||phase==="TENSION")spawnCrackPixels(t,colors);}
  if(phase==="IMPACT"){
   const frame=Math.min(4,Math.floor(t*5));if(frame<2)flash(ctx,w,h,frame===0?.95:.55,colors[0]);else if(frame===2)flash(ctx,w,h,.28,CONFIG.colors.white);
   ring(ctx,cx,cy,Math.round(20+t*Math.min(w,h)*.35),colors[1],4);
  }
  if(phase==="SILHOUETTE"||phase==="REVEAL"){
   drawPortal(1,rarity,phase);const scale=phase==="SILHOUETTE"?.9+.1*ease(t):1;drawUnit(result,phase==="SILHOUETTE",scale);
  }
  if(phase==="IMPACT"||phase==="SILHOUETTE"||phase==="REVEAL")drawRarityFlair(ctx,w,h,rarity,t,phase);
  const shake=phase==="IMPACT"&&window.riftboundSettings?.screenShake!==false?(CONFIG.shake[rarity]||0):0;if(shake){state.stageEl.style.transform="translate("+Math.round((Math.random()-.5)*shake*2)+"px,"+Math.round((Math.random()-.5)*shake*2)+"px)";state.shakeActive=true;}else if(state.shakeActive){state.stageEl.style.transform="none";state.shakeActive=false;}
  drawShards(dt);
 }
 function spawnCrackPixels(t,colors){
  const ctx=state.ctx,w=state.width,h=state.height,cx=w/2,cy=h*.49;
  ctx.save();ctx.fillStyle=colors[0];ctx.globalAlpha=.85;ctx.globalCompositeOperation="source-over";
  for(let i=0;i<12;i++){const a=i*Math.PI/6,dist=20+t*65;ctx.fillRect(Math.round(cx+Math.cos(a)*dist),Math.round(cy+Math.sin(a)*dist),3,3);}
  ctx.restore();
 }
 function drawRarityFlair(ctx,w,h,r,t,phase){
  const rank=RANK[r]||0,cx=w/2,cy=h*.49;
  if(rank>=3){ctx.save();ctx.globalCompositeOperation="source-over";ctx.fillStyle=CONFIG.colors.ink;ctx.globalAlpha=r==="MYTHIC"?.48:.24;ctx.fillRect(0,0,w,h);ctx.restore();ring(ctx,cx,cy,Math.round(22+t*Math.min(w,h)*.4),r==="MYTHIC"?CONFIG.colors.crimson:CONFIG.colors.gold,4);}
  if(r==="MYTHIC"&&(phase==="IMPACT"||(phase==="SILHOUETTE"&&t<CONFIG.blackoutMs/CONFIG.duration.SILHOUETTE))){flash(ctx,w,h,phase==="IMPACT"?.98:.995,CONFIG.colors.ink);if(phase==="IMPACT"){flash(ctx,w,h,t<.5?.92:.12,t<.5?CONFIG.colors.white:CONFIG.colors.crimson);ring(ctx,cx,cy,Math.round(16+t*90),CONFIG.colors.crimson,5);ring(ctx,cx,cy,Math.round(8+t*60),CONFIG.colors.white,2);}}
 }
 function durationFor(p){if(p==="SILHOUETTE"&&state.shortSkip)return CONFIG.skipSilhouetteMs/1000;return CONFIG.duration[p]||1;}
 function nextPhase(){
  const order=["PRESS","CRACK","TENSION","SILENCE","IMPACT","SILHOUETTE","REVEAL","DONE"],i=order.indexOf(state.phase);
  state.phase=order[Math.min(i+1,order.length-1)];state.phaseTime=0;
  const r=rarityOf(primaryResult()||{});
  if(state.phase==="CRACK")play("crack");
  if(state.phase==="TENSION")play("tension");
  if(state.phase==="SILENCE")play("silence");
  if(state.phase==="IMPACT"){play("impact-"+r.toLowerCase());state.hitstop=r==="MYTHIC"?CONFIG.mythicHitstopFrames:CONFIG.hitstopFrames;}
  if(state.phase==="REVEAL"){state.revealed=true;play("reveal-"+r.toLowerCase());play("collapse");renderReveal();}
  if(state.phase==="DONE")finish();
 }
 function tensionRarity(t,target){const max=RANK[target]||0,step=Math.min(max,Math.floor(t*4));return CONFIG.rarityOrder[step]||"COMMON";}
 function tick(now){
  if(!state.overlay?.isConnected){cleanup();return;}
  if(state.hidden){state.last=now;state.raf=requestAnimationFrame(tick);return;}
  let dt=clamp((now-state.last)/1000,0,10);state.last=now;
  if(state.hitstop>0){state.hitstop--;drawFrame(0);state.raf=requestAnimationFrame(tick);return;}
  const phaseBefore=state.phase;state.elapsed+=dt;let remaining=dt,transitions=0;
  while(remaining>0&&transitions++<8&&state.phase!=="DONE"){
   const left=Math.max(0,durationFor(state.phase)-state.phaseTime);
   if(remaining<left){state.phaseTime+=remaining;remaining=0;}
   else{remaining-=left;state.phaseTime=durationFor(state.phase);nextPhase();if(state.hitstop>0)break;}
  }
  if(!state.overlay?.isConnected)return;
  const phase=state.phase;
  if(phase==="TENSION"){const rarity=tensionRarity(state.phaseTime/durationFor(phase),rarityOf(primaryResult()||{}));state.overlay.style.setProperty("--rt-rift-color",palette(rarity)[1]);}
  if(phase!==state.lastStatusPhase){state.statusEl.textContent=({PRESS:"THE SEAL IS BREAKING",CRACK:"THE FIRST FRACTURE",TENSION:"SOMETHING ANSWERS",SILENCE:"…",IMPACT:"THE RIFT OPENS",SILHOUETTE:"A SHAPE EMERGES",REVEAL:"REVEALED"}[phase]||"");state.lastStatusPhase=phase;}
  if(phase==="TENSION"&&Math.random()<dt*CONFIG.tensionParticleRate)spawnParticles(tensionRarity(state.phaseTime/durationFor(phase),rarityOf(primaryResult()||{})),CONFIG.tensionParticleBatch);
  if(!state.renderFailed&&(now-state.lastDraw>=33||phase!==phaseBefore)){try{const renderDt=clamp((now-state.lastDraw)/1000,0,10);drawFrame(renderDt);state.lastDraw=now;}catch(error){state.renderFailed=true;console.warn("Rift Tear rendering was stopped to preserve the summon reveal:",error);state.phase="REVEAL";state.phaseTime=0;state.revealed=true;renderReveal();}}
  state.raf=requestAnimationFrame(tick);
 }
 function renderReveal(){
  const overlay=state.overlay;if(!overlay)return;
  const single=state.results.length===1;
  const list=state.ordered,highest=list[list.length-1],highestR=rarityOf(highest||{});
  if(single){
   const r=state.results[0],tower=r.tower||{};
   overlay.querySelector(".rt-single-reveal").innerHTML='<div class="rt-result-card rarity-'+rarityOf(r).toLowerCase()+'"><div class="rt-result-art">'+(getImage(r)?'<img src="'+safeText(getImage(r))+'" alt="" decoding="async">':'<span>'+safeText(tower.icon||"✦")+'</span>')+'</div><p>'+rarityOf(r)+'</p><h3>'+safeText(tower.name||tower.short||"UNKNOWN UNIT")+'</h3>'+(r.isFeatured?'<b class="rt-featured">FEATURED</b>':'')+'<small>'+(r.sold?'AUTO SOLD · +◈ '+Number(r.gold||0).toLocaleString()+' GOLD':r.unit?'UNIT #'+safeText(String(r.unit.uid||"").replace("unit-","")):'')+'</small></div>';
   overlay.querySelector(".rt-hint").textContent="TAP ANYWHERE TO CONTINUE";
  }else{
   const grid=overlay.querySelector(".rt-grid");grid.hidden=false;
   grid.innerHTML=list.map((r,i)=>resultCard(r,i,list.length,i===list.length-1)).join("");
   overlay.querySelector(".rt-hint").textContent="TAP ANYWHERE TO CONTINUE";
  }
  overlay.classList.add("rt-revealed");overlay.querySelector(".rt-skip").textContent="CONTINUE";overlay.querySelector(".rt-skip-all").hidden=true;
 }
 function sortTen(results){return results.map((r,i)=>({r,i})).sort((a,b)=>(RANK[rarityOf(a.r)]||0)-(RANK[rarityOf(b.r)]||0)||a.i-b.i).map(x=>x.r);}
 function revealAll(){if(!state.overlay)return;play("silence");state.skipAll=true;state.phase="REVEAL";state.phaseTime=0;state.hitstop=0;state.revealed=true;play("reveal-"+rarityOf(primaryResult()).toLowerCase());play("collapse");renderReveal();}
 function skip(){
  if(!state.overlay)return;
  if(state.revealed){finish();return;}
  play("silence");
  const rank=RANK[rarityOf(primaryResult()||{})]||0;
  state.phase="REVEAL";state.phaseTime=0;state.hitstop=0;state.shortSkip=rank>=3;
  if(rank>=3){play("impact-"+rarityOf(primaryResult()).toLowerCase());state.phase="IMPACT";state.phaseTime=durationFor("IMPACT")*.6;state.hitstop=1;}
  else{state.phase="REVEAL";state.phaseTime=0;state.revealed=true;play("reveal-"+rarityOf(primaryResult()).toLowerCase());play("collapse");renderReveal();}
 }
 function finish(){cleanup();}
 function cleanup(){
  play("silence");
  if(state.raf)cancelAnimationFrame(state.raf);
  state.raf=0;state.rafActive=false;
  if(state.overlay){state.overlay.remove();state.overlay=null;}
  state.canvas=null;state.ctx=null;state.stageEl=null;state.statusEl=null;state.width=0;state.height=0;state.results=[];state.ordered=[];state.particles.length=0;state.phase="DONE";state.revealed=false;state.hidden=false;state.renderFailed=false;state.lastStatusPhase="";state.shakeActive=false;
  window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",visibility);
  if(window.__riftTearActive)window.__riftTearActive=false;
 }
 function visibility(){state.hidden=document.hidden;state.last=performance.now();if(state.hidden)play("silence");else if(state.phase==="TENSION")play("tension");}
 function start(results){
  if(!Array.isArray(results)||!results.length)return;
  if(window.riftboundSettings?.skipSummonAnimation)return;
  cleanup();state.results=results.map(r=>({...r}));state.ordered=sortTen(state.results);
  state.phase="PRESS";state.phaseTime=0;state.elapsed=0;state.last=performance.now();state.lastDraw=0;state.lastStatusPhase="";state.renderFailed=false;state.revealed=false;state.skipAll=false;state.shortSkip=false;state.hitstop=0;state.particles.length=0;
  const overlay=makeOverlay(results);window.__riftTearActive=true;
  const skipBtn=overlay.querySelector(".rt-skip"),skipAll=overlay.querySelector(".rt-skip-all");
  skipBtn.addEventListener("click",e=>{e.stopPropagation();skip();});
  if(results.length===10){skipAll.hidden=false;skipAll.addEventListener("click",e=>{e.stopPropagation();revealAll();});}
  overlay.addEventListener("click",e=>{if(e.target.closest("button"))return;if(state.revealed)finish();});
  window.addEventListener("resize",resize);document.addEventListener("visibilitychange",visibility);
  play("press");spawnParticles(rarityOf(primaryResult()),CONFIG.particles[rarityOf(primaryResult())]||20);
  state.raf=requestAnimationFrame(tick);
 }
 window.riftboundShowRiftTear=start;
 window.riftboundRiftTearConfig=CONFIG;
})();
