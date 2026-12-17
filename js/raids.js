(()=>{
"use strict";
const stages=[
 {name:"SHARDFALL PASS",subtitle:"THE OUTER RAMPARTS",waves:15,drop:"1–2 Void Shards",chance:"50%",copy:"The outer ramparts of the Drowned Throne. A fractured causeway winds through the first ward of Vael’s frozen citadel.",map:"assets/maps/raid-vael-dominion/vael-raid-background.webp",mapLabel:"THE DROWNED THRONE",boss:"Hollow Bear",index:"01",type:"THE APPROACH",music:"raid1"},
 {name:"CORE OF RUIN",subtitle:"THE CRYSTAL CAUSEWAY",waves:15,drop:"Rift Core ×1",chance:"15%",copy:"The inner causeway cuts through the citadel’s crystal fields, where the rift’s power gathers beneath the old stonework.",map:"assets/maps/raid-vael-dominion/vael-raid-background.webp",mapLabel:"THE DROWNED THRONE",boss:"Ash Colossus",index:"02",type:"THE FORGE",music:"raid2"},
 {name:"VAEL’S DOMINION",subtitle:"THE SOVEREIGN’S KEEP",waves:20,drop:"Vael’Zhar",chance:"5%",copy:"The final ascent reaches the sovereign’s keep. The same causeway now leads into the heart of Vael’s frozen dominion.",map:"assets/maps/raid-vael-dominion/vael-raid-background.webp",mapLabel:"THE DROWNED THRONE",boss:"Riftbound Knight",index:"03",type:"THE THRONE",void:true,music:"raid3"}
];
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
 const clears=p.clears||[0,0,0];
 const cleared=Number(clears[selectedAct-1]||0);
 const totalClears=clears.reduce((sum,count)=>sum+(Number(count)||0),0);
 root.innerHTML=
  '<div class="mode-area-list" aria-label="Raid stages">'+
   '<button class="mode-area-card story-map-card selected" type="button" data-raid-stage="1" aria-pressed="true">'+
    '<span class="story-map-thumb"><img src="'+stages[0].map+'" alt="" loading="lazy"></span>'+
    '<span class="story-map-copy">'+
     '<span class="mode-area-number">ENDGAME RAID · '+(totalClears)+' CLEARS</span>'+
     '<strong>THE DROWNED THRONE</strong>'+
     '<small>THE SHATTERED RIFT</small>'+
     '<span class="mode-area-meta">3 ACTS · 50 WAVES · 3 BOSSES</span>'+
    '</span>'+
   '</button>'+
  '</div>'+
  '<aside class="mode-stage-detail">'+
   '<p class="hub-eyebrow">ENDGAME RAID · THREE-ACT CAMPAIGN</p>'+
   '<h2>THE DROWNED THRONE</h2>'+
   '<p class="mode-detail-subtitle">THE SHATTERED RIFT</p>'+
   '<div class="story-act-grid">'+
    stages.map((item,index)=>{
     const act=index+1,done=Number(clears[index]||0),isUnlocked=act<=Number(p.unlockedStage||1),isSelected=selectedAct===act;
     return '<button class="story-act-card '+(isSelected?'selected ':'')+(isUnlocked?'':'locked ')+(done?'cleared':'')+'" type="button" data-raid-act="'+act+'" aria-pressed="'+isSelected+'">'+
      '<span class="story-act-kicker">ACT 0'+act+' · '+(done?'CLEARED ×'+done:isUnlocked?'AVAILABLE':'LOCKED')+'</span>'+
      '<strong>'+item.name+'</strong>'+
      '<span class="story-act-boss">BOSS · '+item.boss+'</span>'+
      '<span class="story-act-reward">DROP · '+item.drop+' · '+item.chance+'</span>'+
      '<small>'+item.waves+' WAVES · '+item.subtitle+'</small>'+
     '</button>';
    }).join('')+
   '</div>'+
   '<div class="story-act-detail">'+
    '<div class="mode-detail-stat"><span>SELECTED ACT</span><strong>ACT 0'+selectedAct+' · '+stage.waves+' WAVES</strong></div>'+
    '<div class="mode-detail-stat"><span>ACT GUARDIAN</span><strong>'+stage.boss+'</strong></div>'+
    '<div class="mode-detail-stat"><span>RAID DROP</span><strong>'+stage.drop+' · '+stage.chance+'</strong></div>'+
    '<p class="mode-reward-note">'+(unlocked?(cleared?'This act is cleared. Replay it to earn its raid drop again.': 'Clear all '+stage.waves+' waves and defeat the act guardian for a chance at its raid drop.'):'Defeat Act 0'+(selectedAct-1)+' to unlock this raid act.')+'</p>'+
    '<div class="mode-route-list"><h3>ACT OVERVIEW</h3>'+
     '<article class="mode-route-row"><span class="mode-route-kind">AREA</span><div><strong>'+stage.subtitle+'</strong><small>'+stage.copy+'</small></div></article>'+
     '<article class="mode-route-row boss"><span class="mode-route-kind">BOSS</span><div><strong>'+stage.boss+'</strong><small>Final encounter · act clear required for rewards.</small></div></article>'+
    '</div>'+
    (selectedAct===3?'<div class="raid-pity"><div class="raid-pity-head"><span>VAEL GUARANTEE</span><strong>'+Number(p.vaelPity||0)+' / 30</strong></div><div class="raid-pity-track"><i style="width:'+Math.min(100,Number(p.vaelPity||0)/30*100)+'%"></i></div><small>Guaranteed after 30 successful clears without a Vael drop.</small></div>':'')+
    '<div class="raid-material-summary"><span><img src="assets/items/void-shard.svg" alt=""> VOID SHARDS <strong>'+Number(p.voidShards||0).toLocaleString()+'</strong></span><span><img src="assets/items/rift-core.svg" alt=""> RIFT CORES <strong>'+Number(p.riftCores||0).toLocaleString()+'</strong></span></div>'+
    '<button id="raid-enter-stage" class="mode-enter-stage" type="button" '+(unlocked?'':'disabled')+'>'+(unlocked?(cleared?'REPLAY ACT 0'+selectedAct:'BEGIN ACT 0'+selectedAct):'ACT LOCKED')+' <span>→</span></button>'+
   '</div>'+
  '</aside>';
 root.querySelectorAll("[data-raid-act]").forEach(button=>button.addEventListener("click",()=>{
  selectedAct=Number(button.dataset.raidAct);render();
 }));
 root.querySelector("#raid-enter-stage")?.addEventListener("click",()=>{
  if(!unlocked)return;
  if(window.startRiftboundRaidRun?.(selectedAct)!==true)return;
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