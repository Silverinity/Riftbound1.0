window.addEventListener("error",event=>{window.riftboundLastGameError=(event.message||"Unknown error")+" · "+(event.filename||"")+" · line "+(event.lineno||0);});
/* RIFTBOUND - AREA, CARD AND TOWER GAMEPLAY UPDATE */
let currentRun = null;
let selectedTower = null;
let selectedTowerUnitUid = null;
let selectedTowerEntity = null;
let gameRunning = false;
let animationFrame = null;
let lastFrameTime = 0;
let lastRenderTime = 0;
const battlefieldGroundCache = new Map();
let spawnTimer = 0;
let pointerWorld = null;
let placementValid = false;
let pendingCards = [];
let cardAutoPickTimer = null;
let cardAutoPickCountdown = null;
let cardDraftIsBonusEpic=false,cardDraftGuaranteeArea=null;
let cardDraftBusy=false,cardDraftInputUnlocked=false,cardDraftTransitionTimer=null,cardDraftTransitionFinish=null,cardDraftSecondaryTimer=null;
function getRunCards(){return (currentRun?.cards||[]).map(id=>window.RiftboundCardDraft?.getCard(id)).filter(Boolean);}
function getCardCount(id){return (currentRun?.cards||[]).filter(cardId=>cardId===id).length;}
function hasRunCard(id){return getCardCount(id)>0;}
function getCardEffect(key,tower=null){
  let total=0;
  getRunCards().forEach(card=>{
    if(!Number.isFinite(Number(card.effects?.[key])))return;
    if(tower){const target=card.target||{},tags=window.getRiftboundTowerTags?.(tower.type)||[];
      if(target.tagsAny?.length&&!target.tagsAny.some(tag=>tags.includes(tag)))return;
      if(target.tagsAll?.length&&!target.tagsAll.every(tag=>tags.includes(tag)))return;
    }
    total+=Number(card.effects[key]);
  });
  const caps={damagePct:.25,attackSpeedPct:.20,rangePct:.15,goldPerWave:30,goldPerKill:2,commanderCooldownPct:.30};
  return Object.prototype.hasOwnProperty.call(caps,key)?Math.min(caps[key],total):total;
}
function getTowerPlacementCost(type){
  if(!currentRun||!towerTypes[type])return towerTypes[type]?.cost||0;
  let cost=towerTypes[type].cost;
  if(!currentRun.firstTowerPlacedThisWave)cost*=1-getCardEffect("firstTowerDiscount");
  cost*=1+getCardEffect("towerCostPct");
  if(currentRun.riftDraft){const roster=currentRun.riftDraft.roster.find(item=>item.towerId===type);cost*=1+(roster?.mutation?.cost||0);}
  return Math.max(1,Math.ceil(cost));
}
function getCardDraftContext(){
  const source=currentRun?.riftDraft?currentRun.riftDraft.roster:(window.getRiftboundTowerTeamInstances?.()||[]);
  const team=source.map(unit=>({...unit,tags:window.getRiftboundTowerTags?.(unit.towerId)||[]}));
  const ownedCounts={};(currentRun?.cards||[]).forEach(id=>ownedCounts[id]=(ownedCounts[id]||0)+1);
  return {team,commander:getRunCommanderId(),ownedCounts,currentLives:currentRun?.castleHealth||0};
}
function stopCardDraftClock(){if(cardAutoPickTimer)clearTimeout(cardAutoPickTimer);cardAutoPickTimer=null;if(cardAutoPickCountdown)clearInterval(cardAutoPickCountdown);cardAutoPickCountdown=null;}
function getSettings(){ return window.riftboundSettings || { towerRanges:false }; }

const TOWER_TRAIT_VFX_CONFIG=Object.freeze({
 "sovereign-might":{rarity:"LEGENDARY",color:"#E8B94F",outline:"#E8B94F",shape:"diamond",maxParticles:4,outlineSize:1},
 "endless-fortune":{rarity:"LEGENDARY",color:"#F2E6A1",outline:"#F2E6A1",shape:"circle",maxParticles:4,outlineSize:1},
 gilded:{rarity:"LEGENDARY",color:"#FFD76A",outline:"#D5A93B",shape:"coin",maxParticles:4,outlineSize:1,economyOnly:true},
 "rift-ascendant":{rarity:"MYTHIC",color:"#D52F49",highlight:"#F5E9E7",outline:"#E43C53",shape:"shard",maxParticles:8,outlineSize:1},
 "titans-dominion":{rarity:"MYTHIC",color:"#9C7435",highlight:"#D0A84D",outline:"#A9823E",shape:"square",maxParticles:8,outlineSize:2},
 chronoheart:{rarity:"MYTHIC",color:"#55D6C8",highlight:"#B5FFF2",outline:"#55D6C8",shape:"cross",maxParticles:8,outlineSize:1}
});
const TOWER_TRAIT_VFX_GLOBAL_CAP=96,towerTraitVfxParticles=[],towerTraitVfxPool=[],towerTraitVfxOutlineCache=new Map();
let towerTraitVfxStates=new WeakMap();
function getTowerTraitVfxState(t){let s=towerTraitVfxStates.get(t);if(!s){s={elapsed:0,coinTimer:1.2,shardTimer:.7,dustTimer:1.4,twinkleTimer:1.1,attackLine:0,attackTarget:null,stamp:0,afterimage:0,pulse:0,chronoBoost:0};towerTraitVfxStates.set(t,s);}return s;}
function clearTowerTraitVfx(tower=null){for(let i=towerTraitVfxParticles.length-1;i>=0;i--){const p=towerTraitVfxParticles[i];if(!tower||p.tower===tower){towerTraitVfxParticles.splice(i,1);p.tower=null;towerTraitVfxPool.push(p);}}if(tower)towerTraitVfxStates.delete(tower);else towerTraitVfxStates=new WeakMap();}
function getTowerTraitVfxInfo(t){if(getSettings().disableTraitEffects)return null;const info=window.getRiftboundUnitTraitInfo?.(t.unitUid),config=info&&TOWER_TRAIT_VFX_CONFIG[info.id];if(!config||(config.economyOnly&&!towerTypes[t.type]?.economy)||(!config.economyOnly&&towerTypes[t.type]?.economy))return null;return{info,config};}
function spawnTowerTraitParticle(t,c,kind,o={}){if(getSettings().disableTraitEffects||getSettings().lowEffects)return null;let owned=0;for(const p of towerTraitVfxParticles)if(p.tower===t)owned++;if(owned>=c.maxParticles||towerTraitVfxParticles.length>=TOWER_TRAIT_VFX_GLOBAL_CAP)return null;const p=towerTraitVfxPool.pop()||{};Object.assign(p,{tower:t,kind,x:Math.round(o.x??t.x),y:Math.round(o.y??t.y-24),startX:Math.round(o.x??t.x),startY:Math.round(o.y??t.y-24),vx:o.vx||0,vy:o.vy??-18,life:o.life??.65,maxLife:o.life??.65,size:o.size||2,color:o.color||c.color,progress:0,value:o.value||0,targetX:o.targetX||0,targetY:o.targetY||0});towerTraitVfxParticles.push(p);return p;}
function getTraitGoldCounterPoint(){const cr=canvas.getBoundingClientRect(),r=document.getElementById("gold-display")?.getBoundingClientRect();return r&&cr.width&&cr.height?{x:Math.round(((r.left+r.width/2-cr.left)/cr.width)*960),y:Math.round(((r.top+r.height/2-cr.top)/cr.height)*540)}:{x:916,y:28};}
function triggerTowerTraitAttackVfx(t,target){const m=getTowerTraitVfxInfo(t);if(!m)return;const s=getTowerTraitVfxState(t);s.attackTarget=target?{x:Math.round(target.x),y:Math.round(target.y)}:null;if(m.info.id==="sovereign-might")spawnTowerTraitParticle(t,m.config,"spark",{x:t.x+18,y:t.y-58,life:.016,size:2,color:"#FFF0A6",vy:-3});if(m.info.id==="rift-ascendant")s.attackLine=.016;if(m.info.id==="titans-dominion"){s.stamp=.075;spawnTowerTraitParticle(t,m.config,"dust",{x:t.x,y:t.y+8,life:.24,size:2,vy:-9});}if(m.info.id==="chronoheart"){s.chronoBoost=.7;s.afterimage=.016;}}
function triggerTowerTraitIncomeVfx(t,amount){const m=getTowerTraitVfxInfo(t);if(!m||m.info.id!=="gilded")return;const target=getTraitGoldCounterPoint();spawnTowerTraitParticle(t,m.config,"income",{x:t.x,y:t.y-18,life:.65,size:4,value:Math.floor(amount),targetX:target.x,targetY:target.y,color:"#FFE58A"});spawnTowerTraitParticle(t,m.config,"coin",{x:t.x-5,y:t.y-18,life:.55,size:3,vy:-28,color:"#E6B944"});spawnTowerTraitParticle(t,m.config,"coin",{x:t.x+5,y:t.y-16,life:.62,size:3,vy:-34,color:"#FFF0A6"});}
function updateTowerTraitVfx(dt,realDt){if(getSettings().disableTraitEffects){if(towerTraitVfxParticles.length)clearTowerTraitVfx();return;}if(!currentRun)return;for(let i=towerTraitVfxParticles.length-1;i>=0;i--){const p=towerTraitVfxParticles[i];p.life-=p.kind==="spark"?realDt:dt;if(p.kind==="income"){p.progress=Math.min(1,p.progress+dt/.65);const a=p.progress;p.x=Math.round(p.startX+(p.targetX-p.startX)*a);p.y=Math.round(p.startY+(p.targetY-p.startY)*a-Math.sin(a*Math.PI)*42);}else{p.x=Math.round(p.x+p.vx*dt);p.y=Math.round(p.y+p.vy*dt);p.vy+=24*dt;}if(p.life<=0){towerTraitVfxParticles.splice(i,1);p.tower=null;towerTraitVfxPool.push(p);}}
 currentRun.towers.forEach(t=>{const m=getTowerTraitVfxInfo(t);if(!m)return;const id=m.info.id,c=m.config,s=getTowerTraitVfxState(t);s.elapsed+=dt;s.attackLine=Math.max(0,s.attackLine-realDt);s.stamp=Math.max(0,s.stamp-realDt);s.afterimage=Math.max(0,s.afterimage-realDt);s.pulse=Math.max(0,s.pulse-dt);s.chronoBoost=Math.max(0,s.chronoBoost-dt);if(getSettings().lowEffects){clearTowerTraitVfx(t);return;}
 if(id==="endless-fortune"){s.twinkleTimer-=dt;if(s.twinkleTimer<=0){s.twinkleTimer=1.7;spawnTowerTraitParticle(t,c,"twinkle",{x:t.x+(Math.random()-.5)*34,y:t.y+5+(Math.random()-.5)*8,life:.034,size:2,color:"#FFF3B5"});}}
 else if(id==="gilded"){s.coinTimer-=dt;if(s.coinTimer<=0){s.coinTimer=2.5;spawnTowerTraitParticle(t,c,"coin",{x:t.x-5,y:t.y-18,life:.65,size:3,vy:-24});spawnTowerTraitParticle(t,c,"coin",{x:t.x+5,y:t.y-20,life:.7,size:3,vy:-29,color:"#FFF0A6"});}}
 else if(id==="rift-ascendant"){s.shardTimer-=dt;if(s.shardTimer<=0){s.shardTimer=1.45;spawnTowerTraitParticle(t,c,"shard",{x:t.x+(Math.random()-.5)*34,y:t.y-25,life:.85,size:3,vx:(Math.random()-.5)*9,vy:-13});}if(s.elapsed>=8){s.elapsed=0;s.pulse=.28;}}
 else if(id==="titans-dominion"){s.dustTimer-=dt;if(s.dustTimer<=0){s.dustTimer=2.1;spawnTowerTraitParticle(t,c,"dust",{x:t.x+(Math.random()-.5)*38,y:t.y-57,life:.42,size:2,vx:(Math.random()-.5)*8,vy:-10,color:"#B59A70"});}}
 });}
function drawPixelSegment(x1,y1,x2,y2,color,width=1){let x=Math.round(x1),y=Math.round(y1),ex=Math.round(x2),ey=Math.round(y2),dx=Math.abs(ex-x),sx=x<ex?1:-1,dy=-Math.abs(ey-y),sy=y<ey?1:-1,err=dx+dy;ctx.fillStyle=color;while(true){ctx.fillRect(x-Math.floor(width/2),y-Math.floor(width/2),width,width);if(x===ex&&y===ey)break;const e=2*err;if(e>=dy){err+=dy;x+=sx;}if(e<=dx){err+=dx;y+=sy;}}}
function drawPixelRing(x,y,r,color,count=20,size=2){ctx.fillStyle=color;for(let i=0;i<count;i++){const a=i/count*Math.PI*2;ctx.fillRect(Math.round(x+Math.cos(a)*r),Math.round(y+Math.sin(a)*r*.42),size,size);}}
function drawTraitColorblindMark(t,c){if(!getSettings().colorblindMode)return;const x=Math.round(t.x+31),y=Math.round(t.y+4);ctx.save();ctx.fillStyle=c.highlight||c.color;if(c.shape==="diamond"){ctx.fillRect(x+2,y,2,2);ctx.fillRect(x+1,y+1,4,2);ctx.fillRect(x+2,y+3,2,2);}else if(c.shape==="circle"){ctx.fillRect(x+1,y,3,1);ctx.fillRect(x,y+1,1,3);ctx.fillRect(x+4,y+1,1,3);ctx.fillRect(x+1,y+4,3,1);}else if(c.shape==="coin"){ctx.fillRect(x,y,5,5);ctx.fillStyle="#332A1B";ctx.fillRect(x+2,y+1,1,3);ctx.fillRect(x+1,y+2,3,1);}else if(c.shape==="shard"){ctx.fillRect(x+2,y,2,2);ctx.fillRect(x+1,y+2,3,2);ctx.fillRect(x,y+4,2,2);}else if(c.shape==="square"){ctx.fillRect(x,y,5,1);ctx.fillRect(x,y+1,1,4);ctx.fillRect(x+4,y+1,1,4);ctx.fillRect(x,y+4,5,1);}else{ctx.fillRect(x+2,y,1,5);ctx.fillRect(x,y+2,5,1);}ctx.restore();}
function getTraitOutlineCanvas(image,sx,sy,sw,sh,w,h,c){if(!image||!image.complete||!image.naturalWidth)return null;const n=c.outlineSize||1,key=[image.src,sx,sy,sw,sh,w,h,c.outline,n].join("|");if(towerTraitVfxOutlineCache.has(key))return towerTraitVfxOutlineCache.get(key);try{const source=document.createElement("canvas");source.width=w+n*2;source.height=h+n*2;const sc=source.getContext("2d",{willReadFrequently:true});sc.imageSmoothingEnabled=false;sc.drawImage(image,sx,sy,sw,sh,n,n,w,h);const px=sc.getImageData(0,0,source.width,source.height).data,out=document.createElement("canvas");out.width=source.width;out.height=source.height;const oc=out.getContext("2d"),im=oc.createImageData(out.width,out.height),rgb=c.outline.match(/[0-9a-f]{2}/gi).slice(0,3).map(v=>parseInt(v,16));for(let y=0;y<source.height;y++)for(let x=0;x<source.width;x++){const k=(y*source.width+x)*4;if(px[k+3]>20)continue;let edge=false;for(let oy=-n;oy<=n&&!edge;oy++)for(let ox=-n;ox<=n;ox++){if(!ox&&!oy)continue;const nx=x+ox,ny=y+oy;if(nx>=0&&ny>=0&&nx<source.width&&ny<source.height&&px[(ny*source.width+nx)*4+3]>20){edge=true;break;}}if(edge){im.data[k]=rgb[0];im.data[k+1]=rgb[1];im.data[k+2]=rgb[2];im.data[k+3]=255;}}oc.putImageData(im,0,0);if(towerTraitVfxOutlineCache.size>=120)towerTraitVfxOutlineCache.delete(towerTraitVfxOutlineCache.keys().next().value);towerTraitVfxOutlineCache.set(key,out);return out;}catch(e){return null;}}
function drawTowerTraitSpriteOutline(t,trait,image,sx=0,sy=0,sw=0,sh=0,dx=t.x-38,dy=t.y-84,w=76,h=88){if(getSettings().disableTraitEffects)return;const c=trait&&TOWER_TRAIT_VFX_CONFIG[trait.id];if(!c||(c.economyOnly&&!towerTypes[t.type]?.economy)||(!c.economyOnly&&towerTypes[t.type]?.economy))return;const out=getTraitOutlineCanvas(image,sx,sy,sw,sh,w,h,c);ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=getSettings().lowEffects ? .9 : (c.rarity==="MYTHIC" ? .94 : .72);if(out)ctx.drawImage(out,Math.round(dx-(c.outlineSize||1)),Math.round(dy-(c.outlineSize||1)));else{ctx.strokeStyle=c.outline;ctx.lineWidth=c.outlineSize||1;ctx.strokeRect(Math.round(dx)-1,Math.round(dy)-1,Math.round(w)+2,Math.round(h)+2);}ctx.restore();}
function drawTowerTraitGroundVfx(t,trait){if(getSettings().disableTraitEffects)return;const c=trait&&TOWER_TRAIT_VFX_CONFIG[trait.id];if(!c||getSettings().lowEffects||(c.economyOnly&&!towerTypes[t.type]?.economy)||(!c.economyOnly&&towerTypes[t.type]?.economy))return;const s=getTowerTraitVfxState(t),x=Math.round(t.x),y=Math.round(t.y+7);ctx.save();if(trait.id==="endless-fortune"){for(let i=0;i<3;i++){const a=s.elapsed*1.1+i*Math.PI*2/3;ctx.fillStyle=c.color;ctx.fillRect(Math.round(x+Math.cos(a)*22),Math.round(y+Math.sin(a)*8),2,2);}}if(trait.id==="rift-ascendant"){if(Math.floor(s.elapsed*8)%3!==0){drawPixelSegment(x-15,y+2,x-7,y+6,c.color);drawPixelSegment(x-7,y+6,x-3,y+1,c.highlight);drawPixelSegment(x+3,y+3,x+10,y+7,c.color);drawPixelSegment(x+10,y+7,x+16,y+2,c.highlight);}if(s.pulse>0)drawPixelRing(x,y+1,18+(1-s.pulse/.28)*9,c.highlight,24,2);}if(trait.id==="chronoheart"){for(let i=0;i<12;i++){const a=i/12*Math.PI*2;drawPixelSegment(x+Math.cos(a)*18,y+Math.sin(a)*7,x+Math.cos(a)*21,y+Math.sin(a)*9,c.color,1);}}ctx.restore();}
function drawTowerTraitOverlayVfx(t,trait){if(getSettings().disableTraitEffects)return;const c=trait&&TOWER_TRAIT_VFX_CONFIG[trait.id];if(!c||(c.economyOnly&&!towerTypes[t.type]?.economy)||(!c.economyOnly&&towerTypes[t.type]?.economy))return;const s=getTowerTraitVfxState(t),x=Math.round(t.x),y=Math.round(t.y);ctx.save();ctx.imageSmoothingEnabled=false;if(getSettings().lowEffects){drawTraitColorblindMark(t,c);ctx.restore();return;}
 if(trait.id==="sovereign-might"){const p=(s.elapsed%3)/3;ctx.fillStyle="#FFF0A6";ctx.fillRect(x-34+Math.round(p*68),y-84,2,2);}
 else if(trait.id==="gilded"){ctx.fillStyle="#E6B944";ctx.fillRect(x-23,y-74,46,1);ctx.fillStyle="#FFF0A6";ctx.fillRect(x-8,y-75,16,1);}
 else if(trait.id==="rift-ascendant"){ctx.fillStyle=c.highlight;ctx.fillRect(x-38,y-84,1,88);ctx.fillRect(x+37,y-84,1,88);if(s.attackLine>0&&s.attackTarget)drawPixelSegment(x,y-34,s.attackTarget.x,s.attackTarget.y,c.highlight,1);}
 else if(trait.id==="titans-dominion"){const bob=Math.round(Math.sin(s.elapsed*2)*2);ctx.fillStyle="#80602D";ctx.fillRect(x-27,y-64+bob,6,6);ctx.fillRect(x+21,y-64-bob,6,6);ctx.fillStyle=c.highlight;ctx.fillRect(x-26,y-63+bob,2,2);ctx.fillRect(x+22,y-63-bob,2,2);if(s.stamp>0){ctx.fillStyle=c.color;ctx.fillRect(x-9,y+8,18,1);ctx.fillRect(x-9,y+8,1,5);ctx.fillRect(x+8,y+8,1,5);ctx.fillRect(x-12,y+13,2,2);ctx.fillRect(x+10,y+14,2,2);}}
 else if(trait.id==="chronoheart"){const hy=y-101-Math.round((Math.sin(s.elapsed*4)+1)*.5*2);ctx.fillStyle=c.color;ctx.fillRect(x-5,hy,4,3);ctx.fillRect(x+2,hy,4,3);ctx.fillRect(x-8,hy+3,17,4);ctx.fillRect(x-6,hy+7,13,3);ctx.fillRect(x-3,hy+10,7,2);ctx.fillStyle=c.highlight;ctx.fillRect(x-1,hy+3,3,3);ctx.fillRect(x-1,hy+9,2,2);const speed=s.chronoBoost>0?5.8:2.2;for(let i=0;i<3;i++){const a=s.elapsed*speed+i*Math.PI*2/3;ctx.fillStyle=c.color;ctx.fillRect(Math.round(x+Math.cos(a)*19),Math.round(y-91+Math.sin(a)*5),2,2);}if(s.afterimage>0){ctx.globalAlpha=.55;ctx.fillStyle=c.highlight;ctx.fillRect(x-40,y-77,2,30);}}
 towerTraitVfxParticles.forEach(p=>{if(p.tower!==t)return;ctx.globalAlpha=Math.max(0,Math.min(1,p.life/p.maxLife));ctx.fillStyle=p.color;if(p.kind==="shard"){ctx.fillRect(p.x,p.y,2,4);ctx.fillRect(p.x+1,p.y-1,2,2);}else if(p.kind==="income"){ctx.fillRect(p.x,p.y,p.size,p.size);ctx.fillStyle="#FFF4B0";ctx.fillRect(p.x+1,p.y+1,1,1);if(p.progress<.9){ctx.globalAlpha=1-p.progress;ctx.font="8px Arial,Helvetica,sans-serif";ctx.fillText("+"+p.value+"G",p.x-10,p.y-5);}}else if(p.kind==="twinkle"){ctx.fillRect(p.x,p.y,p.size,p.size);ctx.fillRect(p.x-1,p.y+1,1,1);}else if(p.kind==="spark"){ctx.fillRect(p.x,p.y,2,2);ctx.fillRect(p.x+2,p.y-1,1,1);}else ctx.fillRect(p.x,p.y,p.size,p.size);});
 ctx.globalAlpha=1;drawTraitColorblindMark(t,c);ctx.restore();}

const canvas = document.getElementById("battlefield");
const ctx = canvas.getContext("2d");

const deferredBattlefieldImageLoads=[];
function deferBattlefieldImage(image,source){deferredBattlefieldImageLoads.push({image,source:String(source)});}
function getDeferredTowerType(source){const path=String(source).split("?")[0];const patterns={archer:/assets\/towers\/archer(?:\/|\.png$)/,arcane:/assets\/towers\/arcane(?:\/|\.png$)/,cannon:/assets\/towers\/cannon(?:\/|\.png$)/,bank:/assets\/towers\/bank\//,skyscraper:/assets\/towers\/skyscraper\//,"goblin-camp":/assets\/towers\/goblin-camp\//,"shadow-assassin":/assets\/towers\/shadow-assassin\//,crossbowman:/assets\/towers\/crossbowman\//,"ballista-engineer":/assets\/towers\/ballista-engineer\//,pyromancer:/assets\/towers\/pyromancer\//,"vael-zhar":/assets\/towers\/vael-zhar\//};patterns["rift-walker"]=/assets\/towers\/rift-walker\//;patterns.runesmith=/assets\/towers\/runesmith\//;patterns["war-drummer"]=/assets\/towers\/war-drummer\//;return Object.keys(patterns).find(id=>patterns[id].test(path))||null;}
const battleAssetLoadReport=[];
function loadDeferredImage(entry){const {image,source}=entry;if(image.complete&&image.naturalWidth>0)return Promise.resolve(true);const started=performance.now();return new Promise(resolve=>{let settled=false;const finish=ok=>{if(settled)return;settled=true;window.clearTimeout(timeout);image.removeEventListener("load",onLoad);image.removeEventListener("error",onError);const elapsed=Math.round(performance.now()-started);battleAssetLoadReport.push({asset:source,ms:elapsed,loaded:ok});if(!ok)console.warn("[Riftbound loading] Asset failed; using fallback:",source,elapsed+"ms");else if(elapsed>1200)console.info("[Riftbound loading] Slow asset:",source,elapsed+"ms");resolve(ok);};const onLoad=()=>finish(true),onError=()=>finish(false),timeout=window.setTimeout(()=>finish(false),6000);image.addEventListener("load",onLoad,{once:true});image.addEventListener("error",onError,{once:true});image.src=source;if(image.complete)finish(image.naturalWidth>0);});}
async function loadDeferredAssets(filter,onProgress=()=>{}){const entries=deferredBattlefieldImageLoads.filter(entry=>filter(entry.source,entry));if(!entries.length){onProgress(1);return;}let next=0,completed=0;const worker=async()=>{while(next<entries.length){const entry=entries[next++];await loadDeferredImage(entry);completed++;onProgress(completed/entries.length);}};await Promise.all(Array.from({length:Math.min(8,entries.length)},worker));}
let battleLoadingTipTimer=null;const battleLoadingTips=["Support towers boost everything around them.","Use pause to plan your next placement.","Sell and re-place towers if a lane changes.","Boss waves cost more lives if they leak, so save your gold.","The Treasurer's gold bonus is strongest early.","Cards from the draft last until the end of the act.","Check the damage meter to see which towers carry."];
function updateBattleLoading(progress,message){const screen=document.getElementById("battle-loading-screen");if(!screen)return;const value=Math.max(0,Math.min(100,Math.round(progress)));screen.style.setProperty("--loading-progress",value+"%");screen.style.setProperty("--rift-growth",Math.max(.12,value/100));screen.style.setProperty("--rift-intensity",(.35+value/100*.65).toFixed(2));const status=document.getElementById("battle-loading-status"),number=document.getElementById("battle-loading-percent"),blocks=document.querySelectorAll("#battle-loading-blocks i");if(status)status.textContent=message;if(number)number.textContent=value+"%";const filled=Math.round(value/100*blocks.length);blocks.forEach((block,index)=>block.classList.toggle("filled",index<filled));}
function showBattleLoading(){const screen=document.getElementById("battle-loading-screen");if(!screen)return;screen.dataset.region=currentRun?.raid?"raid":["verdant","ashen","frostbound","hollow"][Math.max(0,Math.min(3,(currentRun?.area||1)-1))];const title=document.getElementById("battle-loading-title");if(title)title.textContent=currentRun?.raid?("THE DROWNED THRONE · ACT "+currentRun.raid.stage):((areas[currentRun.area-1]?.name||"VERDANT WOODS").toUpperCase()+" · ACT "+(currentRun.storyAct||1));const tip=document.getElementById("battle-loading-tip");if(tip)tip.textContent="TIP: "+battleLoadingTips[0];let tipIndex=0;if(battleLoadingTipTimer)window.clearInterval(battleLoadingTipTimer);battleLoadingTipTimer=window.setInterval(()=>{tipIndex=(tipIndex+1)%battleLoadingTips.length;if(tip)tip.textContent="TIP: "+battleLoadingTips[tipIndex];},4500);screen.hidden=false;updateBattleLoading(0,"Opening the Rift...");}
function hideBattleLoading(){const screen=document.getElementById("battle-loading-screen");if(screen)screen.hidden=true;if(battleLoadingTipTimer)window.clearInterval(battleLoadingTipTimer);battleLoadingTipTimer=null;}
async function runBattleLoadingPhase(label,start,end,loader){const started=performance.now();updateBattleLoading(start,label);await loader(fraction=>updateBattleLoading(start+(end-start)*fraction,label));updateBattleLoading(end,label);const elapsed=Math.round(performance.now()-started);if(elapsed>1200)console.info("[Riftbound loading] "+label+" took "+(elapsed/1000).toFixed(1)+"s");}
async function loadCurrentBattleAssets(){battleAssetLoadReport.length=0;const loadStarted=performance.now();const mapSource=currentRun?.raid?"assets/maps/raid-vael-dominion/vael-raid-background.webp":areaBackgrounds[String(currentRun?.area||1)];const mapStarted=performance.now();const mapLoader=currentRun?.raid?ensureRaidMapLoaded():ensureAreaBackgroundLoaded(currentRun?.area||1);await runBattleLoadingPhase("Preparing battlefield...",10,40,async progress=>{let mapDone=false,fortressDone=false;const mapPromise=Promise.resolve(mapLoader).then(loaded=>{console.info("[Riftbound loading] Map result:",{asset:mapSource,seconds:((performance.now()-mapStarted)/1000).toFixed(2),loaded});mapDone=true;progress((mapDone?0.65:0)+(fortressDone?0.35:0));});const fortressPromise=loadDeferredAssets(source=>source.startsWith("assets/fortress/"),fraction=>{fortressDone=fraction>=1;progress((mapDone?0.65:0)+fraction*0.35);});await Promise.all([mapPromise,fortressPromise]);});const team=window.getRiftboundTowerTeamInstances?.()||[];const towerIds=new Set([...team.map(unit=>unit?.towerId),...(currentRun?.towers||[]).map(tower=>tower?.type)].filter(Boolean));if(!towerIds.size)towerIds.add("archer");const enemySources=getCurrentBattleEnemySpriteSources();const commander=String(getRunCommanderId()||"warden").toLowerCase();const requiredBattleAsset=source=>towerIds.has(getDeferredTowerType(source))||enemySources.has(source.split("?")[0])||(source.startsWith("assets/commanders/"+commander+"/")&&!source.toLowerCase().includes("portrait"));await runBattleLoadingPhase("Preparing your equipped units and this stage's enemies...",40,95,async progress=>loadDeferredAssets(requiredBattleAsset,progress));const elapsed=Math.round(performance.now()-loadStarted);const failed=battleAssetLoadReport.filter(item=>!item.loaded);const slow=battleAssetLoadReport.filter(item=>item.ms>1200).sort((a,b)=>b.ms-a.ms);console.info("[Riftbound loading] Battle asset summary:",{totalSeconds:(elapsed/1000).toFixed(2),requested:battleAssetLoadReport.length,failed:failed.length,slow:slow.length,slowest:slow.slice(0,8),failures:failed});updateBattleLoading(100,"Ready!");await new Promise(resolve=>window.setTimeout(resolve,220));}

// Keep canvas typography responsive independently of the fixed 960x540 game world.
// The battlefield dimensions and gameplay coordinates remain unchanged.
function getCanvasTextScale(){
  const viewportWidth=Math.max(320,window.innerWidth||document.documentElement.clientWidth||960);
  return Math.min(1.2,Math.max(.95,.9+viewportWidth/6400));
}
function canvasFont(size,family="Pixelify Sans",weight="bold"){
  return `${weight} ${(size*getCanvasTextScale()).toFixed(2)}px ${family}`;
}

// Each story realm has its own standalone pixel-art map.
const areaBackgrounds = {
  1: "assets/maps/verdant-reach/694113DC-F5EF-4E35-9A67-CF7714E3AE8F.png?v=story1-map-1",
  2: "assets/maps/ashen-wastes/Mapa pixel art de fortaleza volcánica.png?v=ashen-wastes-map-2",
  3: "assets/maps/frostbound-expanse/BE8371FF-F43A-4084-8936-4D476EB41552.png?v=frostbound-map-BE8371FF",
  4: "assets/maps/hollow-crown/0059A546-C38F-40A5-9553-638C7B07B9E0.png?v=hollow-crown-map-0059A546"
};
const backgroundImages = Object.fromEntries(Object.keys(areaBackgrounds).map(area=>[area,new Image()]));
const requestedAreaBackgrounds=new Set();
const loadedAreaBackgrounds=new Set();
const areaBackgroundAttempts=new Map();
const areaBackgroundPromises=new Map();
function ensureAreaBackgroundLoaded(area){const key=String(area),image=backgroundImages[key],source=areaBackgrounds[key];if(!image||!source)return Promise.resolve(false);if(loadedAreaBackgrounds.has(key))return Promise.resolve(true);if(areaBackgroundPromises.has(key))return areaBackgroundPromises.get(key);const attempt=(areaBackgroundAttempts.get(key)||0)+1;areaBackgroundAttempts.set(key,attempt);requestedAreaBackgrounds.add(key);const promise=new Promise(resolve=>{let settled=false,timeout;const finish=ok=>{if(settled)return;settled=true;window.clearTimeout(timeout);requestedAreaBackgrounds.delete(key);if(ok){loadedAreaBackgrounds.add(key);if(currentRun&&!currentRun.raid&&currentRun.area===Number(key))drawBattlefield();resolve(true);return;}if(attempt<2)window.setTimeout(()=>{areaBackgroundPromises.delete(key);ensureAreaBackgroundLoaded(key).then(resolve);},750);else{console.warn("Riftbound map background timed out or failed after retry:",source);resolve(false);}};timeout=window.setTimeout(()=>finish(false),9000);image.onload=()=>finish(true);image.onerror=()=>finish(false);image.src=source;});areaBackgroundPromises.set(key,promise);return promise;}

// Fortress artwork: an 8-frame, 160x160 transparent idle loop.
// The standalone PNG is retained as a fallback while the sheet loads or if it fails.
const fortressAnimation = {
  frameWidth: 160,
  frameHeight: 160,
  frames: 8,
  fps: 8,
  displaySize: 128,
  image: new Image(),
  fallback: new Image()
};
fortressAnimation.image.onload = () => { if (currentRun) drawBattlefield(); };
fortressAnimation.image.onerror = () => console.warn("Riftbound fortress animation could not be loaded.");
fortressAnimation.fallback.onload = () => { if (currentRun) drawBattlefield(); };
fortressAnimation.fallback.onerror = () => console.warn("Riftbound fortress fallback image could not be loaded.");
deferBattlefieldImage(fortressAnimation.image,"assets/fortress/fortress-animation.png");
deferBattlefieldImage(fortressAnimation.fallback,"assets/fortress/fortress.png");

// Native-resolution pixel-art sprite sheets, generated once per commander.
const commanderSprites = window.RiftboundCommanderSprites;
const commanderFrameWidth=commanderSprites.frameWidth;
const commanderFrameHeight=commanderSprites.frameHeight;
const commanderIdleFrames=commanderSprites.idleFrames;
const commanderCastFrames=commanderSprites.castFrames;

// The Warden uses the uploaded in-game character model; other commanders retain
// their existing procedural sprites until their dedicated art is available.
const wardenModelImage = new Image();
wardenModelImage.onload = () => { if (currentRun) drawBattlefield(); };
wardenModelImage.onerror = () => console.warn("The Warden model could not be loaded.");
deferBattlefieldImage(wardenModelImage,"assets/commanders/warden/Caballero%20pixelado%20con%20escudo%20dorado.png");
const wardenIdleImage=new Image(),wardenPortraitImage=new Image(),wardenBarrierImage=new Image(),wardenHudPassiveImage=new Image();
const wardenIdleFrameBounds=[],wardenHudIconCanvas=document.createElement("canvas"),wardenHealthTextureCanvas=document.createElement("canvas");
let wardenHudArtReady=false;
function scanWardenIdleFrames(){
  wardenIdleFrameBounds.length=0;
  if(!wardenIdleImage.naturalWidth||!wardenIdleImage.naturalHeight)return;
  const scan=document.createElement("canvas"),frameWidth=wardenIdleImage.naturalWidth/4;
  scan.height=wardenIdleImage.naturalHeight;
  const scanCtx=scan.getContext("2d",{willReadFrequently:true});
  for(let frame=0;frame<4;frame++){
    const sx=Math.floor(frame*frameWidth),sw=Math.floor((frame+1)*frameWidth)-sx;
    scan.width=sw;scanCtx.clearRect(0,0,sw,scan.height);
    scanCtx.drawImage(wardenIdleImage,sx,0,sw,scan.height,0,0,sw,scan.height);
    const pixels=scanCtx.getImageData(0,0,sw,scan.height).data;
    let minX=sw,minY=scan.height,maxX=-1,maxY=-1;
    for(let y=0;y<scan.height;y++)for(let x=0;x<sw;x++)if(pixels[(y*sw+x)*4+3]>24){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    wardenIdleFrameBounds.push(maxX>=minX?{x:sx+minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}:{x:sx,y:0,w:sw,h:scan.height});
  }
  if(currentRun)drawBattlefield();
}
wardenIdleImage.onload=scanWardenIdleFrames;
wardenIdleImage.onerror=()=>console.warn("The Warden idle sheet could not be loaded.");
deferBattlefieldImage(wardenIdleImage,"assets/commanders/warden/warden_idle_sheet.png");
deferBattlefieldImage(wardenPortraitImage,"assets/commanders/warden/warden_portrait.png");
wardenBarrierImage.onload=()=>{if(currentRun)drawBattlefield();};
wardenBarrierImage.onerror=()=>console.warn("The Warden barrier artwork could not be loaded.");
deferBattlefieldImage(wardenBarrierImage,"assets/commanders/warden/iron_bastion_barrier.png");
wardenHudPassiveImage.onload=()=>{
  const half=Math.floor(wardenHudPassiveImage.naturalWidth/2);
  wardenHudIconCanvas.width=half;wardenHudIconCanvas.height=wardenHudPassiveImage.naturalHeight;
  wardenHealthTextureCanvas.width=wardenHudPassiveImage.naturalWidth-half;wardenHealthTextureCanvas.height=wardenHudPassiveImage.naturalHeight;
  wardenHudIconCanvas.getContext("2d").drawImage(wardenHudPassiveImage,0,0,half,wardenHudPassiveImage.naturalHeight,0,0,half,wardenHudPassiveImage.naturalHeight);
  wardenHealthTextureCanvas.getContext("2d").drawImage(wardenHudPassiveImage,half,0,wardenHudPassiveImage.naturalWidth-half,wardenHudPassiveImage.naturalHeight,0,0,wardenHudPassiveImage.naturalWidth-half,wardenHudPassiveImage.naturalHeight);
  wardenHudArtReady=true;if(currentRun)drawBattlefield();
};
wardenHudPassiveImage.onerror=()=>console.warn("The Warden HUD/passive artwork could not be loaded.");
deferBattlefieldImage(wardenHudPassiveImage,"assets/commanders/warden/warden_hud_and_passive.png");

const arcanistIdleImage=new Image(),arcanistRiftImage=new Image(),arcanistHudIconImage=new Image();
const arcanistIdleFrameBounds=[];
function scanArcanistIdleFrames(){
  arcanistIdleFrameBounds.length=0;
  if(!arcanistIdleImage.naturalWidth||!arcanistIdleImage.naturalHeight)return;
  const frameWidth=arcanistIdleImage.naturalWidth/4,scan=document.createElement("canvas"),scanCtx=scan.getContext("2d",{willReadFrequently:true});
  scan.height=arcanistIdleImage.naturalHeight;
  for(let frame=0;frame<4;frame++){
    const sx=Math.floor(frame*frameWidth),sw=Math.floor((frame+1)*frameWidth)-sx;
    scan.width=sw;scanCtx.clearRect(0,0,sw,scan.height);scanCtx.drawImage(arcanistIdleImage,sx,0,sw,scan.height,0,0,sw,scan.height);
    const pixels=scanCtx.getImageData(0,0,sw,scan.height).data;
    let minX=sw,minY=scan.height,maxX=-1,maxY=-1;
    for(let y=0;y<scan.height;y++)for(let x=0;x<sw;x++)if(pixels[(y*sw+x)*4+3]>24){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    arcanistIdleFrameBounds.push(maxX>=minX?{x:sx+minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}:{x:sx,y:0,w:sw,h:scan.height});
  }
  if(currentRun)drawBattlefield();
}
arcanistIdleImage.onload=scanArcanistIdleFrames;
arcanistIdleImage.onerror=()=>console.warn("The Arcanist idle sheet could not be loaded; using the procedural fallback.");
deferBattlefieldImage(arcanistIdleImage,"assets/commanders/arcanist/arcanist_idle_sheet.png");
arcanistRiftImage.onload=()=>{if(currentRun)drawBattlefield();};
arcanistRiftImage.onerror=()=>console.warn("The Arcanist Rift Surge artwork could not be loaded; using the procedural effect.");
deferBattlefieldImage(arcanistRiftImage,"assets/commanders/arcanist/rift_surge_effect.png");
arcanistHudIconImage.onload=()=>updateCommanderAbilityButton();
arcanistHudIconImage.onerror=()=>console.warn("The Arcanist HUD icon could not be loaded.");
deferBattlefieldImage(arcanistHudIconImage,"assets/commanders/arcanist/arcanist_hud_icon.png");

// Huntmaster artwork: six individually exported transparent idle frames plus
// dedicated ability, mark and passive artwork. Failed images leave the
// existing procedural commander rendering available as a safe fallback.
const huntmasterIdleImages=Array.from({length:6},()=>new Image());
const huntmasterIdleFrameBounds=Array(6).fill(null);
const huntmasterHudIconImage=new Image();
const huntmasterMarkedPreyImage=new Image();
const huntmasterPassiveCueImage=new Image();
function scanHuntmasterIdleFrame(image,index){
  if(!image.naturalWidth||!image.naturalHeight)return;
  const scan=document.createElement("canvas");
  scan.width=image.naturalWidth;scan.height=image.naturalHeight;
  const scanCtx=scan.getContext("2d",{willReadFrequently:true});
  scanCtx.drawImage(image,0,0);
  const pixels=scanCtx.getImageData(0,0,scan.width,scan.height).data;
  let minX=scan.width,minY=scan.height,maxX=-1,maxY=-1;
  for(let y=0;y<scan.height;y++)for(let x=0;x<scan.width;x++){
    if(pixels[(y*scan.width+x)*4+3]>24){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  huntmasterIdleFrameBounds[index]=maxX>=minX?{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}:{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight};
  if(currentRun)drawBattlefield();
}
huntmasterIdleImages.forEach((image,index)=>{
  image.onload=()=>scanHuntmasterIdleFrame(image,index);
  image.onerror=()=>console.warn("Huntmaster idle frame "+(index+1)+" could not be loaded.");
  deferBattlefieldImage(image,"assets/commanders/huntmaster/huntmaster_idle_0"+(index+1)+".png");
});
huntmasterHudIconImage.onload=()=>updateCommanderAbilityButton();
huntmasterHudIconImage.onerror=()=>console.warn("Huntmaster HUD icon could not be loaded.");
deferBattlefieldImage(huntmasterHudIconImage,"assets/commanders/huntmaster/huntmaster_hud_icon.png");
huntmasterMarkedPreyImage.onerror=()=>console.warn("Huntmaster Marked Prey artwork could not be loaded; using the procedural effect.");
deferBattlefieldImage(huntmasterMarkedPreyImage,"assets/commanders/huntmaster/marked_prey_effect.png");
huntmasterPassiveCueImage.onerror=()=>console.warn("Huntmaster passive cue could not be loaded.");
deferBattlefieldImage(huntmasterPassiveCueImage,"assets/commanders/huntmaster/huntmaster_passive_cue.png");

// Treasurer artwork: six individual transparent idle frames, portrait/full-model
// fallback, Royal Decree effect and Golden Fortune passive cue.
const treasurerIdleImages=Array.from({length:6},()=>new Image());
const treasurerIdleFrameBounds=Array(6).fill(null);
const treasurerFullImage=new Image();
const treasurerHudIconImage=new Image();
const treasurerRoyalDecreeImage=new Image();
const treasurerPassiveCueImage=new Image();
function scanTreasurerIdleFrame(image,index){
  if(!image.naturalWidth||!image.naturalHeight)return;
  const scan=document.createElement("canvas");scan.width=image.naturalWidth;scan.height=image.naturalHeight;
  const scanCtx=scan.getContext("2d",{willReadFrequently:true});scanCtx.drawImage(image,0,0);
  const pixels=scanCtx.getImageData(0,0,scan.width,scan.height).data;
  let minX=scan.width,minY=scan.height,maxX=-1,maxY=-1;
  for(let y=0;y<scan.height;y++)for(let x=0;x<scan.width;x++){
    if(pixels[(y*scan.width+x)*4+3]>24){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  treasurerIdleFrameBounds[index]=maxX>=minX?{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}:{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight};
  if(currentRun)drawBattlefield();
}
treasurerIdleImages.forEach((image,index)=>{
  image.onload=()=>scanTreasurerIdleFrame(image,index);
  image.onerror=()=>console.warn("Treasurer idle frame "+(index+1)+" could not be loaded.");
  deferBattlefieldImage(image,"assets/commanders/treasurer/treasurer_idle_0"+(index+1)+".png");
});
treasurerFullImage.onload=()=>{if(currentRun)drawBattlefield();};
treasurerFullImage.onerror=()=>console.warn("The Treasurer full model could not be loaded.");
deferBattlefieldImage(treasurerFullImage,"assets/commanders/treasurer/treasurer_full.png");
treasurerHudIconImage.onload=()=>updateCommanderAbilityButton();
treasurerHudIconImage.onerror=()=>console.warn("The Treasurer HUD icon could not be loaded.");
deferBattlefieldImage(treasurerHudIconImage,"assets/commanders/treasurer/treasurer_hud_icon.png");
treasurerRoyalDecreeImage.onload=()=>{if(currentRun)drawBattlefield();};
treasurerRoyalDecreeImage.onerror=()=>console.warn("The Treasurer Royal Decree artwork could not be loaded.");
deferBattlefieldImage(treasurerRoyalDecreeImage,"assets/commanders/treasurer/royal_decree_effect.png");
treasurerPassiveCueImage.onerror=()=>console.warn("The Treasurer passive cue could not be loaded.");
deferBattlefieldImage(treasurerPassiveCueImage,"assets/commanders/treasurer/treasurer_passive_cue.png");

// Pyromancer artwork: six transparent idle frames, full-model fallback,
// Inferno ability effect and Eternal Flame passive cue.
const pyromancerIdleImages=Array.from({length:6},()=>new Image());
const pyromancerIdleFrameBounds=Array(6).fill(null);
const pyromancerFullImage=new Image();
const pyromancerHudIconImage=new Image();
const pyromancerInfernoImage=new Image();
const pyromancerPassiveCueImage=new Image();
function scanPyromancerIdleFrame(image,index){
  if(!image.naturalWidth||!image.naturalHeight)return;
  const scan=document.createElement("canvas");scan.width=image.naturalWidth;scan.height=image.naturalHeight;
  const scanCtx=scan.getContext("2d",{willReadFrequently:true});scanCtx.drawImage(image,0,0);
  const pixels=scanCtx.getImageData(0,0,scan.width,scan.height).data;
  let minX=scan.width,minY=scan.height,maxX=-1,maxY=-1;
  for(let y=0;y<scan.height;y++)for(let x=0;x<scan.width;x++){
    if(pixels[(y*scan.width+x)*4+3]>24){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  }
  pyromancerIdleFrameBounds[index]=maxX>=minX?{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}:{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight};
  if(currentRun)drawBattlefield();
}
pyromancerIdleImages.forEach((image,index)=>{
  image.onload=()=>scanPyromancerIdleFrame(image,index);
  image.onerror=()=>console.warn("Pyromancer idle frame "+(index+1)+" could not be loaded.");
  deferBattlefieldImage(image,"assets/commanders/pyromancer/pyromancer_idle_0"+(index+1)+".png");
});
pyromancerFullImage.onload=()=>{if(currentRun)drawBattlefield();};
pyromancerFullImage.onerror=()=>console.warn("The Pyromancer full model could not be loaded.");
deferBattlefieldImage(pyromancerFullImage,"assets/commanders/pyromancer/pyromancer_full.png");
pyromancerHudIconImage.onload=()=>updateCommanderAbilityButton();
pyromancerHudIconImage.onerror=()=>console.warn("The Pyromancer HUD icon could not be loaded.");
deferBattlefieldImage(pyromancerHudIconImage,"assets/commanders/pyromancer/pyromancer_hud_icon.png");
pyromancerInfernoImage.onload=()=>{if(currentRun)drawBattlefield();};
pyromancerInfernoImage.onerror=()=>console.warn("The Pyromancer Inferno artwork could not be loaded; using the canvas effect.");
deferBattlefieldImage(pyromancerInfernoImage,"assets/commanders/pyromancer/inferno_effect.png");
pyromancerPassiveCueImage.onerror=()=>console.warn("The Pyromancer passive cue could not be loaded.");
deferBattlefieldImage(pyromancerPassiveCueImage,"assets/commanders/pyromancer/pyromancer_passive_cue.png");


// Pyromancer tower animation assets.
const pyromancerTowerAnimation={idle:Array.from({length:4},()=>new Image()),attack:Array.from({length:6},()=>new Image()),projectile:Array.from({length:9},()=>new Image()),impact:Array.from({length:10},()=>new Image()),idleFps:6,attackFps:12,releaseFrame:4,projectileFps:18,impactFps:24};

// Ballista Engineer: frame-based tower and siege-bolt effects.
const ballistaEngineerAnimation={idle:Array.from({length:4},()=>new Image()),attack:Array.from({length:4},()=>new Image()),projectile:Array.from({length:10},()=>new Image()),impact:Array.from({length:10},()=>new Image()),idleFps:5,attackFps:12,releaseFrame:2,projectileFps:18,impactFps:24};
const ballistaEngineerArt=new Image();ballistaEngineerArt.onerror=()=>console.warn("Ballista Engineer standalone artwork failed to load.");deferBattlefieldImage(ballistaEngineerArt,"assets/towers/ballista-engineer/ballista_engineer.png?v=ballista-engineer-1");
[["idle",ballistaEngineerAnimation.idle],["attack",ballistaEngineerAnimation.attack],["projectile",ballistaEngineerAnimation.projectile],["impact",ballistaEngineerAnimation.impact]].forEach(([kind,frames])=>frames.forEach((image,index)=>{image.onload=()=>{if(currentRun)drawBattlefield();};image.onerror=()=>console.warn("Ballista Engineer "+kind+" frame "+(index+1)+" failed to load.");deferBattlefieldImage(image,"assets/towers/ballista-engineer/"+kind+"_"+String(index+1).padStart(2,"0")+".png?v=ballista-engineer-1");}));
[["idle",pyromancerTowerAnimation.idle,"idle_"],["attack",pyromancerTowerAnimation.attack,"attack_"],["projectile",pyromancerTowerAnimation.projectile,"projectile_"],["impact",pyromancerTowerAnimation.impact,"impact_"]].forEach(([kind,frames,prefix])=>frames.forEach((image,index)=>{image.onload=()=>{if(currentRun)drawBattlefield();};image.onerror=()=>console.warn("Pyromancer "+kind+" frame "+(index+1)+" failed to load.");deferBattlefieldImage(image,"assets/towers/pyromancer/"+prefix+String(index+1).padStart(2,"0")+".png?v=pyromancer-tower-assets-5");}));
 
// Rift Walker animation assets.
const riftWalkerAnimation={idle:Array.from({length:6},()=>new Image()),attack:Array.from({length:6},()=>new Image()),portal:Array.from({length:8},()=>new Image()),impact:Array.from({length:8},()=>new Image()),idleFps:6,attackFps:12};
[["idle",riftWalkerAnimation.idle],["attack",riftWalkerAnimation.attack],["portal",riftWalkerAnimation.portal],["impact",riftWalkerAnimation.impact]].forEach(([kind,frames])=>frames.forEach((image,index)=>{image.onload=()=>{if(currentRun)drawBattlefield();};image.onerror=()=>console.warn("Rift Walker "+kind+" frame "+(index+1)+" failed to load.");deferBattlefieldImage(image,"assets/towers/rift-walker/"+kind+"_"+String(index+1).padStart(2,"0")+".png?v=rift-walker-assets-2");}));

// Necromancer artwork: six idle frames, full model, HUD icon, ability art and wraith.
const necromancerIdleImages=Array.from({length:6},()=>new Image()),necromancerIdleFrameBounds=Array(6).fill(null);
const necromancerFullImage=new Image(),necromancerHudIconImage=new Image(),necromancerRaiseFallenImage=new Image(),necromancerPassiveCueImage=new Image(),spectralWraithImage=new Image();
function scanNecromancerIdleFrame(image,index){
  if(!image.naturalWidth||!image.naturalHeight)return;
  const scan=document.createElement("canvas");scan.width=image.naturalWidth;scan.height=image.naturalHeight;
  const scanCtx=scan.getContext("2d",{willReadFrequently:true});scanCtx.drawImage(image,0,0);
  const pixels=scanCtx.getImageData(0,0,scan.width,scan.height).data;let minX=scan.width,minY=scan.height,maxX=-1,maxY=-1;
  for(let y=0;y<scan.height;y++)for(let x=0;x<scan.width;x++)if(pixels[(y*scan.width+x)*4+3]>24){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  necromancerIdleFrameBounds[index]=maxX>=minX?{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1}:{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight};
  if(currentRun)drawBattlefield();
}
necromancerIdleImages.forEach((image,index)=>{image.onload=()=>scanNecromancerIdleFrame(image,index);image.onerror=()=>console.warn("Necromancer idle frame "+(index+1)+" failed to load.");deferBattlefieldImage(image,"assets/commanders/necromancer/necromancer_idle_0"+(index+1)+".png");});
necromancerFullImage.onload=()=>{if(currentRun)drawBattlefield();};deferBattlefieldImage(necromancerFullImage,"assets/commanders/necromancer/necromancer_full.png");
necromancerHudIconImage.onload=()=>updateCommanderAbilityButton();deferBattlefieldImage(necromancerHudIconImage,"assets/commanders/necromancer/necromancer_hud_icon.png");
necromancerRaiseFallenImage.onload=()=>{if(currentRun)drawBattlefield();};deferBattlefieldImage(necromancerRaiseFallenImage,"assets/commanders/necromancer/raise_the_fallen_effect.png");
deferBattlefieldImage(necromancerPassiveCueImage,"assets/commanders/necromancer/necromancer_passive_cue.png");
spectralWraithImage.onload=()=>{if(currentRun)drawBattlefield();};deferBattlefieldImage(spectralWraithImage,"assets/commanders/necromancer/spectral_wraith.png");

// Pixel-art tower sprites. Missing files safely fall back to the original canvas drawings.
const towerSpritePaths = {
  archer: "assets/towers/archer.png",
  arcane: "assets/towers/arcane.png",
  cannon: "assets/towers/cannon.png",
  bank: "assets/towers/bank/bank_preview.png?v=tower-art-5",
  skyscraper: "assets/towers/skyscraper/skyscraper_preview.png?v=tower-art-5",
  "goblin-camp": "assets/towers/goblin-camp/goblin_camp_preview.png?v=goblin-camp-art-2"
};
const towerSprites = {};
Object.entries(towerSpritePaths).forEach(([type, source]) => {
  const sprite = new Image();
  sprite.onload = () => { if (currentRun) drawBattlefield(); };
  deferBattlefieldImage(sprite,source);
  towerSprites[type] = sprite;
});
const vaelZharSpriteImages = { normal: new Image(), evolved: new Image() };
vaelZharSpriteImages.normal.onload = () => { if (currentRun) drawBattlefield(); };
vaelZharSpriteImages.evolved.onload = () => { if (currentRun) drawBattlefield(); };
deferBattlefieldImage(vaelZharSpriteImages.normal,"assets/towers/vael-zhar/vael_zhar_unevolved.png?v=vael-zhar-hotbar-art-2");
deferBattlefieldImage(vaelZharSpriteImages.evolved,"assets/towers/vael-zhar/vael_zhar_evolved.png?v=vael-zhar-hotbar-art-2");

// Animated enemy sprite sheets. Each sheet contains eight 96x96 walk frames.

const newTowerAnimations={};
[
  ["bank","assets/towers/bank/bank_idle_sheet.png?v=tower-art-5"],
  ["skyscraper","assets/towers/skyscraper/skyscraper_idle_sheet.png?v=tower-art-5"]
].forEach(([type,src])=>{
  const image=new Image();
  image.onload=()=>{if(currentRun)drawBattlefield();};
  image.onerror=()=>console.warn("Tower animation failed to load:",src);
  deferBattlefieldImage(image,src);
  newTowerAnimations[type]={frameWidth:96,frameHeight:112,frames:8,fps:8,image};
});

// Runesmith uses eight separately uploaded 96x112 transparent idle frames.
const runesmithAnimation={frameWidth:96,frameHeight:112,frames:8,fps:8,images:Array.from({length:8},(_,index)=>{
  const file="idle_"+String(index+1).padStart(2,"0")+".png",image=new Image();
  image.onload=()=>{if(currentRun)drawBattlefield();};
  image.onerror=()=>console.warn("Runesmith idle frame failed to load:",file);
  deferBattlefieldImage(image,"assets/towers/runesmith/"+file);return image;
})};

// War Drummer uses individual transparent frames for idle, strike and support cues.
function createWarDrummerFrames(prefix,count){
  return Array.from({length:count},(_,index)=>{
    const file=prefix+"_"+String(index+1).padStart(2,"0")+".png",image=new Image();
    image.onload=()=>{if(currentRun)drawBattlefield();};
    image.onerror=()=>console.warn("War Drummer asset failed to load:",file);
    deferBattlefieldImage(image,"assets/towers/war-drummer/"+file);return image;
  });
}
const warDrummerAnimation={frameWidth:96,frameHeight:112,idleFps:8,attackFps:12,attackFrameOrder:[0,1,2,5],
  idle:createWarDrummerFrames("idle",8),attack:createWarDrummerFrames("attack",6),
  shockwave:createWarDrummerFrames("shockwave",4),musicalImpact:createWarDrummerFrames("musical_impact",4),
  speedLines:createWarDrummerFrames("speed_lines",4)
};

// Shadow Assassin animation set: all character strips use 96x112 frames.
const shadowAssassinAnimation={frameWidth:96,frameHeight:112,
  idle:{frames:8,fps:8,image:new Image()},
  attack:{frames:8,fps:12,image:new Image()},
  critical:{frames:8,fps:14,image:new Image()}
};
Object.entries({idle:"shadow_assassin_idle_sheet.png",attack:"shadow_assassin_attack_sheet.png",critical:"shadow_assassin_critical_attack_sheet.png"}).forEach(([name,file])=>{
  const animation=shadowAssassinAnimation[name];
  animation.image.onload=()=>{if(currentRun)drawBattlefield();};
  animation.image.onerror=()=>console.warn("Shadow Assassin "+name+" artwork failed to load:",file);
  deferBattlefieldImage(animation.image,"assets/towers/shadow-assassin/"+file);
});

const enemySpriteFamilies = {
  riftling: "riftling",
  brute: "brute",
  riftwing: "winged",
  goblin: "goblin",
  treant: "treant",
  "hollow-bear": "raids/hollow-bear",
  "rift-alpha": "beast",
  "ash-colossus": "raids/ash-colossus",
  "goblin-warlord": "goblin",
  "frost-wyrm": "winged",
  "riftbound-knight": "raids/riftbound-knight",
  "briar-stalker": "raids/briar-stalker",
  "cinder-revenant": "raids/cinder-revenant",
  "glacier-wraith": "raids/glacier-wraith",
  "cinder-revenant-boss": "raids/cinder-revenant",
  "glacier-wraith-boss": "raids/glacier-wraith"
};
const enemySpriteImages = {};
[...new Set(Object.values(enemySpriteFamilies))].forEach(family => {
  const sprite = new Image();
  sprite.onload = () => { if (currentRun) drawBattlefield(); };
  sprite.onerror = () => console.warn("Riftbound enemy sprite could not be loaded:", family);
  deferBattlefieldImage(sprite,`assets/enemies/${family}_walk.svg`);
  enemySpriteImages[family] = sprite;
});
function getCurrentBattleEnemyTypes(){if(!currentRun)return[];if(currentRun.raid){const pools={1:["briar-stalker","riftwing","riftling"],2:["cinder-revenant","brute","goblin"],3:["glacier-wraith","riftwing","goblin"]};return [...(pools[currentRun.raid.stage]||[]),currentRun.raid.boss||"riftbound-knight"];}const pools={1:["briar-stalker","brute","riftling"],2:["brute","goblin","riftling"],3:["riftwing","goblin","brute"],4:["riftwing","brute","riftling"]};return [...(pools[currentRun.area]||[]),currentRun.actBoss?.id||currentRun.encounter?.bossId].filter(Boolean);}
function getCurrentBattleEnemySpriteSources(){const families=new Set(getCurrentBattleEnemyTypes().map(type=>enemySpriteFamilies[type]).filter(Boolean));return new Set([...families].map(family=>"assets/enemies/"+family+"_walk.svg"));}
const enemySpriteFrame = { width: 96, height: 96, frames: 8, fps: 10 };

// Archer animation sheets use the frame layout declared in assets/towers/archer/animation.json.
// The JSON describes 96x112 frames, 8 frames per horizontal sheet.
const archerAnimation = {
  frameWidth: 96,
  frameHeight: 112,
  idle: { frames: 8, fps: 8, loop: true, image: new Image() },
  attack: { frames: 8, fps: 12, loop: false, releaseFrame: 4, image: new Image() },
  arrow: new Image(),
  scaleX: 76 / 96,
  scaleY: 88 / 112
};
deferBattlefieldImage(archerAnimation.idle.image,"assets/towers/archer/archer_idle_sheet.png");
deferBattlefieldImage(archerAnimation.attack.image,"assets/towers/archer/archer_attack_sheet.png");
deferBattlefieldImage(archerAnimation.arrow,"assets/towers/archer/archer_arrow_projectile.png");
[archerAnimation.idle.image, archerAnimation.attack.image, archerAnimation.arrow].forEach(image => {
  image.onload = () => { if (currentRun) drawBattlefield(); };
});

// Arcane Tower animation sheets use the layout in assets/towers/arcane/animation.json.
const arcaneAnimation = {
  frameWidth: 96,
  frameHeight: 112,
  idle: { frames: 8, fps: 8, loop: true, image: new Image() },
  attack: { frames: 8, fps: 12, loop: false, releaseFrame: 4, image: new Image() },
  orb: { frames: 4, fps: 12, loop: true, frameWidth: 16, frameHeight: 16, image: new Image() },
  scaleX: 76 / 96,
  scaleY: 88 / 112,
  projectileOriginX: 47,
  projectileOriginY: 20
};
deferBattlefieldImage(arcaneAnimation.idle.image,"assets/towers/arcane/arcane_idle_sheet.png");
deferBattlefieldImage(arcaneAnimation.attack.image,"assets/towers/arcane/arcane_attack_sheet.png");
deferBattlefieldImage(arcaneAnimation.orb.image,"assets/towers/arcane/arcane_orb_projectile_sheet.png");
[arcaneAnimation.idle.image, arcaneAnimation.attack.image, arcaneAnimation.orb.image].forEach(image => {
  image.onload = () => { if (currentRun) drawBattlefield(); };
});

// Cannon Tower animation sheets and projectile use assets/towers/cannon/.
const cannonAnimation = {
  frameWidth: 96,
  frameHeight: 112,
  idle: { frames: 8, fps: 8, loop: true, image: new Image() },
  attack: { frames: 8, fps: 12, loop: false, releaseFrame: 2, image: new Image() },
  ball: new Image(),
  scaleX: 76 / 96,
  scaleY: 88 / 112,
  projectileOriginX: 65,
  projectileOriginY: 28,
  projectileWidth: 20,
  projectileHeight: 20
};
deferBattlefieldImage(cannonAnimation.idle.image,"assets/towers/cannon/cannon_idle_sheet.png");
deferBattlefieldImage(cannonAnimation.attack.image,"assets/towers/cannon/cannon_attack_sheet.png");
deferBattlefieldImage(cannonAnimation.ball,"assets/towers/cannon/cannon_ball_projectile.png");
[cannonAnimation.idle.image, cannonAnimation.attack.image, cannonAnimation.ball].forEach(image => {
  image.onload = () => { if (currentRun) drawBattlefield(); };
});

// Crossbowman: individual PNG frames supplied in assets/towers/crossbowman/.
const crossbowmanAnimation={idle:Array.from({length:7},()=>new Image()),attack:Array.from({length:8},()=>new Image()),bolts:Array.from({length:6},()=>new Image()),impacts:Array.from({length:4},()=>new Image()),abilities:Array.from({length:3},()=>new Image()),idleFps:7,attackFps:12,releaseFrame:3,scaleX:76/96,scaleY:88/112};
crossbowmanAnimation.idle.forEach((im,i)=>deferBattlefieldImage(im,"assets/towers/crossbowman/idle_"+String(i+1).padStart(2,"0")+".png"));
crossbowmanAnimation.attack.forEach((im,i)=>deferBattlefieldImage(im,"assets/towers/crossbowman/attack_"+String(i+1).padStart(2,"0")+".png"));
crossbowmanAnimation.bolts.forEach((im,i)=>deferBattlefieldImage(im,"assets/towers/crossbowman/bolt_"+String(i+1).padStart(2,"0")+".png"));
crossbowmanAnimation.impacts.forEach((im,i)=>deferBattlefieldImage(im,"assets/towers/crossbowman/impact_"+String(i+1).padStart(2,"0")+".png"));
crossbowmanAnimation.abilities.forEach((im,i)=>deferBattlefieldImage(im,"assets/towers/crossbowman/ability_"+String(i+1).padStart(2,"0")+".png"));
Object.values(crossbowmanAnimation).flat().filter(im=>im instanceof Image).forEach(im=>im.onload=()=>{if(currentRun)drawBattlefield();});

// Each realm route is traced independently against its own illustrated causeway.
const pathsByArea = [
  // Verdant Woods — centreline traced from the authored stone road (836×468 art -> 960×540 canvas).
  [{x:0,y:267},{x:462,y:267},{x:462,y:203},{x:738,y:203},{x:738,y:267},{x:896,y:267}],
  // Ashen Wastes — centreline traced against the actual 1628×899 volcanic map,
  // then scaled to the 960×540 battlefield. Waypoints follow the middle of
  // each rounded bend so enemies do not cut across the inside of the corners.
  [{x:0,y:259},{x:196,y:259},{x:206,y:263},{x:215,y:272},{x:222,y:286},{x:233,y:306},{x:242,y:321},{x:250,y:327},{x:413,y:327},{x:422,y:321},{x:427,y:312},{x:427,y:234},{x:427,y:222},{x:432,y:213},{x:441,y:207},{x:640,y:207},{x:649,y:210},{x:655,y:219},{x:660,y:234},{x:667,y:261},{x:674,y:285},{x:681,y:294},{x:691,y:299},{x:837,y:299},{x:849,y:295},{x:858,y:288},{x:867,y:273},{x:876,y:261},{x:870,y:258}],
  // Frostbound Kingdom — centreline traced to the new map's three straight road sections and two right-angle turns.
  [{x:0,y:152},{x:298,y:152},{x:298,y:241},{x:603,y:241},{x:603,y:342},{x:896,y:342}],
  // Hollow Crown — centreline traced to the new map (1648×899 artwork, scaled to the 960×540 battlefield). The route follows each square turn of the stone road.
  [{x:0,y:227},{x:230,y:227},{x:230,y:312},{x:495,y:312},{x:495,y:252},{x:754,y:252},{x:754,y:303},{x:880,y:303}]
];
const treesByArea = [
  [[65,75],[145,75],[290,65],[420,65],[515,75],[650,70],[820,75],[920,80],[110,445],[285,480],[490,475],[650,475],[910,455],[115,185],[310,220],[470,245],[640,235],[805,225],[900,185]],
  [[145,65],[345,65],[535,65],[735,70],[910,75],[155,475],[340,480],[520,485],[710,485],[910,475],[175,220],[345,245],[530,300],[720,245],[900,185]],
  [[65,70],[145,75],[300,65],[475,65],[650,65],[805,70],[920,80],[115,475],[285,480],[485,480],[650,475],[900,475],[115,180],[315,220],[500,230],[655,205],[805,230],[910,185]]
];
function getAreaIndex(){return Math.max(0,Math.min(3,(currentRun?.area||1)-1));}
// Centreline traced to the stone causeway in the shared Vael raid artwork (960×540 canvas).
const sharedRaidPath=[{x:0,y:260},{x:190,y:260},{x:255,y:356},{x:395,y:356},{x:420,y:207},{x:600,y:207},{x:660,y:299},{x:805,y:299},{x:845,y:260},{x:960,y:260}];
const raidPaths=[sharedRaidPath,sharedRaidPath,sharedRaidPath];
const storySplitPaths={
  upper:[{x:72,y:270},{x:205,y:270},{x:295,y:190},{x:415,y:150},{x:545,y:165},{x:655,y:230},{x:760,y:270},{x:880,y:270}],
  lower:[{x:72,y:270},{x:205,y:270},{x:295,y:350},{x:415,y:390},{x:545,y:375},{x:655,y:310},{x:760,y:270},{x:880,y:270}]
};
const raidMapImage=new Image();
let raidMapRequested=false,raidMapLoaded=false,raidMapAttempts=0;
let raidMapPromise=null;
function ensureRaidMapLoaded(){if(raidMapLoaded)return Promise.resolve(true);if(raidMapPromise)return raidMapPromise;raidMapRequested=true;raidMapAttempts++;raidMapPromise=new Promise(resolve=>{let settled=false,timeout;const finish=ok=>{if(settled)return;settled=true;window.clearTimeout(timeout);if(ok){raidMapLoaded=true;if(currentRun?.raid)drawBattlefield();resolve(true);return;}if(raidMapAttempts<2){raidMapRequested=false;raidMapPromise=null;window.setTimeout(()=>ensureRaidMapLoaded().then(resolve),750);}else{console.warn("Riftbound raid map timed out or failed after retry.");resolve(false);}};timeout=window.setTimeout(()=>finish(false),9000);raidMapImage.onload=()=>finish(true);raidMapImage.onerror=()=>finish(false);raidMapImage.src="assets/maps/raid-vael-dominion/vael-raid-background.webp";});return raidMapPromise;}
window.preloadRiftboundBattlefieldAssets=function(){return Promise.resolve(false);};
function getPathPoints(branch){
  if(currentRun?.raid)return raidPaths[currentRun.raid.stage-1].map(p=>({...p}));
  return pathsByArea[getAreaIndex()].map(p=>({...p}));
}
function getTreePositions(){return currentRun?.raid||currentRun?.area===4?[]:treesByArea[getAreaIndex()];}
const areas = [
  {name:"Verdant Woods",subtitle:"The Last Fortress",boss:"",enemyScale:1.25},
  {name:"Ashen Wastes",subtitle:"The Scorched Crossing",boss:"",enemyScale:1.65},
  {name:"Frostbound Kingdom",subtitle:"The Frozen Citadel",boss:"",enemyScale:2.1},
  {name:"The Hollow Crown",subtitle:"The Fractured Realm",boss:"",enemyScale:2.4}
];
const storyActData=[
  [
    {name:"The Outskirts",boss:{id:"hollow-bear",name:"Ursakar, the Hollow Bear"}},
    {name:"The Briar Road",boss:{id:"rift-alpha",name:"Fenrir, the Rift Alpha"}},
    {name:"The Ancient Grove",boss:{id:"treant",name:"The Ancient Treant"}}
  ],
  [
    {name:"The Cinder March",boss:{id:"ash-colossus",name:"The Ashen Colossus"}},
    {name:"The Scavenger Road",boss:{id:"goblin-warlord",name:"The Goblin Warlord"}},
    {name:"The Molten Approach",boss:{id:"cinder-revenant-boss",name:"The Cinder Revenant"}}
  ],
  [
    {name:"The Frozen Pass",boss:{id:"frost-wyrm",name:"The Frost Wyrm"}},
    {name:"The Wraithwood",boss:{id:"glacier-wraith-boss",name:"The Glacier Wraith"}},
    {name:"The Shattered Road",boss:{id:"riftbound-knight",name:"The Riftbound Knight"}}
  ],
  [
    {name:"The Split March",boss:{id:"rift-alpha",name:"Fenrir, the Rift Alpha"}},
    {name:"The Converging Paths",boss:{id:"ash-colossus",name:"The Ashen Colossus"}},
    {name:"The Hollow Throne",boss:{id:"riftbound-knight",name:"The Riftbound Knight"}}
  ]
];
window.getRiftboundStoryActInfo=(area,act)=>{
  const data=storyActData[Math.max(0,Math.min(3,Math.floor(Number(area)||1)-1))]?.[Math.max(0,Math.min(2,Math.floor(Number(act)||1)-1))];
  return data?{name:data.name,boss:{...data.boss}}:null;
};
const destinationPools = [
  [
    {id:"bear-cave",name:"Bear Cave",kind:"ENCOUNTER",icon:"♜",description:"A rugged den filled with heavy beasts and thick hides.",reward:"More gold from brute enemies"},
    {id:"wolf-den",name:"Wolf Den",kind:"ENCOUNTER",icon:"牙",description:"A winding hunting ground where fast packs rush the fortress.",reward:"Swift enemy packs"},
    {id:"goblin-camp",name:"Goblin Camp",kind:"ENCOUNTER",icon:"⚑",description:"A raider camp packed with stubborn scavengers.",reward:"Mixed enemy formations"},
    {id:"hollow-bear",name:"Ursakar, the Hollow Bear",kind:"BOSS",bossId:"hollow-bear",icon:"♞",description:"A colossal guardian awakened by the Rift.",reward:"+Boss gold · bonus class XP"},
    {id:"rift-alpha",name:"Fenrir, the Rift Alpha",kind:"BOSS",bossId:"rift-alpha",icon:"✦",description:"The alpha wolf hunts anything that enters its territory.",reward:"+Boss gold · bonus class XP"}
  ],
  [
    {id:"cinder-quarry",name:"Cinder Quarry",kind:"ENCOUNTER",icon:"◆",description:"A scorched mining route patrolled by iron brutes.",reward:"Armoured enemy groups"},
    {id:"ash-wastes",name:"Ashen Ruins",kind:"ENCOUNTER",icon:"⌂",description:"Collapsed ruins where riftwings circle overhead.",reward:"Fast aerial enemies"},
    {id:"scavenger-crossing",name:"Scavenger Crossing",kind:"ENCOUNTER",icon:"⚑",description:"A dangerous trade road claimed by raiders.",reward:"Mixed enemy formations"},
    {id:"ash-colossus",name:"The Ashen Colossus",kind:"BOSS",bossId:"ash-colossus",icon:"♞",description:"A molten giant rises from the quarry floor.",reward:"+Boss gold · bonus class XP"},
    {id:"goblin-warlord",name:"Goblin Warlord",kind:"BOSS",bossId:"goblin-warlord",icon:"✦",description:"A ruthless war chief commands the largest raiding host.",reward:"+Boss gold · bonus class XP"}
  ],
  [
    {id:"frozen-hollow",name:"Frozen Hollow",kind:"ENCOUNTER",icon:"❄",description:"A frozen cavern haunted by relentless riftlings.",reward:"Dense enemy waves"},
    {id:"wraithwood",name:"Wraithwood",kind:"ENCOUNTER",icon:"♧",description:"A dead forest where spectral creatures gather.",reward:"Elite-heavy formations"},
    {id:"shattered-keep",name:"Shattered Keep",kind:"ENCOUNTER",icon:"♜",description:"The ruins of an ancient fortress now held by the Rift.",reward:"Armoured enemy groups"},
    {id:"frost-wyrm",name:"The Frost Wyrm",kind:"BOSS",bossId:"frost-wyrm",icon:"♞",description:"An ancient dragon coils beneath the glacier.",reward:"+Boss gold · bonus class XP"},
    {id:"riftbound-knight",name:"The Riftbound Knight",kind:"BOSS",bossId:"riftbound-knight",icon:"✦",description:"A fallen champion guards the path to the final realm.",reward:"+Boss gold · bonus class XP"}
  ]
];

const towerTypes = {
  archer:{name:"Archer Tower",rarity:"RARE",cost:50,damage:10,range:120,fireRate:1,color:"#B99AE8",projectileSpeed:330,upgradeCost:65,maxPlaced:5},
  arcane:{name:"Mage Tower",rarity:"EPIC",cost:100,damage:34,range:112,fireRate:.8,color:"#75B8E8",projectileSpeed:280,upgradeCost:90,maxPlaced:5},
  cannon:{name:"Cannon Tower",rarity:"LEGENDARY",cost:125,damage:48,range:145,fireRate:.4,color:"#D9A56C",projectileSpeed:230,upgradeCost:110,maxPlaced:5},
  bank:{name:"Royal Bank",rarity:"EPIC",cost:250,damage:0,range:0,fireRate:0,color:"#D9B66D",upgradeCosts:[250,350,450],maxPlaced:3,economy:true},
  skyscraper:{name:"Gilded Spire",rarity:"LEGENDARY",cost:650,damage:0,range:0,fireRate:0,color:"#E6D18A",upgradeCosts:[750,1100,1450],maxPlaced:1,economy:true},
  "goblin-camp":{name:"Goblin Camp",rarity:"MYTHIC",cost:650,damage:0,range:0,fireRate:0,color:"#91A85C",upgradeCost:500,maxPlaced:1,summoner:true},
  "shadow-assassin":{name:"Shadow Assassin",rarity:"RARE",cost:65,damage:16,range:88,fireRate:1.05,color:"#8E72B8",projectileSpeed:0,upgradeCost:75,maxPlaced:3,procedural:true,behavior:"double-slash"},
  crossbowman:{name:"Crossbowman",rarity:"EPIC",cost:115,damage:48,range:195,fireRate:.48,color:"#B68A62",projectileSpeed:470,upgradeCost:100,maxPlaced:3,procedural:true,behavior:"piercing-bolt"},
  pyromancer:{name:"Pyromancer",rarity:"EPIC",cost:130,damage:27,range:158,fireRate:.62,color:"#E77B37",projectileSpeed:250,upgradeCost:105,maxPlaced:3,procedural:true,behavior:"fireball"},
  "ballista-engineer":{name:"Ballista Engineer",rarity:"LEGENDARY",cost:210,damage:132,range:237.5,fireRate:.24,color:"#9AAB8C",projectileSpeed:620,upgradeCost:150,maxPlaced:2,procedural:true,behavior:"siege-bolt"},
  "rift-walker":{name:"Rift Walker",rarity:"LEGENDARY",cost:195,damage:74,range:138,fireRate:.58,color:"#63C9D0",projectileSpeed:0,upgradeCost:145,maxPlaced:2,procedural:true,behavior:"rift-strike"},
  runesmith:{name:"Runesmith",rarity:"EPIC",cost:160,damage:0,range:132,fireRate:0,color:"#78A9D7",upgradeCost:110,maxPlaced:3,procedural:true,support:true,supportAura:{damage:.16}},
  "war-drummer":{name:"War Drummer",rarity:"EPIC",cost:155,damage:0,range:148,fireRate:0,color:"#C77A55",upgradeCost:110,maxPlaced:3,procedural:true,support:true,supportAura:{attackSpeed:.18},behavior:"drum-pulse"},
  "vael-zhar":{name:"Sovereign Vael’Zhar",rarity:"MYTHIC",cost:900,damage:15,range:300,fireRate:.29,color:"#BBA0F3",projectileSpeed:175,upgradeCost:180,maxPlaced:1}
};
const enemyTypes = {
  riftling:{name:"Riftling",health:40,speed:45,reward:8,damage:8,color:"#B68AE8",size:12},
  brute:{name:"Iron Brute",health:150,speed:22,reward:18,damage:18,color:"#A17B78",size:17},
  riftwing:{name:"Riftwing",health:65,speed:75,reward:12,damage:10,color:"#78B9D1",size:11},
  goblin:{name:"Goblin Raider",health:55,speed:55,reward:10,damage:9,color:"#91A85C",size:11},
  treant:{name:"Ancient Treant",health:2000,speed:15,reward:150,damage:35,color:"#83A66C",size:27,boss:true},
  "hollow-bear":{name:"Ursakar, the Hollow Bear",health:1150,speed:13,reward:180,damage:30,color:"#A77B56",size:29,boss:true},
  "rift-alpha":{name:"Fenrir, the Rift Alpha",health:920,speed:29,reward:175,damage:25,color:"#91A7C9",size:26,boss:true},
  "ash-colossus":{name:"The Ashen Colossus",health:1850,speed:12,reward:260,damage:38,color:"#C56D42",size:32,boss:true},
  "goblin-warlord":{name:"Goblin Warlord",health:1350,speed:19,reward:230,damage:34,color:"#8E9A4E",size:29,boss:true},
  "frost-wyrm":{name:"The Frost Wyrm",health:2450,speed:14,reward:360,damage:42,color:"#79B7D5",size:34,boss:true},
  "riftbound-knight":{name:"The Riftbound Knight",health:2100,speed:17,reward:340,damage:39,color:"#9C77C7",size:31,boss:true},
  "briar-stalker":{name:"Briar Stalker",health:95,speed:36,reward:14,damage:12,color:"#78965A",size:16},
  "cinder-revenant":{name:"Cinder Revenant",health:125,speed:25,reward:19,damage:16,color:"#C66D45",size:18},
  "glacier-wraith":{name:"Glacier Wraith",health:90,speed:48,reward:22,damage:18,color:"#83C9E5",size:16},
  "cinder-revenant-boss":{name:"The Cinder Revenant",health:2050,speed:14,reward:290,damage:40,color:"#D36E43",size:31,boss:true},
  "glacier-wraith-boss":{name:"The Glacier Wraith",health:1900,speed:17,reward:310,damage:38,color:"#83C9E5",size:30,boss:true}
};

function getRunCommanderId(){return currentRun?.commanderId||window.riftboundCommanderId||"warden";}
window.isRiftboundRunActive=()=>!!currentRun&&!currentRun.finalized&&!currentRun.runFinished;
// Leaving an active expedition permanently abandons it and unlocks commander selection.
window.abandonRiftboundRun=function(){
  if(!currentRun||currentRun.finalized||currentRun.runFinished)return false;
  currentRun.runFinished=true;
  currentRun.waveActive=false;
  stopCardDraftClock();
  if(cardDraftTransitionTimer)clearTimeout(cardDraftTransitionTimer);if(cardDraftSecondaryTimer)clearTimeout(cardDraftSecondaryTimer);
  cardDraftTransitionTimer=null;cardDraftSecondaryTimer=null;cardDraftTransitionFinish=null;cardDraftBusy=false;cardDraftInputUnlocked=false;
  document.removeEventListener("keydown",skipCardDraftIntro);
  const draftOverlay=document.getElementById("card-overlay");if(draftOverlay){draftOverlay.hidden=true;draftOverlay.classList.remove("is-opening","is-picking","is-skipping","is-rerolling","is-rift-pick","low-effects");}
  window.riftboundSetDraftMusicDuck?.(1);
  clearTowerTraitVfx();
  stopGameLoop();
  return true;
};
function getRunTraitEffects(){return {}; }
const commanderAbilities={
  warden:{name:"IRON BASTION",cooldown:45,description:"Raise a fortress ward for 12 seconds: halve incoming castle damage and make towers fire 25% faster.",requiresEnemies:false},
  arcanist:{name:"RIFT SURGE",cooldown:40,description:"Unleash a rift pulse dealing 120 damage to every enemy and slowing them by 45% for 5 seconds.",requiresEnemies:true},
  huntmaster:{name:"MARKED PREY",cooldown:35,description:"Mark the most advanced elite for 10 seconds. All towers prioritise it and deal 60% more damage.",requiresEnemies:true},
  treasurer:{name:"ROYAL DECREE",cooldown:60,description:"Call in the royal treasury for an instant grant of 125 gold.",requiresEnemies:false},
  pyromancer:{name:"INFERNO",cooldown:45,description:"Call down a fiery eruption dealing 65 damage to every enemy and burning them for 5 seconds.",requiresEnemies:true},
  necromancer:{name:"RAISE THE FALLEN",cooldown:50,description:"Summon three spectral wraiths for 12 seconds. They hunt enemies, strike for 18 damage, then drift back into battle.",requiresEnemies:true}
};
function createNewRun(){
  const commanderId=window.riftboundCommanderId||"warden";
  const skillBonuses=typeof window.getRiftboundSkillBonuses==="function"?window.getRiftboundSkillBonuses(commanderId):{};
  const startingHealth=5;
  return {
    commanderId,skillBonuses,gold:1000+(skillBonuses.startingGold||0),goldEarnedTotal:0,goldRateSampleAt:Date.now(),goldRateSampleTotal:0,goldRatePerMinute:0,castleHealth:startingHealth,maxCastleHealth:startingHealth,area:1,story:true,storyAct:1,campsite:1,stage:1,currentWave:0,totalWaves:15,waveLimit:15,actStartedAt:Date.now(),
    traitRevivalUsed:false,kingdomWardTimer:0,revivalAnimation:0,eclipsePulseTimer:18,
    rerollUsedThisAct:false,skipUsedThisMatch:false,pendingSkipGems:0,riftGuaranteeClaimedAreas:[],phoenixReviveUsed:false,
    firstTowerPlacedThisWave:false,attacksThisWave:0,firstEnemiesSpawnedThisWave:0,hunterEyeTarget:null,placementBonusTowerType:null,abilityRefundUsedThisWave:false,
    towers:[],
    enemies:[],projectiles:[],goblinUnits:[],spawnBatches:[],vfxParticles:[],waveActive:false,gameOver:false,waveStarted:false,waveIntervalTimer:0,
    towerDamageBonus:0,cards:[],nextWaveTimer:0,waitingForWave:false,runFinished:false,
    encounter:{id:"bear-cave",name:"Bear Cave",kind:"ENCOUNTER",bossId:null},defeatedBosses:[],
    stats:{damageDealt:0,damageTaken:0,goldSpent:0,enemiesKilled:0,wavesCompleted:0,bossesDefeated:0},
    devInvincible:false,devGameSpeed:1,campsiteRestUsed:false,spectralAllies:[],
    abilityCooldown:0,commanderCastTimer:0,bastionTimer:0,markedEnemy:null,markedTimer:0,abilityEffects:[],scorchedGround:[]
  };
}
function startNewRun(startArea=1,startAct=1,options={}){
  const hasEquippedUnit=(window.getRiftboundTowerTeamInstances?.()||[]).some(unit=>unit&&unit.towerId&&towerTypes[unit.towerId]);
  // The guided tutorial supplies a temporary starter Archer, so new players can
  // learn the game before they have equipped anything in their collection.
  if(!hasEquippedUnit&&!options.allowEmptyTeam){window.alert("Equip at least one unit before starting an expedition.");return false;}
  stopGameLoop();clearTowerTraitVfx();currentRun=createNewRun();
  currentRun.area=Math.max(1,Math.min(4,Math.floor(Number(startArea)||1)));
  currentRun.storyAct=Math.max(1,Math.min(3,Math.floor(Number(startAct)||1)));
  currentRun.story=true;
  currentRun.waveLimit=15;currentRun.totalWaves=15;currentRun.currentWave=0;currentRun.actStartedAt=Date.now();
  currentRun.stage=currentRun.storyAct;
  const actData=storyActData[currentRun.area-1][currentRun.storyAct-1];
  const actBoss=actData.boss;
  currentRun.actName=actData.name;
  currentRun.encounter={id:"story-"+currentRun.area+"-"+currentRun.storyAct,name:actBoss.name,kind:"BOSS",bossId:actBoss.id};
  currentRun.actBoss=actBoss;
  selectedTower=null;selectedTowerEntity=null;selectedTowerUnitUid=null;
  persistRunCheckpoint("battle");
  document.querySelectorAll(".tower-button").forEach(b=>b.classList.remove("selected"));
  updateAreaLabels();
  updateGameDisplay();
  return true;
}
window.startRiftboundNewRun=startNewRun;

function riftDraftMutation(towerId){const pool=towerTypes[towerId]?.economy?RIFT_DRAFT_CONFIG.economyMutations:RIFT_DRAFT_CONFIG.mutations,total=pool.reduce((n,m)=>n+m.weight,0);let roll=Math.random()*total;for(const m of pool){roll-=m.weight;if(roll<0)return {...m};}return {...pool[pool.length-1]};}
function riftDraftOffer(){
 const wave=currentRun.currentWave+1,owned=(window.getRiftboundTowerCollectionState?.()||{}).owned||[],catalogue=window.getRiftboundTowerCatalogue?.()||[],lookup=new Map(catalogue.map(t=>[t.id,t]));
 const pool=[...new Map(owned.filter(u=>towerTypes[u.towerId]&&lookup.has(u.towerId)&&(!towerTypes[u.towerId].economy||wave>=3)).map(u=>[u.towerId,{...u,tower:lookup.get(u.towerId)}])).values()];
 if(!pool.length)return [];
 const weights=RIFT_DRAFT_CONFIG.rarityBands.find(b=>wave>=b.min&&wave<=b.max).weights,rarities=["MYTHIC","LEGENDARY","EPIC","RARE"],offer=[];
 if(wave===1){const guaranteed=pool.filter(u=>!towerTypes[u.towerId].economy&&!towerTypes[u.towerId].summoner&&!towerTypes[u.towerId].support&&towerTypes[u.towerId].cost<=RIFT_DRAFT_CONFIG.firstOfferMaxCost);if(guaranteed.length)offer.push(guaranteed[Math.floor(Math.random()*guaranteed.length)]);}
 while(offer.length<3){
  const remaining=pool.filter(u=>!offer.some(o=>o.towerId===u.towerId));if(!remaining.length)break;
  const total=rarities.reduce((n,r)=>n+(weights[r]||0),0);let roll=Math.random()*total,desired=rarities[rarities.length-1];
  for(const rarity of rarities){roll-=weights[rarity]||0;if(roll<0){desired=rarity;break;}}
  let chosen=desired,idx=rarities.indexOf(desired);
  if(!remaining.some(u=>u.tower.rarity===chosen)){const lower=rarities.slice(idx+1).find(r=>remaining.some(u=>u.tower.rarity===r));const higher=rarities.slice(0,idx).reverse().find(r=>remaining.some(u=>u.tower.rarity===r));chosen=lower||higher||remaining[0].tower.rarity;}
  const choices=remaining.filter(u=>u.tower.rarity===chosen);offer.push(choices[Math.floor(Math.random()*choices.length)]);
 }
 return offer.map(u=>({...u,mutation:riftDraftMutation(u.towerId)}));
}
function closeRiftDraftOffer(){document.getElementById("rift-draft-offer")?.remove();if(currentRun?.riftDraft)currentRun.riftDraft.offerOpen=false;}
function resolveRiftDraftPick(unit,replaceUid=null){
 const state=currentRun?.riftDraft;if(!state||state.pickLocked)return;state.pickLocked=true;const existing=state.roster.find(u=>u.towerId===unit.towerId);
 if(existing){if(existing.rank<RIFT_DRAFT_CONFIG.maxRank)existing.rank++;else currentRun.gold+=RIFT_DRAFT_CONFIG.skipGold;}
 else if(state.roster.length<RIFT_DRAFT_CONFIG.rosterCap)state.roster.push({uid:unit.uid,towerId:unit.towerId,rank:1,mutation:unit.mutation,evolved:!!unit.evolved});
 else if(replaceUid){const index=state.roster.findIndex(u=>u.uid===replaceUid);if(index>=0){const old=state.roster[index];currentRun.towers.filter(t=>t.unitUid===old.uid).forEach(t=>{currentRun.gold+=Math.floor(getTowerInvestment(t));clearTowerTraitVfx(t);});currentRun.towers=currentRun.towers.filter(t=>t.unitUid!==old.uid);if(selectedTowerUnitUid===old.uid){selectedTower=null;selectedTowerUnitUid=null;selectedTowerEntity=null;}state.roster.splice(index,1,{uid:unit.uid,towerId:unit.towerId,rank:1,mutation:unit.mutation,evolved:!!unit.evolved});}}
 state.draftResolvedForWave=currentRun.currentWave+1;state.freeReroll=false;state.pickLocked=false;closeRiftDraftOffer();updateGameDisplay();startWave();startGameLoop();
}
function openRiftDraftTowerOffer(){
 if(!currentRun?.riftDraft||currentRun.riftDraft.offerOpen||currentRun.riftDraft.pickLocked)return;
 const offer=riftDraftOffer();if(!offer.length){currentRun.gold+=RIFT_DRAFT_CONFIG.skipGold;currentRun.riftDraft.draftResolvedForWave=currentRun.currentWave+1;showBattleMessage("NO OWNED TOWERS AVAILABLE · +50 GOLD");startWave();return;}
 currentRun.riftDraft.offerOpen=true;const overlay=document.createElement("div");overlay.id="rift-draft-offer";overlay.className="rift-draft-overlay";
 overlay.innerHTML='<section class="rift-draft-panel" role="dialog" aria-modal="true" aria-labelledby="rift-draft-title"><p class="hub-eyebrow">RIFTS · WAVE '+(currentRun.currentWave+1)+'</p><h2 id="rift-draft-title">CHOOSE YOUR NEXT TOWER</h2><p class="rift-draft-copy">Choose one owned tower. New towers receive a mutation; duplicates increase Rift Rank.</p><div class="rift-draft-offers">'+offer.map((u,i)=>'<button type="button" class="rift-draft-card" data-offer="'+i+'"><span class="rift-draft-rarity">'+u.tower.rarity+'</span><span class="rift-draft-card-icon">'+(u.tower.image?'<img src="'+u.tower.image+'" alt="">':(u.tower.icon||"✦"))+'</span><strong>'+u.tower.name+'</strong><span class="rift-draft-role">'+(u.tower.role||"BATTLEFIELD UNIT")+'</span><span class="rift-draft-upside">'+u.mutation.upside+'</span><span class="rift-draft-downside">'+u.mutation.downside+'</span><small>'+(currentRun.riftDraft.roster.some(r=>r.towerId===u.towerId)?"DUPLICATE · RANK UP":"ADD TO ROSTER")+'</small></button>').join("")+'</div><div class="rift-draft-actions"><button type="button" class="rift-draft-reroll" '+(currentRun.riftDraft.freeReroll?"":"hidden")+'>FREE REROLL</button><button type="button" class="rift-draft-skip">SKIP · +50 GOLD</button></div><div class="rift-draft-replace" hidden></div></section>';
 document.body.appendChild(overlay);
 overlay.querySelectorAll("[data-offer]").forEach(button=>button.addEventListener("click",()=>{const unit=offer[Number(button.dataset.offer)],roster=currentRun.riftDraft.roster;if(roster.some(r=>r.towerId===unit.towerId)||roster.length<RIFT_DRAFT_CONFIG.rosterCap){resolveRiftDraftPick(unit);return;}const replace=overlay.querySelector(".rift-draft-replace");replace.hidden=false;replace.innerHTML='<strong>ROSTER FULL · REPLACE A TOWER</strong>'+roster.map(r=>'<button type="button" data-replace="'+r.uid+'">'+towerTypes[r.towerId].name+' · RANK '+r.rank+'</button>').join("");replace.querySelectorAll("[data-replace]").forEach(choice=>choice.addEventListener("click",()=>resolveRiftDraftPick(unit,choice.dataset.replace)));}));
 overlay.querySelector(".rift-draft-skip").addEventListener("click",()=>{if(currentRun.riftDraft.pickLocked)return;currentRun.gold+=RIFT_DRAFT_CONFIG.skipGold;currentRun.riftDraft.freeReroll=false;currentRun.riftDraft.draftResolvedForWave=currentRun.currentWave+1;closeRiftDraftOffer();updateGameDisplay();startWave();startGameLoop();});
 overlay.querySelector(".rift-draft-reroll").addEventListener("click",()=>{if(!currentRun.riftDraft.freeReroll)return;currentRun.riftDraft.freeReroll=false;closeRiftDraftOffer();openRiftDraftTowerOffer();});
}
window.canStartRiftDraft=function(){
 const owned=(window.getRiftboundTowerCollectionState?.()||{}).owned||[];
 return owned.some(u=>{const tower=towerTypes[u.towerId];return tower&&!tower.economy&&!tower.summoner&&!tower.support&&tower.cost<=RIFT_DRAFT_CONFIG.firstOfferMaxCost;});
};
window.startRiftboundRiftDraftRun=function(commanderId){
 if(!window.canStartRiftDraft()){window.alert("Rifts requires at least one owned combat tower costing 100 gold or less so your first draft can guarantee a starter pick.");return false;}
 const valid=["warden","arcanist","huntmaster","treasurer","pyromancer","necromancer"],commander=valid.includes(commanderId)?commanderId:(window.riftboundCommanderId||"warden");window.riftboundCommanderId=commander;
 if(!startNewRun(1,1,{allowEmptyTeam:true}))return false;
 currentRun.commanderId=commander;currentRun.story=false;currentRun.raid=null;currentRun.waveLimit=999999;currentRun.totalWaves=999999;currentRun.currentWave=0;currentRun.gold=RIFT_DRAFT_CONFIG.startingGold;currentRun.castleHealth=RIFT_DRAFT_CONFIG.startingLives;currentRun.maxCastleHealth=RIFT_DRAFT_CONFIG.startingLives;currentRun.towers=[];currentRun.cards=[];currentRun.riftDraft={roster:[],draftResolvedForWave:0,offerOpen:false,pickLocked:false,freeReroll:false,rewardsGranted:false,milestoneRewards:[],sellRefundPct:RIFT_DRAFT_CONFIG.sellRefundPct};selectedTower=null;selectedTowerEntity=null;selectedTowerUnitUid=null;updateAreaLabels();updateGameDisplay();return true;
};
window.getRiftboundRiftDraftBestWaves=()=>{try{return JSON.parse(localStorage.getItem("riftbound-rift-draft-best-v1")||"{}");}catch{return {};};};
window.devRiftDraftForceWave=wave=>{if(!currentRun?.riftDraft)return false;closeRiftDraftOffer();currentRun.waveActive=false;currentRun.spawnBatches=[];currentRun.enemies=[];currentRun.projectiles=[];currentRun.gameOver=false;currentRun.currentWave=Math.max(0,Math.floor(Number(wave)||1)-1);currentRun.riftDraft.draftResolvedForWave=0;updateGameDisplay();openRiftDraftTowerOffer();return true;};
window.devRiftDraftForceMutation=id=>{if(!currentRun?.riftDraft?.roster.length)return false;const unit=currentRun.riftDraft.roster[0],mutation=[...RIFT_DRAFT_CONFIG.mutations,...RIFT_DRAFT_CONFIG.economyMutations].find(m=>m.id===id);if(!mutation)return false;unit.mutation={...mutation};currentRun.towers.filter(t=>t.unitUid===unit.uid).forEach(t=>t.riftMutation={...mutation});updateGameDisplay();return true;};
window.devRiftDraftGrantGold=amount=>{if(!currentRun?.riftDraft)return false;awardBattleGold(Math.max(0,Math.floor(Number(amount)||0)));return true;};
window.devRiftDraftForceOffer=()=>{if(!currentRun?.riftDraft)return false;closeRiftDraftOffer();currentRun.waveActive=false;currentRun.spawnBatches=[];currentRun.enemies=[];currentRun.projectiles=[];currentRun.riftDraft.draftResolvedForWave=0;openRiftDraftTowerOffer();return true;};

window.startRiftboundRaidRun=function(stage){if(!(window.getRiftboundTowerTeamInstances?.()||[]).some(unit=>unit&&unit.towerId&&towerTypes[unit.towerId])){window.alert("Equip at least one unit before starting an expedition.");return false;}const n=Math.max(1,Math.min(3,Math.floor(Number(stage)||1))),p=window.getRiftboundRaidProgress?.()||{unlockedStage:1};if(n>p.unlockedStage)return false;if(!startNewRun(1,1))return false;const cfg=[{name:"SHARDFALL PASS",waves:15,difficulty:6.5,boss:"hollow-bear"},{name:"CORE OF RUIN",waves:15,difficulty:8.5,boss:"ash-colossus"},{name:"VAEL’S DOMINION",waves:20,difficulty:11.5,boss:"riftbound-knight"}][n-1];currentRun.story=false;currentRun.raid={stage:n,...cfg};currentRun.waveLimit=cfg.waves;currentRun.totalWaves=cfg.waves;currentRun.currentWave=0;currentRun.towers=[];currentRun.encounter={id:"raid-"+n,name:cfg.name,kind:"BOSS",bossId:null};updateAreaLabels();updateGameDisplay();return true;};
window.initRiftboundBattlefield=initBattlefield;
window.isRiftboundRaidRunActive=()=>!!currentRun?.raid;
function areaData(){return areas[currentRun.area-1]||areas[0];}

function persistRunCheckpoint(){return false;}
function updateAreaLabels(){
  if(currentRun?.riftDraft){const a=document.querySelector(".battle-region span"),b=document.querySelector(".battle-region h1");if(a)a.textContent="RIFTS · "+currentRun.commanderId.toUpperCase();if(b)b.textContent="SURVIVE THE RIFT";return;}
  if(currentRun?.raid){const a=document.querySelector(".battle-region span"),b=document.querySelector(".battle-region h1");if(a)a.textContent="THE SHATTERED RIFT · RAID "+currentRun.raid.stage;if(b)b.textContent=currentRun.raid.name;return;}
  const a=areaData();
  const act=storyActData[currentRun.area-1]?.[(currentRun.storyAct||1)-1];
  const battleRegion=document.querySelector(".battle-region span");
  const battleTitle=document.querySelector(".battle-region h1");
  if(battleRegion)battleRegion.textContent="STORY 0"+currentRun.area+" · ACT 0"+(currentRun.storyAct||1)+"/03";
  if(battleTitle)battleTitle.textContent=(act?.name||a.name).toUpperCase();

  // The old preparation screen was removed when the Command Sanctum was added.
  // Keep these optional labels guarded so a new run can start without that markup.
  const regionEyebrow=document.querySelector(".region-heading .prep-eyebrow");
  const regionTitle=document.querySelector(".region-heading h2");
  if(regionEyebrow)regionEyebrow.textContent="AREA 0"+currentRun.area;
  if(regionTitle)regionTitle.textContent=a.name.toUpperCase();

  const details=document.querySelectorAll(".region-details span");
  if(details[0])details[0].textContent="15 WAVES · ACT 0"+(currentRun.storyAct||1);
  if(details[1])details[1].textContent="ONE GUARDIAN ENCOUNTER";
  if(details[2])details[2].textContent=(act?.boss?.name||"ACT GUARDIAN").toUpperCase();
}
function finishBattlefieldInitialization(){hideBattleLoading();stopGameLoop();selectedTowerEntity=null;updateAreaLabels();updateGameDisplay();drawBattlefield();setWaveStatus("READY WHEN YOU ARE");showBattleMessage(window.matchMedia("(pointer: coarse)").matches ? "TAP A TOWER TO SELECT IT, THEN TAP AN OPEN AREA TO BUILD" : "BUILD YOUR DEFENSE, THEN PRESS START WAVE WHEN READY");currentRun.waitingForWave=false;currentRun.nextWaveTimer=0;currentRun.waveIntervalTimer=0;startGameLoop();document.dispatchEvent(new CustomEvent("riftbound:battlefield-ready"));}
function initBattlefield(){if(!currentRun)startNewRun();if(!currentRun)return false;stopGameLoop();selectedTowerEntity=null;showBattleLoading();const begin=async()=>{try{await new Promise(resolve=>requestAnimationFrame(()=>resolve()));await loadCurrentBattleAssets();}catch(error){console.error("Riftbound loading encountered an unexpected error:",error);updateBattleLoading(100,"Ready with fallback artwork...");await new Promise(resolve=>window.setTimeout(resolve,180));}finishBattlefieldInitialization();};begin();return true;}
function updateActTimer(){const timer=document.getElementById("act-timer");if(!timer||!currentRun?.actStartedAt)return;const seconds=Math.max(0,Math.floor((Date.now()-currentRun.actStartedAt)/1000));timer.textContent=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");}
function awardBattleGold(amount){const value=Math.max(0,Math.floor(Number(amount)||0));if(!value||!currentRun)return;currentRun.gold+=value;currentRun.goldEarnedTotal=(currentRun.goldEarnedTotal||0)+value;const display=document.getElementById("gold-display");if(display)display.textContent=Math.floor(currentRun.gold).toLocaleString();if(typeof updateTowerButtons==="function")updateTowerButtons();const popup=document.getElementById("gold-gain-popup");if(popup){popup.textContent="+"+value.toLocaleString();popup.classList.remove("show");void popup.offsetWidth;popup.classList.add("show");}}
function updateGameDisplay(options={}){
  if(!currentRun)return;
  document.getElementById("gold-display").textContent=Math.floor(currentRun.gold);
  const healthDisplay=document.getElementById("health-display");if(healthDisplay)healthDisplay.textContent=currentRun.castleHealth+" / "+currentRun.maxCastleHealth;
  if(options.draw!==false)drawBattlefield();
  const actWave=currentRun.currentWave||0;
  const actTotal=currentRun.riftDraft?"∞":(currentRun.raid?(currentRun.totalWaves||15):15);
  document.getElementById("wave-display").textContent=actWave+" / "+actTotal;
  const heading=document.querySelector(".wave-counter-heading>span");
  if(heading)heading.textContent=currentRun.riftDraft?"RIFTS":(currentRun.raid?"RAID PROGRESS":"ACT PROGRESS");
  const progress=document.getElementById("progress-summary");
  if(progress)progress.textContent=currentRun.riftDraft?"LIVES "+currentRun.castleHealth+" · ROSTER "+currentRun.riftDraft.roster.length+"/"+RIFT_DRAFT_CONFIG.rosterCap:(currentRun.raid?"RAID "+currentRun.raid.stage+"/3 · "+currentRun.raid.name:"ACT 0"+(currentRun.storyAct||1)+"/03 · "+(currentRun.actName||areaData().name));
  updateActTimer();
  const start=document.getElementById("start-wave");
  if(start){start.hidden=actWave>0;start.disabled=currentRun.waveActive||currentRun.pendingCardSelection||currentRun.gameOver||actWave>=(currentRun.waveLimit||15);}
  updateCommanderHud();
  if(options.refreshTowers!==false){updateTowerButtons();updateTowerPanel();}
}
function getTowerLimit(type,unitUid){const base=towerTypes[type]?.maxPlaced||5,trait=window.getRiftboundUnitTraitEffects?.(unitUid,type)||{};let limit=base+Math.max(0,Math.floor(trait.placementBonus||0))+((currentRun?.placementBonusTowerType===type)?getCardEffect("placementBonus"):0);if(currentRun?.riftDraft){const fixed=RIFT_DRAFT_CONFIG.placementCaps[type];if(Number.isFinite(fixed))limit=Math.min(limit,fixed);const roster=currentRun.riftDraft.roster.find(item=>item.uid===unitUid);if(roster?.mutation?.placementPenalty)limit=Math.max(1,limit-roster.mutation.placementPenalty);}return limit;}
function getTowerCount(type){return currentRun?.towers?.filter(t=>t.type===type).length||0;}
function updateTowerButtons(){
  const root=document.getElementById("tower-options");if(!root)return;
  const team=(currentRun?.riftDraft?currentRun.riftDraft.roster:(window.getRiftboundTowerTeamInstances?.()||[])).filter(unit=>towerTypes[unit.towerId]);const fallback=team.length?team:(currentRun?.riftDraft?[]:[{uid:"starter-archer",towerId:"archer"}]);const signature=fallback.map(u=>u.uid+":"+u.towerId+":"+!!u.evolved+":"+(u.rank||1)+":"+(u.mutation?.id||"")).join("|");
  if(root.dataset.teamSignature!==signature){
    root.dataset.teamSignature=signature;
    root.innerHTML=fallback.map((unit,index)=>{const id=unit.towerId,t=towerTypes[id],artPath=({archer:"assets/towers/archer.png",arcane:"assets/towers/arcane.png",cannon:"assets/towers/cannon.png",crossbowman:"assets/towers/crossbowman/idle_01.png?v=crossbowman-hotbar-1","ballista-engineer":"assets/towers/ballista-engineer/ballista_engineer.png?v=ballista-engineer-1","rift-walker":"assets/towers/rift-walker/idle_01.png?v=rift-walker-hotbar-2",pyromancer:"assets/towers/pyromancer/pyromancer.png?v=pyromancer-tower-assets-5",bank:"assets/towers/bank/bank_preview.png?v=tower-art-5",skyscraper:"assets/towers/skyscraper/skyscraper_preview.png?v=tower-art-5","goblin-camp":"assets/towers/goblin-camp/goblin_camp_preview.png?v=goblin-camp-art-2","shadow-assassin":"assets/towers/shadow-assassin/frame_01.png?v=shadow-assassin-hotbar-1" ,runesmith:"assets/towers/runesmith/idle_01.png?v=runesmith-idle-1","war-drummer":"assets/towers/war-drummer/idle_01.png?v=war-drummer-assets-1","vael-zhar":(window.getRiftboundUnitEvolution?.(unit.uid)?.evolved??unit.evolved)?"assets/towers/vael-zhar/vael_zhar_evolved.png?v=vael-zhar-hotbar-art-2":"assets/towers/vael-zhar/vael_zhar_unevolved.png?v=vael-zhar-hotbar-art-2"})[id],art=artPath?'<img src="'+artPath+'" alt="" loading="lazy">':'<span class="tower-hotbar-glyph">'+({ "shadow-assassin":"✦",crossbowman:"⌁",pyromancer:"♨","ballista-engineer":"➤","rift-walker":"◇",runesmith:"⌘","war-drummer":"◉" }[id]||"✦")+'</span>';
      const rank=unit.rank||1,mutation=unit.mutation;const pips="●".repeat(rank)+"○".repeat(RIFT_DRAFT_CONFIG.maxRank-rank);const meta=currentRun?.riftDraft?'<small class="tower-unit-serial">'+(mutation?mutation.name.toUpperCase():"NO MUTATION")+' · '+pips+'</small>':'<small class="tower-unit-serial">'+unit.uid.replace("unit-","UNIT #")+'</small>';
      return '<button class="tower-button" title="'+(mutation?mutation.name+": "+mutation.upside+" / "+mutation.downside:"")+'" data-tower="'+id+'" data-unit-uid="'+unit.uid+'"><span class="tower-hotkey">'+(index+1)+'</span><span class="tower-icon">'+art+'</span><span>'+t.name.toUpperCase()+'</span>'+meta+'<strong>'+t.cost.toLocaleString()+' G</strong><span class="tower-count" data-tower-count>0/'+getTowerLimit(id,unit.uid)+'</span><span class="tower-limit-label" data-tower-limit hidden>MAX PLACED</span></button>';
    }).join("");
  }
  root.querySelectorAll(".tower-button").forEach(b=>{const type=towerTypes[b.dataset.tower],count=getTowerCount(b.dataset.tower),limit=getTowerLimit(b.dataset.tower,b.dataset.unitUid),maxed=count>=limit;
    const counter=b.querySelector("[data-tower-count]"),label=b.querySelector("[data-tower-limit]");
    if(counter)counter.textContent=count+"/"+limit;if(label)label.hidden=!maxed;
    b.classList.toggle("tower-button-maxed",maxed);b.classList.toggle("selected",selectedTower===b.dataset.tower&&selectedTowerUnitUid===b.dataset.unitUid);
    b.disabled=!currentRun||currentRun.gold<getTowerPlacementCost(b.dataset.tower)||currentRun.gameOver||maxed;
  });
}
let battleMessageTimeout=null;
function showBattleMessage(s){
  const message=document.getElementById("battle-message");if(!message)return;
  if(battleMessageTimeout){clearTimeout(battleMessageTimeout);battleMessageTimeout=null;}
  message.textContent=s;
  const isWaveAnnouncement=/^WAVE \d+ HAS BEGUN$/.test(s);
  message.classList.toggle("wave-announcement",isWaveAnnouncement);
  if(isWaveAnnouncement){battleMessageTimeout=setTimeout(()=>{message.textContent="";message.classList.remove("wave-announcement");battleMessageTimeout=null;},1000);}
}
function setWaveStatus(s){document.getElementById("wave-status").textContent=s;}
function getUnitSupportBuffs(t){
  const buffs={damage:0,attackSpeed:0};
  if(!currentRun?.towers?.length||towerTypes[t.type]?.support)return buffs;
  const seenSupportUnits=new Set();
  currentRun.towers.forEach(source=>{
    const aura=towerTypes[source.type]?.supportAura;
    if(!aura||seenSupportUnits.has(source.unitUid))return;
    const mutation=source.riftMutation||currentRun.riftDraft?.roster.find(unit=>unit.uid===source.unitUid)?.mutation||{};
    const radius=getTowerStats(source).range;
    if(Math.hypot(source.x-t.x,source.y-t.y)<=radius){
      seenSupportUnits.add(source.unitUid);
      const levelScale=(1+Math.max(0,(source.level||1)-1)*.12)*(1+Math.max(0,(source.riftRank||1)-1)*RIFT_DRAFT_CONFIG.rankDamagePerLevel);
      const trait=window.getRiftboundUnitTraitEffects?.(source.unitUid,source.type)||{};
      buffs.damage+=(aura.damage||0)*levelScale*(1+(trait.damage||0))*(1+(mutation.damage||0));
      buffs.attackSpeed+=(aura.attackSpeed||0)*levelScale*(1+(trait.attackSpeed||0))*(1+(mutation.speed||0));
    }
  });
  return buffs;
}
function getTowerStats(t){
  const base=towerTypes[t.type],u=t.upgrades||{damage:0,range:0,speed:0};
  if(base.economy||base.summoner||base.support){
    const trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{};
    const roster=currentRun?.riftDraft?.roster.find(item=>item.uid===t.unitUid);
    const mutation=roster?.mutation||t.riftMutation||{};
    const rank=Math.max(1,roster?.rank||t.riftRank||1);
    const range=(base.range||0)+(u.range||0)*22;
    const modifiedRange=range*(1+(trait.range||0))*(1+getCardEffect("rangePct",t))*(1+(mutation.range||0)+(rank-1)*RIFT_DRAFT_CONFIG.rankRangePerLevel);
    return {...base,damage:0,range:modifiedRange,fireRate:0,cooldown:Infinity};
  }
  if(t.type==="vael-zhar"){
    const evolved=!!t.evolved,trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{},support=getUnitSupportBuffs(t);
    const baseRange=300,baseCooldown=evolved?1.65:3.45;
    const upgradedRange=baseRange+(u.range||0)*22;
    const upgradedCooldown=Math.max(.18,baseCooldown-(u.speed||0)*.16);
    const fireRate=(1/upgradedCooldown)*(1+(trait.attackSpeed||0)+support.attackSpeed)*(1+getCardEffect("attackSpeedPct",t));
    const wavesClearedThisAct=Math.max(0,currentRun.currentWave-(currentRun.waveActive?1:0));
    const veteran=Math.min(getCardEffect("veteranDamageCap"),getCardEffect("veteranDamagePerWave")*Math.min(10,wavesClearedThisAct));
    const cardDamage=Math.min(.25,getCardEffect("damagePct",t)+(currentRun.castleHealth<=1?getCardEffect("lastStandDamage",t):0)+veteran);
    const roster=currentRun.riftDraft?.roster.find(item=>item.uid===t.unitUid),mutation=roster?.mutation,rank=Math.max(1,roster?.rank||1);
    let damage=(evolved?52:15)*1.2*(1+(u.damage||0)*.3)*(1+(trait.damage||0)+support.damage)*(1+cardDamage)*(1+(mutation?.damage||0)+(rank-1)*RIFT_DRAFT_CONFIG.rankDamagePerLevel);
    if(["shadow-assassin","crossbowman","pyromancer","ballista-engineer","rift-walker"].includes(t.type))damage*=.8;
    const range=upgradedRange*(1+(trait.range||0))*(1+getCardEffect("rangePct",t))*(1+(mutation?.range||0)+(rank-1)*RIFT_DRAFT_CONFIG.rankRangePerLevel);
    const mutatedFireRate=fireRate*(1+(mutation?.speed||0));
    return {...base,damage,range,fireRate:mutatedFireRate,cooldown:1/mutatedFireRate};
  }
  const bonuses=currentRun.skillBonuses||{};
  let damage=base.damage*(1+(u.damage||0)*.3);
  let range=base.range+(u.range||0)*22;
  const baseAttackInterval=(1/base.fireRate)*(t.type==="pyromancer"?1.08:1);
  let cooldown=Math.max(.18,baseAttackInterval-(u.speed||0)*.16);
  let fireRate=1/cooldown;
  if(t.type==="arcane"&&getRunCommanderId()==="arcanist")damage*=1.25;
  if(t.type==="arcane")damage*=1+(bonuses.arcaneDamage||0);
  if(t.type==="archer")damage*=1+(bonuses.archerDamage||0);
  if(t.type==="cannon")damage*=1+(bonuses.cannonDamage||0);
  damage*=1+(bonuses.damage||0);
  range*=1+(bonuses.range||0);
  if(t.type==="arcane")range*=1+(bonuses.arcaneRange||0);
  const trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{},support=getUnitSupportBuffs(t);
  damage*=1+(trait.damage||0)+support.damage;range*=1+(trait.range||0);fireRate*=1+(trait.attackSpeed||0)+support.attackSpeed;
  if(t.type==="cannon")damage*=1+(bonuses.areaDamage||0);
  if(currentRun.castleHealth>currentRun.maxCastleHealth*.5)damage*=1+(bonuses.healthyDamage||0);
  if(currentRun.castleHealth<currentRun.maxCastleHealth*.35)fireRate*=1+(bonuses.lowHealthSpeed||0);
  fireRate*=1+(bonuses.towerSpeed||0);
  const wavesClearedThisAct=Math.max(0,currentRun.currentWave-(currentRun.waveActive?1:0));
  const veteran=Math.min(getCardEffect("veteranDamageCap"),getCardEffect("veteranDamagePerWave")*Math.min(10,wavesClearedThisAct));
  const cardDamage=Math.min(.25,getCardEffect("damagePct",t)+(currentRun.castleHealth<=1?getCardEffect("lastStandDamage",t):0)+veteran);
  damage*=1+cardDamage;
  range*=1+getCardEffect("rangePct",t);
  if(currentRun.riftDraft){const roster=currentRun.riftDraft.roster.find(item=>item.uid===t.unitUid);const mutation=roster?.mutation;if(mutation){const rank=Math.max(1,roster.rank||1);damage*=1+(mutation.damage||0)+(rank-1)*RIFT_DRAFT_CONFIG.rankDamagePerLevel;range*=1+(mutation.range||0)+(rank-1)*RIFT_DRAFT_CONFIG.rankRangePerLevel;fireRate*=1+(mutation.speed||0);}}
  fireRate*=1+getCardEffect("attackSpeedPct",t);
  cooldown=1/fireRate;
  fireRate=1/cooldown;
  damage+=currentRun.towerDamageBonus;
  // Global +20% damage buff for all offensive tower types.
  damage*=1.2;
  if(["shadow-assassin","crossbowman","pyromancer","ballista-engineer","rift-walker"].includes(t.type))damage*=.8;
  return {...base,damage,range,fireRate,cooldown};
}
function environmentPalette(){
  if(currentRun?.raid?.stage===2)return {ground:"#302019",textureA:"#583322",textureB:"#21140f",pathDark:"#26150f",path:"#78543b",pathEdge:"#d98b54",treeDark:"#21140f",tree:"#68402c",treeLight:"#a65d37",trunk:"#65402c"};
  if(currentRun?.raid?.stage===3)return {ground:"#20182d",textureA:"#38274c",textureB:"#171020",pathDark:"#1a1025",path:"#59456c",pathEdge:"#b99ae8",treeDark:"#171020",tree:"#45335f",treeLight:"#8061a9",trunk:"#46324e"};
  if(currentRun?.raid?.stage===1)return {ground:"#25342b",textureA:"#344b3b",textureB:"#17251e",pathDark:"#18241d",path:"#6b7751",pathEdge:"#b6b17c",treeDark:"#142017",tree:"#355341",treeLight:"#78906a",trunk:"#584735"};
  if(currentRun?.area===4)return {ground:"#292139",textureA:"#3d3150",textureB:"#1a1526",pathDark:"#171321",path:"#685579",pathEdge:"#bca0d5",treeDark:"#171321",tree:"#49385c",treeLight:"#8a6da8",trunk:"#4c3b4e"};
  if(currentRun.area===2)return {ground:"#302B2A",textureA:"#403634",textureB:"#211F20",pathDark:"#382C29",path:"#776047",pathEdge:"#9B8060",treeDark:"#211C1B",tree:"#49403A",treeLight:"#6A5B50",trunk:"#554137"};
  if(currentRun.area===3)return {ground:"#26313C",textureA:"#344352",textureB:"#1D2935",pathDark:"#382C29",path:"#776047",pathEdge:"#9B8060",treeDark:"#1A2730",tree:"#344B5A",treeLight:"#607D91",trunk:"#52616D"};
  return {ground:"#263B2B",textureA:"#304632",textureB:"#203326",pathDark:"#382C29",path:"#776047",pathEdge:"#9B8060",treeDark:"#17251B",tree:"#315438",treeLight:"#426443",trunk:"#64472F"};
}
function drawScorchedGround(){
  if(!currentRun?.scorchedGround?.length)return;
  const now=performance.now()/180;
  currentRun.scorchedGround.forEach(zone=>{
    const fade=Math.min(1,zone.life/.65);
    ctx.save();ctx.globalAlpha=.5*fade;ctx.fillStyle="#6D2418";ctx.strokeStyle="#D65B25";ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(zone.x,zone.y+5,zone.radius,zone.radius*.58,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.globalAlpha=.75*fade;ctx.fillStyle="#F08A32";
    for(let i=0;i<5;i++){const angle=i*2.399+now;const x=zone.x+Math.cos(angle)*zone.radius*.58,y=zone.y+Math.sin(angle)*zone.radius*.34;const flicker=5+Math.abs(Math.sin(now+i))*5;ctx.beginPath();ctx.moveTo(x-3,y+5);ctx.lineTo(x,y-flicker);ctx.lineTo(x+3,y+5);ctx.closePath();ctx.fill();}
    ctx.restore();
  });
}
function drawBattlefield(){
  if(currentRun?.raid)ensureRaidMapLoaded();
  else ensureAreaBackgroundLoaded(currentRun?.area||1);
  const palette=environmentPalette();
  const raidBackground=currentRun?.raid&&raidMapImage.complete&&raidMapImage.naturalWidth>0?raidMapImage:null;
  if(raidBackground?.complete&&raidBackground.naturalWidth>0){ctx.drawImage(raidBackground,0,0,960,540);}
  else {
  const background=backgroundImages[currentRun.area];
  const hasIllustratedBackground=!!(background&&background.complete&&background.naturalWidth>0);
  if(hasIllustratedBackground){
    // Each realm image is drawn independently at native pixel-art proportions.
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(background,0,0,960,540);
  }else{
    let groundLayer=battlefieldGroundCache.get(currentRun.area);
    if(!groundLayer){
      groundLayer=document.createElement("canvas");
      groundLayer.width=960;groundLayer.height=540;
      const groundContext=groundLayer.getContext("2d");
      groundContext.fillStyle=palette.ground;
      groundContext.fillRect(0,0,960,540);
      drawGroundTexture(groundContext);
      drawTerrainDetails(groundContext);
      battlefieldGroundCache.set(currentRun.area,groundLayer);
    }
    ctx.drawImage(groundLayer,0,0);
    drawMapLandmarks();
    drawTrees();
  }
  }
  // Keep the route and all interactive game elements above the background artwork.
  if(!currentRun.riftDraft)drawPath();
  drawScorchedGround();
  // Illustrated map backgrounds provide the terrain; the fortress remains a separate model.
  const illustratedStoryMap=!!(currentRun.story&&backgroundImages[currentRun.area]?.complete&&backgroundImages[currentRun.area].naturalWidth>0);
  if (!currentRun.riftDraft && !illustratedStoryMap) drawPortal();
  // Keep the existing separate fortress model visible at the end of every realm road.
  drawCastle();
  drawCommanderModel();
  drawTowers();
  drawVaelBeams();
  drawEnemies();
  drawCombatVfx();
  drawGoblinUnits();
  drawProjectiles();
  drawSpectralAllies();
  drawCommanderEffects();
  drawPlacementPreview();
}
function drawGroundTexture(target=ctx){
  const p=environmentPalette();
  for(let x=0;x<960;x+=24)for(let y=0;y<540;y+=24){
    const seed=(x*17+y*29+getAreaIndex()*11)%11;
    if(seed<3){target.fillStyle=seed===0?p.textureA:p.textureB;target.globalAlpha=seed===0?.42:.24;target.fillRect(x+seed*3,y+(seed%2)*5,5+seed*3,4+seed*2);target.globalAlpha=1;}
    if(currentRun.area===2&&seed===4){target.strokeStyle="rgba(226,112,58,.22)";target.lineWidth=2;target.beginPath();target.moveTo(x,y);target.lineTo(x+8,y+5);target.lineTo(x+14,y+2);target.stroke();}
    if(currentRun.area===3&&seed===5){target.fillStyle="rgba(174,213,239,.22)";target.beginPath();target.moveTo(x+5,y);target.lineTo(x+10,y+8);target.lineTo(x+4,y+14);target.closePath();target.fill();}
    if(currentRun.area===4&&seed===6){target.strokeStyle="rgba(187,143,218,.26)";target.lineWidth=1.5;target.beginPath();target.moveTo(x-6,y+3);target.lineTo(x,y-5);target.lineTo(x+6,y+3);target.stroke();}
  }
}
function drawTerrainDetails(target=ctx){
  const area=currentRun.area;
  const vignette=target.createRadialGradient(480,265,150,480,265,650);
  vignette.addColorStop(0,"rgba(0,0,0,0)");
  vignette.addColorStop(1,area===4?"rgba(14,8,24,.52)":area===3?"rgba(5,13,24,.48)":area===2?"rgba(20,8,5,.42)":"rgba(5,15,8,.4)");
  target.fillStyle=vignette;target.fillRect(0,0,960,540);
  for(let x=18;x<950;x+=37)for(let y=18;y<530;y+=31){
    const seed=(x*19+y*31+area*47)%101;
    if(area===1){
      if(seed<23){target.save();target.translate(x+(seed%9),y+(seed%7));target.strokeStyle=seed%2?"rgba(113,151,91,.46)":"rgba(164,177,103,.38)";target.lineWidth=1.4;target.beginPath();target.moveTo(0,4);target.quadraticCurveTo(-5,-3,-4,-7);target.moveTo(0,4);target.quadraticCurveTo(4,-4,7,-6);target.stroke();target.restore();}
      else if(seed>84){target.fillStyle="rgba(185,133,210,.55)";target.beginPath();target.arc(x,y,2.2,0,Math.PI*2);target.fill();target.fillStyle="rgba(235,210,175,.62)";target.fillRect(x-1,y-4,2,3);}
      else if(seed>62&&seed<69){target.fillStyle="rgba(25,35,23,.36)";target.beginPath();target.ellipse(x,y,8,3,seed,0,Math.PI*2);target.fill();}
    }else if(area===2){
      if(seed<18){target.strokeStyle="rgba(17,15,15,.55)";target.lineWidth=2;target.beginPath();target.moveTo(x-5,y-4);target.lineTo(x,y);target.lineTo(x+7,y-2);target.lineTo(x+11,y+5);target.stroke();target.strokeStyle="rgba(218,91,43,.24)";target.lineWidth=1;target.beginPath();target.moveTo(x,y);target.lineTo(x+7,y-2);target.stroke();}
      else if(seed>78){target.fillStyle="rgba(10,9,10,.42)";target.beginPath();target.moveTo(x-5,y+3);target.lineTo(x-2,y-4);target.lineTo(x+4,y-6);target.lineTo(x+7,y+3);target.closePath();target.fill();target.fillStyle="rgba(170,91,60,.28)";target.fillRect(x-1,y-3,2,4);}
      else if(seed>51&&seed<57){target.fillStyle="rgba(255,126,59,.3)";target.beginPath();target.arc(x,y,1.7,0,Math.PI*2);target.fill();}
    }else if(area===4){
      if(seed<21){target.strokeStyle="rgba(188,151,219,.34)";target.lineWidth=1.5;target.beginPath();target.moveTo(x-7,y+5);target.lineTo(x-2,y);target.lineTo(x+2,y+2);target.lineTo(x+7,y-6);target.stroke();}
      else if(seed>78){target.fillStyle="rgba(177,130,214,.28)";target.beginPath();target.moveTo(x,y-6);target.lineTo(x+4,y);target.lineTo(x,y+6);target.lineTo(x-4,y);target.closePath();target.fill();}
      else if(seed>53&&seed<59){target.fillStyle="rgba(108,78,143,.4)";target.fillRect(x-3,y-2,7,5);}
    }else{
      if(seed<21){target.strokeStyle="rgba(164,204,229,.36)";target.lineWidth=1.5;target.beginPath();target.moveTo(x-7,y+5);target.lineTo(x-2,y);target.lineTo(x+1,y+2);target.lineTo(x+7,y-6);target.stroke();}
      else if(seed>78){target.fillStyle="rgba(198,225,242,.3)";target.beginPath();target.ellipse(x,y,8,3,seed,0,Math.PI*2);target.fill();target.fillStyle="rgba(225,241,250,.42)";target.fillRect(x-3,y-1,6,1);}
      else if(seed>53&&seed<59){target.fillStyle="rgba(132,190,221,.38)";target.beginPath();target.moveTo(x,y-5);target.lineTo(x-3,y+3);target.lineTo(x+3,y+3);target.closePath();target.fill();}
    }
  }
  target.save();target.strokeStyle=area===4?"rgba(188,151,219,.24)":area===3?"rgba(167,207,232,.22)":area===2?"rgba(195,112,78,.2)":"rgba(151,174,119,.2)";target.lineWidth=3;target.strokeRect(7,7,946,526);target.strokeStyle="rgba(0,0,0,.22)";target.lineWidth=1;target.strokeRect(12,12,936,516);target.restore();
}
function drawPath(){
  if(currentRun?.raid)return;
  const storyBackground=backgroundImages[currentRun.area];
  if(currentRun.story&&storyBackground?.complete&&storyBackground.naturalWidth>0){
    // Verdant Reach, Frostbound and Hollow Crown already carry their roads to the fortress side.
    // Do not paint a second causeway over an illustrated road.
    if(currentRun.area===1||currentRun.area===3||currentRun.area===4)return;
    // Ashen Wastes' authored road stops just short of the fortress gate.
    // Add only its short final stone causeway.
    const points=getPathPoints(),from=points[points.length-2],to=points[points.length-1];
    if(from&&to){
      ctx.save();ctx.lineCap="square";ctx.lineJoin="miter";ctx.beginPath();ctx.moveTo(Math.round(from.x),Math.round(from.y));ctx.lineTo(Math.round(to.x),Math.round(to.y));
      ctx.strokeStyle="rgba(0,0,0,.32)";ctx.lineWidth=26;ctx.stroke();
      ctx.strokeStyle="#8C735A";ctx.lineWidth=22;ctx.stroke();
      ctx.strokeStyle="#B59A76";ctx.lineWidth=17;ctx.stroke();
      ctx.strokeStyle="#927655";ctx.lineWidth=13;ctx.stroke();
      ctx.restore();
    }
    return;
  }
  const palette=currentRun?.raid?{...environmentPalette(),pathDark:"#111a35",pathEdge:"#6f8db8",path:"#2a3859"}:environmentPalette(),points=getPathPoints();
  ctx.save();
  ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();
  points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  // Keep the existing narrow road silhouette; add texture within and beside it.
  ctx.strokeStyle="rgba(0,0,0,.30)";ctx.lineWidth=28;ctx.stroke();
  ctx.strokeStyle=palette.pathDark;ctx.lineWidth=24;ctx.stroke();
  ctx.strokeStyle=palette.pathEdge;ctx.lineWidth=20;ctx.stroke();
  ctx.strokeStyle=palette.path;ctx.lineWidth=16;ctx.stroke();

  // Shallow wheel ruts and worn seams give the road a more natural surface.
  ctx.strokeStyle="rgba(37,28,24,.34)";ctx.lineWidth=1.2;
  ctx.setLineDash([7,13]);ctx.lineDashOffset=0;ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle="rgba(222,196,145,.30)";ctx.lineWidth=1;
  ctx.setLineDash([3,24]);ctx.stroke();ctx.setLineDash([]);

  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y;
    const len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len,steps=Math.floor(len/15);
    for(let j=1;j<steps;j++){
      const t=j/steps,x=a.x+dx*t,y=a.y+dy*t;
      const seed=(i*97+j*31+currentRun.area*53)%17;
      // Small irregular cobbles, worn earth flecks and edge gravel.
      if(seed===1||seed===7||seed===12){
        const side=seed===7?-1:1,offset=side*(7+(seed%3)*2);
        const px=x+nx*offset,py=y+ny*offset;
        ctx.fillStyle=seed===7?"rgba(35,27,23,.48)":"rgba(190,158,111,.36)";
        ctx.beginPath();ctx.ellipse(px,py,2.2,1.25,(i+j)*.37,0,Math.PI*2);ctx.fill();
      }else if(seed===3||seed===10){
        const offset=((seed%2)?-1:1)*((seed%4)+1);
        ctx.fillStyle="rgba(39,30,25,.30)";
        ctx.fillRect(Math.round(x+nx*offset),Math.round(y+ny*offset),2,1);
      }else if(seed===15){
        ctx.fillStyle="rgba(224,204,163,.32)";
        ctx.fillRect(Math.round(x)-1,Math.round(y),2,1);
      }
    }
  }
  // Scattered shoulder stones sit just outside the road edge, never widening it.
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y;
    const len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len,steps=Math.floor(len/38);
    for(let j=1;j<steps;j++){
      const seed=(i*41+j*19+currentRun.area*13)%9;
      if(seed!==2&&seed!==6)continue;
      const t=j/steps,side=seed===2?-1:1;
      const x=a.x+dx*t+nx*side*13,y=a.y+dy*t+ny*side*13;
      ctx.fillStyle=seed===2?"rgba(30,27,25,.55)":"rgba(155,130,98,.42)";
      ctx.beginPath();ctx.moveTo(x-3,y);ctx.lineTo(x-1,y-2);ctx.lineTo(x+3,y-1);ctx.lineTo(x+2,y+2);ctx.lineTo(x-2,y+2);ctx.closePath();ctx.fill();
    }
  }
  ctx.restore();
}
function drawTrees(){
  const p=environmentPalette();
  getTreePositions().forEach(([x,y],index)=>{
    ctx.save();
    if(currentRun.area===3){
      ctx.fillStyle="rgba(5,12,20,.35)";ctx.beginPath();ctx.ellipse(x,y+8,23,10,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.treeDark;ctx.beginPath();ctx.moveTo(x,y-42);ctx.lineTo(x-22,y+12);ctx.lineTo(x+22,y+12);ctx.closePath();ctx.fill();
      ctx.fillStyle=p.tree;ctx.beginPath();ctx.moveTo(x,y-36);ctx.lineTo(x-17,y+5);ctx.lineTo(x+17,y+5);ctx.closePath();ctx.fill();
      ctx.fillStyle=p.treeLight;ctx.beginPath();ctx.moveTo(x,y-30);ctx.lineTo(x-10,y-2);ctx.lineTo(x+10,y-2);ctx.closePath();ctx.fill();
      ctx.fillStyle="#B7DDF4";ctx.fillRect(x-2,y-20,3,9);
    }else if(currentRun.area===2){
      ctx.fillStyle="rgba(5,3,3,.35)";ctx.beginPath();ctx.ellipse(x,y+8,23,9,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.trunk;ctx.fillRect(x-4,y-3,8,18);
      ctx.fillStyle=p.treeDark;ctx.beginPath();ctx.moveTo(x,y-34);ctx.lineTo(x-24,y+5);ctx.lineTo(x+22,y+5);ctx.closePath();ctx.fill();
      ctx.fillStyle=p.tree;ctx.beginPath();ctx.moveTo(x-3,y-29);ctx.lineTo(x-18,y-1);ctx.lineTo(x+17,y-1);ctx.closePath();ctx.fill();
      ctx.fillStyle=p.treeLight;ctx.fillRect(x-3,y-22,6,5);
    }else{
      ctx.fillStyle="rgba(4,12,7,.35)";ctx.beginPath();ctx.ellipse(x,y+8,24,10,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.trunk;ctx.fillRect(x-5,y-2,10,20);
      ctx.fillStyle=p.treeDark;ctx.beginPath();ctx.arc(x,y-17,24,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.tree;ctx.beginPath();ctx.arc(x-8,y-23,16,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(x+9,y-19,17,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.treeLight;ctx.beginPath();ctx.arc(x-7,y-29,8,0,Math.PI*2);ctx.fill();
      if(index%3===0){ctx.fillStyle="rgba(180,120,220,.65)";ctx.fillRect(x+9,y-12,3,3);}
    }
    ctx.restore();
  });
}
function drawMapLandmarks(){
  const area=currentRun.area,now=performance.now();
  if(area===4){
    [[150,105],[350,75],[600,75],[820,105],[150,440],[350,465],[620,465],[820,430]].forEach(([x,y],i)=>{
      ctx.fillStyle="rgba(9,7,17,.4)";ctx.beginPath();ctx.ellipse(x,y+13,24,8,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#30243f";ctx.fillRect(x-8,y-18,16,30);ctx.fillStyle="#6b557f";ctx.fillRect(x-5,y-25,10,9);
      ctx.strokeStyle="rgba(196,156,232,.55)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-8,12+Math.sin(now/380+i)*2,0,Math.PI*2);ctx.stroke();
    });
  }else if(area===1){
    // Ancient mossy standing stones and luminous forest pools.
    [[300,455],[485,65],[805,465]].forEach(([x,y],i)=>{
      ctx.fillStyle="rgba(7,16,10,.35)";ctx.beginPath();ctx.ellipse(x,y+12,25,8,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#394B3A";ctx.fillRect(x-8,y-25,16,36);ctx.fillStyle="#65785A";ctx.fillRect(x-5,y-22,5,25);
      ctx.strokeStyle="rgba(173,132,218,.55)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-8,12+Math.sin(now/420+i)*2,0,Math.PI*2);ctx.stroke();
    });
    [[115,115],[480,470],[790,95]].forEach(([x,y])=>{ctx.fillStyle="rgba(133,89,177,.18)";ctx.beginPath();ctx.arc(x,y,18,0,Math.PI*2);ctx.fill();ctx.fillStyle="#A78BC4";ctx.fillRect(x-3,y-3,6,6);});
  }else if(area===2){
    // Obsidian outcrops and glowing fissures.
    [[170,185],[365,455],[550,70],[760,105],[910,360]].forEach(([x,y],i)=>{
      ctx.fillStyle="#171718";ctx.beginPath();ctx.moveTo(x-20,y+12);ctx.lineTo(x-11,y-15-(i%2)*8);ctx.lineTo(x+3,y-23);ctx.lineTo(x+21,y+12);ctx.closePath();ctx.fill();
      ctx.fillStyle="#5B4036";ctx.fillRect(x-5,y-7,4,14);
      ctx.strokeStyle="rgba(255,116,55,.55)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-12,y+7);ctx.lineTo(x-2,y);ctx.lineTo(x+5,y+6);ctx.lineTo(x+13,y-4);ctx.stroke();
    });
    [[310,80],[690,455]].forEach(([x,y])=>{ctx.fillStyle="rgba(238,91,39,.16)";ctx.beginPath();ctx.ellipse(x,y,30,13,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#D96D3D";ctx.fillRect(x-12,y-2,24,4);});
  }else{
    // Ice spires, frozen pools and frost-lit ruins.
    [[155,85],[330,475],[635,65],[800,455],[915,190]].forEach(([x,y],i)=>{
      ctx.fillStyle="rgba(4,13,23,.32)";ctx.beginPath();ctx.ellipse(x,y+14,22,8,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#63849A";ctx.beginPath();ctx.moveTo(x,y-34-(i%2)*10);ctx.lineTo(x-12,y+12);ctx.lineTo(x+12,y+12);ctx.closePath();ctx.fill();
      ctx.fillStyle="#B7DDF4";ctx.beginPath();ctx.moveTo(x-2,y-27);ctx.lineTo(x-5,y+5);ctx.lineTo(x+3,y+7);ctx.closePath();ctx.fill();
    });
    [[280,75],[745,470]].forEach(([x,y])=>{ctx.fillStyle="rgba(153,208,245,.16)";ctx.beginPath();ctx.arc(x,y,25,0,Math.PI*2);ctx.fill();ctx.strokeStyle="rgba(191,229,255,.55)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,17,0,Math.PI*2);ctx.stroke();});
  }
}
function drawPortal(){
  const routeStart=getPathPoints()[0]||{x:75,y:270};
  ctx.save();ctx.translate(routeStart.x-75,routeStart.y-270);
  const p=1+Math.sin(performance.now()/300)*.12;ctx.fillStyle="rgba(129,85,184,.15)";ctx.beginPath();ctx.arc(75,270,48*p,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#62447F";ctx.lineWidth=8;ctx.beginPath();ctx.ellipse(75,270,24,38,0,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle="#21102F";ctx.beginPath();ctx.ellipse(75,270,18,31,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#B99AE8";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(75,270,15,27,0,0,Math.PI*2);ctx.stroke();
  ctx.restore();
}
function drawCastle(){
  const routeEnd=getPathPoints().at(-1)||{x:896,y:270};
  // Use the existing animated fortress at the Ashen Wastes landmark.
  const castleAnchor=currentRun?.story&&currentRun.area===2?{x:870,y:258}:routeEnd;
  ctx.save();ctx.translate(castleAnchor.x-896,castleAnchor.y-270);
  // Prefer the animated sprite sheet, then the static PNG, and finally
  // the original canvas castle so the fortress is always visible.
  const sheet=fortressAnimation.image;
  const fallback=fortressAnimation.fallback;
  const displaySize=fortressAnimation.displaySize;
  const drawX=896-displaySize/2;
  const drawY=270-displaySize/2+16;
  if(sheet.complete&&sheet.naturalWidth>=fortressAnimation.frameWidth*fortressAnimation.frames&&sheet.naturalHeight>=fortressAnimation.frameHeight){
    const frame=Math.floor(performance.now()/1000*fortressAnimation.fps)%fortressAnimation.frames;
    ctx.drawImage(sheet,frame*fortressAnimation.frameWidth,0,fortressAnimation.frameWidth,fortressAnimation.frameHeight,drawX,drawY,displaySize,displaySize);
  }else if(fallback.complete&&fallback.naturalWidth>0){
    ctx.drawImage(fallback,drawX,drawY,displaySize,displaySize);
  }else{
    ctx.save();
    ctx.fillStyle="rgba(5,5,9,.42)";
  ctx.beginPath();ctx.ellipse(896,316,54,13,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#20202B";ctx.fillRect(850,296,91,29);
  ctx.fillStyle="#51485F";ctx.fillRect(855,230,82,76);
  ctx.fillStyle="#766982";ctx.fillRect(862,237,68,62);
  ctx.fillStyle="#91829A";ctx.fillRect(870,245,52,49);

  // Tower blocks and battlements.
  ctx.fillStyle="#3B3049";
  ctx.fillRect(852,220,23,84);ctx.fillRect(916,220,22,84);
  ctx.fillRect(850,216,7,13);ctx.fillRect(861,216,7,13);ctx.fillRect(872,216,5,13);
  ctx.fillRect(914,216,7,13);ctx.fillRect(925,216,7,13);ctx.fillRect(935,216,4,13);
  ctx.fillStyle="#B99AE8";
  ctx.fillRect(852,214,23,4);ctx.fillRect(916,214,22,4);
  ctx.fillStyle="#88799B";
  ctx.fillRect(856,230,15,3);ctx.fillRect(919,230,15,3);
  ctx.fillRect(860,238,8,54);ctx.fillRect(920,238,7,54);

  // Individual masonry courses and chipped stone highlights.
  ctx.strokeStyle="rgba(25,18,34,.58)";ctx.lineWidth=1;
  for(let y=252;y<301;y+=12){
    ctx.beginPath();ctx.moveTo(862,y);ctx.lineTo(930,y);ctx.stroke();
    const seam=(y%3)*5+879;
    ctx.beginPath();ctx.moveTo(seam,y-12);ctx.lineTo(seam,y);ctx.stroke();
  }
  ctx.fillStyle="rgba(214,195,225,.34)";
  ctx.fillRect(861,246,7,2);ctx.fillRect(922,250,5,2);ctx.fillRect(875,258,4,2);
  ctx.fillRect(906,282,5,2);ctx.fillRect(858,280,4,2);

  // Narrow arrow slits and the central arched gate.
  ctx.fillStyle="#21182B";
  ctx.fillRect(860,237,5,13);ctx.fillRect(924,237,5,13);
  ctx.fillRect(883,270,27,35);
  ctx.fillStyle="#A88CBF";
  ctx.fillRect(886,272,21,3);ctx.fillRect(883,275,3,28);ctx.fillRect(907,275,3,28);
  ctx.fillStyle="#17121E";
  ctx.fillRect(888,281,17,24);
  ctx.fillStyle="#D2B5E8";ctx.fillRect(900,286,2,2);

  // Small purple ward stones set into the parapet.
  ctx.fillStyle="rgba(185,154,232,.72)";
  ctx.fillRect(862,220,3,5);ctx.fillRect(926,220,3,5);
  ctx.fillStyle="rgba(185,154,232,.22)";
  ctx.fillRect(858,224,11,2);ctx.fillRect(922,224,11,2);
  ctx.restore();

  }
  if(currentRun.revivalAnimation>0){
    const progress=1-currentRun.revivalAnimation/2.4;
    const pulse=1+Math.sin(performance.now()/75)*.12;
    const radius=42+progress*48;
    ctx.save();ctx.globalAlpha=Math.max(0,1-progress*.8);
    const glow=ctx.createRadialGradient(896,266,8,896,266,radius);
    glow.addColorStop(0,"rgba(255,231,145,.42)");glow.addColorStop(1,"rgba(255,190,75,0)");
    ctx.fillStyle=glow;ctx.beginPath();ctx.arc(896,266,radius*pulse,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="rgba(255,224,137,.9)";ctx.lineWidth=3;ctx.beginPath();ctx.arc(896,266,radius*pulse,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<8;i++){const angle=i*Math.PI/4+performance.now()/500;const distance=22+progress*35;const sx=896+Math.cos(angle)*distance,sy=266+Math.sin(angle)*distance;ctx.fillStyle="#FFE9A6";ctx.beginPath();ctx.arc(sx,sy,2.5,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }
  if(currentRun.kingdomWardTimer>0){ctx.save();ctx.strokeStyle="rgba(255,220,130,.75)";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(896,266,58,62,0,0,Math.PI*2);ctx.stroke();ctx.restore();}

  const hpRatio=Math.max(0,Math.min(1,currentRun.castleHealth/currentRun.maxCastleHealth));
  const barX=846,barY=198,barW=104,barH=12;
  ctx.fillStyle="rgba(8,6,12,.94)";ctx.fillRect(barX-3,barY-3,barW+6,barH+6);
  ctx.strokeStyle="#D8C0FF";ctx.lineWidth=1.5;ctx.strokeRect(barX-3,barY-3,barW+6,barH+6);
  ctx.fillStyle="#38212B";ctx.fillRect(barX,barY,barW,barH);
  ctx.fillStyle=hpRatio>.6?"#69C77A":hpRatio>.3?"#E4B85C":"#E06470";
  ctx.fillRect(barX,barY,barW*hpRatio,barH);
  if(getRunCommanderId()==="warden"){
    if(wardenHudArtReady&&wardenHealthTextureCanvas.width){
      ctx.save();ctx.beginPath();ctx.rect(barX,barY,barW*hpRatio,barH);ctx.clip();
      ctx.globalAlpha=.28;ctx.drawImage(wardenHealthTextureCanvas,barX,barY,barW,barH);ctx.restore();
    }
    // Subtle stone-block cue, clipped to the filled portion of the fortress bar.
    ctx.save();ctx.beginPath();ctx.rect(barX,barY,barW*hpRatio,barH);ctx.clip();
    ctx.strokeStyle="rgba(225,235,244,.19)";ctx.lineWidth=.7;
    for(let x=barX+8;x<barX+barW*hpRatio;x+=16){
      ctx.beginPath();ctx.moveTo(x,barY);ctx.lineTo(x,barY+barH);ctx.stroke();
      ctx.beginPath();ctx.moveTo(x-8,barY+barH/2);ctx.lineTo(x+8,barY+barH/2);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.font=canvasFont(10,"Arial");ctx.textAlign="center";ctx.lineWidth=3;
  ctx.strokeStyle="#100B16";ctx.strokeText("FORTRESS  "+Math.ceil(currentRun.castleHealth)+" / "+currentRun.maxCastleHealth,898,190);
  ctx.fillStyle="#FFF";ctx.fillText("FORTRESS  "+Math.ceil(currentRun.castleHealth)+" / "+currentRun.maxCastleHealth,898,190);
  ctx.textAlign="left";
  ctx.restore();
}
function drawSpecialTower(t,selected){
  const x=t.x,y=t.y,level=t.level||1;
  const animation=newTowerAnimations[t.type],sheet=animation?.image;
  const sheetReady=!!(sheet&&sheet.complete&&sheet.naturalWidth>=animation.frameWidth*animation.frames&&sheet.naturalHeight>=animation.frameHeight);
  const fallback=towerSprites[t.type],fallbackReady=!!(fallback&&fallback.complete&&fallback.naturalWidth>0);
  // These sprites contain their own ground shadow at source y=104. Align that
  // shadow with the build point; do not paint a second, disconnected ellipse.
  const spriteTop=y-73,traitInfo=window.getRiftboundUnitTraitInfo?.(t.unitUid);
  ctx.save();
  if(sheetReady){
    const frame=Math.floor(performance.now()/1000*animation.fps)%animation.frames;
    ctx.imageSmoothingEnabled=false;
    drawTowerTraitSpriteOutline(t,traitInfo,sheet,frame*animation.frameWidth,0,animation.frameWidth,animation.frameHeight,x-38,spriteTop,76,88);ctx.drawImage(sheet,frame*animation.frameWidth,0,animation.frameWidth,animation.frameHeight,x-38,spriteTop,76,88);
  }else if(fallbackReady){
    ctx.imageSmoothingEnabled=false;
    if(t.type==="goblin-camp"){drawTowerTraitSpriteOutline(t,traitInfo,fallback,0,0,fallback.naturalWidth,fallback.naturalHeight,x-45,spriteTop,90,90);ctx.drawImage(fallback,x-45,spriteTop,90,90);}
    else{drawTowerTraitSpriteOutline(t,traitInfo,fallback,0,0,fallback.naturalWidth,fallback.naturalHeight,x-38,spriteTop,76,88);ctx.drawImage(fallback,x-38,spriteTop,76,88);}
  }else{
    drawTowerTraitSpriteOutline(t,traitInfo,null,0,0,0,0,x-25,y-53,50,62);ctx.fillStyle="#332A3D";ctx.fillRect(x-20,y-27,40,42);
    ctx.fillStyle="#B99A66";ctx.fillRect(x-24,y-32,48,6);
    ctx.fillStyle=t.type==="goblin-camp"?"#B66A3D":"#9A7BC4";
    ctx.beginPath();ctx.moveTo(x-23,y-32);ctx.lineTo(x,y-51);ctx.lineTo(x+23,y-32);ctx.closePath();ctx.fill();
    ctx.fillStyle="#F0D58A";ctx.fillRect(x-4,y-10,8,18);
    ctx.fillStyle="rgba(0,0,0,.28)";ctx.beginPath();ctx.ellipse(x,y+8,27,7,0,0,Math.PI*2);ctx.fill();
  }
  if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-43,y-80,86,92);}
  if(level>1){ctx.fillStyle="#F0D58A";ctx.font=canvasFont(11,"Arial");ctx.textAlign="center";ctx.fillText("+"+(level-1),x+34,y-66);}
  ctx.restore();
}
function drawShadowAssassin(t,selected,traitInfo){
  const now=performance.now(),attack=t.shadowAssassinAttack;
  const attacking=!!(attack&&attack.remaining>0);
  let x=t.x,y=t.y,drawAlpha=1;
  if(attacking){const p=Math.max(0,Math.min(1,attack.elapsed/attack.duration));const outEnd=.24,holdEnd=.68;
    if(p<outEnd){const q=p/outEnd;x=attack.originX+(attack.targetX-attack.originX)*q;y=attack.originY+(attack.targetY-attack.originY)*q;drawAlpha=Math.max(.08,1-q*.92);}
    else if(p<holdEnd){x=attack.targetX;y=attack.targetY;drawAlpha=1;}
    else{const q=(p-holdEnd)/(1-holdEnd);x=attack.targetX+(attack.originX-attack.targetX)*q;y=attack.targetY+(attack.originY-attack.targetY)*q;drawAlpha=Math.max(.08,q);}
  }
  x=Math.round(x);y=Math.round(y);
  const animation=attacking?(attack.critical?shadowAssassinAnimation.critical:shadowAssassinAnimation.attack):shadowAssassinAnimation.idle;
  const sheet=animation.image;
  const ready=!!(sheet&&sheet.complete&&sheet.naturalWidth>=animation.frames*shadowAssassinAnimation.frameWidth&&sheet.naturalHeight>=shadowAssassinAnimation.frameHeight);
  if(!ready){drawNewUnitModel(t,selected);return;}
  const stats=getTowerStats(t);
  if(getSettings().towerRanges||selected){
    ctx.beginPath();ctx.arc(x,y,stats.range,0,Math.PI*2);
    ctx.fillStyle=selected?"rgba(185,154,232,.10)":"rgba(185,154,232,.035)";ctx.fill();
    ctx.strokeStyle=selected?"rgba(220,195,255,.72)":"rgba(185,154,232,.18)";ctx.lineWidth=1;ctx.stroke();
  }
  const elapsed=attacking?attack.duration-attack.remaining:now/1000;
  const frame=attacking?Math.min(animation.frames-1,Math.floor(elapsed*animation.fps)):Math.floor(elapsed*animation.fps)%animation.frames;
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=drawAlpha;
  if(attacking){ctx.shadowColor=attack.critical?"#E8C8FF":"#9D72D4";ctx.shadowBlur=attack.critical?15:7;}
  drawTowerTraitSpriteOutline(t,traitInfo,sheet,frame*96,0,96,112,x-38,y-74,76,88);
  ctx.drawImage(sheet,frame*96,0,96,112,x-38,y-74,76,88);
  if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-43,y-80,86,92);}
  if(t.level>1){ctx.fillStyle="#F0D58A";ctx.font=canvasFont(11,"Arial");ctx.textAlign="center";ctx.fillText("+"+(t.level-1),x+30,y-78);}
  ctx.restore();
}
function drawRunesmith(t,selected,traitInfo){
  const x=Math.round(t.x),y=Math.round(t.y),animation=runesmithAnimation;
  const frame=Math.floor(performance.now()/1000*animation.fps)%animation.frames;
  const sprite=animation.images[frame];
  const ready=!!(sprite&&sprite.complete&&sprite.naturalWidth>=animation.frameWidth&&sprite.naturalHeight>=animation.frameHeight);
  if(!ready){drawNewUnitModel(t,selected);return;}
  const now=performance.now(),stats=getTowerStats(t);
  const spriteWidth=62,spriteHeight=72,spriteX=x-spriteWidth/2,spriteY=y+14-spriteHeight;
  ctx.save();ctx.imageSmoothingEnabled=false;
  ctx.strokeStyle="rgba(119,193,245,"+(0.10+Math.sin(now/330)*.025)+")";ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(x,y,stats.range,0,Math.PI*2);ctx.stroke();
  if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(x,y,stats.range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(185,154,232,.10)":"rgba(185,154,232,.035)";ctx.fill();ctx.strokeStyle=selected?"rgba(220,195,255,.72)":"rgba(185,154,232,.18)";ctx.lineWidth=1;ctx.stroke();}
  ctx.fillStyle="rgba(0,0,0,.32)";ctx.beginPath();ctx.ellipse(x,y+8,18,6,0,0,Math.PI*2);ctx.fill();
  drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,96,112,spriteX,spriteY,spriteWidth,spriteHeight);
  ctx.drawImage(sprite,0,0,96,112,spriteX,spriteY,spriteWidth,spriteHeight);
  if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-36,y-63,72,78);}
  if(t.level>1){ctx.fillStyle="#F0D58A";ctx.font=canvasFont(11,"Arial");ctx.textAlign="center";ctx.fillText("+"+(t.level-1),x+25,y-61);}
  ctx.restore();
}
function drawWarDrummer(t,selected,traitInfo){
  const x=Math.round(t.x),y=Math.round(t.y),now=performance.now(),stats=getTowerStats(t),attack=t.warDrummerAttack,attacking=!!attack;
  const frames=attacking?warDrummerAnimation.attack:warDrummerAnimation.idle,fps=attacking?warDrummerAnimation.attackFps:warDrummerAnimation.idleFps;
  const frame=attacking?warDrummerAnimation.attackFrameOrder[Math.min(warDrummerAnimation.attackFrameOrder.length-1,Math.floor(attack.elapsed*fps))]:Math.floor(now/1000*fps)%frames.length;
  const sprite=frames[frame]||frames[0];if(!(sprite&&sprite.complete&&sprite.naturalWidth>=96&&sprite.naturalHeight>=112)){drawNewUnitModel(t,selected);return;}
  const w=68,h=80,dx=x-w/2,dy=y+14-h;ctx.save();ctx.imageSmoothingEnabled=false;
  ctx.strokeStyle="rgba(222,112,65,"+(0.12+Math.sin(now/330)*.035)+")";ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,stats.range,0,Math.PI*2);ctx.stroke();
  if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(x,y,stats.range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(230,130,86,.10)":"rgba(230,130,86,.035)";ctx.fill();ctx.strokeStyle=selected?"rgba(255,184,139,.78)":"rgba(230,130,86,.24)";ctx.lineWidth=1;ctx.stroke();}
  ctx.fillStyle="rgba(0,0,0,.34)";ctx.beginPath();ctx.ellipse(x,y+8,20,6,0,0,Math.PI*2);ctx.fill();
  drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,96,112,dx,dy,w,h);ctx.drawImage(sprite,0,0,96,112,dx,dy,w,h);
  const beatPhase=(now%500)/500;
  if(!attacking&&beatPhase<.4){const cue=warDrummerAnimation.musicalImpact[Math.min(3,Math.floor(beatPhase*10))];if(cue?.complete&&cue.naturalWidth>0){ctx.globalAlpha=(1-beatPhase/.4)*.82;ctx.drawImage(cue,x-34,y-63,68,45);}}
  if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-39,y-70,78,86);}
  if(t.level>1){ctx.fillStyle="#F0D58A";ctx.font=canvasFont(11,"Arial");ctx.textAlign="center";ctx.fillText("+"+(t.level-1),x+29,y-68);}ctx.restore();
}

function drawNewUnitModel(t,selected){
  const x=Math.round(t.x),y=Math.round(t.y),type=t.type,now=performance.now();
  ctx.save();ctx.imageSmoothingEnabled=false;
  if(towerTypes[type]?.support){
    const auraColor=type==="runesmith"?"rgba(119,193,245,":"rgba(230,182,111,";
    ctx.strokeStyle=auraColor+(0.10+Math.sin(now/330)*.025)+")";ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(x,y,getTowerStats(t).range,0,Math.PI*2);ctx.stroke();
  }
  if(getSettings().towerRanges||selected){
    ctx.beginPath();ctx.arc(x,y,getTowerStats(t).range,0,Math.PI*2);
    ctx.fillStyle=selected?"rgba(185,154,232,.10)":"rgba(185,154,232,.035)";ctx.fill();
    ctx.strokeStyle=selected?"rgba(220,195,255,.72)":"rgba(185,154,232,.18)";ctx.lineWidth=1;ctx.stroke();
  }
  ctx.fillStyle="rgba(0,0,0,.32)";ctx.beginPath();ctx.ellipse(x,y+8,22,7,0,0,Math.PI*2);ctx.fill();
  if(type==="shadow-assassin"){
    ctx.fillStyle="#211A2B";ctx.fillRect(x-9,y-27,18,29);ctx.fillStyle="#514064";ctx.fillRect(x-8,y-35,16,13);
    ctx.fillStyle="#B58AE8";ctx.fillRect(x-3,y-29,3,2);ctx.fillRect(x+3,y-29,3,2);
    ctx.fillStyle="#BFC2D1";ctx.fillRect(x-17,y-14,3,17);ctx.fillRect(x+14,y-14,3,17);ctx.fillStyle="#7455A1";ctx.fillRect(x-12,y-2,24,7);
  }else if(type==="crossbowman"){
    ctx.fillStyle="#684C3A";ctx.fillRect(x-10,y-19,20,27);ctx.fillStyle="#A9A7A0";ctx.fillRect(x-11,y-34,22,14);
    ctx.fillStyle="#C2B9A5";ctx.fillRect(x-9,y-36,18,4);ctx.fillStyle="#6E4533";ctx.fillRect(x-16,y-13,32,4);
    ctx.fillStyle="#D7B77B";ctx.fillRect(x-2,y-17,4,16);ctx.fillStyle="#E2D6BD";ctx.fillRect(x-1,y-22,2,24);
  }else if(type==="pyromancer"){
    ctx.fillStyle="#6D3028";ctx.fillRect(x-10,y-22,20,30);ctx.fillStyle="#B94E2F";ctx.fillRect(x-14,y-25,28,8);
    ctx.fillStyle="#382333";ctx.beginPath();ctx.moveTo(x-12,y-26);ctx.lineTo(x,y-43);ctx.lineTo(x+12,y-26);ctx.fill();
    ctx.fillStyle="#F1A044";ctx.fillRect(x+13,y-25,5,5);ctx.fillStyle="#FFE08A";ctx.fillRect(x+15,y-31,3,7);
  }else if(type==="ballista-engineer"){
    ctx.fillStyle="#66513D";ctx.fillRect(x-20,y-9,40,9);ctx.fillStyle="#A7A59A";ctx.fillRect(x-18,y-25,36,5);
    ctx.fillStyle="#8C6745";ctx.fillRect(x-4,y-29,8,21);ctx.fillStyle="#B58A57";ctx.fillRect(x-23,y-31,46,4);
    ctx.fillStyle="#9B9A8B";ctx.fillRect(x-6,y-38,12,10);ctx.fillStyle="#D8C78F";ctx.fillRect(x-3,y-35,6,3);ctx.fillStyle="#4E6B64";ctx.fillRect(x-10,y-16,20,12);
  }else if(type==="rift-walker"){
    ctx.fillStyle="#26334A";ctx.fillRect(x-11,y-22,22,30);ctx.fillStyle="#415D7A";ctx.fillRect(x-8,y-34,16,14);
    ctx.fillStyle="#79F0E8";ctx.fillRect(x-3,y-29,6,3);ctx.fillStyle="#55C7D3";ctx.fillRect(x-16,y-18,5,20);ctx.fillRect(x+11,y-18,5,20);
    ctx.strokeStyle="#74E5E5";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-8,20+Math.sin(now/180)*2,0,Math.PI*2);ctx.stroke();
  }else if(type==="runesmith"){
    ctx.fillStyle="#5A493E";ctx.fillRect(x-13,y-23,26,31);ctx.fillStyle="#B28B66";ctx.fillRect(x-10,y-34,20,12);
    ctx.fillStyle="#D8D2BE";ctx.fillRect(x-8,y-38,16,5);ctx.fillStyle="#78B8E8";ctx.fillRect(x-3,y-29,6,3);
    ctx.fillStyle="#6DA9D7";ctx.fillRect(x-18,y-13,4,4);ctx.fillRect(x+14,y-13,4,4);
    ctx.strokeStyle="rgba(119,193,245,.8)";ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y-8,18+Math.sin(now/280)*2,0,Math.PI*2);ctx.stroke();
  }else if(type==="war-drummer"){
    ctx.fillStyle="#713D36";ctx.fillRect(x-13,y-25,26,33);ctx.fillStyle="#C18A54";ctx.fillRect(x-11,y-36,22,12);
    ctx.fillStyle="#E0C18B";ctx.fillRect(x-17,y-11,34,17);ctx.fillStyle="#6B3A2D";ctx.fillRect(x-15,y-9,30,13);
    ctx.fillStyle="#E6BD75";ctx.fillRect(x-2,y-6,4,7);ctx.fillStyle="#D9B57A";ctx.fillRect(x-19,y-32,3,15);ctx.fillRect(x+16,y-32,3,15);
  }
  if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-24,y-47,48,57);}
  ctx.restore();
}
function drawPyromancer(t,selected,traitInfo){
 const x=Math.round(t.x),y=Math.round(t.y),anim=t.pyromancerAnimation,attacking=anim?.mode==="attack";
 const frames=attacking?pyromancerTowerAnimation.attack:pyromancerTowerAnimation.idle;
 const fps=attacking?pyromancerTowerAnimation.attackFps:pyromancerTowerAnimation.idleFps;
 const frame=attacking?Math.min(frames.length-1,Math.floor(anim.elapsed*fps)):Math.floor(performance.now()/1000*fps)%frames.length;
 const sprite=frames[frame]||frames[0],maxWidth=76,maxHeight=88;
 if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(x,y,getTowerStats(t).range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(240,126,55,.10)":"rgba(240,126,55,.035)";ctx.fill();ctx.strokeStyle=selected?"rgba(255,174,105,.75)":"rgba(240,126,55,.2)";ctx.lineWidth=1;ctx.stroke();}
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.fillStyle="rgba(0,0,0,.32)";ctx.beginPath();ctx.ellipse(x,y+7,22,7,0,0,Math.PI*2);ctx.fill();
 if(sprite?.complete&&sprite.naturalWidth>0){
   const scale=Math.min(maxWidth/sprite.naturalWidth,maxHeight/sprite.naturalHeight);
   const w=Math.max(1,Math.round(sprite.naturalWidth*scale)),h=Math.max(1,Math.round(sprite.naturalHeight*scale));
   const dx=Math.round(x-w/2),dy=Math.round(y+6-h);
   drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,sprite.naturalWidth,sprite.naturalHeight,dx,dy,w,h);
   ctx.drawImage(sprite,dx,dy,w,h);
 }else{
   ctx.fillStyle="#713126";ctx.fillRect(x-9,y-27,18,30);ctx.fillStyle="#B64C2E";ctx.beginPath();ctx.moveTo(x-15,y-24);ctx.lineTo(x,y-48);ctx.lineTo(x+15,y-24);ctx.fill();ctx.fillStyle="#F5A33B";ctx.fillRect(x+12,y-43,4,10);ctx.fillStyle="#FFF0A0";ctx.fillRect(x+13,y-48,3,7);
 }
 if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-43,y-94,86,102);}ctx.restore();
}
function drawBallistaEngineer(t,selected,traitInfo){
 const x=Math.round(t.x),y=Math.round(t.y),anim=t.ballistaEngineerAnimation,attacking=anim?.mode==="attack";
 const frames=attacking?ballistaEngineerAnimation.attack:ballistaEngineerAnimation.idle,fps=attacking?ballistaEngineerAnimation.attackFps:ballistaEngineerAnimation.idleFps;
 const frame=attacking?Math.min(frames.length-1,Math.floor(anim.elapsed*fps)):Math.floor(performance.now()/1000*fps)%frames.length;
 const sprite=frames[frame]||frames[0],w=76,h=88,dx=x-w/2,dy=y+6-h;
 if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(x,y,getTowerStats(t).range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(153,177,145,.11)":"rgba(153,177,145,.035)";ctx.fill();ctx.strokeStyle=selected?"rgba(191,216,173,.76)":"rgba(153,177,145,.2)";ctx.lineWidth=1;ctx.stroke();}
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.fillStyle="rgba(0,0,0,.32)";ctx.beginPath();ctx.ellipse(x,y+7,23,7,0,0,Math.PI*2);ctx.fill();
 if(sprite?.complete&&sprite.naturalWidth>0){drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,sprite.naturalWidth,sprite.naturalHeight,dx,dy,w,h);ctx.drawImage(sprite,dx,dy,w,h);}
 else if(ballistaEngineerArt.complete&&ballistaEngineerArt.naturalWidth>0){const scale=Math.min(w/ballistaEngineerArt.naturalWidth,h/ballistaEngineerArt.naturalHeight),aw=ballistaEngineerArt.naturalWidth*scale,ah=ballistaEngineerArt.naturalHeight*scale;ctx.drawImage(ballistaEngineerArt,Math.round(x-aw/2),Math.round(y+6-ah),Math.round(aw),Math.round(ah));}
 else{ctx.fillStyle="#52665A";ctx.fillRect(x-11,y-26,22,32);ctx.fillStyle="#C39A5B";ctx.fillRect(x-9,y-38,18,14);ctx.fillStyle="#77A99A";ctx.fillRect(x-12,y-17,24,12);}
 if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-42,y-91,84,101);}ctx.restore();
}
function drawCrossbowman(t,selected,traitInfo){
 const x=Math.round(t.x),y=Math.round(t.y),anim=t.crossbowmanAnimation,attacking=anim?.mode==="attack";
 if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(x,y,getTowerStats(t).range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(185,154,232,.10)":"rgba(185,154,232,.035)";ctx.fill();ctx.strokeStyle=selected?"rgba(220,195,255,.72)":"rgba(185,154,232,.18)";ctx.lineWidth=1;ctx.stroke();}
 const spriteWidth=52,spriteHeight=70,spriteX=x-spriteWidth/2,spriteY=y-spriteHeight;
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.fillStyle="rgba(0,0,0,.32)";ctx.beginPath();ctx.ellipse(x,y+7,19,6,0,0,Math.PI*2);ctx.fill();
 const frames=attacking?crossbowmanAnimation.attack:crossbowmanAnimation.idle;
 const frame=attacking?Math.min(frames.length-1,Math.floor(anim.elapsed*crossbowmanAnimation.attackFps)):Math.floor(performance.now()/1000*crossbowmanAnimation.idleFps)%frames.length;
 const sprite=frames[frame]||frames[0];
 if(sprite?.complete&&sprite.naturalWidth>0){drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,sprite.naturalWidth,sprite.naturalHeight,spriteX,spriteY,spriteWidth,spriteHeight);ctx.drawImage(sprite,spriteX,spriteY,spriteWidth,spriteHeight);}
 else{ctx.fillStyle="#684C3A";ctx.fillRect(x-8,y-16,16,22);ctx.fillStyle="#A9A7A0";ctx.fillRect(x-9,y-29,18,12);ctx.fillStyle="#6E4533";ctx.fillRect(x-13,y-11,26,4);ctx.fillStyle="#D7B77B";ctx.fillRect(x-2,y-14,4,13);}
 if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-29,y-73,58,76);}ctx.restore();
}
/* Replaced by per-trait pixel-art passes. */
function drawTowers(){
  if(!currentRun)return;
  currentRun.towers.forEach(t=>{
    const s=getTowerStats(t),selected=t===selectedTowerEntity,traitInfo=window.getRiftboundUnitTraitInfo?.(t.unitUid);
    drawTowerTraitGroundVfx(t,traitInfo);
    if(t.type==="vael-zhar"){
       if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(t.x,t.y,s.range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(185,154,232,.12)":"rgba(185,154,232,.06)";ctx.fill();ctx.strokeStyle=selected?"rgba(220,195,255,.75)":"rgba(185,154,232,.2)";ctx.lineWidth=selected?2:1;ctx.stroke();}
       drawVaelZhar(t,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;
     }
    if(t.type==="crossbowman"){drawCrossbowman(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(t.type==="ballista-engineer"){drawBallistaEngineer(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(t.type==="pyromancer"){drawPyromancer(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
     if(t.type==="rift-walker"){drawRiftWalker(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(towerTypes[t.type].economy||towerTypes[t.type].summoner){drawSpecialTower(t,selected);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(t.type==="shadow-assassin"){drawShadowAssassin(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(t.type==="runesmith"){drawRunesmith(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(t.type==="war-drummer"){drawWarDrummer(t,selected,traitInfo);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(towerTypes[t.type].procedural){drawNewUnitModel(t,selected);drawTowerTraitOverlayVfx(t,traitInfo);return;}
    if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(t.x,t.y,s.range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(185,154,232,.12)":"rgba(185,154,232,.06)";ctx.fill();ctx.strokeStyle=selected?"rgba(220,195,255,.75)":"rgba(185,154,232,.2)";ctx.lineWidth=selected?2:1;ctx.stroke();}
    if(getRunCommanderId()==="arcanist"&&t.type==="arcane"){
      ctx.save();ctx.globalAlpha=.32+Math.sin(performance.now()/360+t.x*.02)*.06;ctx.strokeStyle="#B88AFF";ctx.lineWidth=2;ctx.shadowColor="#A66BFF";ctx.shadowBlur=12;
      ctx.beginPath();ctx.ellipse(t.x,t.y+8,28,12,0,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    const archerAttack=t.type==="archer"&&t.archerAnimation?.mode==="attack";
    const arcaneAttack=t.type==="arcane"&&t.arcaneAnimation?.mode==="attack";
    const cannonAttack=t.type==="cannon"&&t.cannonAnimation?.mode==="attack";
    const newTowerAnimation=newTowerAnimations[t.type];
    const isAnimatedTower=t.type==="archer"||t.type==="arcane"||t.type==="cannon"||!!newTowerAnimation;
    const animationConfig=t.type==="archer"?archerAnimation:t.type==="arcane"?arcaneAnimation:t.type==="cannon"?cannonAnimation:null;
    const activeAttack=t.type==="archer"?archerAttack:t.type==="arcane"?arcaneAttack:cannonAttack;
    const towerAnimation=t.type==="archer"?t.archerAnimation:t.type==="arcane"?t.arcaneAnimation:t.cannonAnimation;
    const animationSheet=newTowerAnimation?newTowerAnimation.image:(activeAttack?animationConfig.attack.image:animationConfig.idle.image);
    const animationSheetReady=animationSheet.complete&&animationSheet.naturalWidth>0;
    const sprite=isAnimatedTower?(animationSheetReady?animationSheet:towerSprites[t.type]):towerSprites[t.type];
    if(isAnimatedTower&&animationSheetReady){
      const frame=newTowerAnimation
        ?Math.floor(performance.now()/1000*newTowerAnimation.fps)%newTowerAnimation.frames
        :activeAttack?Math.min(animationConfig.attack.frames-1,Math.floor(towerAnimation.elapsed*animationConfig.attack.fps)):Math.floor(performance.now()/1000*animationConfig.idle.fps)%animationConfig.idle.frames;
      ctx.save();ctx.imageSmoothingEnabled=false;
      if(getRunCommanderId()==="arcanist"&&t.type==="arcane"){ctx.shadowColor="#B88AFF";ctx.shadowBlur=10;}
      drawTowerTraitSpriteOutline(t,traitInfo,animationSheet,frame*96,0,96,112,t.x-38,t.y-84,76,88);ctx.drawImage(animationSheet,frame*96,0,96,112,t.x-38,t.y-84,76,88);
      ctx.restore();
    }else if(sprite&&sprite.complete&&sprite.naturalWidth>0){
      ctx.save();
      ctx.imageSmoothingEnabled=false;
      if(getRunCommanderId()==="arcanist"&&t.type==="arcane"){ctx.shadowColor="#B88AFF";ctx.shadowBlur=10;}
      drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,sprite.naturalWidth,sprite.naturalHeight,t.x-38,t.y-84,76,88);ctx.drawImage(sprite,t.x-38,t.y-84,76,88);
      ctx.restore();
    }else{
      drawTowerTraitSpriteOutline(t,traitInfo,null,0,0,0,0,t.x-18,t.y-18,36,36);ctx.fillStyle="#241932";ctx.fillRect(t.x-16,t.y-16,32,32);ctx.strokeStyle=s.color;ctx.lineWidth=2;ctx.strokeRect(t.x-16,t.y-16,32,32);
      ctx.fillStyle=s.color;ctx.fillRect(t.x-8,t.y-8,16,16);ctx.fillStyle="#E5DDF0";ctx.fillRect(t.x-3,t.y-3,6,6);
    }
    drawTowerTraitOverlayVfx(t,traitInfo);
    if(t.level>1){
      ctx.fillStyle="#F0D58A";ctx.font=canvasFont(11,"Arial");ctx.textAlign="center";
      ctx.fillText("+"+(t.level-1),t.x+30,t.y-78);ctx.textAlign="left";
    }
  });
  const now=performance.now(),beatPhase=(now%500)/500;
  if(beatPhase<.45){
    const cue=warDrummerAnimation.speedLines[Math.min(3,Math.floor(beatPhase*4/.45))];
    if(cue?.complete&&cue.naturalWidth>0)currentRun.towers.forEach(target=>{
      if(towerTypes[target.type]?.support||getUnitSupportBuffs(target).attackSpeed<=0)return;
      ctx.save();ctx.globalAlpha=(1-beatPhase/.45)*.72;ctx.imageSmoothingEnabled=false;
      ctx.drawImage(cue,Math.round(target.x-34),Math.round(target.y-71),68,45);ctx.restore();
    });
  }
}
function drawRiftWalkerPortal(x,y,elapsed){const frames=riftWalkerAnimation.portal,frame=Math.min(frames.length-1,Math.floor(Math.max(0,elapsed)*18)),sprite=frames[frame];if(!sprite?.complete||!sprite.naturalWidth)return;ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=Math.max(.15,1-Math.max(0,elapsed-.28)*2);ctx.drawImage(sprite,Math.round(x-32),Math.round(y-18),64,36);ctx.restore();}
function drawRiftWalker(t,selected,traitInfo){const anim=t.riftWalkerAnimation,attacking=!!anim,x=attacking&&anim.elapsed>=.38?Math.round(anim.target?.x??anim.targetX):Math.round(t.x),y=attacking&&anim.elapsed>=.38?Math.round(anim.target?.y??anim.targetY):Math.round(t.y),hidden=attacking&&anim.elapsed>=.19&&anim.elapsed<.43,frames=attacking&&anim.elapsed>=.43?riftWalkerAnimation.attack:riftWalkerAnimation.idle,fps=attacking&&anim.elapsed>=.43?riftWalkerAnimation.attackFps:riftWalkerAnimation.idleFps,frame=attacking&&anim.elapsed>=.43?Math.min(frames.length-1,Math.floor((anim.elapsed-.43)*fps)):Math.floor(performance.now()/1000*fps)%frames.length,sprite=frames[frame]||frames[0];if(getSettings().towerRanges||selected){ctx.beginPath();ctx.arc(t.x,t.y,getTowerStats(t).range,0,Math.PI*2);ctx.fillStyle=selected?"rgba(99,201,208,.10)":"rgba(99,201,208,.035)";ctx.fill();ctx.strokeStyle=selected?"rgba(129,232,235,.75)":"rgba(99,201,208,.2)";ctx.lineWidth=1;ctx.stroke();}if(attacking){drawRiftWalkerPortal(t.x,t.y,anim.elapsed);if(anim.elapsed>=.34)drawRiftWalkerPortal(anim.target?.x??anim.targetX,anim.target?.y??anim.targetY,Math.max(0,anim.elapsed-.34));}ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalAlpha=hidden?0:attacking&&anim.elapsed<.43?Math.max(.12,1-anim.elapsed/.24):1;ctx.fillStyle="rgba(0,0,0,.32)";ctx.beginPath();ctx.ellipse(x,y+7,23,7,0,0,Math.PI*2);ctx.fill();if(sprite?.complete&&sprite.naturalWidth>0){drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,sprite.naturalWidth,sprite.naturalHeight,x-38,y-84,76,88);ctx.drawImage(sprite,x-38,y-84,76,88);}else{ctx.fillStyle="#26334A";ctx.fillRect(x-13,y-27,26,34);ctx.fillStyle="#79F0E8";ctx.fillRect(x-4,y-34,8,4);}if(selected){ctx.strokeStyle="#F0D58A";ctx.lineWidth=2;ctx.strokeRect(x-42,y-91,84,101);}ctx.restore();}
function drawCombatVfx(){const particles=currentRun?.vfxParticles;if(!particles?.length)return;ctx.save();ctx.imageSmoothingEnabled=false;for(let i=0;i<particles.length;i++){const p=particles[i];ctx.globalAlpha=Math.max(0,p.life/p.maxLife);if(p.spriteType==="rift-walker-impact"){const list=riftWalkerAnimation.impact,progress=1-p.life/p.maxLife,frame=Math.min(list.length-1,Math.floor(progress*list.length)),sprite=list[frame];if(sprite?.complete&&sprite.naturalWidth>0){ctx.drawImage(sprite,Math.round(p.x-38),Math.round(p.y-38),76,76);continue;}}if(p.spriteType==="ballista-impact"){const list=ballistaEngineerAnimation.impact,progress=1-p.life/p.maxLife,frame=Math.min(list.length-1,Math.floor(progress*list.length)),sprite=list[frame];if(sprite?.complete&&sprite.naturalWidth>0){ctx.drawImage(sprite,Math.round(p.x-34),Math.round(p.y-34),68,68);continue;}}if(p.spriteType==="pyromancer-impact"){const list=pyromancerTowerAnimation.impact,progress=1-p.life/p.maxLife,frame=Math.min(list.length-1,Math.floor(progress*list.length)),sprite=list[frame];if(sprite?.complete&&sprite.naturalWidth>0){ctx.drawImage(sprite,Math.round(p.x-31),Math.round(p.y-31),62,62);continue;}}if(p.spriteType==="crossbow-impact"||p.spriteType==="crossbow-ability"){const list=p.spriteType==="crossbow-impact"?crossbowmanAnimation.impacts:crossbowmanAnimation.abilities;const progress=1-p.life/p.maxLife,frame=Math.min(list.length-1,Math.floor(progress*list.length)),sprite=list[frame];if(sprite?.complete&&sprite.naturalWidth>0){const size=p.spriteType==="crossbow-ability"?48:42;ctx.drawImage(sprite,Math.round(p.x-size/2),Math.round(p.y-size/2),size,size);continue;}}ctx.fillStyle=p.color;ctx.fillRect(Math.round(p.x),Math.round(p.y),p.size,p.size);}ctx.restore();}
function drawEnemies(){
  if(!currentRun)return;
  currentRun.enemies.forEach(e=>{
    const t=enemyTypes[e.type],size=t.size;
    const family=enemySpriteFamilies[e.type];
    const sprite=enemySpriteImages[family];
    if(sprite&&sprite.complete&&sprite.naturalWidth>0){
      const frame=Math.floor((e.animationTime||0)*enemySpriteFrame.fps)%enemySpriteFrame.frames;
      const scale=e.isBoss?2.75:2.55;
      const width=size*scale,height=size*scale;
      ctx.save();
      ctx.imageSmoothingEnabled=false;
      if(e.type==="rift-alpha"||e.type==="frost-wyrm")ctx.filter="hue-rotate(155deg) saturate(.9)";
      else if(e.type==="goblin-warlord")ctx.filter="hue-rotate(12deg) saturate(1.15)";
      // Enemy SVG frames include their own ground shadow at y=85/96.
      // Anchor that shadow to the route centreline instead of placing the
      // sprite's visual centre on the waypoint.
      ctx.drawImage(sprite,frame*enemySpriteFrame.width,0,enemySpriteFrame.width,enemySpriteFrame.height,
        e.x-width/2,e.y-height*(85/96),width,height);
      ctx.restore();
    }else{
      // Keep a centred shadow and visible fallback if an asset fails to load.
      ctx.fillStyle="rgba(0,0,0,.32)";
      ctx.beginPath();ctx.ellipse(e.x,e.y,size*(e.isBoss?1.05:.82),Math.max(3,size*.2),0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=t.color;ctx.strokeStyle="rgba(20,12,28,.95)";ctx.lineWidth=3;
      if(e.isBoss){ctx.beginPath();ctx.ellipse(e.x,e.y,size*.9,size*.85,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
      else{ctx.fillRect(e.x-size/2,e.y-size/2,size,size);}
      ctx.fillStyle="#241932";ctx.fillRect(e.x-4,e.y-3,3,3);ctx.fillRect(e.x+2,e.y-3,3,3);
    }

    if(e.hitFlash>0){ctx.save();ctx.globalAlpha=Math.min(1,e.hitFlash/.12)*.72;ctx.fillStyle="#FFFFFF";ctx.beginPath();ctx.arc(e.x,e.y,size*.68,0,Math.PI*2);ctx.fill();ctx.restore();}
    if(e.slowTimer>0){
      ctx.save();ctx.strokeStyle="rgba(145,220,255,.8)";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(e.x,e.y,size*.95,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    if(e.burnTimer>0){
      const flame=performance.now()/75;
      for(let f=0;f<3;f++){
        const fx=e.x+(f-1)*7,fy=e.y-size/2-5-Math.abs(Math.sin(flame+f))*8;
        ctx.fillStyle=f%2?"#FF9B42":"#FFE08A";
        ctx.beginPath();ctx.moveTo(fx-4,fy+9);ctx.quadraticCurveTo(fx-7,fy,fx,fy-7-Math.sin(flame+f)*3);ctx.quadraticCurveTo(fx+7,fy,fx+4,fy+9);ctx.closePath();ctx.fill();
      }
    }
    if(currentRun.markedEnemy===e&&currentRun.markedTimer>0){
      const pulse=1+Math.sin(performance.now()/90)*.08;
      ctx.save();ctx.globalAlpha=.92;ctx.imageSmoothingEnabled=false;
      if(huntmasterMarkedPreyImage.complete&&huntmasterMarkedPreyImage.naturalWidth>0){
        const markerSize=(size+35)*pulse;
        ctx.drawImage(huntmasterMarkedPreyImage,e.x-markerSize/2,e.y-markerSize/2,markerSize,markerSize);
      }else{
        ctx.strokeStyle="#D84A4A";ctx.lineWidth=3;ctx.beginPath();ctx.arc(e.x,e.y,(size+10)*pulse,0,Math.PI*2);ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle="#F18A75";ctx.font=canvasFont(10,"Pixelify Sans");ctx.textAlign="center";ctx.fillText("MARKED",e.x,e.y-size-22);
    }
    const w=e.isBoss?88:(e.type==="treant"?72:48),p=Math.max(0,e.health/e.maxHealth),barY=e.y-size-17;
    ctx.fillStyle="rgba(8,6,12,.96)";ctx.fillRect(e.x-w/2-2,barY-2,w+4,12);
    ctx.strokeStyle="rgba(245,235,255,.9)";ctx.lineWidth=1;ctx.strokeRect(e.x-w/2-2,barY-2,w+4,12);
    ctx.fillStyle="#38212B";ctx.fillRect(e.x-w/2,barY,w,8);
    ctx.fillStyle=p>.6?"#69C77A":p>.3?"#E4B85C":"#E06470";ctx.fillRect(e.x-w/2,barY,w*p,8);
    if(getRunCommanderId()==="huntmaster"&&e.maxHealth>=150&&huntmasterPassiveCueImage.complete&&huntmasterPassiveCueImage.naturalWidth>0){
      ctx.save();ctx.imageSmoothingEnabled=false;
      ctx.drawImage(huntmasterPassiveCueImage,e.x-w/2-15,barY-5,16,16);
      ctx.restore();
    }
    ctx.font=canvasFont(10,"Arial");ctx.textAlign="center";ctx.fillStyle="#FFFFFF";ctx.strokeStyle="#100B16";ctx.lineWidth=3;
    const hp=Math.max(0,Math.ceil(e.health))+"/"+Math.ceil(e.maxHealth);ctx.strokeText(hp,e.x,barY-3);ctx.fillText(hp,e.x,barY-3);
    if(e.isBoss){ctx.font=canvasFont(11,"Pixelify Sans");ctx.fillStyle="#F0D58A";ctx.fillText((e.name||t.name).toUpperCase(),e.x,e.y-size-26);ctx.strokeStyle="rgba(240,213,138,.75)";ctx.lineWidth=2;ctx.beginPath();ctx.arc(e.x,e.y,size+5,0,Math.PI*2);ctx.stroke();}
  });
  ctx.textAlign="left";
}
function drawGoblinUnits(){
  if(!currentRun?.goblinUnits?.length)return;
  currentRun.goblinUnits.forEach(u=>{
    const bob=Math.sin((u.animationTime||0)*8)*2;
    ctx.fillStyle="rgba(0,0,0,.3)";ctx.beginPath();ctx.ellipse(u.x,u.y+9,12,4,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#536B38";ctx.beginPath();ctx.ellipse(u.x,u.y-2+bob,8,10,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#9CB66A";ctx.beginPath();ctx.arc(u.x,u.y-12+bob,7,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#536B38";ctx.beginPath();ctx.moveTo(u.x-6,u.y-16+bob);ctx.lineTo(u.x-12,u.y-23+bob);ctx.lineTo(u.x-4,u.y-20+bob);ctx.moveTo(u.x+6,u.y-16+bob);ctx.lineTo(u.x+12,u.y-23+bob);ctx.lineTo(u.x+4,u.y-20+bob);ctx.fill();
    ctx.fillStyle="#241B18";ctx.fillRect(u.x-4,u.y-14+bob,2,2);ctx.fillRect(u.x+3,u.y-14+bob,2,2);
    ctx.strokeStyle="#B7A27A";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(u.x+7,u.y-3+bob);ctx.lineTo(u.x+14,u.y-13+bob);ctx.stroke();
    const w=26,p=Math.max(0,u.health/u.maxHealth),barY=u.y-31;ctx.fillStyle="#130F17";ctx.fillRect(u.x-w/2-1,barY-1,w+2,5);ctx.fillStyle="#5D2830";ctx.fillRect(u.x-w/2,barY,w,3);ctx.fillStyle="#7BC66A";ctx.fillRect(u.x-w/2,barY,w*p,3);
  });
}
function drawProjectiles(){
  if(!currentRun)return;
  currentRun.projectiles.forEach(p=>{
    if(p.isArrow){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);
      const arrow=archerAnimation.arrow;
      if(arrow.complete&&arrow.naturalWidth>0){
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(arrow,-15,-4,30,8);
      }else{
        ctx.strokeStyle="#D8C18B";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-12,0);ctx.lineTo(11,0);ctx.stroke();
        ctx.fillStyle="#E7E0D0";ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(6,-4);ctx.lineTo(6,4);ctx.closePath();ctx.fill();
        ctx.strokeStyle="#8A6845";ctx.beginPath();ctx.moveTo(-10,0);ctx.lineTo(-14,-4);ctx.moveTo(-10,0);ctx.lineTo(-14,4);ctx.stroke();
      }
      ctx.restore();
    }else if(p.isArcaneOrb){
      const orb=arcaneAnimation.orb.image;
      if(orb.complete&&orb.naturalWidth>0){
        const frame=Math.floor((p.animationTime||0)*arcaneAnimation.orb.fps)%arcaneAnimation.orb.frames;
        ctx.save();ctx.imageSmoothingEnabled=false;
        ctx.drawImage(orb,frame*arcaneAnimation.orb.frameWidth,0,
          arcaneAnimation.orb.frameWidth,arcaneAnimation.orb.frameHeight,p.x-13,p.y-13,26,26);
        ctx.restore();
      }else{
        const pulse=1+Math.sin((p.animationTime||0)*12)*.12;
        ctx.save();ctx.shadowColor="#8C70FF";ctx.shadowBlur=16;
        ctx.fillStyle="#A88BFF";ctx.beginPath();ctx.arc(p.x,p.y,7*pulse,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#E8DCFF";ctx.beginPath();ctx.arc(p.x-2,p.y-2,3,0,Math.PI*2);ctx.fill();ctx.restore();
      }
    }else if(p.towerType==="crossbowman"&&p.isCrossbowBolt){
      const frames=crossbowmanAnimation.bolts,sprite=frames[Math.floor((p.animationTime||0)*18)%frames.length];ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);ctx.imageSmoothingEnabled=false;if(sprite?.complete&&sprite.naturalWidth>0)ctx.drawImage(sprite,-14,-6,28,12);else{ctx.strokeStyle="#D7B77B";ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-13,0);ctx.lineTo(13,0);ctx.stroke();}ctx.restore();
    }else if(p.towerType==="ballista-engineer"&&p.isBallistaBolt){
      const frames=ballistaEngineerAnimation.projectile,sprite=frames[Math.floor((p.animationTime||0)*ballistaEngineerAnimation.projectileFps)%frames.length];ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);ctx.imageSmoothingEnabled=false;
      if(sprite?.complete&&sprite.naturalWidth>0)ctx.drawImage(sprite,-25,-10,50,20);else{ctx.strokeStyle="#D6D1B7";ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-20,0);ctx.lineTo(22,0);ctx.stroke();ctx.fillStyle="#E8E2CD";ctx.beginPath();ctx.moveTo(25,0);ctx.lineTo(15,-5);ctx.lineTo(15,5);ctx.closePath();ctx.fill();}ctx.restore();
    }else if(p.towerType==="ballista-engineer"){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);
      ctx.strokeStyle=p.towerType==="ballista-engineer"?"#D6D1B7":"#D7B77B";ctx.lineWidth=p.towerType==="ballista-engineer"?4:2.5;
      ctx.beginPath();ctx.moveTo(-13,0);ctx.lineTo(13,0);ctx.stroke();
      ctx.fillStyle=p.towerType==="ballista-engineer"?"#E8E2CD":"#E9E0C8";
      ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(7,-4);ctx.lineTo(7,4);ctx.closePath();ctx.fill();ctx.restore();
    }else if(p.isFireball){
       const frames=pyromancerTowerAnimation.projectile,sprite=frames[Math.floor((p.animationTime||0)*pyromancerTowerAnimation.projectileFps)%frames.length];
       ctx.save();ctx.imageSmoothingEnabled=false;ctx.shadowColor="#FF7134";ctx.shadowBlur=12;
       if(sprite?.complete&&sprite.naturalWidth>0){ctx.drawImage(sprite,p.x-17,p.y-17,34,34);}else{const pulse=1+Math.sin((p.animationTime||0)*13)*.12;ctx.fillStyle="#E65C2E";ctx.beginPath();ctx.arc(p.x,p.y,8*pulse,0,Math.PI*2);ctx.fill();ctx.fillStyle="#FFD47A";ctx.beginPath();ctx.arc(p.x-2,p.y-2,4*pulse,0,Math.PI*2);ctx.fill();}ctx.restore();
    }else if(p.isVaelOrb){const pulse=1+Math.sin((p.animationTime||0)*10)*.13;ctx.save();ctx.shadowColor="#8E63D8";ctx.shadowBlur=17;ctx.fillStyle="#05040A";ctx.beginPath();ctx.arc(p.x,p.y,7*pulse,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#A88AE8";ctx.lineWidth=2;ctx.stroke();ctx.restore();
    }else if(p.isCannonBall){
      const ball=cannonAnimation.ball;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle||0);
      if(ball.complete&&ball.naturalWidth>0){
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(ball,-cannonAnimation.projectileWidth/2,-cannonAnimation.projectileHeight/2,
          cannonAnimation.projectileWidth,cannonAnimation.projectileHeight);
      }else{
        ctx.fillStyle="#D0C6B7";ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="#75675A";ctx.lineWidth=2;ctx.stroke();
      }
      ctx.restore();
    }else{
      ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();
    }
  });
}
function drawSpectralAllies(){
  if(!currentRun?.spectralAllies?.length)return;
  const now=performance.now();
  currentRun.spectralAllies.forEach((ally,index)=>{
    const fade=Math.min(1,ally.life/1.2);
    const bob=Math.sin(now/115+index*2.1)*3;
    ctx.save();ctx.translate(ally.x,ally.y+bob);ctx.globalAlpha=fade;
    if(spectralWraithImage.complete&&spectralWraithImage.naturalWidth>0){
      ctx.imageSmoothingEnabled=false;const h=48,w=h*(spectralWraithImage.naturalWidth/spectralWraithImage.naturalHeight);
      ctx.shadowColor="#75F5A5";ctx.shadowBlur=15;ctx.drawImage(spectralWraithImage,-w/2,-h/2-3,w,h);
    }else{
      ctx.shadowColor="#75F5A5";ctx.shadowBlur=18;ctx.fillStyle="rgba(111,225,164,.2)";ctx.beginPath();ctx.ellipse(0,2,17,23,0,0,Math.PI*2);ctx.fill();
      ctx.shadowBlur=0;ctx.fillStyle="rgba(184,255,210,.88)";ctx.beginPath();ctx.arc(0,-7,8,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="rgba(39,112,89,.92)";ctx.beginPath();ctx.moveTo(-10,-1);ctx.quadraticCurveTo(-18,13,-8,22);ctx.quadraticCurveTo(-3,17,0,23);ctx.quadraticCurveTo(5,17,10,22);ctx.quadraticCurveTo(17,9,10,-1);ctx.closePath();ctx.fill();
      ctx.fillStyle="#F4FFF7";ctx.fillRect(-4,-9,2,3);ctx.fillRect(3,-9,2,3);
    }
    if(ally.attacking>0){
      ctx.strokeStyle="rgba(221,196,255,.95)";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-24);ctx.stroke();
      ctx.fillStyle="#F3E7FF";ctx.beginPath();ctx.arc(0,-25,4,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  });
}
function drawCommanderModel(){
  if(!currentRun)return;
  const id=getRunCommanderId(),isWarden=id==="warden",isArcanist=id==="arcanist",isHuntmaster=id==="huntmaster",isTreasurer=id==="treasurer",isPyromancer=id==="pyromancer",isNecromancer=id==="necromancer",sprite=commanderSprites.get(id);
  const useWardenIdle=isWarden&&wardenIdleImage.complete&&wardenIdleImage.naturalWidth>0&&wardenIdleFrameBounds.length===4;
  const useArcanistIdle=isArcanist&&arcanistIdleImage.complete&&arcanistIdleImage.naturalWidth>0&&arcanistIdleFrameBounds.length===4;
  const useHuntmasterIdle=isHuntmaster&&huntmasterIdleImages.every((image,index)=>image.complete&&image.naturalWidth>0&&huntmasterIdleFrameBounds[index]);
  const useTreasurerIdle=isTreasurer&&treasurerIdleImages.every((image,index)=>image.complete&&image.naturalWidth>0&&treasurerIdleFrameBounds[index]);
  const useTreasurerFull=isTreasurer&&!useTreasurerIdle&&treasurerFullImage.complete&&treasurerFullImage.naturalWidth>0;
  const usePyromancerIdle=isPyromancer&&pyromancerIdleImages.every((image,index)=>image.complete&&image.naturalWidth>0&&pyromancerIdleFrameBounds[index]);
  const usePyromancerFull=isPyromancer&&!usePyromancerIdle&&pyromancerFullImage.complete&&pyromancerFullImage.naturalWidth>0;
  const useNecromancerIdle=isNecromancer&&necromancerIdleImages.every((image,index)=>image.complete&&image.naturalWidth>0&&necromancerIdleFrameBounds[index]);
  const useNecromancerFull=isNecromancer&&!useNecromancerIdle&&necromancerFullImage.complete&&necromancerFullImage.naturalWidth>0;
  const useUploadedWarden=isWarden&&wardenModelImage.complete&&wardenModelImage.naturalWidth>0;
  if(isTreasurer&&!useTreasurerIdle&&!useTreasurerFull)return;
  if(isPyromancer&&!usePyromancerIdle&&!usePyromancerFull)return;
  if(isNecromancer&&!useNecromancerIdle&&!useNecromancerFull)return;
  if((!sprite||!sprite.width)&&!useWardenIdle&&!useArcanistIdle&&!useHuntmasterIdle&&!useTreasurerIdle&&!useTreasurerFull&&!usePyromancerIdle&&!usePyromancerFull&&!useNecromancerIdle&&!useNecromancerFull&&!useUploadedWarden)return;
  const now=performance.now(),cast=Math.max(0,Math.min(1,(currentRun.commanderCastTimer||0)/1.65));
  const huntmasterFrame=Math.floor(now/260)%6,treasurerFrame=Math.floor(now/260)%6,pyromancerFrame=Math.floor(now/260)%6,necromancerFrame=Math.floor(now/260)%6;
  const frame=useArcanistIdle?(cast>0?1:Math.floor(now/330)%4):useWardenIdle?Math.floor(now/330)%4:useHuntmasterIdle?huntmasterFrame:(cast>0?commanderIdleFrames+Math.min(commanderCastFrames-1,Math.floor((1-cast)*commanderCastFrames)):Math.floor(now/170)%commanderIdleFrames);
  const sx=frame*commanderFrameWidth;
  const colors={warden:"#9bdcff",arcanist:"#c29aff",huntmaster:"#ffc46b",treasurer:"#ffe08a",pyromancer:"#ff8045",necromancer:"#8cffbf"};
  const color=colors[id]||"#d8d5e8",x=816,y=354;
  // Warden feet remain anchored to the ground. Other commanders keep their existing motion.
  const bob=(isWarden||useHuntmasterIdle||useTreasurerIdle||useTreasurerFull||usePyromancerIdle||usePyromancerFull||useNecromancerIdle||useNecromancerFull)?Math.sin(now/520)*.8:Math.sin(now/420)*2.2;
  const lift=(isWarden||useHuntmasterIdle||useTreasurerIdle||useTreasurerFull||usePyromancerIdle||usePyromancerFull||useNecromancerIdle||useNecromancerFull)?0:(cast>0?Math.sin((1-cast)*Math.PI)*12:0);
  const scale=(isWarden||useTreasurerIdle||useTreasurerFull||usePyromancerIdle||usePyromancerFull||useNecromancerIdle||useNecromancerFull)?1:1+(cast>0?Math.sin((1-cast)*Math.PI)*.13:0);
  ctx.save();ctx.globalAlpha=.82;ctx.fillStyle="rgba(0,0,0,.42)";
  ctx.beginPath();ctx.ellipse(x,y+2,isWarden?35:30,isWarden?7:9,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  const auraY=isWarden?y-72:y-43;
  const aura=ctx.createRadialGradient(x,auraY,4,x,auraY,isWarden?62:58+(1-cast)*10);
  aura.addColorStop(0,color+"55");aura.addColorStop(.55,color+"18");aura.addColorStop(1,color+"00");
  ctx.fillStyle=aura;ctx.beginPath();ctx.ellipse(x,auraY,isWarden?62:58,isWarden?78:68,0,0,Math.PI*2);ctx.fill();
  if(cast>0&&!isWarden){
    ctx.save();ctx.translate(x,y-10);ctx.globalAlpha=.55+Math.sin(now/45)*.2;
    ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.shadowColor=color;ctx.shadowBlur=18;
    ctx.beginPath();ctx.ellipse(0,0,35+Math.sin(now/65)*4,12+Math.sin(now/65)*2,0,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<8;i++){const angle=now/170+i*Math.PI/4,r=28+(1-cast)*26;ctx.fillStyle=color;ctx.beginPath();ctx.arc(Math.cos(angle)*r,Math.sin(angle)*r*.55,2.2,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }
  ctx.translate(x,y-bob-lift);ctx.rotate(isWarden?0:(cast>0?Math.sin((1-cast)*Math.PI*2)*.09:Math.sin(now/700)*.012));ctx.scale(scale,scale);
  ctx.imageSmoothingEnabled=false;
  if(useWardenIdle||useArcanistIdle){
    const image=useArcanistIdle?arcanistIdleImage:wardenIdleImage;
    const bounds=(useArcanistIdle?arcanistIdleFrameBounds:wardenIdleFrameBounds)[frame];
    const targetH=useArcanistIdle?154:148,targetW=targetH*(bounds.w/bounds.h);
    ctx.drawImage(image,bounds.x,bounds.y,bounds.w,bounds.h,-targetW/2,-targetH,targetW,targetH);
  }else if(useHuntmasterIdle){
    const image=huntmasterIdleImages[huntmasterFrame],bounds=huntmasterIdleFrameBounds[huntmasterFrame];
    const targetH=120,targetW=targetH*(bounds.w/bounds.h);
    ctx.drawImage(image,bounds.x,bounds.y,bounds.w,bounds.h,-targetW/2,-targetH,targetW,targetH);
  }else if(useTreasurerIdle){
    const image=treasurerIdleImages[treasurerFrame],bounds=treasurerIdleFrameBounds[treasurerFrame];
    const targetH=120,targetW=targetH*(bounds.w/bounds.h);
    ctx.drawImage(image,bounds.x,bounds.y,bounds.w,bounds.h,-targetW/2,-targetH,targetW,targetH);
  }else if(useTreasurerFull){
    const targetH=132,targetW=targetH*(treasurerFullImage.naturalWidth/treasurerFullImage.naturalHeight);
    ctx.drawImage(treasurerFullImage,-targetW/2,-targetH,targetW,targetH);
  }else if(usePyromancerIdle){
    const image=pyromancerIdleImages[pyromancerFrame],bounds=pyromancerIdleFrameBounds[pyromancerFrame];
    const targetH=120,targetW=targetH*(bounds.w/bounds.h);
    ctx.drawImage(image,bounds.x,bounds.y,bounds.w,bounds.h,-targetW/2,-targetH,targetW,targetH);
  }else if(usePyromancerFull){
    const targetH=132,targetW=targetH*(pyromancerFullImage.naturalWidth/pyromancerFullImage.naturalHeight);
    ctx.drawImage(pyromancerFullImage,-targetW/2,-targetH,targetW,targetH);
  }else if(useNecromancerIdle){
    const image=necromancerIdleImages[necromancerFrame],bounds=necromancerIdleFrameBounds[necromancerFrame],targetH=120,targetW=targetH*(bounds.w/bounds.h);
    ctx.drawImage(image,bounds.x,bounds.y,bounds.w,bounds.h,-targetW/2,-targetH,targetW,targetH);
  }else if(useNecromancerFull){
    const targetH=132,targetW=targetH*(necromancerFullImage.naturalWidth/necromancerFullImage.naturalHeight);
    ctx.drawImage(necromancerFullImage,-targetW/2,-targetH,targetW,targetH);
  }else if(useUploadedWarden){
    ctx.drawImage(wardenModelImage,-56,-132,112,132);
  }else{
    ctx.drawImage(sprite,sx,0,commanderFrameWidth,commanderFrameHeight,-43,-99,86,104);
  }
  ctx.restore();
}
function drawCommanderEffects(){
  if(!currentRun)return;
  const now=performance.now();
  const fortress={x:895,y:270};
  const path=getPathPoints();
  const pulse=(speed,phase=0)=>.5+.5*Math.sin(now/speed+phase);
  const glow=(x,y,r,color,alpha=1)=>{
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color.replace("ALPHA",String(.34*alpha)));
    g.addColorStop(.48,color.replace("ALPHA",String(.12*alpha)));
    g.addColorStop(1,color.replace("ALPHA","0"));
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  };
  const runeRing=(x,y,r,rotation,color,alpha=1,segments=12)=>{
    ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.globalAlpha=alpha;
    ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.shadowColor=color;ctx.shadowBlur=12;
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,r*.83,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments;
      ctx.save();ctx.rotate(a);ctx.beginPath();ctx.moveTo(r*.84,0);ctx.lineTo(r,0);
      ctx.moveTo(r*.91,-4);ctx.lineTo(r*.96,0);ctx.lineTo(r*.91,4);ctx.stroke();ctx.restore();
    }
    ctx.restore();
  };
  const burst=(x,y,r,color,alpha,spokes=12)=>{
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=alpha;ctx.strokeStyle=color;ctx.lineWidth=2;
    ctx.shadowColor=color;ctx.shadowBlur=14;
    for(let i=0;i<spokes;i++){
      const a=i*Math.PI*2/spokes+now/900;
      const inner=r*.25,outer=r*(.75+.18*pulse(95,i));
      ctx.beginPath();ctx.moveTo(Math.cos(a)*inner,Math.sin(a)*inner);ctx.lineTo(Math.cos(a)*outer,Math.sin(a)*outer);ctx.stroke();
    }
    ctx.restore();
  };

  if(currentRun.bastionTimer>0){
    const active=.55+.22*pulse(170);
    ctx.save();ctx.globalAlpha=active;ctx.strokeStyle="#91D8FF";ctx.lineWidth=3;
    ctx.shadowColor="#66BFFF";ctx.shadowBlur=22;
    ctx.beginPath();ctx.arc(fortress.x,fortress.y,64+Math.sin(now/180)*3,0,Math.PI*2);ctx.stroke();
    ctx.setLineDash([9,7]);ctx.lineDashOffset=-now/22;ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(fortress.x,fortress.y,73,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();
    for(let i=0;i<6;i++){const a=-Math.PI/2+i*Math.PI/3;const x=fortress.x+Math.cos(a)*60,y=fortress.y+Math.sin(a)*60;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
    ctx.closePath();ctx.stroke();
    for(let i=0;i<6;i++){
      const a=now/700+i*Math.PI/3,x=fortress.x+Math.cos(a)*68,y=fortress.y+Math.sin(a)*68;
      glow(x,y,13,"rgba(146,220,255,ALPHA)",1);
      ctx.fillStyle="#E6FAFF";ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x+4,y);ctx.lineTo(x,y+5);ctx.lineTo(x-4,y);ctx.closePath();ctx.fill();
    }
    runeRing(fortress.x,fortress.y,83,-now/1600,"#83CFFF",.42,18);
    ctx.restore();
  }

  if(currentRun.bastionTimer>0&&getRunCommanderId()==="warden"&&wardenBarrierImage.complete&&wardenBarrierImage.naturalWidth>0){
    ctx.save();ctx.globalAlpha=.48+.08*pulse(230);ctx.drawImage(wardenBarrierImage,770,185,250,158);ctx.restore();
  }
  if(currentRun.bastionTimer>0){
    // Brief gold edge-light on every tower while Iron Bastion is active.
    const flicker=.42+.28*pulse(115);
    currentRun.towers.forEach(tower=>{
      ctx.save();ctx.globalAlpha=flicker;ctx.strokeStyle="#E8C979";ctx.lineWidth=1.5;
      ctx.shadowColor="#E8C979";ctx.shadowBlur=8;
      ctx.beginPath();ctx.arc(tower.x,tower.y-5,15+Math.sin(now/160+tower.x)*1.5,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    });
  }

  currentRun.abilityEffects=(currentRun.abilityEffects||[]).filter(effect=>{
    const progress=Math.max(0,Math.min(1,1-effect.life/effect.duration));
    const fade=Math.min(1,(1-progress)*5,Math.max(0,(1-progress)*0+effect.life*1.7));
    const appear=Math.min(1,progress*7);
    ctx.save();

    if(effect.type==="war-drummer-shockwave"){
      const sprite=warDrummerAnimation.shockwave[Math.min(3,Math.floor(progress*4))];
      if(sprite?.complete&&sprite.naturalWidth>0){ctx.globalAlpha=fade;ctx.imageSmoothingEnabled=false;const size=effect.radius*2.15;ctx.drawImage(sprite,effect.x-size/2,effect.y-size/2,size,size);}
    }else if(effect.type==="unit-pulse"){
      const radius=effect.radius*(.55+progress*.65);
      ctx.globalAlpha=fade;ctx.strokeStyle=effect.color||"#E6B66F";ctx.lineWidth=3;
      ctx.shadowColor=effect.color||"#E6B66F";ctx.shadowBlur=12;
      ctx.beginPath();ctx.arc(effect.x,effect.y,radius,0,Math.PI*2);ctx.stroke();
      ctx.globalAlpha=fade*.35;ctx.fillStyle=effect.color||"#E6B66F";
      ctx.beginPath();ctx.arc(effect.x,effect.y,radius*.72,0,Math.PI*2);ctx.fill();
    }else if(effect.type==="assassin-slash"){
      ctx.translate(effect.x,effect.y);ctx.rotate(effect.angle||0);ctx.globalAlpha=fade;
      ctx.lineCap="round";ctx.shadowColor=effect.critical?"#D6A7FF":"#A77BE0";ctx.shadowBlur=effect.critical?18:10;
      const sweep=progress*Math.PI*.92;
      ctx.strokeStyle=effect.critical?"rgba(239,218,255,.98)":"rgba(226,213,248,.92)";ctx.lineWidth=effect.critical?4:2.5;
      ctx.beginPath();ctx.arc(0,0,effect.critical?27:22,-.95+sweep,-.95+sweep+.72);ctx.stroke();
      ctx.strokeStyle=effect.critical?"rgba(160,94,226,.8)":"rgba(125,82,177,.65)";ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(0,0,effect.critical?34:29,-.8+sweep,-.8+sweep+.55);ctx.stroke();
    }else if(effect.type==="assassin-smoke"){
      ctx.globalAlpha=fade*.48;ctx.fillStyle="#7952A0";ctx.shadowColor="#A76CE0";ctx.shadowBlur=12;
      for(let i=0;i<4;i++){const drift=(progress*18)+(i-1.5)*5;ctx.beginPath();ctx.arc(effect.x+Math.sin(progress*5+i)*5,effect.y-drift,3+progress*3,0,Math.PI*2);ctx.fill();}
    }else if(effect.type==="bastion"){
      const radius=70+progress*52;
      glow(fortress.x,fortress.y,118,"rgba(105,190,255,ALPHA)",fade);
      runeRing(fortress.x,fortress.y,54+progress*30,now/900,"#B9E9FF",fade*.9,12);
      runeRing(fortress.x,fortress.y,radius,-now/1200,"#6BBEFF",fade*.75,18);
      burst(fortress.x,fortress.y,90+progress*55,"#DDF7FF",fade*.8,16);
      ctx.strokeStyle="rgba(210,244,255,"+(fade*.8)+")";ctx.lineWidth=2;
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3+now/1300;
        const x=fortress.x+Math.cos(a)*62,y=fortress.y+Math.sin(a)*62;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*24,y+Math.sin(a)*24);ctx.stroke();
      }
      // Blue-gold translucent fortress dome, matching the Warden's palette.
      const dome=ctx.createRadialGradient(fortress.x,fortress.y-18,12,fortress.x,fortress.y,92);
      dome.addColorStop(0,"rgba(145,205,255,"+(fade*.17)+")");
      dome.addColorStop(.72,"rgba(82,151,224,"+(fade*.12)+")");
      dome.addColorStop(1,"rgba(222,190,112,0)");
      ctx.fillStyle=dome;ctx.beginPath();ctx.arc(fortress.x,fortress.y,70,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="rgba(231,198,120,"+(fade*.78)+")";ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(fortress.x,fortress.y,68+Math.sin(now/210)*2,0,Math.PI*2);ctx.stroke();

    }else if(effect.type==="rift"){
      const waveRadius=25+progress*120;
      if(arcanistRiftImage.complete&&arcanistRiftImage.naturalWidth>0){
        ctx.save();ctx.globalAlpha=fade*.78;ctx.imageSmoothingEnabled=false;
        const w=340,h=w*(arcanistRiftImage.naturalHeight/arcanistRiftImage.naturalWidth);
        ctx.drawImage(arcanistRiftImage,430-w/2,245-h/2,w,h);ctx.restore();
      }
      ctx.save();ctx.globalAlpha=fade;ctx.lineCap="round";ctx.lineJoin="round";
      ctx.shadowColor="#B98CFF";ctx.shadowBlur=24;
      ctx.strokeStyle="rgba(135,83,220,.42)";ctx.lineWidth=22;
      ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
      ctx.strokeStyle="#B88AFF";ctx.lineWidth=8;ctx.setLineDash([22,13]);ctx.lineDashOffset=-now/18;
      ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
      ctx.setLineDash([]);ctx.strokeStyle="#F0DFFF";ctx.lineWidth=2.5;
      ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
      ctx.restore();
      path.forEach((p,i)=>{
        const a=now/260+i*1.7,r=waveRadius*(.35+.65*pulse(300,i));
        glow(p.x,p.y,32,"rgba(183,130,255,ALPHA)",fade);
        ctx.strokeStyle="rgba(231,206,255,"+(fade*.85)+")";ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(p.x,p.y,r*.35,0,Math.PI*2);ctx.stroke();
        for(let k=0;k<3;k++){
          const angle=a+k*Math.PI*2/3,x=p.x+Math.cos(angle)*r*.38,y=p.y+Math.sin(angle)*r*.38;
          ctx.fillStyle="rgba(244,226,255,"+(fade*.9)+")";ctx.beginPath();ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fill();
        }
      });
      currentRun.enemies.forEach((enemy,i)=>{
        const r=18+progress*48;
        ctx.strokeStyle="rgba(213,176,255,"+(fade*.65)+")";ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(enemy.x,enemy.y,r,0,Math.PI*2);ctx.stroke();
        glow(enemy.x,enemy.y,28,"rgba(180,110,255,ALPHA)",fade*.65);
      });

    }else if(effect.type==="mark"&&effect.target){
      const target=effect.target,x=target.x,y=target.y;
      const r=32+Math.sin(now/85)*4+progress*14;
      glow(x,y,70,"rgba(210,55,55,ALPHA)",fade);
      if(huntmasterMarkedPreyImage.complete&&huntmasterMarkedPreyImage.naturalWidth>0){
        const markerSize=112+progress*28;
        ctx.save();ctx.globalAlpha=fade*.9;ctx.imageSmoothingEnabled=false;
        ctx.drawImage(huntmasterMarkedPreyImage,x-markerSize/2,y-markerSize/2,markerSize,markerSize);ctx.restore();
      }else{
        runeRing(x,y,r,now/550,"#E65C58",fade,8);
      }
      ctx.save();ctx.translate(x,y);ctx.rotate(-now/700);ctx.strokeStyle="#FFB2A5";ctx.lineWidth=2.5;ctx.shadowColor="#E34E48";ctx.shadowBlur=18;
      const arm=22+progress*8,gap=11;
      [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sy])=>{
        ctx.beginPath();ctx.moveTo(sx*gap,sy*(arm+7));ctx.lineTo(sx*arm,sy*(arm+7));ctx.lineTo(sx*arm,sy*gap);ctx.stroke();
      });
      ctx.restore();
      currentRun.towers.forEach((tower,i)=>{
        if(i%2!==0)return;
        ctx.strokeStyle="rgba(229,77,70,"+(fade*.2)+")";ctx.lineWidth=1;
        ctx.setLineDash([4,8]);ctx.beginPath();ctx.moveTo(tower.x,tower.y-12);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([]);
      });

    }else if(effect.type==="gold"){
      const x=fortress.x,y=fortress.y-10;
      glow(x,y,125,"rgba(255,205,83,ALPHA)",fade);
      runeRing(x,y,35+progress*50,now/800,"#FFD979",fade,12);
      runeRing(x,y,66+progress*28,-now/1050,"#E7A83C",fade*.7,16);
      if(treasurerRoyalDecreeImage.complete&&treasurerRoyalDecreeImage.naturalWidth>0){
        const artSize=164+Math.sin(now/95)*5;
        ctx.save();ctx.globalAlpha=fade;ctx.imageSmoothingEnabled=false;ctx.shadowColor="#FFD46C";ctx.shadowBlur=18;
        ctx.drawImage(treasurerRoyalDecreeImage,x-artSize/2,y-artSize/2-progress*10,artSize,artSize);ctx.restore();
      }
      for(let i=0;i<18;i++){
        const a=now/460+i*Math.PI*2/18,orbit=32+progress*70+Math.sin(now/180+i)*5;
        const cx=x+Math.cos(a)*orbit,cy=y+Math.sin(a)*orbit*.58;
        ctx.save();ctx.translate(cx,cy);ctx.rotate(a+now/500);ctx.globalAlpha=fade;
        ctx.fillStyle=i%3===0?"#FFF0AE":"#E8AD42";ctx.strokeStyle="#8B5B22";ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(0,0,4,7,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha=fade;ctx.textAlign="center";ctx.font=canvasFont(21,"Arial");ctx.fillStyle="#FFF1B9";ctx.shadowColor="#E7A83C";ctx.shadowBlur=16;
      ctx.fillText("+"+(125+(currentRun.skillBonuses?.abilityGold||0))+" GOLD",x,y-55-progress*18);

    }else if(effect.type==="inferno"){
      if(pyromancerInfernoImage.complete&&pyromancerInfernoImage.naturalWidth>0){
        ctx.save();ctx.globalAlpha=fade*.88;ctx.imageSmoothingEnabled=false;
        const w=390,h=w*(pyromancerInfernoImage.naturalHeight/pyromancerInfernoImage.naturalWidth);
        ctx.drawImage(pyromancerInfernoImage,480-w/2,270-h/2,w,h);ctx.restore();
      }
      // Keep Inferno's visual cost constant regardless of how many enemies are alive.
      // Damage and burning are applied once when the ability is activated, not here.
      const cx=480,cy=270,ring=58+progress*72;
      glow(cx,cy,150,"rgba(255,92,24,ALPHA)",fade*.42);
      ctx.save();ctx.globalAlpha=fade*.72;ctx.strokeStyle="#FF9B42";ctx.lineWidth=3;
      ctx.shadowColor="#FF4B16";ctx.shadowBlur=12;
      ctx.beginPath();ctx.ellipse(cx,cy+18,ring,ring*.42,0,0,Math.PI*2);ctx.stroke();
      ctx.shadowBlur=0;ctx.fillStyle="#FFD17A";
      for(let i=0;i<5;i++){
        const angle=now/850+i*Math.PI*2/5;
        const x=cx+Math.cos(angle)*(42+progress*30);
        const y=cy+Math.sin(angle)*18-((now/28+i*17)%30);
        ctx.beginPath();ctx.arc(x,y,2.5+(i%2),0,Math.PI*2);ctx.fill();
      }
      ctx.restore();

    }else if(effect.type==="spirits"){
      glow(fortress.x,fortress.y,145,"rgba(67,255,139,ALPHA)",fade);
      if(necromancerRaiseFallenImage.complete&&necromancerRaiseFallenImage.naturalWidth>0){
        const w=300,h=w*(necromancerRaiseFallenImage.naturalHeight/necromancerRaiseFallenImage.naturalWidth);
        ctx.save();ctx.globalAlpha=fade*.88;ctx.imageSmoothingEnabled=false;ctx.drawImage(necromancerRaiseFallenImage,fortress.x-w/2,fortress.y-h/2,w,h);ctx.restore();
      }
      for(let ring=0;ring<3;ring++)runeRing(fortress.x,fortress.y,30+progress*78+ring*13,now/(850+ring*180)+ring*.7,"#76FFB0",fade*(1-ring*.17),18);
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3,rise=progress*40,x=fortress.x+Math.cos(a)*58,y=fortress.y+Math.sin(a)*27-rise;
        glow(x,y,30,"rgba(104,255,171,ALPHA)",fade);
        ctx.save();ctx.translate(x,y+Math.sin(now/105+i)*3);ctx.globalAlpha=fade;
        if(spectralWraithImage.complete&&spectralWraithImage.naturalWidth>0){
          ctx.imageSmoothingEnabled=false;const h=55,w=h*(spectralWraithImage.naturalWidth/spectralWraithImage.naturalHeight);ctx.drawImage(spectralWraithImage,-w/2,-h/2,w,h);
        }else{ctx.fillStyle="rgba(160,255,207,.82)";ctx.shadowColor="#72FFB2";ctx.shadowBlur=18;ctx.beginPath();ctx.moveTo(0,-18);ctx.quadraticCurveTo(16,-12,12,7);ctx.quadraticCurveTo(8,22,0,26);ctx.quadraticCurveTo(-13,15,-12,4);ctx.quadraticCurveTo(-15,-12,0,-18);ctx.fill();ctx.fillStyle="#F4FFF8";ctx.fillRect(-5,-8,3,4);ctx.fillRect(3,-8,3,4);}
        ctx.restore();
      }
      for(let i=0;i<18;i++){const a=now/620+i*Math.PI*2/18,r=42+progress*90+Math.sin(now/130+i)*7,x=fortress.x+Math.cos(a)*r,y=fortress.y+Math.sin(a)*r*.48;ctx.fillStyle="rgba(190,255,218,"+(fade*.86)+")";ctx.beginPath();ctx.arc(x,y,1.5+(i%3),0,Math.PI*2);ctx.fill();}

    }else if(effect.type==="soul-harvest"){
      const x=effect.x,y=effect.y-(1-progress)*28;
      glow(x,y,34,"rgba(91,255,155,ALPHA)",fade);
      if(necromancerPassiveCueImage.complete&&necromancerPassiveCueImage.naturalWidth>0){
        const h=34,w=h*(necromancerPassiveCueImage.naturalWidth/necromancerPassiveCueImage.naturalHeight);
        ctx.save();ctx.globalAlpha=fade;ctx.imageSmoothingEnabled=false;ctx.drawImage(necromancerPassiveCueImage,x-w/2,y-h/2,w,h);ctx.restore();
      }
else if(effect.type==="wraith-strike"){
      const x=effect.x,y=effect.y,r=10+progress*32;
      glow(x,y,42,"rgba(91,255,164,ALPHA)",fade);
      runeRing(x,y,r,now/300,"#B9FFD2",fade,8);
      ctx.save();ctx.globalAlpha=fade;ctx.strokeStyle="#E4FFF0";ctx.lineWidth=3;
      ctx.shadowColor="#75FFB2";ctx.shadowBlur=15;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(x-15,y+12);ctx.quadraticCurveTo(x+2,y-19,x+20,y-25);ctx.stroke();ctx.restore();
      burst(x,y,r*1.2,"#C8FFDD",fade,10);
    }

    }
    ctx.restore();
    return effect.life>0;
  });
}

function drawPlacementPreview(){
  if(!pointerWorld||!currentRun||!selectedTower)return;
  const s=towerTypes[selectedTower];const valid=canBuild(pointerWorld.x,pointerWorld.y,false);
  if(s.range>0){const range=s.range;ctx.beginPath();ctx.arc(pointerWorld.x,pointerWorld.y,range,0,Math.PI*2);ctx.fillStyle=valid?"rgba(185,154,232,.09)":"rgba(214,107,117,.09)";ctx.fill();ctx.strokeStyle=valid?"rgba(185,154,232,.65)":"rgba(214,107,117,.8)";ctx.lineWidth=2;ctx.stroke();}
  ctx.globalAlpha=.65;ctx.fillStyle=valid?s.color:"#D66B75";ctx.fillRect(pointerWorld.x-14,pointerWorld.y-14,28,28);ctx.globalAlpha=1;
  const ghostTrait=getSettings().disableTraitEffects?null:window.getRiftboundUnitTraitInfo?.(selectedTowerUnitUid),ghostConfig=ghostTrait&&TOWER_TRAIT_VFX_CONFIG[ghostTrait.id];if(ghostConfig&&((ghostConfig.economyOnly&&towerTypes[selectedTower]?.economy)||(!ghostConfig.economyOnly&&!towerTypes[selectedTower]?.economy))){ctx.save();ctx.globalAlpha=.28;ctx.strokeStyle=ghostConfig.outline;ctx.lineWidth=ghostConfig.outlineSize;ctx.strokeRect(Math.round(pointerWorld.x-16),Math.round(pointerWorld.y-16),32,32);ctx.restore();drawTraitColorblindMark({x:pointerWorld.x,y:pointerWorld.y},ghostConfig);}
}
function getTotalPathLength(branch){const points=getPathPoints(branch);let n=0;for(let i=0;i<points.length-1;i++)n+=Math.hypot(points[i+1].x-points[i].x,points[i+1].y-points[i].y);return n;}
function getPathPosition(progress,branch){
  const points=getPathPoints(branch);let d=progress*getTotalPathLength(branch);
  for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],len=Math.hypot(b.x-a.x,b.y-a.y);if(d<=len){const t=d/len;return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}d-=len;}
  return points[points.length-1];
}
function createWaveQueue(wave){
  if(currentRun?.riftDraft){if(wave%RIFT_DRAFT_CONFIG.bossEvery===0)return [RIFT_DRAFT_CONFIG.bosses[(Math.floor(wave/RIFT_DRAFT_CONFIG.bossEvery)-1)%RIFT_DRAFT_CONFIG.bosses.length]];const pool=RIFT_DRAFT_CONFIG.enemyPools.find(group=>wave>=group.min&&wave<=group.max)?.types||RIFT_DRAFT_CONFIG.enemyPools[RIFT_DRAFT_CONFIG.enemyPools.length-1].types;const count=RIFT_DRAFT_CONFIG.baseEnemiesPerWave+Math.floor(wave*RIFT_DRAFT_CONFIG.enemyGrowthPerWave)+Math.floor((wave-1)/3)*RIFT_DRAFT_CONFIG.enemiesPerThreeWaves;return Array.from({length:count},(_,index)=>pool[(index+wave)%pool.length]);}
  if(currentRun?.raid){if(wave===currentRun.raid.waves)return [currentRun.raid.boss];const baseCount=6+Math.floor(wave*1.35+currentRun.raid.stage*2),count=Math.max(1,Math.floor(baseCount*.9)),q=[];for(let i=0;i<count;i++){if(currentRun.raid.stage===1)q.push(i%3===0?"briar-stalker":i%4===0?"riftwing":"riftling");else if(currentRun.raid.stage===2)q.push(i%3===0?"cinder-revenant":i%3===1?"brute":"goblin");else q.push(i%3===0?"glacier-wraith":i%3===1?"riftwing":"goblin");}return q;}
  if(currentRun?.story&&wave===currentRun.waveLimit)return [currentRun.actBoss?.id||"riftbound-knight"];
  const totalWave=(currentRun.area-1)*45+((currentRun.storyAct||1)-1)*15+wave;
  const baseCount=5+Math.floor(wave*.9)+(currentRun.area-1)*2+((currentRun.storyAct||1)-1),count=Math.max(1,Math.floor(baseCount*.9)),queue=[];
  for(let i=0;i<count;i++){
    if(currentRun.area===1)queue.push(i%5===0?"briar-stalker":i%3===0?"brute":"riftling");
    else if(currentRun.area===2)queue.push(i%5===0?"brute":i%3===0?"goblin":"riftling");
    else if(currentRun.area===3)queue.push(i%5===0?"riftwing":i%3===0?"goblin":"brute");
    else queue.push(i%4===0?"riftwing":i%3===0?"brute":"riftling");
  }
  return queue;
}
function startWave(automatic=false){
  const waveLimit=currentRun?.waveLimit||5;
  if(!currentRun||currentRun.gameOver||(!currentRun.riftDraft&&currentRun.currentWave>=waveLimit))return;
  if(currentRun.waveActive&&!automatic)return;
  if(currentRun.riftDraft){const nextWave=currentRun.currentWave+1,due=RIFT_DRAFT_CONFIG.draftWaves.includes(nextWave)||(nextWave>=RIFT_DRAFT_CONFIG.firstRecurringDraftWave&&(nextWave-RIFT_DRAFT_CONFIG.firstRecurringDraftWave)%RIFT_DRAFT_CONFIG.draftEvery===0);if(due&&currentRun.riftDraft.draftResolvedForWave!==nextWave){openRiftDraftTowerOffer();return;}}
  currentRun.currentWave++;
  currentRun.firstTowerPlacedThisWave=false;currentRun.attacksThisWave=0;currentRun.firstEnemiesSpawnedThisWave=0;currentRun.hunterEyeTarget=null;currentRun.abilityRefundUsedThisWave=false;
  const economyIncome=(currentRun.towers||[]).reduce((sum,t)=>{
    const level=Math.max(1,Number(t.level)||1);
    const base=t.type==="bank"?100+(level-1)*60:t.type==="skyscraper"?350+(level-1)*180:0;
    if(!base)return sum;
    const trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{};
    const contribution=Math.floor(base*(1+(trait.income||0)));
    if(window.getRiftboundUnitTraitInfo?.(t.unitUid)?.id==="gilded")triggerTowerTraitIncomeVfx(t,contribution);
    return sum+contribution;
  },0);
  let cardWaveGold=getCardEffect("goldPerWave");
  if(currentRun.currentWave===1)cardWaveGold+=getCardEffect("firstWaveGold");
  if(hasRunCard("E06"))cardWaveGold+=Math.min(getCardEffect("interestCap"),Math.floor(currentRun.gold*getCardEffect("interestPct")));
  if(getCardEffect("gamble")>0){currentRun.riftGamblerBad=Math.random()>=.5;if(!currentRun.riftGamblerBad)cardWaveGold+=40;}
  if(currentRun.riftDraft){const income=(currentRun.towers||[]).reduce((sum,t)=>{const unit=currentRun.riftDraft.roster.find(item=>item.uid===t.unitUid),base=t.type==="bank"?100+(Math.max(1,t.level||1)-1)*60:t.type==="skyscraper"?350+(Math.max(1,t.level||1)-1)*180:0,trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{};return sum+Math.floor(base*(1+(trait.income||0)+(unit?.mutation?.income||0)));},0);awardBattleGold(RIFT_DRAFT_CONFIG.goldPerWave+income+cardWaveGold);}else awardBattleGold(350+economyIncome+cardWaveGold);
  if(!currentRun.actStartedAt)currentRun.actStartedAt=Date.now();
  window.riftboundPlaySfx?.("wave");
  currentRun.waveActive=true;
  currentRun.waitingForWave=false;
  currentRun.waveStarted=true;
  if(!automatic)document.dispatchEvent(new CustomEvent("riftbound:wave-started"));
  currentRun.spawnBatches.push({wave:currentRun.currentWave,queue:createWaveQueue(currentRun.currentWave),timer:0});
  currentRun.waveIntervalTimer=currentRun.raid?0:(currentRun.currentWave<waveLimit?7.5:0);
  const total=currentRun.currentWave;
  const bossWave=currentRun.riftDraft?currentRun.currentWave%RIFT_DRAFT_CONFIG.bossEvery===0:currentRun.currentWave===waveLimit;
  if(bossWave){
    if(!currentRun.raid)window.riftboundSetMusicTrack?.("boss");
    setWaveStatus("BOSS ENCOUNTER · "+(currentRun.encounter?.name||"GUARDIAN").toUpperCase());
    showBattleMessage("WAVE "+total+" HAS BEGUN");
  }else{
    setWaveStatus("WAVE "+total+" / "+(currentRun.totalWaves||15)+" IN PROGRESS");
    showBattleMessage("WAVE "+total+" HAS BEGUN");
  }
  if(economyIncome>0)showBattleMessage("WAVE REWARD · +350 GOLD +"+economyIncome+" ECONOMY");
  updateGameDisplay();
  persistRunCheckpoint("battle");
}
function spawnEnemy(type,waveNumber){
  const d=enemyTypes[type];
  const totalWave=currentRun.raid?waveNumber:(currentRun.area-1)*45+((currentRun.storyAct||1)-1)*15+waveNumber;
  const progression=currentRun.raid?waveNumber-1:((currentRun.storyAct||1)-1)*8+(currentRun.area-1)*12+waveNumber-1;
  const raidScale=currentRun.raid?currentRun.raid.difficulty:1;
  const actScale=currentRun.story?1+((currentRun.storyAct||1)-1)*.15:1;
  // Story enemies gain 5% HP per wave within the act. Raids use a steeper
  // curve and independent multipliers so every raid remains endgame content.
  const waveHealthScale=currentRun.riftDraft?RIFT_DRAFT_CONFIG.hpBaseMultiplier*Math.pow(RIFT_DRAFT_CONFIG.hpPerWave,waveNumber-1)*(1+getCardEffect("enemyHealthPct")):(currentRun.raid?Math.pow(1.06,waveNumber-1):Math.pow(1.05,waveNumber-1))*(1+getCardEffect("enemyHealthPct")+(currentRun.riftGamblerBad?.10:0));
  // Ease the opening five waves in every act/raid, returning to the exact
  // existing difficulty curve at wave 6 and leaving all later waves untouched.
  const openingDifficultyScale=waveNumber<=5?.75+(waveNumber-1)*.05:1;
  const healthScale=currentRun.riftDraft?waveHealthScale:(currentRun.raid?raidScale*waveHealthScale:areaData().enemyScale*actScale*waveHealthScale)*openingDifficultyScale;
  const damageScale=(currentRun.raid?raidScale*.65*Math.pow(1.045,waveNumber-1):(1+(currentRun.area-1)*.12)*actScale*Math.pow(1.035,waveNumber-1))*openingDifficultyScale;
  const curseSpeed=currentRun.riftDraft?Math.max(0,...currentRun.riftDraft.roster.map(unit=>unit.mutation?.enemySpeed||0)):0;
  const speedScale=(currentRun.riftDraft?1:1+(currentRun.raid?currentRun.raid.stage*.006:0)+progression*.001)*(1+getCardEffect("enemySpeedPct"))*(1+curseSpeed);
  let health=d.health*healthScale*(d.boss?(currentRun.riftDraft?RIFT_DRAFT_CONFIG.bossHpMultiplier:1.12):1);
  const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};
  const pathBranch=currentRun.story&&currentRun.area===4?(Math.random()<.5?"upper":"lower"):undefined;
  const spawnPoint=getPathPoints(pathBranch)[0];
  const enemy={type,name:d.name,x:spawnPoint.x,y:spawnPoint.y,health,maxHealth:health,progress:0,reward:d.reward,damage:d.damage*damageScale,speed:d.speed*speedScale,isBoss:!!d.boss,pathBranch,waveNumber,animationTime:Math.random()*.6};
  if(currentRun.firstEnemiesSpawnedThisWave<getCardEffect("firstEnemiesCount")){enemy.speed*=1-getCardEffect("firstEnemiesSlow");currentRun.firstEnemiesSpawnedThisWave++;}
  if(!currentRun.hunterEyeTarget||enemy.maxHealth>currentRun.hunterEyeTarget.maxHealth)currentRun.hunterEyeTarget=enemy;
  currentRun.enemies.push(enemy);
}
function trySoulKingdomRevival(){
  const trait=getRunTraitEffects();
  if(getCardEffect("phoenixRevive")>0&&!currentRun.phoenixReviveUsed){currentRun.phoenixReviveUsed=true;currentRun.castleHealth=Math.min(currentRun.maxCastleHealth,2);showBattleMessage("PHOENIX EMBER · TWO LIVES RESTORED");updateGameDisplay();return true;}
  if(currentRun.riftDraft)return false;
  if(!trait.reviveOnce||currentRun.traitRevivalUsed)return false;
  currentRun.traitRevivalUsed=true;
  currentRun.castleHealth=Math.max(1,Math.ceil(currentRun.maxCastleHealth*.1));
  currentRun.kingdomWardTimer=8;
  currentRun.revivalAnimation=2.4;
  updateGameDisplay();
  showBattleMessage("SOUL OF THE KINGDOM · THE FORTRESS IS REBORN");
  return true;
}
function updateEnemies(dt){
  const activeTrait=getRunTraitEffects();
  if(currentRun.kingdomWardTimer>0)currentRun.kingdomWardTimer=Math.max(0,currentRun.kingdomWardTimer-dt);
  if(currentRun.revivalAnimation>0)currentRun.revivalAnimation=Math.max(0,currentRun.revivalAnimation-dt);
  if(activeTrait.eclipsePulse){
    currentRun.eclipsePulseTimer=(currentRun.eclipsePulseTimer??18)-dt;
    if(currentRun.eclipsePulseTimer<=0){
      currentRun.eclipsePulseTimer=18;
      [...currentRun.enemies].forEach(enemy=>{
        if(enemy.rewarded||enemy.health<=0)return;
        enemy.slowTimer=Math.max(enemy.slowTimer||0,2.5);enemy.slowFactor=.55;
        damageEnemy(enemy,Math.min(100,enemy.maxHealth*.04),false);
      });
      showBattleMessage("ECLIPSE ENGINE · RIFT PULSE");
    }
  }
  currentRun.spawnBatches.forEach(batch=>{
    if(!batch.queue.length)return;
    batch.timer-=dt;
    if(batch.timer<=0){
      spawnEnemy(batch.queue.shift(),batch.wave);
      batch.timer=.8;
    }
  });
  currentRun.spawnBatches=currentRun.spawnBatches.filter(batch=>batch.queue.length>0);
  currentRun.scorchedGround=(currentRun.scorchedGround||[]).filter(zone=>{
    zone.life-=dt;zone.tickTimer=(zone.tickTimer||0)-dt;
    if(zone.life<=0)return false;
    if(zone.tickTimer<=0){
      zone.tickTimer=.5;
      currentRun.enemies.forEach(enemy=>{
        if(enemy.rewarded||enemy.health<=0||Math.hypot(enemy.x-zone.x,enemy.y-zone.y)>zone.radius)return;
        const damage=Math.min(enemy.health,3.5);
        enemy.health-=damage;currentRun.stats.damageDealt+=damage;enemy.hitFlash=.08;
        if(enemy.health<=0&&!enemy.rewarded)damageEnemy(enemy,0,false);
      });
    }
    return true;
  });
  currentRun.enemies.forEach(e=>{
    e.scorchTrailCooldown=Math.max(0,(e.scorchTrailCooldown||0)-dt);
    e.animationTime=(e.animationTime||0)+dt;
    e.hitFlash=Math.max(0,(e.hitFlash||0)-dt);
    if(e.burnTimer>0){
      const burnStep=Math.min(dt,e.burnTimer);
      e.burnTimer-=burnStep;
      const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};
      const bossBurn=e.isBoss?1+(currentRun.skillBonuses?.bossDamage||0)+(trait.bossDamage||0):1;
      const burnDamage=(e.burnDamage||3)*(1+(trait.burnDamage||0)+(currentRun.skillBonuses?.burnDamageBonus||0))*bossBurn*burnStep;
      const actualBurn=Math.min(Math.max(0,e.health),burnDamage);
      currentRun.stats.damageDealt+=actualBurn;
      e.health-=burnDamage;
      if(e.burnTimer<=0)e.burnDamage=3;
      if(e.health<=0&&!e.rewarded)damageEnemy(e,0,false);
    }
    if(e.burnTimer>0&&currentRun.skillBonuses?.burnSlow){e.slowTimer=Math.max(e.slowTimer||0,.2);e.slowFactor=1-currentRun.skillBonuses.burnSlow;}
    if(e.slowTimer>0)e.slowTimer=Math.max(0,e.slowTimer-dt);
    const slowPower=currentRun.skillBonuses?.slowPower||0;
    const slowFactor=e.slowTimer>0?Math.max(.25,(e.slowFactor||.55)-slowPower):1;
    e.progress+=(e.speed||enemyTypes[e.type].speed)*slowFactor*dt/getTotalPathLength(e.pathBranch);
    const p=getPathPosition(e.progress,e.pathBranch);e.x=p.x;e.y=p.y;
  });
  currentRun.enemies=currentRun.enemies.filter(e=>{
    if(e.progress>=1){if(!currentRun.devInvincible){
      let incomingDamage=currentRun.riftDraft&&e.isBoss?RIFT_DRAFT_CONFIG.bossLeakDamage:(!e.isBoss&&e.maxHealth>=150?2:1);
      if(!e.isBoss&&e.maxHealth>=150&&getCardEffect("eliteLeakReduction")>0)incomingDamage=Math.max(1,incomingDamage-getCardEffect("eliteLeakReduction"));
      if(getCardEffect("ignoreLeaks")>0){const wardIndex=currentRun.cards.lastIndexOf("F02");if(wardIndex>=0){currentRun.cards.splice(wardIndex,1);incomingDamage=0;showBattleMessage("WARD STONE · A LEAK HAS BEEN PREVENTED");}}
      currentRun.stats.damageTaken+=Math.min(currentRun.castleHealth,incomingDamage);currentRun.castleHealth=Math.max(0,currentRun.castleHealth-incomingDamage);
    }updateGameDisplay();if(currentRun.castleHealth<=0&&!trySoulKingdomRevival())endGame();return false;}return e.health>0;
  });
}
function getEnemyDamageMultiplier(target){
  if(!target)return 1;
  const bonuses=currentRun.skillBonuses||{},trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};
  let multiplier=1;
  if(getRunCommanderId()==="huntmaster"&&target.maxHealth>=150)multiplier*=1.2*(1+(bonuses.eliteDamage||0));
  if(target===currentRun.markedEnemy&&currentRun.markedTimer>0)multiplier*=1.6*(1+(bonuses.markedDamage||0)+getCardEffect("markedDamage"));
  if(target===currentRun.hunterEyeTarget)multiplier*=1+getCardEffect("highestHpDamage");
  if(target.isBoss)multiplier*=1+(bonuses.bossDamage||0)+(trait.bossDamage||0);
  if(target.slowTimer>0)multiplier*=1+(bonuses.slowedDamage||0)+(trait.slowedDamage||0);
  if(target.health/target.maxHealth>.7)multiplier*=1+(bonuses.freshDamage||0);
  if(target.health/target.maxHealth<.3)multiplier*=1+(bonuses.lowDamage||0);
  return multiplier;
}
function nextTowerAttackMultiplier(){currentRun.attacksThisWave=(currentRun.attacksThisWave||0)+1;return hasRunCard("T07")&&currentRun.attacksThisWave%10===0?2:1;}
function fireVaelBeam(t,power=1,ultimate=false){
   const range=getTowerStats(t).range;
   const targets=currentRun.enemies.filter(e=>e.health>0&&!e.rewarded&&Math.hypot(e.x-t.x,e.y-t.y)<=range).sort((a,b)=>b.progress-a.progress);if(!targets.length)return;
   const target=targets[0],dx=target.x-t.x,dy=target.y-t.y,length=Math.hypot(dx,dy)||1,ux=dx/length,uy=dy/length;triggerTowerTraitAttackVfx(t,target);
   const edgeX=ux>0?(960-t.x)/ux:ux<0?(0-t.x)/ux:1200,edgeY=uy>0?(540-t.y)/uy:uy<0?(0-t.y)/uy:1200,endDistance=Math.max(0,Math.min(range,Math.max(0,Math.min(edgeX,edgeY))));
   const hits=targets.map(e=>({e,along:(e.x-t.x)*ux+(e.y-t.y)*uy,side:Math.abs((e.x-t.x)*uy-(e.y-t.y)*ux),distance:Math.hypot(e.x-t.x,e.y-t.y)})).filter(h=>h.along>0&&h.along<=endDistance+12&&h.distance<=range&&h.side<=(ultimate?25:18)).sort((a,b)=>a.along-b.along);
   const attackMultiplier=nextTowerAttackMultiplier();
    hits.forEach((h,i)=>{const hitDamage=getTowerStats(t).damage*power*(1+i*.035)*getEnemyDamageMultiplier(h.e)*attackMultiplier;damageEnemy(h.e,hitDamage);if(getCardEffect("chainPct",t)>0){const chained=currentRun.enemies.filter(other=>other!==h.e&&other.health>0&&Math.hypot(other.x-h.e.x,other.y-h.e.y)<=110).sort((a,b)=>Math.hypot(a.x-h.e.x,a.y-h.e.y)-Math.hypot(b.x-h.e.x,b.y-h.e.y))[0];if(chained)damageEnemy(chained,hitDamage*getCardEffect("chainPct",t));}});
   currentRun.vaelBeams=currentRun.vaelBeams||[];currentRun.vaelBeams.push({x:t.x,y:t.y,endX:t.x+ux*endDistance,endY:t.y+uy*endDistance,life:ultimate?.19:.3,ultimate});
}
function updateTowers(dt){
  currentRun.towers.forEach(t=>{
    const kind=towerTypes[t.type];
    if(t.type==="vael-zhar"){
      const eclipse=currentRun.vaelEclipseTimer>0;if(!currentRun.waveActive&&!eclipse)return;
      if(eclipse){t.vaelUltimateFireTimer=(t.vaelUltimateFireTimer??0)-dt;if(t.vaelUltimateFireTimer<=0){fireVaelBeam(t,1.85,true);t.vaelUltimateFireTimer=.2;}return;}
      t.cooldown=(t.cooldown||0)-dt;if(t.cooldown>0)return;
      const range=getTowerStats(t).range,targets=currentRun.enemies.filter(e=>e.health>0&&!e.rewarded&&Math.hypot(e.x-t.x,e.y-t.y)<=range).sort((a,b)=>b.progress-a.progress);if(!targets.length)return;
      if(t.evolved)fireVaelBeam(t,1,false);else{const target=targets[0],attackMultiplier=nextTowerAttackMultiplier();currentRun.projectiles.push({x:t.x,y:t.y-27,target,damage:getTowerStats(t).damage*getEnemyDamageMultiplier(target)*attackMultiplier,color:"#15121E",speed:175,towerType:"vael-zhar",isVaelOrb:true,animationTime:0,pierceRemaining:getCardEffect("pierce",t),hitTargets:[]});}
      t.cooldown=getTowerStats(t).cooldown;return;
    }
    if(kind.economy)return;
    if(kind.summoner){
      if(currentRun.waveActive){t.goblinTimer=(t.goblinTimer??2)-dt;const alive=currentRun.goblinUnits.filter(u=>u.camp===t).length;
        const trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{};const maxUnits=2;if(t.goblinTimer<=0&&alive<maxUnits){spawnGoblinUnit(t);t.goblinTimer=Math.max(3.5,(9-(t.level-1)*1.1)*(1-(trait.summonSpeed||0)));}}
      return;
    }
    if(kind.support){
      // Runesmith is a passive aura source only; its buff is applied by getUnitSupportBuffs().
      // It must never enter an attack, target-selection, projectile or damage cycle.
      if(t.type==="runesmith")return;
      if(t.warDrummerAttack){t.warDrummerAttack.elapsed+=dt;if(t.warDrummerAttack.elapsed>=warDrummerAnimation.attackFrameOrder.length/warDrummerAnimation.attackFps)t.warDrummerAttack=null;}
      if(t.type==="war-drummer"&&currentRun.waveActive){
        t.pulseTimer=(t.pulseTimer??5.5)-dt;
        if(t.pulseTimer<=0){
          const radius=96,trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{};
          t.warDrummerAttack={elapsed:0};
          currentRun.enemies.forEach(enemy=>{
            if(enemy.rewarded||enemy.health<=0||Math.hypot(enemy.x-t.x,enemy.y-t.y)>radius)return;
            damageEnemy(enemy,34*.8*(1+(trait.damage||0))*(1+(t.level-1)*.18)*getEnemyDamageMultiplier(enemy),true);
            enemy.slowTimer=Math.max(enemy.slowTimer||0,1.1);enemy.slowFactor=Math.min(enemy.slowFactor||1,.82);
          });
          currentRun.abilityEffects.push({type:"war-drummer-shockwave",x:t.x,y:t.y,radius,life:.5,duration:.5,color:"#E66E3E"});
          t.pulseTimer=Math.max(4.5,6.5-(t.level-1)*.45);
        }
      }
      return;
    }
    if(t.type==="rift-walker"){
      const stats=getTowerStats(t),anim=t.riftWalkerAnimation;
      if(anim){
        anim.elapsed+=dt;
        if(!anim.fired&&anim.elapsed>=.57){
          anim.fired=true;
          const target=anim.target;
          if(target&&currentRun.enemies.includes(target)&&target.health>0){
            triggerTowerTraitAttackVfx(t,target);
            damageEnemy(target,stats.damage*(anim.damageMultiplier||1)*getEnemyDamageMultiplier(target),true);
            target.slowTimer=Math.max(target.slowTimer||0,.8);
            target.slowFactor=Math.min(target.slowFactor||1,.72);
            currentRun.vfxParticles=currentRun.vfxParticles||[];
            currentRun.vfxParticles.push({x:target.x,y:target.y-4,vx:0,vy:0,life:.4,maxLife:.4,size:1,color:"#6DE5E5",spriteType:"rift-walker-impact"});
            currentRun.abilityEffects.push({type:"unit-pulse",x:target.x,y:target.y,radius:38,life:.32,duration:.32,color:"#6DE5E5"});
          }
        }
        if(anim.elapsed>=.94)t.riftWalkerAnimation=null;
        if(t.riftWalkerAnimation)return;
      }
      t.cooldown=Math.max(0,(t.cooldown||0)-dt);
      if(!currentRun.waveActive||t.cooldown>0)return;
      const target=currentRun.enemies.filter(e=>!e.rewarded&&e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=stats.range).sort((a,b)=>b.progress-a.progress)[0];
      if(!target)return;
      t.riftWalkerAnimation={elapsed:0,target,targetX:target.x,targetY:target.y,fired:false,damageMultiplier:nextTowerAttackMultiplier()};
      t.cooldown=stats.cooldown*(currentRun.bastionTimer>0?.8:1);
      return;
    }
    if(t.type==="crossbowman"){
      const stats=getTowerStats(t),anim=t.crossbowmanAnimation;
      if(anim?.mode==="attack"){
        anim.elapsed+=dt;
        const frame=Math.floor(anim.elapsed*crossbowmanAnimation.attackFps);
        if(!anim.fired&&frame>=crossbowmanAnimation.releaseFrame){
          anim.fired=true;
          const target=anim.target;
          if(target&&currentRun.enemies.includes(target)){
            triggerTowerTraitAttackVfx(t,target);
            const originX=t.x+10,originY=t.y-43;
            currentRun.projectiles.push({x:originX,y:originY,target,damage:stats.damage*getEnemyDamageMultiplier(target)*(anim.damageMultiplier||1),color:"#D7B77B",speed:stats.projectileSpeed,towerType:"crossbowman",isCrossbowBolt:true,angle:Math.atan2(target.y-originY,target.x-originX),pierceRemaining:1,hitTargets:[]});
          }
        }
        if(anim.elapsed>=crossbowmanAnimation.attack.length/crossbowmanAnimation.attackFps)t.crossbowmanAnimation=null;
        if(t.crossbowmanAnimation)return;
      }
      t.cooldown=Math.max(0,(t.cooldown||0)-dt);
      if(!currentRun.waveActive||t.cooldown>0)return;
      const target=currentRun.enemies.filter(e=>!e.rewarded&&e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=stats.range).sort((a,b)=>b.progress-a.progress)[0];
      if(!target)return;
      t.crossbowmanAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:nextTowerAttackMultiplier()};
      t.cooldown=stats.cooldown*(currentRun.bastionTimer>0?.8:1);
      return;
    }
    if(t.type==="ballista-engineer"){
      const stats=getTowerStats(t),anim=t.ballistaEngineerAnimation;
      if(anim?.mode==="attack"){
        anim.elapsed+=dt;const frame=Math.floor(anim.elapsed*ballistaEngineerAnimation.attackFps);
        if(!anim.fired&&frame>=ballistaEngineerAnimation.releaseFrame){anim.fired=true;const target=anim.target;if(target&&currentRun.enemies.includes(target)){triggerTowerTraitAttackVfx(t,target);const originX=t.x+15,originY=t.y-47;currentRun.projectiles.push({x:originX,y:originY,target,damage:stats.damage*getEnemyDamageMultiplier(target)*(anim.damageMultiplier||1),color:"#D7C99D",speed:stats.projectileSpeed,towerType:"ballista-engineer",isBallistaBolt:true,animationTime:0,angle:Math.atan2(target.y-originY,target.x-originX),pierceRemaining:3+getCardEffect("pierce",t),hitTargets:[]});}}
        if(anim.elapsed>=ballistaEngineerAnimation.attack.length/ballistaEngineerAnimation.attackFps)t.ballistaEngineerAnimation=null;
        if(t.ballistaEngineerAnimation)return;
      }
      t.cooldown=Math.max(0,(t.cooldown||0)-dt);if(!currentRun.waveActive||t.cooldown>0)return;
      const target=currentRun.enemies.filter(e=>!e.rewarded&&e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=stats.range).sort((a,b)=>b.progress-a.progress)[0];if(!target)return;
      t.ballistaEngineerAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:nextTowerAttackMultiplier()};t.cooldown=stats.cooldown*(currentRun.bastionTimer>0?.8:1);return;
    }
    if(t.type==="pyromancer"){
      const stats=getTowerStats(t),anim=t.pyromancerAnimation;
      if(anim?.mode==="attack"){
        anim.elapsed+=dt;const frame=Math.floor(anim.elapsed*pyromancerTowerAnimation.attackFps);
        if(!anim.fired&&frame>=pyromancerTowerAnimation.releaseFrame){anim.fired=true;const target=anim.target;if(target&&currentRun.enemies.includes(target)){triggerTowerTraitAttackVfx(t,target);currentRun.projectiles.push({x:t.x+13,y:t.y-48,target,damage:stats.damage*getEnemyDamageMultiplier(target)*(anim.damageMultiplier||1),color:"#F07832",speed:stats.projectileSpeed,towerType:"pyromancer",isFireball:true,animationTime:0,pierceRemaining:0,hitTargets:[]});}}
        if(anim.elapsed>=pyromancerTowerAnimation.attack.length/pyromancerTowerAnimation.attackFps)t.pyromancerAnimation=null;
        if(t.pyromancerAnimation)return;
      }
      t.cooldown=Math.max(0,(t.cooldown||0)-dt);if(!currentRun.waveActive||t.cooldown>0)return;
      const target=currentRun.enemies.filter(e=>!e.rewarded&&e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=stats.range).sort((a,b)=>b.progress-a.progress)[0];if(!target)return;
      t.pyromancerAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:nextTowerAttackMultiplier()};t.cooldown=stats.cooldown*(currentRun.bastionTimer>0?.8:1);return;
    }
    if(kind.behavior){
      if(t.shadowAssassinAttack){t.shadowAssassinAttack.elapsed+=dt;t.shadowAssassinAttack.remaining=Math.max(0,t.shadowAssassinAttack.remaining-dt);if(!t.shadowAssassinAttack.remaining)t.shadowAssassinAttack=null;}
      const stats=getTowerStats(t);t.cooldown=Math.max(0,(t.cooldown||0)-dt);
      if(!currentRun.waveActive||t.cooldown>0)return;
      const targets=currentRun.enemies.filter(e=>!e.rewarded&&e.health>0&&Math.hypot(e.x-t.x,e.y-t.y)<=stats.range).sort((a,b)=>b.progress-a.progress);
      const target=targets[0];if(!target)return;
      const trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{},attackMultiplier=nextTowerAttackMultiplier();
      if(kind.behavior==="double-slash"){
        const critical=Math.random()<.12;
        t.shadowAssassinAttack={elapsed:0,remaining:critical?.68:.78,duration:critical?.68:.78,critical,originX:t.x,originY:t.y,targetX:target.x,targetY:target.y};
        triggerTowerTraitAttackVfx(t,target);
        damageEnemy(target,stats.damage*.62*attackMultiplier*getEnemyDamageMultiplier(target),true);
        damageEnemy(target,stats.damage*.62*attackMultiplier*getEnemyDamageMultiplier(target),true);
        const angle=Math.atan2(target.y-t.y,target.x-t.x);
        currentRun.abilityEffects.push({type:"assassin-slash",x:target.x,y:target.y,angle,critical,life:.28,duration:.28});
        currentRun.abilityEffects.push({type:"assassin-slash",x:target.x,y:target.y,angle:angle+.32,critical,life:.24,duration:.24});
        currentRun.abilityEffects.push({type:"assassin-smoke",x:t.x,y:t.y+5,life:.38,duration:.38});
        if(critical)currentRun.abilityEffects.push({type:"unit-pulse",x:target.x,y:target.y,radius:34,life:.3,duration:.3,color:"#D5A5FF"});
      }else if(kind.behavior==="rift-strike"){
        triggerTowerTraitAttackVfx(t,target);
        damageEnemy(target,stats.damage*attackMultiplier*getEnemyDamageMultiplier(target),true);
        target.slowTimer=Math.max(target.slowTimer||0,.8);target.slowFactor=Math.min(target.slowFactor||1,.72);
        currentRun.abilityEffects.push({type:"unit-pulse",x:target.x,y:target.y,radius:38,life:.32,duration:.32,color:"#6DE5E5"});
      }else{
        const projectile={x:t.x,y:t.y-25,target,damage:stats.damage*getEnemyDamageMultiplier(target)*attackMultiplier,color:stats.color,speed:stats.projectileSpeed,towerType:t.type,pierceRemaining:kind.behavior==="siege-bolt"?3:kind.behavior==="piercing-bolt"?1:0,hitTargets:[]};
        if(kind.behavior==="fireball")projectile.isFireball=true;
        currentRun.projectiles.push(projectile);
      }
      t.cooldown=stats.cooldown;
      return;
    }
    // Advance animated attacks and release their projectiles on the authored frame.
    if(t.type==="archer"&&t.archerAnimation?.mode==="attack"){
      const anim=t.archerAnimation;
      anim.elapsed+=dt;
      const attackFrame=Math.floor(anim.elapsed*archerAnimation.attack.fps);
      if(!anim.fired&&attackFrame>=archerAnimation.attack.releaseFrame){
        anim.fired=true;
        if(anim.target&&currentRun.enemies.includes(anim.target)){triggerTowerTraitAttackVfx(t,anim.target);triggerTowerTraitAttackVfx(t,anim.target);triggerTowerTraitAttackVfx(t,anim.target);
          const target=anim.target;
          const dx=target.x-t.x,dy=target.y-t.y,length=Math.hypot(dx,dy)||1;
          const originX=t.x-38+78*archerAnimation.scaleX;
          const originY=t.y-84+43*archerAnimation.scaleY;
          currentRun.projectiles.push({
            x:originX,y:originY,target,damage:getTowerStats(t).damage*getEnemyDamageMultiplier(target)*(anim.damageMultiplier||1),
             color:"#D8C18B",speed:getTowerStats(t).projectileSpeed,towerType:"archer",
             isArrow:true,angle:Math.atan2(dy,dx),pierceRemaining:getCardEffect("pierce",t),hitTargets:[]
          });
        }
      }
      if(anim.elapsed>=archerAnimation.attack.frames/archerAnimation.attack.fps)t.archerAnimation=null;
    }
    if(t.type==="arcane"&&t.arcaneAnimation?.mode==="attack"){
      const anim=t.arcaneAnimation;
      anim.elapsed+=dt;
      const attackFrame=Math.floor(anim.elapsed*arcaneAnimation.attack.fps);
      if(!anim.fired&&attackFrame>=arcaneAnimation.attack.releaseFrame){
        anim.fired=true;
        if(anim.target&&currentRun.enemies.includes(anim.target)){
          const target=anim.target;
          const dx=target.x-t.x,dy=target.y-t.y;
          const originX=t.x-38+arcaneAnimation.projectileOriginX*arcaneAnimation.scaleX;
          const originY=t.y-84+arcaneAnimation.projectileOriginY*arcaneAnimation.scaleY;
          currentRun.projectiles.push({
            x:originX,y:originY,target,damage:getTowerStats(t).damage*getEnemyDamageMultiplier(target)*(anim.damageMultiplier||1),
             color:"#A88BFF",speed:getTowerStats(t).projectileSpeed,towerType:"arcane",
             isArcaneOrb:true,animationTime:0,angle:Math.atan2(dy,dx),pierceRemaining:getCardEffect("pierce",t),hitTargets:[]
          });
        }
      }
      if(anim.elapsed>=arcaneAnimation.attack.frames/arcaneAnimation.attack.fps)t.arcaneAnimation=null;
    }
    if(t.type==="cannon"&&t.cannonAnimation?.mode==="attack"){
      const anim=t.cannonAnimation;
      anim.elapsed+=dt;
      const attackFrame=Math.floor(anim.elapsed*cannonAnimation.attack.fps);
      if(!anim.fired&&attackFrame>=cannonAnimation.attack.releaseFrame){
        anim.fired=true;
        if(anim.target&&currentRun.enemies.includes(anim.target)){
          const target=anim.target;
          const originX=t.x-38+cannonAnimation.projectileOriginX*cannonAnimation.scaleX;
          const originY=t.y-84+cannonAnimation.projectileOriginY*cannonAnimation.scaleY;
          currentRun.projectiles.push({
            x:originX,y:originY,target,damage:getTowerStats(t).damage*getEnemyDamageMultiplier(target)*(anim.damageMultiplier||1),
             color:"#D0C6B7",speed:getTowerStats(t).projectileSpeed,towerType:"cannon",
             isCannonBall:true,angle:Math.atan2(target.y-originY,target.x-originX),pierceRemaining:getCardEffect("pierce",t),hitTargets:[]
          });
        }
      }
      if(anim.elapsed>=cannonAnimation.attack.frames/cannonAnimation.attack.fps)t.cannonAnimation=null;
    }
    const s=getTowerStats(t);t.cooldown-=dt;if(t.cooldown>0)return;
    let target=null,best=-1;
    const marked=currentRun.markedTimer>0?currentRun.markedEnemy:null;
    if(marked&&currentRun.enemies.includes(marked)&&Math.hypot(marked.x-t.x,marked.y-t.y)<=s.range)target=marked;
    if(!target)currentRun.enemies.forEach(e=>{if(Math.hypot(e.x-t.x,e.y-t.y)<=s.range&&e.progress>best){best=e.progress;target=e;}});
    if(!target)return;
    const targetBonus=getEnemyDamageMultiplier(target),riftMutation=currentRun.riftDraft?.roster.find(unit=>unit.uid===t.unitUid)?.mutation,volatileMultiplier=riftMutation?.doubleChance&&Math.random()<riftMutation.doubleChance?2:1,attackMultiplier=nextTowerAttackMultiplier()*volatileMultiplier;
     if(t.type==="archer"){t.archerAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:attackMultiplier};}
     else if(t.type==="arcane"){t.arcaneAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:attackMultiplier};}
     else if(t.type==="cannon"){t.cannonAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:attackMultiplier};}
     else if(t.type==="crossbowman"){t.crossbowmanAnimation={mode:"attack",elapsed:0,fired:false,target,damageMultiplier:attackMultiplier};}
     else{currentRun.projectiles.push({x:t.x,y:t.y,target,damage:s.damage*targetBonus*attackMultiplier,color:s.color,speed:s.projectileSpeed,towerType:t.type,pierceRemaining:getCardEffect("pierce",t),hitTargets:[]});}
    t.cooldown=s.cooldown*(currentRun.bastionTimer>0?.8:1);
  });
}
function damageEnemy(e,dmg,applyPassive=true){
  if(!e||e.rewarded)return;
  const bonuses=currentRun.skillBonuses||{},trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};
  if(!applyPassive&&dmg>0&&e.isBoss)dmg*=1+(bonuses.bossDamage||0)+(trait.bossDamage||0);
  // Ignore invalid damage values so a malformed modifier cannot poison boss HP.
  const safeDamage=Number.isFinite(dmg)?Math.max(0,dmg):0;
  const previousHealth=Number.isFinite(e.health)?e.health:0;
  e.health=previousHealth-safeDamage;
  e.hitFlash=.12;
  currentRun.vfxParticles=currentRun.vfxParticles||[];
  const hitColor=e.isBoss?"#F2C879":(enemyTypes[e.type]?.color||"#B99AE8");
  const hitBudget=Math.max(0,220-currentRun.vfxParticles.length);
  for(let i=0;i<Math.min(2,hitBudget);i++){const angle=Math.random()*Math.PI*2,speed=22+Math.random()*42;currentRun.vfxParticles.push({x:e.x,y:e.y-5,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-10,life:.14+Math.random()*.1,maxLife:.24,size:1.5+Math.random()*1.5,color:hitColor});}
  if(!e.lastImpactSfxAt||performance.now()-e.lastImpactSfxAt>150){window.riftboundPlaySfx?.("impact");e.lastImpactSfxAt=performance.now();}
  const dealt=Math.min(previousHealth,safeDamage);
  currentRun.stats.damageDealt+=dealt;
  if(applyPassive&&dealt>0&&trait.worldbreaker&&e.isBoss){
    const storedCharge=Number.isFinite(e.worldbreakerCharge)?Math.max(0,e.worldbreakerCharge):0;
    const totalCharge=storedCharge+dealt;
    // Resolve fractures in one bounded calculation. A while-loop that repeatedly
    // subtracts 400 can stop making progress once floating-point precision is
    // exceeded, freezing the game during a boss fight.
    const fractureCount=Math.min(Math.floor(totalCharge/400),Math.ceil(Math.max(0,e.health)/60));
    if(fractureCount>0){
      e.worldbreakerCharge=totalCharge-fractureCount*400;
      const fracture=Math.min(fractureCount*60,e.health);
      e.health-=fracture;
      currentRun.stats.damageDealt+=fracture;
      showBattleMessage("WORLDBREAKER · FRACTURE STRIKE");
    }else{
      e.worldbreakerCharge=totalCharge;
    }
  }
  if(applyPassive&&dmg>0&&Math.random()<Math.min(.9,(getRunCommanderId()==="pyromancer"?.25:0)+(bonuses.burnChance||0)+(trait.burnChance||0))) {
    e.burnTimer=Math.max(e.burnTimer||0,4+(trait.burnDuration||0)+(bonuses.burnDuration||0));
    e.burnDamage=6+(bonuses.burnDamage||0);
    if(getRunCommanderId()==="pyromancer"&&bonuses.scorchedEarth&&(e.scorchTrailCooldown||0)<=0){
      currentRun.scorchedGround=currentRun.scorchedGround||[];
      const nearby=currentRun.scorchedGround.find(zone=>Math.hypot(zone.x-e.x,zone.y-e.y)<30);
      if(nearby){nearby.life=Math.max(nearby.life,3.5);nearby.tickTimer=Math.min(nearby.tickTimer||0,.15);}
      else{currentRun.scorchedGround.push({x:e.x,y:e.y,radius:38,life:3.5,maxLife:3.5,tickTimer:.35});if(currentRun.scorchedGround.length>10)currentRun.scorchedGround.shift();}
      e.scorchTrailCooldown=1.5;
    }
  }
  if(applyPassive&&dmg>0&&trait.slowChance&&Math.random()<trait.slowChance){e.slowTimer=Math.max(e.slowTimer||0,2);e.slowFactor=.75;}
  if(e.health<=0&&!e.rewarded){
    e.rewarded=true;currentRun.stats.enemiesKilled++;
    currentRun.vfxParticles=currentRun.vfxParticles||[];
    const deathColor=e.isBoss?"#F2C879":(enemyTypes[e.type]?.color||"#B99AE8");
    const burstCount=Math.min(e.isBoss?12:7,Math.max(0,220-currentRun.vfxParticles.length));
    for(let i=0;i<burstCount;i++){const angle=Math.random()*Math.PI*2,speed=28+Math.random()*(e.isBoss?100:65);currentRun.vfxParticles.push({x:e.x,y:e.y-8,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-16,life:.32+Math.random()*.22,maxLife:.54,size:2+Math.random()*2.5,color:deathColor});}
    if(!currentRun.lastDefeatSfxAt||performance.now()-currentRun.lastDefeatSfxAt>110){window.riftboundPlaySfx?.("defeat");currentRun.lastDefeatSfxAt=performance.now();}
    const cardBonus=getCardEffect("goldPerKill");
    const commanderBonus=getRunCommanderId()==="treasurer"?2:0;
    const eliteCardGold=e.maxHealth>=150?getCardEffect("eliteGold"):0;
    const goldMultiplier=1+(bonuses.goldBonus||0)+(trait.goldBonus||0)+(e.maxHealth>=150?(bonuses.eliteGold||0):0);
    const enemyGold=Math.floor((e.reward+cardBonus+commanderBonus+eliteCardGold)*goldMultiplier);awardBattleGold(enemyGold);
    if(e.isBoss){
      currentRun.stats.bossesDefeated++;
      if(!currentRun.defeatedBosses.includes(e.type))currentRun.defeatedBosses.push(e.type);
      const bossBonus=Math.floor((150+currentRun.area*75)*(1+(trait.bossGold||0)+(bonuses.bossGold||0)))+(bonuses.bossGoldFlat||0);
      awardBattleGold(bossBonus);
      if(getCardEffect("bossHeal")>0)currentRun.castleHealth=Math.min(currentRun.maxCastleHealth,currentRun.castleHealth+getCardEffect("bossHeal"));
      showBattleMessage("BOSS DEFEATED · "+(e.name||enemyTypes[e.type].name)+" · BONUS "+bossBonus+" GOLD");
    }
    if((bonuses.burnSpread||trait.burnSpread||getCardEffect("burnSpread")>0)&&e.burnTimer>0){const spreadDuration=(trait.burnSpread?1.5+(trait.burnDuration||0)*0.5:3+(bonuses.burnDuration||0))+getCardEffect("infernoBurnDuration");const spreadDamage=trait.burnSpread?1:2;currentRun.enemies.forEach(other=>{if(other!==e&&Math.hypot(other.x-e.x,other.y-e.y)<75){other.burnTimer=Math.max(other.burnTimer||0,spreadDuration);other.burnDamage=Math.max(other.burnDamage||0,spreadDamage);}});}
    const summonChance=(getRunCommanderId()==="necromancer"?.2:0)+(bonuses.summonChance||0)+(trait.summonChance||0);
    const guaranteedSoul=bonuses.everyFifthSoul&&currentRun.stats.enemiesKilled%5===0;
    if(applyPassive&&(Math.random()<summonChance||guaranteedSoul)){
      currentRun.spectralAllies.push({
        life:4+(bonuses.summonDuration||0)+(trait.summonDuration||0)+getCardEffect("soulHarvestDuration"),cooldown:0,damage:(18+(bonuses.summonDamage||0))*(1+(bonuses.summonDamageBonus||0)+(trait.summonDamageBonus||0)),interval:.85,
        x:895,y:270,orbitAngle:Math.random()*Math.PI*2,attacking:0
      });
      if(getRunCommanderId()==="necromancer")currentRun.abilityEffects.push({type:"soul-harvest",x:e.x,y:e.y,life:.65,duration:.65});
      showBattleMessage("SOUL HARVESTED · A SPECTRAL ALLY JOINS THE FIGHT");
    }
    updateGameDisplay({draw:false,refreshTowers:false});
  }
}
function updateSpectralAllies(dt){
  if(!currentRun.spectralAllies?.length)return;
  const center={x:895,y:270};
  currentRun.spectralAllies=currentRun.spectralAllies.filter((ally,index)=>{
    // Keep newly spawned or older saved allies on the battlefield.
    if(!Number.isFinite(ally.x)||!Number.isFinite(ally.y)){
      const angle=index*Math.PI*2/3;
      ally.x=center.x+Math.cos(angle)*24;
      ally.y=center.y+Math.sin(angle)*18;
    }
    ally.life-=dt;
    ally.cooldown=Math.max(0,(ally.cooldown||0)-dt);
    ally.orbitAngle=(ally.orbitAngle||index*Math.PI*2/3)+dt*(ally.attacking?.35:1.25);
    const target=currentRun.enemies
      .filter(enemy=>!enemy.rewarded&&enemy.health>0)
      .sort((a,b)=>Math.hypot(a.x-ally.x,a.y-ally.y)-Math.hypot(b.x-ally.x,b.y-ally.y))[0];
    let destination;
    if(target){
      destination={x:target.x,y:target.y-13};
      ally.target=target;
    }else{
      ally.target=null;
      destination={x:center.x+Math.cos(ally.orbitAngle)*42,y:center.y+Math.sin(ally.orbitAngle)*30};
    }
    const dx=destination.x-ally.x,dy=destination.y-ally.y,distance=Math.hypot(dx,dy);
    const speed=target?245:125;
    if(distance>2){
      const step=Math.min(distance,speed*dt);
      ally.x+=dx/distance*step;ally.y+=dy/distance*step;
    }
    ally.attacking=Math.max(0,(ally.attacking||0)-dt);
    if(target&&Math.hypot(target.x-ally.x,target.y-ally.y)<25&&ally.cooldown<=0){
      const summonBossBonus=target.isBoss?(currentRun.skillBonuses?.summonBossDamage||0):0;
      damageEnemy(target,(ally.damage||18)*(1+summonBossBonus),false);
      if(currentRun.skillBonuses?.wraithSlow){target.slowTimer=Math.max(target.slowTimer||0,2);target.slowFactor=.8;}
      ally.cooldown=ally.interval||.85;
      ally.attacking=.22;
      currentRun.abilityEffects.push({type:"wraith-strike",life:.28,duration:.28,x:target.x,y:target.y});
    }
    return ally.life>0;
  });
}
function spawnGoblinUnit(camp){
  const pathBranch=currentRun.story&&currentRun.area===4?(Math.random()<.5?"upper":"lower"):undefined;
  const p=getPathPosition(.94,pathBranch),level=camp.level||1,trait=window.getRiftboundUnitTraitEffects?.(camp.unitUid,camp.type)||{},hp=Math.round((90+level*18)*.65*(1+(trait.goblinHealth||0))*(1+getCardEffect("summonDurationPct"))),damage=Math.round((20+(level-1)*6)*1.2*(1+(trait.goblinDamage||0))*(1+(camp.riftMutation?.damage||0)+Math.max(0,(camp.riftRank||1)-1)*.10));
  currentRun.goblinUnits.push({camp,progress:.94,pathBranch,x:p.x,y:p.y,health:hp,maxHealth:hp,damage,cooldown:.25,hitCooldown:.6,animationTime:0});
}
function updateGoblinUnits(dt){
  if(!currentRun?.goblinUnits?.length)return;
  // Enforce the two-goblin cap even for saves created before this change.
  const campCounts=new Map();
  currentRun.goblinUnits=currentRun.goblinUnits.filter(u=>{
    const count=campCounts.get(u.camp)||0;
    if(count>=2)return false;
    campCounts.set(u.camp,count+1);
    return true;
  });
  currentRun.goblinUnits=currentRun.goblinUnits.filter(u=>{
    u.animationTime+=dt;u.cooldown=Math.max(0,u.cooldown-dt);u.hitCooldown=Math.max(0,u.hitCooldown-dt);
    const target=currentRun.enemies.filter(e=>!e.rewarded&&e.health>0).sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y))[0];
    if(target){const distance=Math.hypot(target.x-u.x,target.y-u.y);
      if(distance>27){const step=105*dt/getTotalPathLength(u.pathBranch);u.progress+=Math.sign(target.progress-u.progress)*Math.min(Math.abs(target.progress-u.progress),step);}
      else if(u.cooldown<=0){const mutation=u.camp?.riftMutation||{},volatile=mutation.doubleChance&&Math.random()<mutation.doubleChance?2:1;damageEnemy(target,u.damage*getEnemyDamageMultiplier(target)*volatile,true);u.cooldown=.9/Math.max(.25,1+(mutation.speed||0));}
      if(distance<29&&u.hitCooldown<=0){u.health-=Math.max(4,(enemyTypes[target.type]?.damage||10)*.28);u.hitCooldown=1.15;}
    }else{u.progress-=82*dt/getTotalPathLength(u.pathBranch);if(u.progress<=.015)u.progress=.94;}
    u.progress=Math.max(0,Math.min(1,u.progress));const p=getPathPosition(u.progress,u.pathBranch);u.x=p.x;u.y=p.y;return u.health>0;
  });
}
function updateCommanderAbilityState(dt){
  if(!currentRun)return;
  currentRun.abilityCooldown=Math.max(0,(currentRun.abilityCooldown||0)-dt);
  currentRun.commanderCastTimer=Math.max(0,(currentRun.commanderCastTimer||0)-dt);
  currentRun.bastionTimer=Math.max(0,(currentRun.bastionTimer||0)-dt);
  currentRun.markedTimer=Math.max(0,(currentRun.markedTimer||0)-dt);
  if(currentRun.markedTimer<=0)currentRun.markedEnemy=null;
  currentRun.abilityEffects=(currentRun.abilityEffects||[]).filter(effect=>(effect.life-=dt)>0);
  updateCommanderAbilityButton();
}
function updateCommanderAbilityButton(){
  const button=document.getElementById("commander-ability-button");
  const name=document.getElementById("commander-ability-name");
  const status=document.getElementById("commander-ability-cooldown");
  const icon=button?.querySelector(".ability-button-icon");
  if(!button||!currentRun)return;
  const commanderId=getRunCommanderId();
  if(icon){
    let iconMarkup="",iconKey="fallback";
    if(commanderId==="warden"&&wardenHudArtReady){
      // The HUD button updates every simulation frame. Cache this expensive
      // canvas export and avoid rebuilding its image element on every update.
      if(!wardenHudIconCanvas._riftboundDataUrl)wardenHudIconCanvas._riftboundDataUrl=wardenHudIconCanvas.toDataURL("image/png");
      iconKey="warden:"+wardenHudIconCanvas._riftboundDataUrl;
      iconMarkup='<img src="'+wardenHudIconCanvas._riftboundDataUrl+'" alt="">';
    }else{
      const icons={
        arcanist:[arcanistHudIconImage,"assets/commanders/arcanist/arcanist_hud_icon.png"],
        huntmaster:[huntmasterHudIconImage,"assets/commanders/huntmaster/huntmaster_hud_icon.png"],
        treasurer:[treasurerHudIconImage,"assets/commanders/treasurer/treasurer_hud_icon.png"],
        pyromancer:[pyromancerHudIconImage,"assets/commanders/pyromancer/pyromancer_hud_icon.png"],
        necromancer:[necromancerHudIconImage,"assets/commanders/necromancer/necromancer_hud_icon.png"]
      };
      const entry=icons[commanderId];
      if(entry&&entry[0].complete&&entry[0].naturalWidth>0){
        iconKey=commanderId;
        iconMarkup='<img src="'+entry[1]+'" alt="">';
      }else{
        iconMarkup="✦";
      }
    }
    if(icon.dataset.riftboundIconKey!==iconKey){
      icon.innerHTML=iconMarkup;
      icon.dataset.riftboundIconKey=iconKey;
    }
  }
  const ability=commanderAbilities[commanderId]||commanderAbilities.warden;
  const cooldown=Math.ceil(currentRun.abilityCooldown||0);
  const needsEnemies=ability.requiresEnemies&&!currentRun.enemies.some(enemy=>enemy.health>0&&!enemy.rewarded);
  if(name&&name.textContent!==ability.name)name.textContent=ability.name;
  const statusText=cooldown>0?"COOLDOWN · "+cooldown+"s":"READY · Q";
  if(status&&status.textContent!==statusText)status.textContent=statusText;
  const disabled=!!currentRun.gameOver||cooldown>0||needsEnemies;
  if(button.disabled!==disabled)button.disabled=disabled;
  const ariaLabel=ability.name+". "+(cooldown>0?"Cooldown "+cooldown+" seconds":needsEnemies?"Waiting for enemies":"Ready. Press Q to activate");
  if(button.getAttribute("aria-label")!==ariaLabel)button.setAttribute("aria-label",ariaLabel);
}
function activateCommanderAbility(){
  if(!currentRun||currentRun.gameOver)return;
  const id=getRunCommanderId(),ability=commanderAbilities[id]||commanderAbilities.warden;
  if((currentRun.abilityCooldown||0)>0)return;
  const enemies=currentRun.enemies.filter(enemy=>enemy.health>0&&!enemy.rewarded);
  if(ability.requiresEnemies&&!enemies.length){showBattleMessage("WAIT FOR ENEMIES BEFORE USING "+ability.name);return;}
  currentRun.commanderCastTimer=1.65;
  let effect=null;
  if(id==="warden"){
    currentRun.bastionTimer=12+getCardEffect("bastionDuration");
    effect={type:"bastion",life:2.6,duration:2.6};
    showBattleMessage("IRON BASTION · THE FORTRESS IS WARDED");
  }else if(id==="arcanist"){
    enemies.forEach(enemy=>{enemy.slowTimer=Math.max(enemy.slowTimer||0,5+(currentRun.skillBonuses?.slowDuration||0)+getCardEffect("arcanistSlow"));enemy.slowFactor=.55;const amount=(120+getCardEffect("arcanistDamage"))*(1+(currentRun.skillBonuses?.abilityDamage||0));damageEnemy(enemy,amount,false);if(currentRun.skillBonuses?.abilityEcho)damageEnemy(enemy,amount*currentRun.skillBonuses.abilityEcho,false);});
    effect={type:"rift",life:2.1,duration:2.1};
    showBattleMessage("RIFT SURGE · ARCANE ENERGY TEARS THROUGH THE ENEMY");
  }else if(id==="huntmaster"){
    const elites=enemies.filter(enemy=>enemy.maxHealth>=150);
    const candidates=elites.length?elites:enemies;
    const target=candidates.sort((a,b)=>b.progress-a.progress)[0];
    currentRun.markedEnemy=target;currentRun.markedTimer=10+getCardEffect("markedDuration");
    effect={type:"mark",target,life:1.8,duration:1.8};
    showBattleMessage("MARKED PREY · ALL TOWERS HUNT THE TARGET");
  }else if(id==="treasurer"){
    const decreeGold=125+(currentRun.skillBonuses?.abilityGold||0)+getCardEffect("decreeGold");awardBattleGold(decreeGold);
    effect={type:"gold",life:2.1,duration:2.1};
    showBattleMessage("ROYAL DECREE · "+decreeGold+" GOLD HAS BEEN GRANTED");
    updateGameDisplay();
  }else if(id==="pyromancer"){
    const trait=getRunTraitEffects();
    enemies.forEach(enemy=>{enemy.burnTimer=Math.max(enemy.burnTimer||0,5+(currentRun.skillBonuses?.burnDuration||0)+(trait.burnDuration||0)+getCardEffect("infernoBurnDuration"));enemy.burnDamage=6+(currentRun.skillBonuses?.burnDamage||0);damageEnemy(enemy,65*(1+(currentRun.skillBonuses?.abilityDamage||0)+(currentRun.skillBonuses?.areaDamage||0)),false);});
    effect={type:"inferno",life:3,duration:3};
    showBattleMessage("INFERNO · THE BATTLEFIELD ERUPTS IN FLAME");
  }else if(id==="necromancer"){
    const trait=getRunTraitEffects();
    for(let i=0;i<3+(currentRun.skillBonuses?.extraWraith||0);i++){
      const angle=i*Math.PI*2/3;
      currentRun.spectralAllies.push({life:12+(currentRun.skillBonuses?.summonDuration||0)+(trait.summonDuration||0)+getCardEffect("wraithDuration"),cooldown:.35+i*.18,damage:(18+(currentRun.skillBonuses?.summonDamage||0))*(1+(currentRun.skillBonuses?.summonDamageBonus||0)),interval:.85,
        x:895+Math.cos(angle)*24,y:270+Math.sin(angle)*18,orbitAngle:angle,attacking:0});
    }
    effect={type:"spirits",life:2.8,duration:2.8};
    showBattleMessage("RAISE THE FALLEN · THREE WRAITHS JOIN THE BATTLE");
  }
  if(effect)currentRun.abilityEffects.push(effect);
  if(window.riftboundPlayCommanderSfx)window.riftboundPlayCommanderSfx(id);
  const cooldownReduction=Math.min(.3,(currentRun.skillBonuses?.cooldown||0)+getCardEffect("commanderCooldownPct"));
  currentRun.abilityCooldown=Math.max(5,ability.cooldown*(1-cooldownReduction)*(1+getCardEffect("commanderCooldownIncrease")));
  if(getCardEffect("abilityCooldownRefund")>0&&!currentRun.abilityRefundUsedThisWave){currentRun.abilityCooldown*=1-getCardEffect("abilityCooldownRefund");currentRun.abilityRefundUsedThisWave=true;}
  const abilityButton=document.getElementById("commander-ability-button");
  if(abilityButton){
    abilityButton.classList.remove("ability-activated");
    void abilityButton.offsetWidth;
    abilityButton.classList.add("ability-activated");
    window.setTimeout(()=>abilityButton.classList.remove("ability-activated"),700);
  }
  updateCommanderAbilityButton();
  updateGameDisplay();
  persistRunCheckpoint("battle");
}
function updateCommanderHud(){
  const hud=document.getElementById("commander-combat-hud");
  if(!hud||!currentRun)return;
  const details={
    warden:["THE WARDEN","FORTIFIED DEFENCES · +20 STARTING CASTLE HP"],
    arcanist:["THE ARCANIST","ARCANE MASTERY · +25% WIZARD TOWER DAMAGE"],
    huntmaster:["THE HUNTMASTER","PREDATOR'S INSTINCT · +20% DAMAGE TO ELITES"],
    treasurer:["THE TREASURER","GOLDEN FORTUNE · +2 GOLD PER DEFEAT"],
    pyromancer:["THE PYROMANCER","ETERNAL FLAME · 25% CHANCE TO BURN ON HIT"],
    necromancer:["THE NECROMANCER","SOUL HARVEST · 20% CHANCE TO SUMMON A SPECTRAL ALLY"]
  };
  const entry=details[getRunCommanderId()]||details.warden;
  const commanderId=getRunCommanderId();
  const hudArt=commanderId==="warden"?'<img class="warden-hud-art" src="assets/commanders/warden/warden_hud_and_passive.png" alt="" aria-hidden="true">':commanderId==="arcanist"?'<img class="arcanist-hud-art" src="assets/commanders/arcanist/arcane_tower_passive_cue.png" alt="" aria-hidden="true">':commanderId==="huntmaster"?'<img class="huntmaster-hud-art" src="assets/commanders/huntmaster/huntmaster_passive_cue.png" alt="" aria-hidden="true">':commanderId==="treasurer"?'<img class="treasurer-hud-art" src="assets/commanders/treasurer/treasurer_passive_cue.png" alt="" aria-hidden="true">':commanderId==="pyromancer"?'<img class="pyromancer-hud-art" src="assets/commanders/pyromancer/pyromancer_passive_cue.png" alt="" aria-hidden="true">':commanderId==="necromancer"?'<img class="necromancer-hud-art" src="assets/commanders/necromancer/necromancer_passive_cue.png" alt="" aria-hidden="true">':"";
  hud.innerHTML=hudArt+"<strong>"+entry[0]+"</strong><span>"+entry[1]+"</span>";
  updateCommanderAbilityButton();
}
function updateProjectiles(dt){
  currentRun.projectiles=currentRun.projectiles.filter(p=>{
    if(p.isArcaneOrb||p.isVaelOrb||p.isCrossbowBolt||p.isBallistaBolt)p.animationTime=(p.animationTime||0)+dt;
    if(p.isFireball)p.animationTime=(p.animationTime||0)+dt;
    const e=p.target;if(!currentRun.enemies.includes(e)||e.health<=0)return false;
    const dx=e.x-p.x,dy=e.y-p.y,d=Math.hypot(dx,dy);if(d>0)p.angle=Math.atan2(dy,dx);if(d<=p.speed*dt+8){
      if(p.isFireball){
        const radius=59.4;damageEnemy(e,p.damage);
        currentRun.enemies.forEach(other=>{if(other!==e&&other.health>0&&!other.rewarded&&Math.hypot(other.x-e.x,other.y-e.y)<=radius)damageEnemy(other,p.damage*.48*getEnemyDamageMultiplier(other),true);});
        currentRun.enemies.filter(other=>other.health>0&&!other.rewarded&&Math.hypot(other.x-e.x,other.y-e.y)<=radius).forEach(other=>{other.burnTimer=Math.max(other.burnTimer||0,3.2);other.burnDamage=Math.max(other.burnDamage||0,4);});
        currentRun.vfxParticles=currentRun.vfxParticles||[];currentRun.vfxParticles.push({x:e.x,y:e.y-5,vx:0,vy:0,life:.42,maxLife:.42,size:1,color:"#F08B3E",spriteType:"pyromancer-impact"});currentRun.abilityEffects.push({type:"unit-pulse",x:e.x,y:e.y,radius,life:.38,duration:.38,color:"#F08B3E"});
        return false;
      }
      damageEnemy(e,p.damage);
      if(p.towerType==="ballista-engineer"){currentRun.vfxParticles=currentRun.vfxParticles||[];currentRun.vfxParticles.push({x:e.x,y:e.y-4,vx:0,vy:0,life:.42,maxLife:.42,size:1,color:"#D9C89B",spriteType:"ballista-impact"});}
      if(p.towerType==="cannon"){const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{},radius=(56+(trait.cannonSplash||0))*(1+getCardEffect("splashPct"));currentRun.enemies.forEach(other=>{if(other!==e&&Math.hypot(other.x-e.x,other.y-e.y)<radius)damageEnemy(other,p.damage*.5*getEnemyDamageMultiplier(other));});}
      if((p.towerType==="arcane"||p.towerType==="vael-zhar")&&getCardEffect("chainPct")>0){const chained=currentRun.enemies.filter(other=>other!==e&&other.health>0&&Math.hypot(other.x-e.x,other.y-e.y)<=110).sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y))[0];if(chained)damageEnemy(chained,p.damage*getCardEffect("chainPct")*getEnemyDamageMultiplier(chained));}
      if(p.towerType==="crossbowman"){const piercing=(p.pierceRemaining||0)>0;currentRun.vfxParticles.push({x:e.x,y:e.y-4,vx:0,vy:0,life:.34,maxLife:.34,size:1,color:"#E6BD75",spriteType:piercing?"crossbow-ability":"crossbow-impact"});}
      if((p.pierceRemaining||0)>0){p.hitTargets=p.hitTargets||[];p.hitTargets.push(e);const next=currentRun.enemies.filter(other=>other!==e&&other.health>0&&!p.hitTargets.includes(other)&&Math.hypot(other.x-e.x,other.y-e.y)<=52).sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y))[0];if(next){p.pierceRemaining--;p.target=next;return true;}}
      return false;
    }p.x+=dx/d*p.speed*dt;p.y+=dy/d*p.speed*dt;return true;
  });currentRun.enemies=currentRun.enemies.filter(e=>e.health>0);
}

function checkWaveCompletion(){
  if(!currentRun.waveActive||currentRun.spawnBatches.length||currentRun.enemies.length)return;
  currentRun.projectiles=[];
  if(currentRun._lastCountedWave!==currentRun.currentWave){
    currentRun._lastCountedWave=currentRun.currentWave;currentRun.stats.wavesCompleted++;

  }
  if(currentRun.riftDraft){currentRun.waveActive=false;currentRun.waveIntervalTimer=0;if(RIFT_DRAFT_CONFIG.traitRerollMilestones.includes(currentRun.currentWave)){currentRun.riftDraft.milestoneRewards=currentRun.riftDraft.milestoneRewards||[];if(!currentRun.riftDraft.milestoneRewards.includes(currentRun.currentWave)){currentRun.riftDraft.milestoneRewards.push(currentRun.currentWave);const granted=window.devRiftboundGrantTraitRolls?.(1);showBattleMessage(granted!==undefined?"RIFT MILESTONE · +1 TRAIT REROLL":"RIFT MILESTONE REACHED");}}if(currentRun.currentWave%RIFT_DRAFT_CONFIG.bossEvery===0){currentRun.riftDraft.freeReroll=true;currentRun.pendingCardSelection=true;showCardSelection();window.setTimeout(()=>{if(currentRun?.pendingCardSelection)persistRunCheckpoint("reward");},0);return;}updateGameDisplay();startWave();return;}
  if(currentRun.raid){
    if(currentRun.currentWave>=currentRun.waveLimit){
      const completedRun=currentRun;
      if(completedRun.raidCompletionProcessing)return;
      completedRun.raidCompletionProcessing=true;
      completedRun.waveActive=false;completedRun.runFinished=true;stopGameLoop();
      const setResultText=(id,value)=>{const element=document.getElementById(id);if(element)element.textContent=value;};
      setResultText("result-eyebrow","THE SHATTERED RIFT · RAID CLEARED");
      setResultText("result-title","VICTORY");
      setResultText("result-description","Preparing your raid rewards...");
      setResultText("result-currency-reward","Calculating drop...");
      const continueButton=document.getElementById("result-continue");
      if(continueButton){continueButton.textContent="PREPARING REWARDS...";continueButton.disabled=true;}
      const resultOverlay=document.getElementById("result-overlay");
      if(resultOverlay)resultOverlay.hidden=false;

      // Paint the victory state before raid reward processing, class XP saves,
      // and progression UI rerenders execute.
      window.setTimeout(()=>{
        if(currentRun!==completedRun)return;
        let reward={message:"Raid cleared.",drop:"NO MATERIAL DROP · TRY AGAIN"};
        try{
          reward=window.completeRiftboundRaid?.(completedRun.raid.stage)||reward;
        }catch(error){
          console.error("Could not save raid clear rewards:",error);
        }
        try{
          finalizeRun(true);
        }catch(error){
          console.error("Could not finalize raid progression:",error);
        }
        setResultText("result-description",reward.message||"Raid cleared.");
        setResultText("result-currency-reward",reward.drop||"NO MATERIAL DROP · TRY AGAIN");
        if(continueButton){continueButton.textContent="RETURN TO MENU";continueButton.disabled=false;}
      },0);
      return;
    }
    currentRun.waveActive=false;currentRun.waveIntervalTimer=0;
    if(shouldTriggerCardDraft(currentRun.currentWave)){currentRun.pendingCardSelection=true;showCardSelection();return;}
    startWave();return;
  }
  if(currentRun.story&&currentRun.currentWave>=currentRun.waveLimit){
    currentRun.waveActive=false;currentRun.waveIntervalTimer=0;
    updateGameDisplay();showActRewardScreen();return;
  }
  if(shouldTriggerCardDraft(currentRun.currentWave)){
    currentRun.waveActive=false;currentRun.waveIntervalTimer=0;
    currentRun.pendingCardSelection=true;
    showCardSelection();
    // Save after the reward overlay is visible so synchronous storage work
    // cannot delay the first paint of the card selection screen.
    window.setTimeout(()=>{if(currentRun?.pendingCardSelection)persistRunCheckpoint("reward");},0);
    return;
  }
  setWaveStatus("WAVE "+currentRun.currentWave+" CLEARED · NEXT WAVE IN "+Math.ceil(currentRun.waveIntervalTimer)+"s");
  showBattleMessage("WAVE CLEARED. THE NEXT GROUP IS APPROACHING.");
}
function finalizeRun(victory){
  if(!currentRun||currentRun.finalized)return;
  currentRun.finalized=true;
  const stats=currentRun.stats||{},classId=currentRun.commanderId||"warden";
  clearTowerTraitVfx();
  let currencyReward=currentRun.riftDraft?{gems:0,gold:0}:(currentRun.story&&victory?{gems:0,gold:0}:(window.awardRiftboundRunCurrencies?.(stats,victory)||{gems:0,gold:0}));
  if(currentRun.riftDraft&&!currentRun.riftDraft.rewardsGranted){currentRun.riftDraft.rewardsGranted=true;const reached=Math.max(0,Number(currentRun.currentWave)||0),gems=reached*RIFT_DRAFT_CONFIG.gemsPerWave+(Number(stats.bossesDefeated)||0)*RIFT_DRAFT_CONFIG.gemsPerBoss;const wallet=window.devRiftboundGrantCurrency?.("gems",gems);if(wallet)currencyReward.gems=gems;try{const key="riftbound-rift-draft-best-v1",saved=JSON.parse(localStorage.getItem(key)||"{}");saved[currentRun.commanderId]=Math.max(Number(saved[currentRun.commanderId])||0,reached);localStorage.setItem(key,JSON.stringify(saved));}catch(error){console.warn("Could not save Rifts best wave:",error);}}
  const pendingSkipGems=Math.max(0,Math.floor(Number(currentRun.pendingSkipGems)||0));
  if(victory&&pendingSkipGems>0){
    const wallet=window.devRiftboundGrantCurrency?.("gems",pendingSkipGems);
    if(wallet){currencyReward.gems=(Number(currencyReward.gems)||0)+pendingSkipGems;currentRun.skipGemsAwarded=pendingSkipGems;currentRun.pendingSkipGems=0;}
    else console.error("Pending card-skip gems could not be granted after victory.");
  }
  const xp=typeof window.calculateRiftboundRunXP==="function"?window.calculateRiftboundRunXP(stats,victory):stats.wavesCompleted*18+stats.enemiesKilled*2+(victory?220:0);
  const result=typeof window.awardRiftboundClassXP==="function"?window.awardRiftboundClassXP(classId,xp):{level:1,levelsGained:0,skillPointsGained:0};
  currentRun.xpAwarded=xp;
  document.getElementById("result-xp").textContent="+"+xp+" XP";
  document.getElementById("result-level-summary").textContent=classId.toUpperCase()+" · LEVEL "+result.level;
  const levelups=document.getElementById("result-levelups");
  if(result.levelsGained){levelups.hidden=false;levelups.textContent="LEVEL UP ×"+result.levelsGained+" · +"+result.skillPointsGained+" SKILL POINT"+(result.skillPointsGained===1?"":"S")+" EARNED";}
  else{levelups.hidden=true;levelups.textContent="";}
  const rows=[
    ["TOTAL DAMAGE DEALT",Math.floor(stats.damageDealt||0).toLocaleString()],
    ["DAMAGE TAKEN",Math.floor(stats.damageTaken||0).toLocaleString()],
    ["GOLD SPENT",Math.floor(stats.goldSpent||0).toLocaleString()],
    ["GOLD REMAINING",Math.floor(currentRun.gold||0).toLocaleString()],
    ["GEMS EARNED", "+"+currencyReward.gems.toLocaleString()],
    ["PERMANENT GOLD EARNED", "+"+currencyReward.gold.toLocaleString()],
    ["ENEMIES DEFEATED",Math.floor(stats.enemiesKilled||0).toLocaleString()],
    ["WAVES COMPLETED",Math.floor(stats.wavesCompleted||0).toLocaleString()],
    ["BOSSES DEFEATED",Math.floor(stats.bossesDefeated||0).toLocaleString()]
  ];
  if(currentRun.riftDraft){rows.unshift(["HIGHEST WAVE REACHED",String(currentRun.currentWave)],["DRAFTED TOWERS",currentRun.riftDraft.roster.map(unit=>towerTypes[unit.towerId].name+" · RANK "+unit.rank).join(", ")||"NONE"],["MUTATIONS",currentRun.riftDraft.roster.map(unit=>unit.mutation?.name||"NONE").join(", ")||"NONE"]);}
  document.getElementById("result-stats").innerHTML=rows.map(([label,value])=>'<div class="result-stat-row"><span>'+label+'</span><strong>'+value+'</strong></div>').join("");
  document.getElementById("result-stats").hidden=true;
  document.getElementById("result-stats-toggle").textContent="VIEW RUN STATISTICS";
  const rewardLine=document.getElementById("result-currency-reward");if(rewardLine)rewardLine.textContent="+"+currencyReward.gems+" GEMS  ·  +"+currencyReward.gold+" GOLD";
}
function endGame(){
  if(currentRun.gameOver)return;currentRun.gameOver=true;currentRun.waveActive=false;stopCardDraftClock();document.getElementById("card-overlay").hidden=true;stopGameLoop();setWaveStatus("DEFEAT");showBattleMessage("THE CASTLE HAS FALLEN");
  document.getElementById("result-eyebrow").textContent="THE FORTRESS HAS FALLEN";document.getElementById("result-title").textContent="DEFEAT";
  document.getElementById("result-description").textContent=currentRun.riftDraft?"Rifts ended at wave "+currentRun.currentWave+". Your gems have been added to the wallet.":"Your expedition ended in area "+currentRun.area+". The fortress will rise again.";
  finalizeRun(false);document.getElementById("result-continue").textContent="RETURN TO LOBBY";document.getElementById("result-overlay").hidden=false;
}
function shouldTriggerCardDraft(wave){
  if(!currentRun||wave>=(currentRun.waveLimit||15))return false;
  return (wave>=4&&(wave-4)%5===0)||(!!currentRun.raid&&currentRun.raid.stage===3&&wave===15);
}
function getCardDraftOffer(bonusEpic=false){
  const context=getCardDraftContext();
  if(bonusEpic){
    const pool=window.RiftboundCardDraft.getEligibleCards(context).filter(card=>card.rarity==="EPIC");
    const offer=pool.sort(()=>Math.random()-.5).slice(0,3);
    const relevant=pool.filter(card=>card.target?.tagsAny?.length||card.target?.tagsAll?.length);
    if(relevant.length&&!offer.some(card=>card.target?.tagsAny?.length||card.target?.tagsAll?.length)&&offer.length){
      const replacement=relevant.find(card=>!offer.some(item=>item.id===card.id));
      if(replacement)offer[0]=replacement;
    }
    return offer;
  }
  const guarantee=currentRun.story&&currentRun.storyAct===2&&currentRun.currentWave>=10&&!(currentRun.riftGuaranteeClaimedAreas||[]).includes(currentRun.area);
  cardDraftGuaranteeArea=guarantee?currentRun.area:null;
  return window.RiftboundCardDraft.rollOffer(context,{guaranteeRift:guarantee});
}
function finishCardDraftTransition(){
  if(cardDraftTransitionTimer)clearTimeout(cardDraftTransitionTimer);
  cardDraftTransitionTimer=null;
  const finish=cardDraftTransitionFinish;
  cardDraftTransitionFinish=null;
  cardDraftBusy=false;
  if(typeof finish==="function"){
    try{finish();}catch(error){
      console.error("Card draft transition failed:",error);
      const overlay=document.getElementById("card-overlay");
      if(overlay&&!overlay.hidden){overlay.classList.remove("is-opening","is-picking","is-skipping");unlockCardDraftInput();}
      else if(currentRun&&!currentRun.finalized&&!currentRun.runFinished)finishCardDraft();
    }
  }
}
function beginCardDraftTransition(duration,finish){
  if(cardDraftTransitionTimer)clearTimeout(cardDraftTransitionTimer);
  cardDraftBusy=true;cardDraftTransitionFinish=finish;
  const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const lowEffects=!!window.riftboundSettings?.lowEffects;
  cardDraftTransitionTimer=setTimeout(finishCardDraftTransition,Math.max(120,duration*(reduced ? 0.15 : lowEffects ? 0.6 : 1)));
}
function unlockCardDraftInput(){
  const overlay=document.getElementById("card-overlay");
  if(!overlay||overlay.hidden)return;
  cardDraftInputUnlocked=true;overlay.classList.remove("is-opening","is-rerolling");
  overlay.querySelectorAll(".reward-card").forEach(button=>button.disabled=false);
  document.removeEventListener("keydown",skipCardDraftIntro);
  renderCardDraftActions();
}
function skipCardDraftIntro(event){
  if(!cardDraftInputUnlocked&&!document.getElementById("card-overlay")?.hidden){
    if(["Shift","Control","Alt","Meta"].includes(event?.key))return;
    finishCardDraftTransition();
  }
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&cardDraftBusy)finishCardDraftTransition();});
function renderCardDraftActions(){
  const reroll=document.getElementById("card-reroll"),skip=document.getElementById("card-skip");
  if(reroll){reroll.hidden=cardDraftIsBonusEpic;reroll.disabled=!cardDraftInputUnlocked||cardDraftIsBonusEpic||!!currentRun?.rerollUsedThisAct;reroll.textContent=currentRun?.rerollUsedThisAct?"REROLL USED THIS ACT":"REROLL · 1 PER ACT";}
  if(skip){skip.hidden=cardDraftIsBonusEpic;skip.disabled=!cardDraftInputUnlocked||cardDraftIsBonusEpic||!!currentRun?.skipUsedThisMatch;skip.textContent=currentRun?.skipUsedThisMatch?"SKIP USED THIS MATCH":"SKIP · 50 GEMS · ONCE PER MATCH";}
}
function renderCardDraftActiveStrip(){
  const content=document.getElementById("card-active-items");if(!content)return;
  const counts=new Map();getRunCards().forEach(card=>counts.set(card.id,(counts.get(card.id)||0)+1));
  if(!counts.size){content.innerHTML='<span class="card-strip-empty">NO BOONS SELECTED</span>';return;}
  content.innerHTML=[...counts.entries()].map(([id,count])=>{const card=window.RiftboundCardDraft?.getCard(id);return card?'<span class="card-strip-item"><strong>'+card.name+'</strong>'+(count>1?'<b>x'+count+'</b>':'')+'</span>':"";}).join("");
}
function renderCardDraftCards(animate=false){
  const container=document.getElementById("card-options");if(!container)return;
  container.replaceChildren();
  pendingCards.forEach((card,index)=>{
    const button=document.createElement("button");button.type="button";button.disabled=!cardDraftInputUnlocked;
    button.className="reward-card rarity-"+String(card.rarity||"COMMON").toLowerCase()+" category-"+String(card.category||"UTILITY").toLowerCase()+" card-id-"+String(card.id||"").toLowerCase();
    if(animate)button.classList.add("draft-card-enter");
    button.style.setProperty("--draft-delay",(index*.08)+"s");button.dataset.cardId=card.id;
    button.innerHTML='<span class="card-rarity">'+card.rarity+'</span><span class="card-icon">'+card.icon+'</span><strong>'+card.name+'</strong><span class="card-type">'+card.category+'</span><p>'+card.description+'</p><span class="card-pick">CHOOSE CARD</span>';
    button.addEventListener("click",()=>chooseCard(card.id));container.appendChild(button);
  });
}
function showCardSelection(options={}){
  stopGameLoop();stopCardDraftClock();
  if(cardDraftTransitionTimer)clearTimeout(cardDraftTransitionTimer);
  if(cardDraftSecondaryTimer)clearTimeout(cardDraftSecondaryTimer);
  cardDraftTransitionTimer=null;cardDraftSecondaryTimer=null;cardDraftTransitionFinish=null;cardDraftBusy=false;cardDraftInputUnlocked=false;
  const overlay=document.getElementById("card-overlay"),container=document.getElementById("card-options");
  if(!overlay||!container){console.error("Card draft UI is missing required markup.");return;}
  overlay.hidden=false;overlay.classList.remove("is-picking","is-skipping","is-rerolling","is-rift-pick");overlay.classList.toggle("low-effects",!!window.riftboundSettings?.lowEffects);overlay.classList.add("is-opening");
  window.riftboundSetDraftMusicDuck?.(0.5);
  try{
    cardDraftIsBonusEpic=!!options.bonusEpic;pendingCards=getCardDraftOffer(cardDraftIsBonusEpic);
    if(!Array.isArray(pendingCards)||!pendingCards.length)throw new Error("Card draft returned no eligible cards.");
    renderCardDraftCards(true);renderCardDraftActiveStrip();
    const label=document.getElementById("card-area-label");
    if(label)label.textContent=cardDraftIsBonusEpic?"BLOOD PACT · BONUS EPIC SELECTION":currentRun.raid?"RAID "+currentRun.raid.stage+" · WAVE "+currentRun.currentWave+" CLEARED":"STORY 0"+currentRun.area+" · ACT 0"+(currentRun.storyAct||1)+" · WAVE "+currentRun.currentWave+" CLEARED";
    const stageReward=currentRun.lastStageReward,rewardLabel=document.getElementById("card-stage-reward");
    if(rewardLabel){rewardLabel.hidden=!stageReward;rewardLabel.textContent=stageReward?"STAGE REWARD · +"+stageReward.gems+" GEMS · +"+stageReward.gold+" GOLD":"";}
    const intro=document.querySelector("#card-overlay .card-intro");
    if(intro)intro.textContent=cardDraftIsBonusEpic?"Blood Pact opens a second selection. Choose one Epic card.":"Choose one card. Its effects last for this act or raid.";
    renderCardDraftActions();
    let remaining=7;const autoLabel=document.getElementById("card-auto-pick");
    if(autoLabel)autoLabel.textContent="RANDOM SELECTION IN "+remaining+"s";
    cardAutoPickCountdown=setInterval(()=>{remaining--;if(autoLabel)autoLabel.textContent=remaining>0?"RANDOM SELECTION IN "+remaining+"s":"SELECTING...";if(remaining<=0){clearInterval(cardAutoPickCountdown);cardAutoPickCountdown=null;}},1000);
    cardAutoPickTimer=setTimeout(()=>{if(!overlay.hidden&&pendingCards.length){if(!cardDraftInputUnlocked)finishCardDraftTransition();chooseCard(pendingCards[Math.floor(Math.random()*pendingCards.length)].id);}},7000);
    document.addEventListener("keydown",skipCardDraftIntro);
    beginCardDraftTransition(760,unlockCardDraftInput);
  }catch(error){
    stopCardDraftClock();console.error("Card draft failed to render:",error);pendingCards=[];
    container.innerHTML='<p class="card-draft-error">THE REWARD SELECTION COULD NOT LOAD. RELOAD THE PAGE TO CONTINUE.</p>';
    const autoLabel=document.getElementById("card-auto-pick");if(autoLabel)autoLabel.textContent="CARD SELECTION ERROR";
    cardDraftInputUnlocked=true;cardDraftBusy=false;document.removeEventListener("keydown",skipCardDraftIntro);
  }
}
function finishCardDraft(){
  stopCardDraftClock();
  if(cardDraftTransitionTimer)clearTimeout(cardDraftTransitionTimer);if(cardDraftSecondaryTimer)clearTimeout(cardDraftSecondaryTimer);
  cardDraftTransitionTimer=null;cardDraftSecondaryTimer=null;cardDraftTransitionFinish=null;cardDraftBusy=false;cardDraftInputUnlocked=false;
  const overlay=document.getElementById("card-overlay");
  if(overlay){overlay.hidden=true;overlay.classList.remove("is-opening","is-picking","is-skipping","is-rerolling","is-rift-pick","low-effects");}
  document.removeEventListener("keydown",skipCardDraftIntro);window.riftboundSetDraftMusicDuck?.(1);
  currentRun.pendingCardSelection=false;currentRun.waveActive=false;currentRun.waveIntervalTimer=0;
  cardDraftIsBonusEpic=false;cardDraftGuaranteeArea=null;
  updateGameDisplay();startWave();startGameLoop();
}
function showSpareHandsPicker(){
  const placed=[...new Set((currentRun.towers||[]).map(t=>t.type))];
  const options=placed.length?placed:[...(window.getRiftboundTowerTeam?.()||[])];
  const overlay=document.createElement("div");
  overlay.className="card-spare-hands-overlay";
  overlay.innerHTML='<section class="card-spare-hands-panel" role="dialog" aria-modal="true" aria-labelledby="spare-hands-title"><p class="prep-eyebrow">UTILITY CARD · SPARE HANDS</p><h3 id="spare-hands-title">CHOOSE A TOWER</h3><p>Increase this tower type’s placement limit by one for the rest of the act or raid.</p><div class="card-spare-hands-options">'+options.map(type=>'<button type="button" data-spare-tower="'+type+'">'+(towerTypes[type]?.name||type)+'</button>').join("")+'</div></section>';
  document.body.appendChild(overlay);
  overlay.querySelectorAll("[data-spare-tower]").forEach(button=>button.addEventListener("click",()=>{
    currentRun.placementBonusTowerType=button.dataset.spareTower;
    overlay.remove();updateGameDisplay();showBattleMessage("SPARE HANDS · "+(towerTypes[currentRun.placementBonusTowerType]?.name||currentRun.placementBonusTowerType).toUpperCase()+" PLACEMENT LIMIT +1");
    completeCardSelection();
  }));
}
function completeCardSelection(){
  if(cardDraftIsBonusEpic){currentRun.pendingBloodPactEpic=false;finishCardDraft();return;}
  if(currentRun.pendingBloodPactEpic){currentRun.pendingCardSelection=true;showCardSelection({bonusEpic:true});return;}
  finishCardDraft();
}
function chooseCard(id){
  const overlay=document.getElementById("card-overlay");
  if(!currentRun||cardDraftBusy||!cardDraftInputUnlocked||!overlay||overlay.hidden||!pendingCards.some(card=>card.id===id))return;
  cardDraftInputUnlocked=false;stopCardDraftClock();currentRun.cards.push(id);
  if(id==="R01")awardBattleGold(getCardEffect("instantGold"));
  if(id==="R03"){currentRun.castleHealth=Math.max(1,currentRun.castleHealth-getCardEffect("loseLife"));currentRun.pendingBloodPactEpic=getCardEffect("bonusEpicPick")>0;}
  if(cardDraftGuaranteeArea!==null){
    currentRun.riftGuaranteeClaimedAreas=currentRun.riftGuaranteeClaimedAreas||[];
    if(!currentRun.riftGuaranteeClaimedAreas.includes(cardDraftGuaranteeArea))currentRun.riftGuaranteeClaimedAreas.push(cardDraftGuaranteeArea);
  }
  const chosen=overlay.querySelector('[data-card-id="'+id+'"]');
  overlay.classList.add("is-picking");
  if(id==="R06"&&window.riftboundSettings?.screenShake!==false)overlay.classList.add("is-rift-pick");
  overlay.querySelectorAll(".reward-card").forEach(card=>card.classList.add(card===chosen?"is-chosen":"is-dismissed"));
  renderCardDraftActiveStrip();
  beginCardDraftTransition(650,()=>{overlay.hidden=true;overlay.classList.remove("is-picking","is-rift-pick");if(id==="U03"){showSpareHandsPicker();return;}completeCardSelection();});
}
function rerollCardDraft(){
  const overlay=document.getElementById("card-overlay"),container=document.getElementById("card-options");
  if(!currentRun||cardDraftBusy||!cardDraftInputUnlocked||cardDraftIsBonusEpic||currentRun.rerollUsedThisAct||!overlay||overlay.hidden||!container)return;
  currentRun.rerollUsedThisAct=true;cardDraftInputUnlocked=false;renderCardDraftActions();
  overlay.classList.add("is-rerolling");container.classList.add("is-rerolling");
  let swapped=false;
  const swapOffer=()=>{
    if(swapped)return;swapped=true;if(cardDraftSecondaryTimer)clearTimeout(cardDraftSecondaryTimer);cardDraftSecondaryTimer=null;
    const previousOffer=pendingCards;
    try{
      const nextOffer=getCardDraftOffer(false);
      if(!Array.isArray(nextOffer)||!nextOffer.length)throw new Error("Reroll returned no eligible cards.");
      pendingCards=nextOffer;
    }catch(error){pendingCards=previousOffer;console.error("Card draft reroll failed; keeping the previous offer:",error);}
    renderCardDraftCards(false);renderCardDraftActiveStrip();
  };
  cardDraftSecondaryTimer=setTimeout(swapOffer,150);
  beginCardDraftTransition(550,()=>{swapOffer();container.classList.remove("is-rerolling");overlay.classList.remove("is-rerolling");unlockCardDraftInput();});
}
function skipCardDraft(){
  const overlay=document.getElementById("card-overlay");
  if(!currentRun||cardDraftBusy||!cardDraftInputUnlocked||cardDraftIsBonusEpic||currentRun.skipUsedThisMatch||!overlay||overlay.hidden)return;
  currentRun.pendingSkipGems=(Number(currentRun.pendingSkipGems)||0)+50;
  currentRun.skipUsedThisMatch=true;cardDraftInputUnlocked=false;stopCardDraftClock();
  if(cardDraftGuaranteeArea!==null){
    currentRun.riftGuaranteeClaimedAreas=currentRun.riftGuaranteeClaimedAreas||[];
    if(!currentRun.riftGuaranteeClaimedAreas.includes(cardDraftGuaranteeArea))currentRun.riftGuaranteeClaimedAreas.push(cardDraftGuaranteeArea);
  }
  overlay.classList.add("is-skipping");
  beginCardDraftTransition(400,()=>{finishCardDraft();showBattleMessage("DRAFT SKIPPED · 50 GEMS PENDING VICTORY");});
}
document.getElementById("card-reroll")?.addEventListener("click",rerollCardDraft);
document.getElementById("card-skip")?.addEventListener("click",skipCardDraft);
let pendingDestinationChoices=[];
let pendingDestinationProgress=null;
function nextProgressionAfterStage(){
  let area=currentRun.area,campsite=currentRun.campsite,stage=currentRun.stage;
  if(stage<3)stage++;
  else if(campsite<2){campsite++;stage=1;}
  else if(area<3){area++;campsite=1;stage=1;}
  return {area,campsite,stage};
}
function showDestinationSelection(completedWaves){
  pendingDestinationProgress=nextProgressionAfterStage();
  const areaIndex=pendingDestinationProgress.area-1;
  const pool=destinationPools[areaIndex];
  const available=pool.filter(node=>node.kind!=="BOSS"||!currentRun.defeatedBosses.includes(node.bossId));
  const shuffled=[...available].sort(()=>Math.random()-.5);
  pendingDestinationChoices=shuffled.slice(0,3);
  while(pendingDestinationChoices.length<3){
    const normal=pool.filter(node=>node.kind!=="BOSS");
    const extra=normal[Math.floor(Math.random()*normal.length)];
    if(extra&&!pendingDestinationChoices.some(node=>node.id===extra.id))pendingDestinationChoices.push(extra);
    else break;
  }
  const area=areas[areaIndex];
  document.getElementById("progress-area").textContent="AREA 0"+pendingDestinationProgress.area+" · "+area.name.toUpperCase()+" · "+(pendingDestinationProgress.campsite===1?"FIRST":"SECOND")+" EXPEDITION";
  const container=document.getElementById("destination-options");
  container.innerHTML="";
  pendingDestinationChoices.forEach(node=>{
    const card=document.createElement("article");
    card.className="destination-card "+(node.kind==="BOSS"?"destination-boss":"");
    card.innerHTML='<span class="destination-kind">'+node.kind+'</span><span class="destination-icon">'+node.icon+'</span><h3>'+node.name+'</h3><p>'+node.description+'</p><small>'+node.reward+'</small><button type="button">CHOOSE ROUTE</button>';
    card.querySelector("button").addEventListener("click",()=>chooseDestination(node.id,completedWaves));
    container.appendChild(card);
  });
  document.getElementById("progress-wave").textContent="A boss lair is a dangerous optional route. Defeating its guardian grants extra gold and class XP.";
  document.getElementById("progress-overlay").hidden=false;
  stopGameLoop();
}
function resetTowersForNewStage(){
  if(!currentRun)return;
  // Every new stage begins with an empty battlefield. Owned units remain available
  // in the build menu, but all placed towers and their summoned goblins are cleared.
  currentRun.towers=[];
  currentRun.goblinUnits=[];
  currentRun.projectiles=[];
  selectedTowerEntity=null;
  selectedTower=null;
  selectedTowerUnitUid=null;
  document.querySelectorAll(".tower-button").forEach(button=>button.classList.remove("selected"));
  updateTowerPanel();
}
function arriveAtCampfire(completedWaves){
  pendingDestinationProgress=nextProgressionAfterStage();
  const previousArea=currentRun.area;
  const areaIndex=pendingDestinationProgress.area-1;
  const normalRoutes=destinationPools[areaIndex].filter(node=>node.kind!=="BOSS");
  const node=normalRoutes[Math.floor(Math.random()*normalRoutes.length)]||normalRoutes[0];
  currentRun.area=pendingDestinationProgress.area;
  currentRun.campsite=pendingDestinationProgress.campsite;
  currentRun.stage=pendingDestinationProgress.stage;
  
  if(node)currentRun.encounter={id:node.id,name:node.name,kind:node.kind,bossId:null};
  if(currentRun.area!==previousArea)resetTowersForNewStage();
  currentRun.currentWave=0;currentRun.enemies=[];currentRun.projectiles=[];currentRun.spawnBatches=[];
  currentRun.cards=[];currentRun.rerollUsedThisAct=false;currentRun.phoenixReviveUsed=false;currentRun.placementBonusTowerType=null;currentRun.pendingBloodPactEpic=false;
  currentRun.waveActive=false;currentRun.waitingForWave=false;currentRun.waveStarted=false;
  currentRun.waveIntervalTimer=0;currentRun._lastCountedWave=0;
  currentRun.pendingCardSelection=false;currentRun.pendingRoute=false;
  currentRun.pendingCompletedWaves=completedWaves;currentRun.campsiteRestUsed=false;
  selectedTowerEntity=null;selectedTower=null;selectedTowerUnitUid=null;
  document.querySelectorAll(".tower-button").forEach(button=>button.classList.remove("selected"));
  updateAreaLabels();updateGameDisplay();
  persistRunCheckpoint("campsite");
  showCampsiteScreen(completedWaves);
}
function chooseDestination(id,completedWaves){
  const node=pendingDestinationChoices.find(choice=>choice.id===id);
  if(!node||!pendingDestinationProgress)return;
  const previousArea=currentRun.area;
  currentRun.area=pendingDestinationProgress.area;currentRun.campsite=pendingDestinationProgress.campsite;currentRun.stage=pendingDestinationProgress.stage;
  currentRun.encounter={id:node.id,name:node.name,kind:node.kind,bossId:node.bossId||null};
  if(currentRun.skillBonuses?.stageGold){awardBattleGold(currentRun.skillBonuses.stageGold);}
  if(currentRun.skillBonuses?.stageHeal)currentRun.castleHealth=Math.min(currentRun.maxCastleHealth,currentRun.castleHealth+currentRun.skillBonuses.stageHeal);
  if(currentRun.area!==previousArea)resetTowersForNewStage();
  currentRun.currentWave=0;currentRun.enemies=[];currentRun.projectiles=[];currentRun.spawnBatches=[];currentRun.cards=[];currentRun.rerollUsedThisAct=false;currentRun.phoenixReviveUsed=false;currentRun.placementBonusTowerType=null;currentRun.pendingBloodPactEpic=false;currentRun.waveActive=false;currentRun.waitingForWave=false;currentRun.waveStarted=false;currentRun.waveIntervalTimer=0;currentRun._lastCountedWave=0;
  currentRun.pendingRoute=false;currentRun.pendingCardSelection=false;currentRun.pendingCompletedWaves=0;
  currentRun.campsiteRestUsed=false;selectedTowerEntity=null;selectedTower=null;
  document.querySelectorAll(".tower-button").forEach(button=>button.classList.remove("selected"));
  document.getElementById("progress-overlay").hidden=true;
  updateAreaLabels();updateGameDisplay();
  persistRunCheckpoint(completedWaves%15===0?"campsite":"battle");
  if(completedWaves%15===0){showCampsiteScreen(completedWaves);return;}
  setWaveStatus("READY WHEN YOU ARE");
  showBattleMessage(node.kind==="BOSS"?"BOSS LAIR SELECTED · "+node.name.toUpperCase():"DESTINATION SELECTED · "+node.name.toUpperCase());
  startGameLoop();
}
function continueFromProgress(){document.getElementById("progress-overlay").hidden=true;setWaveStatus("READY WHEN YOU ARE");showBattleMessage("PREPARE YOUR DEFENSE, THEN PRESS START WAVE");startGameLoop();}
function gameLoop(timestamp){
  if(!gameRunning||!currentRun)return;
  const speed=Math.max(.5,Math.min(4,Number(currentRun.devGameSpeed)||1));
  // At 3×, update the simulation at 30 FPS instead of doing 60 full updates.
  // Keep lastFrameTime unchanged on skipped frames so the next update receives the full elapsed delta.
  if(speed>=2.5&&timestamp-lastFrameTime<1000/30){animationFrame=requestAnimationFrame(gameLoop);return;}
  const rawDt=Math.min(Math.max((timestamp-lastFrameTime)/1000,0),.033);
  const dt=rawDt*speed;
  lastFrameTime=timestamp;
  updateVaelUltimateState(dt);updateVaelBeams(dt);
  updateCommanderAbilityState(dt);
  updateTowerTraitVfx(dt,rawDt);
  if(currentRun.vfxParticles?.length){const particles=currentRun.vfxParticles;let write=0;for(let i=0;i<particles.length;i++){const p=particles[i];p.life-=dt;if(p.life<=0)continue;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=150*dt;particles[write++]=p;}particles.length=write;}
  // Tower attack animations must finish even between waves. Only enemy and
  // projectile simulation is paused when no wave is active.
  updateTowers(dt);
  if(currentRun.waveActive){
    if(!(currentRun.vaelEclipseTimer>0))updateEnemies(dt);
    updateProjectiles(dt);
    updateSpectralAllies(dt);
    updateGoblinUnits(dt);
    // Draft boundary waves must finish completely before the next wave can spawn.
    // Otherwise overlapping waves can advance the counter past 4/9/14/19 before the draft is shown.
    if(!currentRun.raid&&currentRun.currentWave<(currentRun.waveLimit||5)&&!shouldTriggerCardDraft(currentRun.currentWave)&&!(currentRun.vaelEclipseTimer>0)){
      currentRun.waveIntervalTimer-=dt;
      if(currentRun.waveIntervalTimer<=0){
        startWave(true);
      }else if(currentRun.spawnBatches.length||currentRun.enemies.length){
        const total=currentRun.currentWave;
        setWaveStatus("WAVE "+total+" ACTIVE · NEXT WAVE IN "+Math.ceil(currentRun.waveIntervalTimer)+"s");
      }
    }
    if(!(currentRun.vaelEclipseTimer>0))checkWaveCompletion();
  }
  updateActTimer();
  // At 3×, keep simulation updates running every frame but limit expensive canvas redraws to 30 FPS.
  if(!window.riftboundDiagnosticPauseRendering&&(speed<2.5||timestamp-lastRenderTime>=1000/30)){drawBattlefield();lastRenderTime=timestamp;}
  if(gameRunning)animationFrame=requestAnimationFrame(gameLoop);
}
function startGameLoop(){stopGameLoop();gameRunning=true;lastFrameTime=performance.now();lastRenderTime=0;animationFrame=requestAnimationFrame(gameLoop);}
function stopGameLoop(){gameRunning=false;if(animationFrame!==null){cancelAnimationFrame(animationFrame);animationFrame=null;}document.getElementById("vael-eclipse-overlay")?.remove();}
function isOnPath(x,y){
  const clearance=currentRun?.raid?34:(currentRun?.story&&currentRun.area===2?34:20),routes=currentRun?.story&&currentRun.area===4?[getPathPoints("upper"),getPathPoints("lower")]:[getPathPoints()];
  for(const points of routes)for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
    let t=((x-a.x)*dx+(y-a.y)*dy)/l;t=Math.max(0,Math.min(1,t));
    if(Math.hypot(x-(a.x+t*dx),y-(a.y+t*dy))<clearance)return true;
  }
  return false;
}
function isValidTowerSpot(x,y,ignoreTower=null){
  if(!Number.isFinite(x)||!Number.isFinite(y))return false;
  if(x<42||x>918||y<42||y>498||isOnPath(x,y)||Math.hypot(x-75,y-270)<68||(x>824&&y>194&&y<346))return false;
  // Procedural tree coordinates are only visible on the fallback canvas map.
  // Illustrated backgrounds have their own scenery, so hidden fallback trees
  // must not create invisible tower-placement blockers.
  const background=backgroundImages[currentRun.area];
  const hasIllustratedBackground=!!(background&&background.complete&&background.naturalWidth>0);
  if(!hasIllustratedBackground&&getTreePositions().some(([tx,ty])=>Math.hypot(x-tx,y-ty)<43))return false;
  if(currentRun.towers.some(t=>t!==ignoreTower&&Math.hypot(x-t.x,y-t.y)<44))return false;
  return true;
}
function relocateTowersForCurrentArea(){
  if(!currentRun)return;
  let moved=0;
  currentRun.towers.forEach(t=>{
    if(isValidTowerSpot(t.x,t.y,t))return;
    let found=null;
    for(let radius=12;radius<=360&&!found;radius+=12){
      for(let step=0;step<48;step++){
        const angle=step*Math.PI*2/48;
        const x=Math.round((t.x+Math.cos(angle)*radius)/6)*6;
        const y=Math.round((t.y+Math.sin(angle)*radius)/6)*6;
        if(isValidTowerSpot(x,y,t)){found={x,y};break;}
      }
    }
    if(found){t.x=found.x;t.y=found.y;moved++;}
  });
  if(moved)showBattleMessage(moved+" TOWER"+(moved===1?"":"S")+" REPOSITIONED TO CLEAR THE NEW ROAD");
}
function canBuild(x,y,checkGold=true){
  if(!isValidTowerSpot(x,y))return false;
  return !checkGold||currentRun.gold>=towerTypes[selectedTower].cost;
}
function canvasPoint(e){
  const rect=canvas.getBoundingClientRect();
  // The canvas has no CSS border: its outline is purely decorative and does
  // not change the drawing area. Map the full visible rectangle to its bitmap.
  if(!rect.width||!rect.height)return{x:0,y:0};
  return {
    x:Math.max(0,Math.min(canvas.width,(e.clientX-rect.left)*(canvas.width/rect.width))),
    y:Math.max(0,Math.min(canvas.height,(e.clientY-rect.top)*(canvas.height/rect.height)))
  };
}
let pendingTowerPlacement=null;
const economyTowerHitMasks=new Map();
function isEconomyTowerSpriteHit(t,p){
  if(t.type!=="bank"&&t.type!=="skyscraper")return false;
  const animation=newTowerAnimations[t.type],sheet=animation?.image;
  const sheetReady=!!(sheet&&sheet.complete&&sheet.naturalWidth>=animation.frameWidth*animation.frames&&sheet.naturalHeight>=animation.frameHeight);
  const fallback=towerSprites[t.type],fallbackReady=!!(fallback&&fallback.complete&&fallback.naturalWidth>0);
  if(!sheetReady&&!fallbackReady)return false;
  const frame=sheetReady?Math.floor(performance.now()/1000*animation.fps)%animation.frames:-1;
  const key=t.type+":"+frame;
  let mask=economyTowerHitMasks.get(key);
  if(!mask){
    const surface=document.createElement("canvas");
    surface.width=76;surface.height=88;
    const maskContext=surface.getContext("2d",{willReadFrequently:true});
    maskContext.imageSmoothingEnabled=false;
    if(sheetReady)maskContext.drawImage(sheet,frame*animation.frameWidth,0,animation.frameWidth,animation.frameHeight,0,0,76,88);
    else maskContext.drawImage(fallback,0,0,76,88);
    mask={surface,data:maskContext.getImageData(0,0,76,88).data};
    economyTowerHitMasks.set(key,mask);
    if(economyTowerHitMasks.size>16)economyTowerHitMasks.delete(economyTowerHitMasks.keys().next().value);
  }
  // Match the exact 76x88 sprite rectangle and only accept opaque sprite pixels.
  const x=Math.floor(p.x-(t.x-38)),y=Math.floor(p.y-(t.y-73));
  if(x<0||x>=76||y<0||y>=88)return false;
  return mask.data[(y*76+x)*4+3]>24;
}
function handleBattlefieldClick(e){
  const p=canvasPoint(e);
  // Economy towers use their rendered sprite alpha as the hit area, rather
  // than the old oversized rectangle. Other towers retain the existing target area.
  const touchMode=window.matchMedia("(pointer: coarse)").matches;
  const rect=canvas.getBoundingClientRect();
  const touchPadding=touchMode&&rect.width?5*canvas.width/rect.width:0;
  const hit=[...currentRun.towers].map(t=>{
    if(t.type==="bank"||t.type==="skyscraper")return {tower:t,distance:isEconomyTowerSpriteHit(t,p)?0:Infinity};
    // Tight selection bounds: keep clicks close to the visible tower sprite.
    const horizontalHalf=t.type==="rift-walker"?18:t.type==="pyromancer"?20:t.type==="ballista-engineer"?22:24;
    const topOffset=t.type==="rift-walker"?-44:t.type==="pyromancer"?-60:t.type==="ballista-engineer"?-56:-62;
    const bottomOffset=t.type==="rift-walker"?5:t.type==="pyromancer"?6:7;
    const dx=Math.max(Math.abs(p.x-t.x)-horizontalHalf,0);
    const dy=Math.max((t.y+topOffset)-p.y,0,p.y-(t.y+bottomOffset));
    return {tower:t,distance:Math.hypot(dx,dy)};
  }).filter(item=>item.distance<=touchPadding)
    .sort((a,b)=>a.distance-b.distance)[0]?.tower;
  if(hit&&!pendingTowerPlacement){selectedTowerEntity=hit;selectedTower=null;selectedTowerUnitUid=null;document.querySelectorAll(".tower-button").forEach(b=>b.classList.remove("selected"));updateTowerPanel();updatePlacementControlsHint();showBattleMessage(towerTypes[hit.type].name.toUpperCase()+" SELECTED");document.dispatchEvent(new CustomEvent("riftbound:tower-selected",{detail:{source:"battlefield",type:hit.type}}));return;}
  if(!selectedTower){selectedTowerEntity=null;updateTowerPanel();return;}
  placeSelectedTowerAt(p);
}
function updatePlacementControlsHint(){
  const panel=document.getElementById("placement-action-panel");
  if(panel)panel.hidden=!selectedTower;
}
function cancelTowerPlacement(){
  selectedTower=null;selectedTowerUnitUid=null;pendingTowerPlacement=null;
  document.querySelectorAll(".tower-button").forEach(b=>b.classList.remove("selected"));
  updatePlacementControlsHint();showBattleMessage("PLACEMENT CANCELLED");
}
function selectTower(type,unitUid){
  if(!towerTypes[type])return;
  selectedTower=type;selectedTowerUnitUid=unitUid||null;selectedTowerEntity=null;pendingTowerPlacement=null;
  document.querySelectorAll(".tower-button").forEach(b=>b.classList.toggle("selected",b.dataset.tower===type&&b.dataset.unitUid===selectedTowerUnitUid));
  updateTowerPanel();updatePlacementControlsHint();showBattleMessage(type.toUpperCase()+" SELECTED — CHOOSE A LOCATION");
  document.dispatchEvent(new CustomEvent("riftbound:tower-selected",{detail:{source:"build",type}}));
}
function placeSelectedTowerAt(p){
  if(!selectedTower||!currentRun)return;
  const type=towerTypes[selectedTower];
  if(getTowerCount(selectedTower)>=getTowerLimit(selectedTower,selectedTowerUnitUid)){
    showBattleMessage("MAX "+selectedTower.toUpperCase()+" TOWERS PLACED");updateTowerButtons();return;
  }
  const placementCost=getTowerPlacementCost(selectedTower);
  if(currentRun.gold<placementCost){showBattleMessage("NOT ENOUGH GOLD");return;}
  if(!canBuild(p.x,p.y)){showBattleMessage("THAT LOCATION IS BLOCKED — TRY ANOTHER OPEN AREA");return;}
  currentRun.gold-=placementCost;currentRun.stats.goldSpent+=placementCost;currentRun.firstTowerPlacedThisWave=true;
  const evolution=window.getRiftboundUnitEvolution?.(selectedTowerUnitUid);
  const rosterEntry=currentRun.riftDraft?.roster.find(item=>item.uid===selectedTowerUnitUid);
  currentRun.towers.push({type:selectedTower,unitUid:selectedTowerUnitUid,evolved:selectedTower==="vael-zhar"&&!!evolution?.evolved,riftRank:rosterEntry?.rank||1,riftMutation:rosterEntry?.mutation||null,x:p.x,y:p.y,cooldown:0,level:1,investedGold:placementCost,upgrades:{damage:0,range:0,speed:0}});
  document.dispatchEvent(new CustomEvent("riftbound:tower-placed",{detail:{type:selectedTower}}));
  window.riftboundPlaySfx?.("build");
  selectedTower=null;selectedTowerUnitUid=null;pendingTowerPlacement=null;
  document.querySelectorAll(".tower-button").forEach(b=>b.classList.remove("selected"));
  updateGameDisplay();updatePlacementControlsHint();persistRunCheckpoint("battle");showBattleMessage(type.name.toUpperCase()+" BUILT");
}
document.getElementById("placement-cancel-button")?.addEventListener("click",cancelTowerPlacement);
function getTowerInvestment(t){
  if(Number.isFinite(t.investedGold))return Math.max(0,t.investedGold);
  const type=towerTypes[t.type],base=type?.cost||0;let total=base;
  for(let level=1;level<t.level;level++)total+=(type?.upgradeCosts?.[level-1]??((type?.upgradeCost||0)+(level-1)*35));
  return total;
}
function sellSelectedTower(){
  const t=selectedTowerEntity;if(!t||!currentRun)return;
  const index=currentRun.towers.indexOf(t);if(index<0)return;
  const refund=Math.floor(getTowerInvestment(t)*(currentRun.riftDraft?.sellAtFullRefund?1:(currentRun.riftDraft?.sellRefundPct??RIFT_DRAFT_CONFIG.sellRefundPct)+getCardEffect("sellRefundPct")));
  awardBattleGold(refund);
  clearTowerTraitVfx(t);currentRun.towers.splice(index,1);
  selectedTowerEntity=null;selectedTower=null;
  updateGameDisplay();persistRunCheckpoint("battle");
  showBattleMessage("TOWER DISMANTLED · "+refund+" GOLD REFUNDED");
}
function getTowerUpgradeCost(t){
  if(t.level>=4)return 0;
  const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};
  const reduction=Math.min(.6,(trait.costReduction||0)+(currentRun?.skillBonuses?.costReduction||0));
  const type=towerTypes[t.type],base=type.upgradeCosts?.[t.level-1]??(type.upgradeCost+(t.level-1)*35);
  return Math.max(1,Math.ceil(base*(1-reduction)*1.1));
}
function upgradeSelectedTower(stat){
  const t=selectedTowerEntity;if(!t||!currentRun)return;const cost=getTowerUpgradeCost(t);
  if(t.level>=4){showBattleMessage("THIS TOWER IS FULLY UPGRADED");return;}
  if(currentRun.gold<cost){showBattleMessage("NOT ENOUGH GOLD FOR THIS UPGRADE");return;}
  currentRun.gold-=cost;currentRun.stats.goldSpent+=cost;t.investedGold=getTowerInvestment(t)+cost;t.upgrades[stat]=(t.upgrades[stat]||0)+1;t.level++;t.cooldown=0;updateGameDisplay();persistRunCheckpoint("battle");showBattleMessage(towerTypes[t.type].name.toUpperCase()+" UPGRADED");document.dispatchEvent(new CustomEvent("riftbound:tower-upgraded",{detail:{stat,type:t.type}}));
}
function activateVaelUltimate(){
  const t=selectedTowerEntity;if(!currentRun||!t||t.type!=="vael-zhar"||!t.evolved||currentRun.vaelUltimateUsed||currentRun.vaelEclipseTimer>0)return;
  if(!currentRun.waveActive){showBattleMessage("TOTAL ECLIPSE REQUIRES AN ACTIVE WAVE");return;}
  currentRun.vaelUltimateUsed=true;currentRun.vaelEclipseTimer=10;currentRun.vaelBeams=currentRun.vaelBeams||[];
  // Keep the battlefield visible during Total Eclipse; the ability is shown
  // through its attack beams instead of a full-screen blackout overlay.
  document.getElementById("vael-eclipse-overlay")?.remove();
  window.riftboundPlayCommanderSfx?.("vael-zhar");updateTowerPanel();showBattleMessage("TOTAL ECLIPSE · THE WORLD FALLS SILENT");
}
function updateVaelUltimateState(rawDt){
  if(!currentRun){document.getElementById("vael-eclipse-overlay")?.remove();return;}
  if(!(currentRun.vaelEclipseTimer>0)){document.getElementById("vael-eclipse-overlay")?.remove();return;}
  currentRun.vaelEclipseTimer=Math.max(0,currentRun.vaelEclipseTimer-rawDt);
  if(currentRun.vaelEclipseTimer<=0){document.getElementById("vael-eclipse-overlay")?.remove();updateTowerPanel();}
}
function updateVaelBeams(dt){if(currentRun?.vaelBeams)currentRun.vaelBeams=currentRun.vaelBeams.filter(b=>(b.life-=dt)>0);}
function drawVaelBeams(){if(!currentRun?.vaelBeams?.length)return;currentRun.vaelBeams.forEach(b=>{ctx.save();ctx.globalAlpha=Math.max(0,b.life/(b.ultimate?.19:.3));ctx.lineCap="square";ctx.strokeStyle=b.ultimate?"#D8C6FF":"#A68BEA";ctx.lineWidth=b.ultimate?9:6;ctx.shadowColor="#8E63D8";ctx.shadowBlur=b.ultimate?26:15;ctx.beginPath();ctx.moveTo(b.x,b.y-25);ctx.lineTo(b.endX,b.endY);ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle="#100D18";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(b.x,b.y-25);ctx.lineTo(b.endX,b.endY);ctx.stroke();ctx.restore();});}
function drawVaelZhar(t,traitInfo=null){
  const x=t.x,y=t.y,evolved=!!t.evolved;
  const sprite=evolved?vaelZharSpriteImages.evolved:vaelZharSpriteImages.normal;
  ctx.save();
  ctx.fillStyle="rgba(0,0,0,.34)";ctx.beginPath();ctx.ellipse(x,y+7,evolved?34:29,7,0,0,Math.PI*2);ctx.fill();
  if(sprite&&sprite.complete&&sprite.naturalWidth>0){
    ctx.imageSmoothingEnabled=false;drawTowerTraitSpriteOutline(t,traitInfo,sprite,0,0,sprite.naturalWidth,sprite.naturalHeight,x-38,y-88,76,88);ctx.drawImage(sprite,x-38,y-88,76,88);
  }else{
    drawTowerTraitSpriteOutline(t,traitInfo,null,0,0,0,0,x-31,y-74,62,80);ctx.fillStyle="#100C1B";ctx.fillRect(x-23,y-58,46,57);
    ctx.fillStyle="#2D2144";ctx.fillRect(x-30,y-35,60,31);
    ctx.fillStyle="#D6B66F";ctx.fillRect(x-15,y-64,30,5);ctx.fillRect(x-8,y-72,5,10);ctx.fillRect(x+3,y-70,5,8);
    ctx.fillStyle="#A88AE8";ctx.fillRect(x-7,y-42,4,4);ctx.fillRect(x+4,y-42,4,4);ctx.fillRect(x-5,y-23,10,10);
  }
  if(evolved){ctx.globalAlpha=.12+Math.sin(performance.now()/360)*.035;ctx.strokeStyle="#A88AE8";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-46,35,0,Math.PI*2);ctx.stroke();}
  if(t===selectedTowerEntity){ctx.globalAlpha=1;ctx.strokeStyle="#E8D39C";ctx.lineWidth=1.5;ctx.strokeRect(x-43,y-94,86,102);}
  ctx.restore();
}
const towerInfoPanel=document.getElementById("tower-info-panel");
const towerPanelHome=towerInfoPanel?.parentNode||null;
const towerPanelAnchor=towerInfoPanel?.nextSibling||null;
function syncTowerPanelViewport(){
  if(!towerInfoPanel||!towerPanelHome)return;
  const mobile=window.matchMedia("(max-width: 700px)").matches;
  if(mobile&&!towerInfoPanel.classList.contains("mobile-tower-inspector")){
    document.documentElement.appendChild(towerInfoPanel);
    towerInfoPanel.classList.add("mobile-tower-inspector");
  }else if(!mobile&&towerInfoPanel.classList.contains("mobile-tower-inspector")){
    towerPanelHome.insertBefore(towerInfoPanel,towerPanelAnchor);
    towerInfoPanel.classList.remove("mobile-tower-inspector");
    towerInfoPanel.style.removeProperty("display");
    towerInfoPanel.style.removeProperty("visibility");
    towerInfoPanel.style.removeProperty("opacity");
  }
}
window.addEventListener("resize",syncTowerPanelViewport,{passive:true});
window.addEventListener("orientationchange",syncTowerPanelViewport,{passive:true});
const battleScreen=document.getElementById("game-screen");
if(battleScreen&&typeof MutationObserver!=="undefined"){
  new MutationObserver(()=>{
    if(battleScreen.hidden){
      selectedTowerEntity=null;
      if(towerInfoPanel)towerInfoPanel.hidden=true;
    }
  }).observe(battleScreen,{attributes:true,attributeFilter:["hidden"]});
}
syncTowerPanelViewport();

function updateTowerPanel(){
  const panel=document.getElementById("tower-info-panel");if(!panel)return;
  syncTowerPanelViewport();
  panel.hidden=!selectedTowerEntity;
  if(selectedTowerEntity&&window.matchMedia("(max-width: 700px)").matches){
    panel.style.setProperty("display","block","important");
    panel.style.setProperty("visibility","visible","important");
    panel.style.setProperty("opacity","1","important");
  }
  if(!selectedTowerEntity){panel.innerHTML="";return;}
  const t=selectedTowerEntity,s=getTowerStats(t),cost=getTowerUpgradeCost(t),disabled=t.level>=4||currentRun.gold<cost;
  if(t.type==="vael-zhar"){
    const stats=getTowerStats(t),evolved=!!t.evolved,used=!!currentRun.vaelUltimateUsed,ready=!!currentRun.waveActive,trait=window.getRiftboundUnitTrait?.(t.unitUid),traitMarkup=trait?.id?'<div class="tower-stat"><span>UNIT TRAIT</span><strong>'+trait.name+'</strong></div>':"";
    panel.innerHTML='<div class="tower-panel-heading vael-panel-heading"><span class="panel-symbol">◉</span><div><small>MYTHIC · '+(evolved?"EVOLVED":"UNEVOLVED")+'</small><strong>Sovereign Vael’Zhar</strong></div></div><div class="tower-stat"><span>Attack</span><strong>'+(evolved?"Piercing void beam":"Void orb")+'</strong></div><div class="tower-stat"><span>Damage</span><strong>'+Math.round(stats.damage)+'</strong></div><div class="tower-stat"><span>Cooldown</span><strong>'+stats.cooldown.toFixed(2)+'s</strong></div><div class="tower-stat"><span>Range</span><strong>'+Math.round(stats.range)+' px</strong></div>'+traitMarkup+(evolved?'<div class="tower-stat"><span>PENUMBRA</span><strong>+3.5% per enemy pierced</strong></div>':"")+'<p class="panel-upgrade-title">MYTHIC UPGRADES · '+cost+' GOLD</p><button class="tower-upgrade-button" '+(disabled?"disabled":"")+' data-upgrade="damage">Increase damage <span>+30% base damage</span></button><button class="tower-upgrade-button" '+(disabled?"disabled":"")+' data-upgrade="range">Increase range <span>+22 px</span></button><button class="tower-upgrade-button" '+(disabled?"disabled":"")+' data-upgrade="speed">Faster attacks <span>-0.16s cooldown</span></button>'+(evolved?'<p class="panel-upgrade-title">MYTHIC ULTIMATE · ONCE PER RUN</p><button class="vael-ultimate-button" type="button" data-vael-ultimate '+(used||currentRun.vaelEclipseTimer>0||!ready?"disabled":"")+'><strong>'+(used?"TOTAL ECLIPSE · USED":currentRun.vaelEclipseTimer>0?"TOTAL ECLIPSE · ACTIVE":ready?"☼ TOTAL ECLIPSE":"TOTAL ECLIPSE · AWAITING WAVE")+'</strong><span>Black out the battlefield for 10 seconds. Freeze all enemies while Vael’Zhar fires at maximum power.</span></button>':'<p class="panel-hint">Evolve Vael’Zhar in your Inventory to unlock Penumbra and Total Eclipse.</p>')+'<p class="panel-hint">'+(t.level>=4?"MAX LEVEL REACHED":"Each upgrade improves one stat. Maximum level: 4.")+'</p><div class="tower-sell-summary"><span>INVESTED · '+getTowerInvestment(t)+' G</span><strong>REFUND · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</strong></div><button class="tower-sell-button" type="button" data-sell-tower>DISMANTLE TOWER · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</button>';
    panel.querySelectorAll("[data-upgrade]").forEach(b=>b.addEventListener("click",()=>upgradeSelectedTower(b.dataset.upgrade)));panel.querySelector("[data-vael-ultimate]")?.addEventListener("click",activateVaelUltimate);panel.querySelector("[data-sell-tower]")?.addEventListener("click",sellSelectedTower);return;
  }
  if(t.type==="bank"||t.type==="skyscraper"){
    const baseIncome=t.type==="bank"?100+(t.level-1)*60:350+(t.level-1)*180,trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{},income=Math.floor(baseIncome*(1+(trait.income||0))),next=Math.floor((baseIncome+(t.type==="bank"?60:180))*(1+(trait.income||0))),traitInfo=window.getRiftboundUnitTrait?.(t.unitUid);
    panel.innerHTML='<div class="tower-panel-heading"><span class="panel-symbol">'+(t.type==="bank"?"♜":"▥")+'</span><div><small>'+t.type.toUpperCase()+' · LEVEL '+t.level+'</small><strong>'+towerTypes[t.type].name+'</strong></div></div><div class="tower-stat"><span>Income per cleared wave</span><strong>+'+income+' G</strong></div><div class="tower-stat"><span>Next level income</span><strong>+'+next+' G</strong></div>'+(traitInfo?.id?'<div class="tower-stat"><span>UNIT TRAIT</span><strong>'+traitInfo.name+' · +'+Math.round((trait.income||0)*100)+'% INCOME</strong></div>':"")+'<p class="panel-upgrade-title">ECONOMY UPGRADE · '+cost+' GOLD</p><button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="income">Improve royal revenue <span>Increase gold per wave</span></button><p class="panel-hint">'+(t.level>=4?"MAX LEVEL REACHED":"Three upgrades available · Income is paid after each cleared wave.")+'</p><div class="tower-sell-summary"><span>INVESTED · '+getTowerInvestment(t)+' G</span><strong>REFUND · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</strong></div><button class="tower-sell-button" type="button" data-sell-tower>DISMANTLE TOWER · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</button>';
    panel.querySelector("[data-upgrade]")?.addEventListener("click",()=>upgradeSelectedTower("income"));panel.querySelector("[data-sell-tower]")?.addEventListener("click",sellSelectedTower);return;
  }
  if(t.type==="goblin-camp"){
    const trait=window.getRiftboundUnitTraitEffects?.(t.unitUid,t.type)||{},damage=Math.round((20+(t.level-1)*6)*(1+(trait.goblinDamage||0))),hp=Math.round((90+t.level*18)*.65*(1+(trait.goblinHealth||0))),interval=Math.max(3.5,(9-(t.level-1)*1.1)*(1-(trait.summonSpeed||0))),maxUnits=2,traitInfo=window.getRiftboundUnitTrait?.(t.unitUid);
    panel.innerHTML='<div class="tower-panel-heading"><span class="panel-symbol">♟</span><div><small>MYTHIC · LEVEL '+t.level+'</small><strong>Goblin Camp</strong></div></div><div class="tower-stat"><span>Goblin damage</span><strong>'+damage+'</strong></div><div class="tower-stat"><span>Goblin HP</span><strong>'+hp+'</strong></div><div class="tower-stat"><span>Summon interval</span><strong>'+interval.toFixed(1)+'s</strong></div><div class="tower-stat"><span>Maximum goblins</span><strong>'+maxUnits+'</strong></div>'+(traitInfo?.id?'<div class="tower-stat"><span>UNIT TRAIT</span><strong>'+traitInfo.name+'</strong></div>':"")+'<p class="panel-upgrade-title">CAMP TRAINING · '+cost+' GOLD</p><button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="training">Train tougher goblins <span>Improve damage, health and training speed</span></button><p class="panel-hint">'+(t.level>=4?"MAX LEVEL REACHED":"Three training upgrades available · A maximum of two goblins can fight at once.")+'</p><div class="tower-sell-summary"><span>INVESTED · '+getTowerInvestment(t)+' G</span><strong>REFUND · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</strong></div><button class="tower-sell-button" type="button" data-sell-tower>DISMANTLE CAMP · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</button>';
    panel.querySelector("[data-upgrade]")?.addEventListener("click",()=>upgradeSelectedTower("training"));panel.querySelector("[data-sell-tower]")?.addEventListener("click",sellSelectedTower);return;
  }
  if(towerTypes[t.type].support){
    const trait=window.getRiftboundUnitTrait?.(t.unitUid),aura=towerTypes[t.type].supportAura||{},supportScale=1+Math.max(0,(t.level||1)-1)*.12;
    const supportText=aura.damage?"+"+Math.round(aura.damage*supportScale*100)+"% damage to nearby towers":"+"+Math.round((aura.attackSpeed||0)*supportScale*100)+"% attack speed to nearby towers";
    panel.innerHTML='<div class="tower-panel-heading"><span class="panel-symbol">'+(t.type==="runesmith"?"⌘":"◉")+'</span><div><small>'+towerTypes[t.type].rarity+' · LEVEL '+t.level+'</small><strong>'+towerTypes[t.type].name+'</strong></div></div><div class="tower-stat"><span>Support radius</span><strong>'+Math.round(s.range)+' px</strong></div><div class="tower-stat"><span>Passive aura</span><strong>'+supportText+'</strong></div>'+(t.type==="war-drummer"?'<div class="tower-stat"><span>Shockwave</span><strong>34 damage · 18% slow</strong></div><div class="tower-stat"><span>Pulse interval</span><strong>'+Math.max(4.5,6.5-(t.level-1)*.45).toFixed(1)+'s</strong></div>':'')+(trait?.id?'<div class="tower-stat"><span>UNIT TRAIT</span><strong>'+trait.name+'</strong></div>':'')+'<p class="panel-upgrade-title">UPGRADE · '+cost+' GOLD</p><button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="damage">Strengthen support <span>Improve aura effectiveness</span></button><button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="range">Increase support radius <span>+22 px</span></button><p class="panel-hint">'+(t.level>=4?"MAX LEVEL REACHED":"Three upgrades available · Support auras do not stack from the same unit.")+'</p><div class="tower-sell-summary"><span>INVESTED · '+getTowerInvestment(t)+' G</span><strong>REFUND · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</strong></div><button class="tower-sell-button" type="button" data-sell-tower>DISMANTLE UNIT · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</button>';
    panel.querySelectorAll("[data-upgrade]").forEach(b=>b.addEventListener("click",()=>upgradeSelectedTower(b.dataset.upgrade)));panel.querySelector("[data-sell-tower]")?.addEventListener("click",sellSelectedTower);return;
  }
  panel.innerHTML='<div class="tower-panel-heading"><span class="panel-symbol">'+(t.type==="archer"?"♜":t.type==="arcane"?"✧":"◆")+'</span><div><small>LEVEL '+t.level+'</small><strong>'+towerTypes[t.type].name+'</strong></div></div>'+
    '<div class="tower-stat"><span>Damage</span><strong>'+Math.round(s.damage)+'</strong></div>'+
    '<div class="tower-stat"><span>Cooldown</span><strong>'+s.cooldown.toFixed(2)+'s</strong></div>'+
    '<div class="tower-stat"><span>Range</span><strong>'+Math.round(s.range)+' px</strong></div>'+
    '<p class="panel-upgrade-title">UPGRADE · '+cost+' GOLD</p>'+
    '<button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="damage">Increase damage <span>+30% base damage</span></button>'+
    '<button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="range">Increase range <span>+22 px</span></button>'+
    '<button class="tower-upgrade-button" '+(disabled?'disabled':'')+' data-upgrade="speed">Faster attacks <span>-0.16s cooldown</span></button>'+
    '<p class="panel-hint">'+(t.level>=4?"MAX LEVEL REACHED":"Each upgrade increases the tower level. Maximum level: 4.")+'</p>'+
    '<div class="tower-sell-summary"><span>INVESTED · '+getTowerInvestment(t)+' G</span><strong>REFUND · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</strong></div>'+
    '<button class="tower-sell-button" type="button" data-sell-tower>DISMANTLE TOWER · '+Math.floor(getTowerInvestment(t)*(.5+getCardEffect("sellRefundPct")))+' G</button>';
  panel.querySelectorAll("[data-upgrade]").forEach(b=>b.addEventListener("click",()=>upgradeSelectedTower(b.dataset.upgrade)));
  panel.querySelector("[data-sell-tower]")?.addEventListener("click",sellSelectedTower);
}
canvas.addEventListener("pointermove",e=>{if(!gameScreenIsHidden())pointerWorld=canvasPoint(e);});
canvas.addEventListener("pointerleave",()=>pointerWorld=null);
canvas.addEventListener("pointerdown",e=>{if(!currentRun||currentRun.gameOver||gameScreenIsHidden())return;e.preventDefault();if(e.pointerType!=="mouse"&&canvas.setPointerCapture){try{canvas.setPointerCapture(e.pointerId);}catch(_error){}}handleBattlefieldClick(e);});
canvas.addEventListener("contextmenu",e=>{e.preventDefault();if(selectedTower){cancelTowerPlacement();return;}selectedTowerEntity=null;updateTowerPanel();updatePlacementControlsHint();});
function gameScreenIsHidden(){const s=document.getElementById("game-screen");return !s||s.hidden;}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&& !gameScreenIsHidden()){if(selectedTower){cancelTowerPlacement();return;}selectedTowerEntity=null;updateTowerPanel();updatePlacementControlsHint();}});
document.getElementById("start-wave").addEventListener("click",()=>startWave(false));
document.getElementById("commander-ability-button").addEventListener("click",activateCommanderAbility);
document.addEventListener("keydown",event=>{
  if(event.key.toLowerCase()!=="q"||event.repeat||gameScreenIsHidden())return;
  const target=event.target;
  if(target&&(target.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(target.tagName)))return;
  event.preventDefault();activateCommanderAbility();
});
// Destination choices now advance the expedition directly.
document.getElementById("campsite-free-rest").addEventListener("click",restByCampfire);
document.getElementById("campsite-heal").addEventListener("click",healAtCampsite);
document.getElementById("campsite-upgrade").addEventListener("click",upgradeAtCampsite);
document.getElementById("campsite-continue").addEventListener("click",continueFromCampsite);

function updateCampsiteScreen(){
  if(!currentRun)return;
  document.getElementById("campsite-gold").textContent=currentRun.gold;
  document.getElementById("campsite-health").textContent=currentRun.castleHealth+" / "+currentRun.maxCastleHealth;
  document.getElementById("campsite-towers").textContent=currentRun.towers.length;
  document.getElementById("campsite-cards").textContent=currentRun.cards.length;
  document.getElementById("campsite-free-rest").disabled=currentRun.campsiteRestUsed||currentRun.castleHealth>=currentRun.maxCastleHealth;
  const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};
  const reduction=Math.min(.6,(trait.costReduction||0)+(currentRun.skillBonuses?.costReduction||0));
  const healCost=Math.max(1,Math.ceil(40*(1-reduction)));
  const upgradeCost=Math.max(1,Math.ceil(100*(1-reduction)));
  document.getElementById("campsite-heal").textContent="RESTORE CASTLE · "+healCost+" G";
  document.getElementById("campsite-upgrade").textContent="SHARPEN THE ARSENAL · "+upgradeCost+" G";
  document.getElementById("campsite-heal").disabled=currentRun.gold<healCost||currentRun.castleHealth>=currentRun.maxCastleHealth;
  document.getElementById("campsite-upgrade").disabled=currentRun.gold<upgradeCost;
}
function restByCampfire(){
  if(!currentRun||currentRun.campsiteRestUsed||currentRun.castleHealth>=currentRun.maxCastleHealth)return;
  currentRun.campsiteRestUsed=true;currentRun.castleHealth=Math.min(currentRun.maxCastleHealth,currentRun.castleHealth+15);updateCampsiteScreen();persistRunCheckpoint("campsite");
}
function healAtCampsite(){
  if(!currentRun||currentRun.castleHealth>=currentRun.maxCastleHealth)return;
  const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};const reduction=Math.min(.6,(trait.costReduction||0)+(currentRun.skillBonuses?.costReduction||0));const cost=Math.max(1,Math.ceil(40*(1-reduction)));if(currentRun.gold<cost)return;currentRun.gold-=cost;currentRun.stats.goldSpent+=cost;currentRun.castleHealth=Math.min(currentRun.maxCastleHealth,currentRun.castleHealth+30);updateCampsiteScreen();persistRunCheckpoint("campsite");
}
function upgradeAtCampsite(){
  if(!currentRun)return;
  const trait=typeof window.getRiftboundTraitEffects==="function"?getRunTraitEffects():{};const reduction=Math.min(.6,(trait.costReduction||0)+(currentRun.skillBonuses?.costReduction||0));const cost=Math.max(1,Math.ceil(100*(1-reduction)));if(currentRun.gold<cost)return;currentRun.gold-=cost;currentRun.stats.goldSpent+=cost;currentRun.towerDamageBonus+=10;updateCampsiteScreen();persistRunCheckpoint("campsite");
}

function showCampsiteScreen(completedWaves){
  window.riftboundSetMusicTrack?.("campfire");
  stopGameLoop();
  document.getElementById("main-menu").style.display="none";
  document.getElementById("game-screen").hidden=true;
  document.getElementById("campsite-screen").hidden=false;
  document.getElementById("result-overlay").hidden=true;
  document.getElementById("campsite-checkpoint").textContent=completedWaves+" WAVES SURVIVED · AREA "+String(currentRun.area).padStart(2,"0");
  document.getElementById("campsite-title").textContent="REST STOP "+String(Math.ceil(completedWaves/15)).padStart(2,"0")+" · "+areaData().name.toUpperCase();
  document.getElementById("campsite-description").textContent="The fighting has stopped. Your companions have made camp in a sheltered clearing. No enemies can enter. Rest, tend to the fortress, and prepare for the next stretch.";
  document.getElementById("campsite-next-title").textContent="NEXT: AREA "+String(currentRun.area).padStart(2,"0")+" · CAMPSITE "+currentRun.campsite+" · STAGE "+currentRun.stage;
  document.getElementById("campsite-next-copy").textContent="Your next 15-wave stretch is waiting. Continue whenever you're ready.";
  updateCampsiteScreen();
}
function continueFromCampsite(){
  window.riftboundSetMusicTrack?.("battle");
  document.getElementById("campsite-screen").hidden=true;
  document.getElementById("game-screen").hidden=false;
  updateGameDisplay();
  setWaveStatus("READY WHEN YOU ARE");
  showBattleMessage("YOU ARE RESTED. PREPARE YOUR DEFENSE, THEN START THE NEXT WAVE.");
  startGameLoop();
}
function showActRewardScreen(){
  const completedRun=currentRun;
  if(!completedRun||completedRun.actRewardProcessing)return;
  completedRun.actRewardProcessing=true;
  stopCardDraftClock();document.getElementById("card-overlay").hidden=true;
  stopGameLoop();
  completedRun.waveActive=false;
  completedRun.runFinished=true;
  const overlay=document.getElementById("act-reward-overlay");
  if(overlay)overlay.hidden=false;
  if(completedRun.story && completedRun.area===1 && (completedRun.storyAct||1)===1 && window.riftboundTutorialIsActive?.())document.dispatchEvent(new CustomEvent("riftbound:act-completed"));
  const area=completedRun.area,act=completedRun.storyAct||1;
  const areaName=areas[area-1]?.name||("STORY "+area);
  const setText=(id,value)=>{const element=document.getElementById(id);if(element)element.textContent=value;};
  setText("act-reward-title",areaName.toUpperCase()+" · ACT 0"+act+" CLEARED");
  setText("act-reward-first-clear","CALCULATING REWARDS");
  setText("act-reward-gems","+0");
  setText("act-reward-gold","+0");
  const continueButton=document.getElementById("act-reward-continue");
  if(continueButton){continueButton.textContent="PREPARING REWARDS...";continueButton.disabled=true;}

  // Let the browser paint the victory screen before progression saves and UI
  // rerenders run. Those operations are synchronous and must not block the
  // final-boss death frame from displaying the completion screen.
  window.setTimeout(()=>{
    if(currentRun!==completedRun)return;
    let reward={gold:0,gems:0,firstClear:false};
    try{
      reward=window.awardRiftboundActReward?.(area,act)||reward;
    }catch(error){
      console.error("Could not save Story Act rewards:",error);
    }
    reward={gold:Math.max(0,Number(reward.gold)||0),gems:Math.max(0,Number(reward.gems)||0),firstClear:!!reward.firstClear};
    completedRun.lastActReward=reward;
    try{
      finalizeRun(true);
      reward.gems+=Math.max(0,Number(completedRun.skipGemsAwarded)||0);
    }catch(error){
      console.error("Could not finalize Story Act progression:",error);
    }
    setText("act-reward-first-clear",reward.firstClear?"FIRST CLEAR REWARD":"REPLAY REWARD");
    setText("act-reward-gems","+"+reward.gems.toLocaleString());
    setText("act-reward-gold","+"+reward.gold.toLocaleString());
    if(continueButton){continueButton.textContent=area===4&&act===3?"COMPLETE EXPEDITION":"RETURN TO STORY SELECT";continueButton.disabled=false;}
    // The final Story Act ends the campaign. Show the expedition victory screen
    // after its rewards have been processed, rather than returning to act select.
    if(area===4&&act===3)window.setTimeout(()=>showRunCompleteScreen(),0);
  },0);
}
window.riftboundReplayCurrentRun=function(){
  if(!currentRun)return false;
  document.dispatchEvent(new CustomEvent("riftbound:replay-current-run",{detail:{area:currentRun.area,act:currentRun.storyAct||1,raidStage:currentRun.raid?.stage||null}}));
  return true;
};
window.continueRiftboundAfterActReward=continueAfterActReward;
function continueAfterActReward(){
  document.getElementById("act-reward-overlay").hidden=true;
  currentRun.runFinished=true;
  if(window.riftboundTutorialIsActive?.()){window.riftboundTutorialReturnFromBattle?.();return;}
  window.returnRiftboundToStoryMenu?.();
}
function showRunCompleteScreen(){
  stopGameLoop();
  const actRewardOverlay=document.getElementById("act-reward-overlay");
  if(actRewardOverlay)actRewardOverlay.hidden=true;
  document.getElementById("main-menu").style.display="none";
  document.getElementById("game-screen").hidden=true;
  document.getElementById("campsite-screen").hidden=true;
  document.getElementById("card-overlay").hidden=true;
  document.getElementById("progress-overlay").hidden=true;
  document.getElementById("result-eyebrow").textContent="THE RIFT HAS BEEN SEALED";
  document.getElementById("result-title").textContent="EXPEDITION COMPLETE";
  document.getElementById("result-description").textContent="You survived the final realm and sealed the Rift.";
  finalizeRun(true);
  document.getElementById("result-continue").textContent="RETURN TO LOBBY";
  document.getElementById("result-overlay").hidden=false;
}
