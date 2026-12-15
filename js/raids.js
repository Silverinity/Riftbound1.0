(()=>{
"use strict";
const stages=[
{name:"SHARDFALL PASS",subtitle:"THE BROKEN APPROACH",waves:15,drop:"1–2 Void Shards",chance:"50%",copy:"A fractured woodland pass where rift fissures spill corrupted scouts and ironbound brutes.",map:"assets/raids/maps/stage-1.svg",item:"assets/items/void-shard.svg",index:"01",type:"THE APPROACH"},
{name:"CORE OF RUIN",subtitle:"THE SUNKEN FORGE",waves:15,drop:"Rift Core ×1",chance:"15%",copy:"A collapsed forge surrounded by molten seams. Armoured formations and heavier elites guard the core.",map:"assets/raids/maps/stage-2.svg",item:"assets/items/rift-core.svg",index:"02",type:"THE FORGE"},
{name:"VAEL’S DOMINION",subtitle:"THE SOVEREIGN THRONE",waves:20,drop:"Sovereign Vael’Zhar",chance:"5%",copy:"The final breach leads to Vael’s ruined throne. The strongest waves converge before the sovereign awakens.",map:"assets/raids/maps/stage-3.svg",item:"assets/towers/vael-zhar/vael-zhar-base.svg",index:"03",type:"THE THRONE"}
];
function render(){
 const root=document.getElementById("riftbound-raid-map");if(!root)return;
 const p=window.getRiftboundRaidProgress?.()||{unlockedStage:1,vaelPity:0,clears:[0,0,0],voidShards:0,riftCores:0};
 root.innerHTML='<div class="raid-map-shell"><header class="raid-map-heading"><div class="raid-map-title"><p class="hub-eyebrow">THE RIFT HAS OPENED · RAID DESTINATION</p><h2>THE SHATTERED RIFT</h2><p>Three stages stand between your forces and the sovereign. Each victory opens the next route.</p></div><div class="raid-material-tray"><div class="raid-material"><img src="assets/items/void-shard.svg" alt=""><span><small>VOID SHARDS</small><strong>'+p.voidShards.toLocaleString()+'</strong></span></div><div class="raid-material"><img src="assets/items/rift-core.svg" alt=""><span><small>RIFT CORES</small><strong>'+p.riftCores.toLocaleString()+'</strong></span></div></div></header><div class="raid-stage-grid">'+stages.map((s,i)=>{
 const n=i+1,locked=n>p.unlockedStage,cleared=(p.clears||[])[i]||0;
 return '<article class="raid-stage-card '+(locked?'is-locked':'')+(cleared?' is-cleared':'')+'"><div class="raid-map-art"><img src="'+s.map+'" alt="'+s.name+' environment"><span class="raid-stage-index">'+s.index+' / '+s.type+'</span><span class="raid-stage-seal">'+(locked?'LOCKED':cleared?'CLEARED · '+cleared+'×':'AVAILABLE')+'</span></div><div class="raid-stage-body"><div class="raid-stage-titleline"><div><p class="raid-stage-subtitle">'+s.subtitle+'</p><h3>'+s.name+'</h3></div><span class="raid-wave-count">'+s.waves+'<small>WAVES</small></span></div><p class="raid-stage-copy">'+s.copy+'</p><div class="raid-reward-panel"><img src="'+s.item+'" alt=""><span><small>STAGE REWARD</small><strong>'+s.drop+'</strong></span><b>'+s.chance+'</b></div>'+(n===3?'<div class="raid-pity"><div class="raid-pity-head"><span>VAEL GUARANTEE</span><strong>'+p.vaelPity+' / 30</strong></div><div class="raid-pity-track"><i style="width:'+Math.min(100,p.vaelPity/30*100)+'%"></i></div><small>Guaranteed after 30 successful clears without a drop.</small></div>':'')+'<button class="raid-stage-action" type="button" data-raid-stage="'+n+'" '+(locked?'disabled':'')+'>'+(locked?'CLEAR PREVIOUS STAGE':cleared?'ENTER STAGE AGAIN':'ENTER STAGE')+' <span>→</span></button></div></article>';
 }).join('')+'</div><footer class="raid-map-footnote"><span>RAID RULES</span><p>Rewards are rolled after a successful clear. Defeats do not advance stage unlocks or Vael pity. Difficulty increases with each stage.</p></footer></div>';
 root.querySelectorAll("[data-raid-stage]").forEach(b=>b.addEventListener("click",()=>{
  const n=Number(b.dataset.raidStage);
  if(!window.startRiftboundRaidRun?.(n)){render();return;}
  document.getElementById("mode-screen").hidden=true;
  document.getElementById("hub-screen").hidden=true;
  document.getElementById("game-screen").hidden=false;
  window.riftboundSetMusicTrack?.("battle");
  window.initRiftboundBattlefield?.();
 }));
}
window.renderRiftboundRaidMap=render;
document.addEventListener("DOMContentLoaded",render,{once:true});
})();