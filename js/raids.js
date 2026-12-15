(()=>{
"use strict";
const stages=[
{name:"SHARDFALL PASS",subtitle:"THE BROKEN APPROACH",waves:15,drop:"1–2 Void Shards",chance:"50%",copy:"A fractured woodland pass where rift fissures spill corrupted scouts and ironbound brutes.",map:"assets/raids/maps/stage-1.svg",item:"assets/items/void-shard.svg"},
{name:"CORE OF RUIN",subtitle:"THE SUNKEN FORGE",waves:15,drop:"Rift Core ×1",chance:"15%",copy:"A collapsed forge surrounded by molten seams. Armoured formations and heavier elites guard the core.",map:"assets/raids/maps/stage-2.svg",item:"assets/items/rift-core.svg"},
{name:"VAEL’S DOMINION",subtitle:"THE SOVEREIGN THRONE",waves:20,drop:"Sovereign Vael’Zhar",chance:"5%",copy:"The final breach leads to Vael’s ruined throne. The strongest waves converge before the sovereign awakens.",map:"assets/raids/maps/stage-3.svg",item:"assets/towers/vael-zhar/vael-zhar-base.svg"}];
function render(){
 const root=document.getElementById("riftbound-raid-map");if(!root)return;
 const p=window.getRiftboundRaidProgress?.()||{unlockedStage:1,vaelPity:0,clears:[0,0,0],voidShards:0,riftCores:0};
 root.innerHTML='<div class="raid-map-shell"><header class="raid-map-heading"><div><p class="hub-eyebrow">ENDGAME CONTENT · THREE ENCOUNTERS</p><h2>THE SHATTERED RIFT</h2><p>Clear each sealed route to unlock the next. Rewards are rolled only after a successful clear.</p></div><div class="raid-material-tray"><div class="raid-material"><img src="assets/items/void-shard.svg" alt=""><span><small>VOID SHARDS</small><strong>'+p.voidShards.toLocaleString()+'</strong></span></div><div class="raid-material"><img src="assets/items/rift-core.svg" alt=""><span><small>RIFT CORES</small><strong>'+p.riftCores.toLocaleString()+'</strong></span></div></div></header><div class="raid-stage-grid">'+stages.map((s,i)=>{
 const n=i+1,locked=n>p.unlockedStage,cleared=(p.clears||[])[i]||0;
 return '<article class="raid-stage-card '+(locked?'is-locked':'')+(cleared?' is-cleared':'')+'"><div class="raid-map-art"><img src="'+s.map+'" alt="'+s.name+' raid map"><span class="raid-stage-seal">'+(locked?'SEALED':cleared?'CLEARED · '+cleared+'×':'STAGE 0'+n)+'</span></div><div class="raid-stage-body"><p class="hub-eyebrow">'+s.subtitle+'</p><h3>'+s.name+'</h3><p>'+s.copy+'</p><div class="raid-stage-meta"><span>'+s.waves+' WAVES</span><span>'+(n===3?'FINAL RAID':'STAGE 0'+n)+'</span></div><div class="raid-drop-row"><img src="'+s.item+'" alt=""><span><strong>'+s.drop+'</strong><small>DROP CHANCE · '+s.chance+'</small></span></div>'+(n===3?'<div class="raid-pity"><div class="raid-pity-head"><span>VAEL PITY</span><strong>'+p.vaelPity+' / 30</strong></div><div class="raid-pity-track"><i style="width:'+Math.min(100,p.vaelPity/30*100)+'%"></i></div><small>Guaranteed Vael’Zhar on the 30th successful clear without a drop.</small></div>':'')+'<button class="raid-stage-action" type="button" data-raid-stage="'+n+'" '+(locked?'disabled':'')+'>'+(locked?'COMPLETE PREVIOUS STAGE':cleared?'ENTER AGAIN':'ENTER RAID')+'</button></div></article>';
 }).join('')+'</div><p class="raid-map-footnote">Progress, materials and Vael pity are saved to your player collection. A defeat does not count as a clear. Difficulty rises sharply with each stage.</p></div>';
 root.querySelectorAll("[data-raid-stage]").forEach(b=>b.addEventListener("click",()=>{
  const n=Number(b.dataset.raidStage);
  if(!window.startRiftboundRaidRun?.(n)){render();return;}
  document.getElementById("hub-screen").hidden=true;
  document.getElementById("game-screen").hidden=false;
  window.riftboundSetMusicTrack?.("battle");
  window.initRiftboundBattlefield?.();
 }));
}
window.renderRiftboundRaidMap=render;
document.addEventListener("DOMContentLoaded",render,{once:true});
})();