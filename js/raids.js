(()=>{
"use strict";
const stages=[
 {name:"SHARDFALL PASS",subtitle:"THE OUTER RAMPARTS",waves:15,drop:"1–2 Void Shards",chance:"50%",copy:"The outer ramparts of the Drowned Throne. A fractured causeway winds through the first ward of Vael’s frozen citadel.",map:"assets/maps/raid-vael-dominion/vael-raid-background.webp",mapLabel:"THE DROWNED THRONE",boss:"Hollow Bear",index:"01",type:"THE APPROACH",music:"raid1"},
 {name:"CORE OF RUIN",subtitle:"THE CRYSTAL CAUSEWAY",waves:15,drop:"Rift Core ×1",chance:"15%",copy:"The inner causeway cuts through the citadel’s crystal fields, where the rift’s power gathers beneath the old stonework.",map:"assets/maps/raid-vael-dominion/vael-raid-background.webp",mapLabel:"THE DROWNED THRONE",boss:"Ash Colossus",index:"02",type:"THE FORGE",music:"raid2"},
 {name:"VAEL’S DOMINION",subtitle:"THE SOVEREIGN’S KEEP",waves:20,drop:"Vael’Zhar",chance:"5%",copy:"The final ascent reaches the sovereign’s keep. The same causeway now leads into the heart of Vael’s frozen dominion.",map:"assets/maps/raid-vael-dominion/vael-raid-background.webp",mapLabel:"THE DROWNED THRONE",boss:"Riftbound Knight",index:"03",type:"THE THRONE",void:true,music:"raid3"}
];
let view="stage";
let selectedAct=1;
function progressData(){
 return window.getRiftboundRaidProgress?.()||{unlockedStage:1,vaelPity:0,clears:[0,0,0],voidShards:0,riftCores:0};
}
function render(){
 const root=document.getElementById("riftbound-raid-map");if(!root)return;
 const p=progressData();
 selectedAct=Math.max(1,Math.min(3,selectedAct));
 const stage=stages[selectedAct-1];
 const unlocked=selectedAct<=Number(p.unlockedStage||1);
 const cleared=(p.clears||[])[selectedAct-1]||0;
 if(view==="stage"){
  const totalClears=(p.clears||[]).reduce((sum,count)=>sum+(Number(count)||0),0);
  root.innerHTML=
   '<div class="mode-area-list raid-stage-list" aria-label="Raid stages">'+
    '<button class="mode-area-card selected raid-single-stage" type="button" id="raid-open-stage" aria-pressed="true">'+
     '<span class="mode-area-number">ENDGAME RAID · ONE STAGE</span>'+
     '<strong>THE DROWNED THRONE</strong>'+
     '<small>THE SHATTERED RIFT</small>'+
     '<span class="mode-area-meta">3 RAID ACTS · 50 WAVES · 3 BOSSES</span>'+
     '<span class="mode-area-meta">'+totalClears+' TOTAL CLEARS · '+(p.unlockedStage>=3?"ALL ACTS UNLOCKED":"ACT '+String(p.unlockedStage||1)+' UNLOCKED")+'</span>'+
    '</button>'+
   '</div>'+
   '<aside class="mode-stage-detail raid-stage-detail">'+
    '<p class="hub-eyebrow">RAID STAGE · THREE ACTS</p>'+
    '<div class="raid-stage-preview"><img src="'+stages[0].map+'" alt="The Drowned Throne raid map"><span>THE DROWNED THRONE</span></div>'+
    '<h2>THE DROWNED THRONE</h2>'+
    '<p class="mode-detail-subtitle">THE SHATTERED RIFT</p>'+
    '<p class="raid-stage-description">A single fractured citadel holds three escalating encounters. Push through the outer ramparts, breach the crystal causeway, and reach the sovereign’s keep.</p>'+
    '<div class="mode-detail-stat"><span>RAID ACTS</span><strong>3 ACTS · 50 WAVES</strong></div>'+
    '<div class="mode-detail-stat"><span>FINAL ENCOUNTER</span><strong>RIFTBOUND KNIGHT</strong></div>'+
    '<button id="raid-open-stage-detail" class="mode-enter-stage" type="button">VIEW RAID ACTS <span>→</span></button>'+
   '</aside>';
  root.querySelector("#raid-open-stage")?.addEventListener("click",()=>{view="acts";render();});
  root.querySelector("#raid-open-stage-detail")?.addEventListener("click",()=>{view="acts";render();});
  return;
 }
 root.innerHTML=
  '<div class="mode-area-list raid-stage-list" aria-label="Raid acts">'+
   '<button class="mode-area-card raid-return-stage" type="button" id="raid-back-to-stage"><span class="mode-area-number">← RAID STAGE</span><strong>THE DROWNED THRONE</strong><small>SELECT ONE OF ITS THREE ACTS</small><span class="mode-area-meta">ONE STAGE · THREE ACTS</span></button>'+
  '</div>'+
  '<aside class="mode-stage-detail raid-stage-detail">'+
   '<p class="hub-eyebrow">THE DROWNED THRONE · ACT SELECT</p>'+
   '<h2>CHOOSE A RAID ACT</h2>'+
   '<p class="mode-detail-subtitle">Three encounters. One fractured citadel.</p>'+
   '<div class="story-act-grid raid-act-grid">'+
    stages.map((s,i)=>{
     const n=i+1,done=(p.clears||[])[i]||0,isUnlocked=n<=Number(p.unlockedStage||1),isSelected=n===selectedAct;
     return '<button class="story-act-card '+(isSelected?'selected ':'')+(isUnlocked?'':'locked ')+(done?'cleared':'')+'" type="button" data-raid-select="'+n+'" aria-pressed="'+isSelected+'">'+
      '<span class="story-act-kicker">ACT 0'+n+' · '+(done?'CLEARED ×'+done:isUnlocked?'AVAILABLE':'LOCKED')+'</span>'+
      '<strong>'+s.name+'</strong>'+
      '<span class="story-act-boss">BOSS · '+s.boss+'</span>'+
      '<span class="story-act-reward">DROP · '+s.drop+' · '+s.chance+'</span>'+
      '<small>'+s.waves+' WAVES · '+s.subtitle+'</small>'+
     '</button>';
    }).join('')+
   '</div>'+
   '<div class="raid-act-detail">'+
    '<div class="raid-stage-preview"><img src="'+stage.map+'" alt="'+stage.name+' map artwork" '+(stage.void?'class="is-void"':'')+'><span>'+stage.mapLabel+'</span></div>'+
    '<p class="hub-eyebrow">ACT '+stage.index+' · '+(unlocked?(cleared?'CLEARED '+cleared+'×':'AVAILABLE'):'LOCKED')+'</p>'+
    '<h2>'+stage.name+'</h2>'+
    '<p class="mode-detail-subtitle">'+stage.subtitle+'</p>'+
    '<p class="raid-stage-description">'+stage.copy+'</p>'+
    '<div class="mode-detail-stat"><span>EXPEDITION LENGTH</span><strong>'+stage.waves+' WAVES</strong></div>'+
    '<div class="mode-route-list"><h3>ACT REWARDS & ENCOUNTER</h3>'+
     '<article class="mode-route-row"><span class="mode-route-kind">DROP</span><div><strong>'+stage.drop+'</strong><small>'+stage.chance+' chance on a successful clear.</small></div></article>'+
     '<article class="mode-route-row boss"><span class="mode-route-kind">BOSS</span><div><strong>'+stage.boss+'</strong><small>Final encounter · act clear required for rewards.</small></div></article>'+
    '</div>'+
    (selectedAct===3?'<div class="raid-pity"><div class="raid-pity-head"><span>VAEL GUARANTEE</span><strong>'+p.vaelPity+' / 30</strong></div><div class="raid-pity-track"><i style="width:'+Math.min(100,p.vaelPity/30*100)+'%"></i></div><small>Guaranteed after 30 successful clears without a Vael drop.</small></div>':'')+
    '<div class="raid-material-summary"><span><img src="assets/items/void-shard.svg" alt=""> VOID SHARDS <strong>'+Number(p.voidShards||0).toLocaleString()+'</strong></span><span><img src="assets/items/rift-core.svg" alt=""> RIFT CORES <strong>'+Number(p.riftCores||0).toLocaleString()+'</strong></span></div>'+
    '<button id="raid-enter-stage" class="mode-enter-stage" type="button" '+(unlocked?'':'disabled')+'>'+(unlocked?(cleared?'REPLAY ACT 0'+selectedAct:'BEGIN ACT 0'+selectedAct):'CLEAR PREVIOUS ACT')+' <span>→</span></button>'+
   '</div>'+
  '</aside>';
 root.querySelector("#raid-back-to-stage")?.addEventListener("click",()=>{view="stage";render();});
 root.querySelectorAll("[data-raid-select]").forEach(button=>button.addEventListener("click",()=>{
  selectedAct=Number(button.dataset.raidSelect);render();
 }));
 root.querySelector("#raid-enter-stage")?.addEventListener("click",()=>{
  if(!unlocked)return;
  if(!window.startRiftboundRaidRun?.(selectedAct)){render();return;}
  document.getElementById("mode-screen").hidden=true;
  document.getElementById("hub-screen").hidden=true;
  document.getElementById("game-screen").hidden=false;
  document.documentElement.classList.add("expedition-active");
  document.body.classList.add("expedition-active");
  window.riftboundSetMusicTrack?.(stage.music);
  window.initRiftboundBattlefield?.();
 });
}
window.renderRiftboundRaidMap=render;
document.addEventListener("DOMContentLoaded",render,{once:true});
})();