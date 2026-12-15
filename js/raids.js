(()=>{
"use strict";
const stages=[
 {name:"SHARDFALL PASS",subtitle:"THE OUTER RAMPARTS",waves:15,drop:"1–2 Void Shards",chance:"50%",copy:"The outer ramparts of the Drowned Throne. A fractured causeway winds through the first ward of Vael’s frozen citadel.",map:"assets/maps/raid-vael-dominion/background.svg",mapLabel:"THE DROWNED THRONE",boss:"Hollow Bear",index:"01",type:"THE APPROACH",music:"raid1"},
 {name:"CORE OF RUIN",subtitle:"THE CRYSTAL CAUSEWAY",waves:15,drop:"Rift Core ×1",chance:"15%",copy:"The inner causeway cuts through the citadel’s crystal fields, where the rift’s power gathers beneath the old stonework.",map:"assets/maps/raid-vael-dominion/background.svg",mapLabel:"THE DROWNED THRONE",boss:"Ash Colossus",index:"02",type:"THE FORGE",music:"raid2"},
 {name:"VAEL’S DOMINION",subtitle:"THE SOVEREIGN’S KEEP",waves:20,drop:"Vael’Zhar",chance:"5%",copy:"The final ascent reaches the sovereign’s keep. The same causeway now leads into the heart of Vael’s frozen dominion.",map:"assets/maps/raid-vael-dominion/background.svg",mapLabel:"THE DROWNED THRONE",boss:"Riftbound Knight",index:"03",type:"THE THRONE",void:true,music:"raid3"}
];
let selectedStage=1;
function render(){
 const root=document.getElementById("riftbound-raid-map");if(!root)return;
 const p=window.getRiftboundRaidProgress?.()||{unlockedStage:1,vaelPity:0,clears:[0,0,0],voidShards:0,riftCores:0};
 selectedStage=Math.max(1,Math.min(3,selectedStage));
 const stage=stages[selectedStage-1],locked=selectedStage>p.unlockedStage;
 const cleared=(p.clears||[])[selectedStage-1]||0;
 root.innerHTML=
  '<div class="mode-area-list raid-stage-list" aria-label="The Shattered Rift stages">'+
  stages.map((s,i)=>{
   const n=i+1,isLocked=n>p.unlockedStage,clearCount=(p.clears||[])[i]||0,isSelected=n===selectedStage;
   return '<button class="mode-area-card'+(isSelected?' selected':'')+'" type="button" data-raid-select="'+n+'" aria-pressed="'+isSelected+'" '+(isLocked?'disabled':'')+'>'+
    '<span class="mode-area-number">STAGE '+s.index+' · '+s.type+'</span>'+
    '<strong>'+s.name+'</strong><small>'+s.subtitle+'</small>'+
    '<span class="mode-area-meta">'+s.waves+' WAVES · '+(isLocked?'LOCKED':clearCount?'CLEARED '+clearCount+'×':'AVAILABLE')+'</span>'+
    '<span class="mode-area-meta">DROP · '+s.drop+' · '+s.chance+'</span>'+
   '</button>';
  }).join('')+
  '</div>'+
  '<aside class="mode-stage-detail raid-stage-detail">'+
   '<p class="hub-eyebrow">STAGE '+stage.index+' · '+(locked?'LOCKED':cleared?'CLEARED '+cleared+'×':'AVAILABLE')+'</p>'+
   '<div class="raid-stage-preview"><img class="'+(stage.void?'is-void':'')+'" src="'+stage.map+'" alt="'+stage.name+' map artwork"><span>'+stage.mapLabel+'</span></div>'+
   '<h2>'+stage.name+'</h2>'+
   '<p class="mode-detail-subtitle">'+stage.subtitle+'</p>'+
   '<p class="raid-stage-description">'+stage.copy+'</p>'+
   '<div class="mode-detail-stat"><span>EXPEDITION LENGTH</span><strong>'+stage.waves+' WAVES</strong></div>'+
   '<div class="mode-route-list"><h3>STAGE REWARDS & ENCOUNTERS</h3>'+
    '<article class="mode-route-row"><span class="mode-route-kind">DROP</span><div><strong>'+stage.drop+'</strong><small>'+stage.chance+' chance on a successful clear.</small></div></article>'+
    '<article class="mode-route-row boss"><span class="mode-route-kind">BOSS</span><div><strong>'+stage.boss+'</strong><small>Final encounter · stage clear required for rewards.</small></div></article>'+
   '</div>'+
   (selectedStage===3?'<div class="raid-pity"><div class="raid-pity-head"><span>VAEL GUARANTEE</span><strong>'+p.vaelPity+' / 30</strong></div><div class="raid-pity-track"><i style="width:'+Math.min(100,p.vaelPity/30*100)+'%"></i></div><small>Guaranteed after 30 successful clears without a Vael drop.</small></div>':'')+
   '<div class="raid-material-summary"><span><img src="assets/items/void-shard.svg" alt=""> VOID SHARDS <strong>'+Number(p.voidShards||0).toLocaleString()+'</strong></span><span><img src="assets/items/rift-core.svg" alt=""> RIFT CORES <strong>'+Number(p.riftCores||0).toLocaleString()+'</strong></span></div>'+
   '<button id="raid-enter-stage" class="mode-enter-stage" type="button" '+(locked?'disabled':'')+'>'+(locked?'CLEAR PREVIOUS STAGE':cleared?'ENTER STAGE AGAIN':'BEGIN RAID STAGE')+' <span>→</span></button>'+
  '</aside>';
 root.querySelectorAll("[data-raid-select]").forEach(b=>b.addEventListener("click",()=>{
  selectedStage=Number(b.dataset.raidSelect);render();
 }));
 document.getElementById("raid-enter-stage")?.addEventListener("click",()=>{
  if(locked)return;
  if(!window.startRiftboundRaidRun?.(selectedStage)){render();return;}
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