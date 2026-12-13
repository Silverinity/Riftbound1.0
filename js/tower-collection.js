/* RIFTBOUND — TOWER COLLECTION, TEAM AND SUMMONING */
(() => {
"use strict";
const KEY="riftbound-tower-collection-v1",TEAM_LIMIT=5;
const catalogue=[
{id:"archer",name:"Archer Tower",rarity:"RARE",icon:"➶",role:"RANGED DPS",description:"A reliable long-range defender that fires quick, accurate arrows."},
{id:"arcane",name:"Mage Tower",rarity:"EPIC",icon:"✧",role:"ARCANE DPS",description:"A focused mage channels rift energy into powerful magical bolts."},
{id:"cannon",name:"Cannon Tower",rarity:"LEGENDARY",icon:"◆",role:"SPLASH DPS",description:"A heavy siege cannon that delivers devastating explosive shots."},
{id:"bank",name:"Royal Bank",rarity:"EPIC",icon:"♜",role:"WAVE ECONOMY",description:"A fortified treasury that pays a growing gold dividend after every cleared wave."},
{id:"skyscraper",name:"Gilded Spire",rarity:"LEGENDARY",icon:"▥",role:"WAVE ECONOMY",description:"A towering royal investment that produces exceptional income without attacking."},
{id:"goblin-camp",name:"Goblin Camp",rarity:"MYTHIC",icon:"♟",role:"SUMMONER",description:"A rough war camp that sends goblin fighters onto the road to intercept enemies."}
];
const byId=Object.fromEntries(catalogue.map(t=>[t.id,t])),starter=["archer","arcane","cannon"];
const rarityOdds=[{rarity:"RARE",chance:70},{rarity:"EPIC",chance:22},{rarity:"LEGENDARY",chance:7},{rarity:"MYTHIC",chance:1}];
let state,inventoryTab="collection",lastResults=[];
function normalize(raw){
const s=raw&&typeof raw==="object"?raw:{},owned=Array.isArray(s.owned)?s.owned.filter(id=>byId[id]):starter.slice();
starter.forEach(id=>{if(!owned.includes(id))owned.push(id);});
const unique=[...new Set(owned)];
let team=Array.isArray(s.team)?[...new Set(s.team.filter(id=>unique.includes(id)))].slice(0,TEAM_LIMIT):starter.slice();
starter.forEach(id=>{if(team.length<3&&!team.includes(id))team.push(id);});
if(!team.length)team=starter.slice();
return{owned:unique,team,pityLegendary:Math.max(0,Math.min(49,Math.floor(Number(s.pityLegendary)||0))),pityMythic:Math.max(0,Math.min(399,Math.floor(Number(s.pityMythic)||0))),totalSummons:Math.max(0,Math.floor(Number(s.totalSummons)||0))};
}
try{state=normalize(JSON.parse(localStorage.getItem(KEY)||"null"));}catch(_){state=normalize(null);}
function save(){state=normalize(state);try{localStorage.setItem(KEY,JSON.stringify(state));}catch(e){console.warn("Could not save tower collection:",e);}window.riftboundCloudSaveProfile?.();}
const oldExport=window.getRiftboundProgressionExport;
if(typeof oldExport==="function")window.getRiftboundProgressionExport=function(){const data=oldExport();data.towerCollection=JSON.parse(JSON.stringify(state));return data;};
const oldLoad=window.loadRiftboundProgression;
if(typeof oldLoad==="function")window.loadRiftboundProgression=function(data){oldLoad(data);if(data?.towerCollection){state=normalize(data.towerCollection);try{localStorage.setItem(KEY,JSON.stringify(state));}catch(_){}renderInventory();renderSummoning();}};
window.getRiftboundTowerCollectionState=()=>JSON.parse(JSON.stringify(state));
window.getRiftboundTowerCatalogue=()=>catalogue.map(t=>({...t,owned:state.owned.includes(t.id),equipped:state.team.includes(t.id)}));
window.getRiftboundTowerTeam=()=>state.team.slice();
window.isRiftboundTowerOwned=id=>state.owned.includes(id);
const rc=r=>String(r||"rare").toLowerCase();
function renderInventory(){
const root=document.getElementById("tower-inventory");if(!root)return;
const collection=inventoryTab==="collection";
root.innerHTML='<div class="tower-page-heading"><div><p class="prep-eyebrow">ROYAL ARMOURY · TOWER COLLECTION</p><h2>TOWER INVENTORY</h2><p>Every tower you discover is permanently added to your collection.</p></div><div class="tower-collection-count"><strong>'+state.owned.length+' / '+catalogue.length+'</strong><span>DISCOVERED</span></div></div><div class="tower-inventory-tabs"><button type="button" data-inventory-tab="collection" class="'+(collection?"active":"")+'">COLLECTION</button><button type="button" data-inventory-tab="team" class="'+(!collection?"active":"")+'">YOUR TEAM <span>'+state.team.length+'/'+TEAM_LIMIT+'</span></button></div>'+
(collection?'<div class="tower-collection-grid">'+catalogue.map(t=>'<article class="unit-card rarity-'+rc(t.rarity)+' '+(state.owned.includes(t.id)?"unit-owned":"unit-locked")+'"><div class="unit-card-top"><span>'+t.rarity+'</span><span>'+(state.owned.includes(t.id)?(state.team.includes(t.id)?"ON TEAM":"OWNED"):"LOCKED")+'</span></div><div class="unit-art unit-art-'+t.id+'"><span>'+t.icon+'</span></div><h3>'+t.name+'</h3><p class="unit-role">'+t.role+'</p><p class="unit-description">'+t.description+'</p><div class="unit-card-footer"><span>'+(state.owned.includes(t.id)?"COLLECTED":"NOT DISCOVERED")+'</span><strong>'+(state.owned.includes(t.id)?"✓":"?")+'</strong></div></article>').join("")+'</div>':
'<section class="team-screen"><div class="team-screen-heading"><div><p class="prep-eyebrow">EXPEDITION FORMATION</p><h3>YOUR ACTIVE TEAM</h3><p>Choose up to five tower types to bring into each expedition. You can only build towers that are on this team.</p></div><strong>'+state.team.length+' / '+TEAM_LIMIT+' SLOTS</strong></div><div class="team-slots">'+Array.from({length:TEAM_LIMIT},(_,i)=>{const t=catalogue.find(x=>x.id===state.team[i]);return '<div class="team-slot '+(t?"filled rarity-"+rc(t.rarity):"empty")+'"><span class="team-slot-number">SLOT 0'+(i+1)+'</span>'+(t?'<span class="team-slot-icon">'+t.icon+'</span><strong>'+t.name+'</strong><small>'+t.rarity+'</small><button type="button" data-unequip="'+t.id+'">REMOVE</button>':'<strong>EMPTY SLOT</strong><small>Choose a tower below</small>')+'</div>';}).join("")+'</div><h3 class="team-available-title">AVAILABLE TOWERS</h3><div class="team-available-grid">'+catalogue.filter(t=>state.owned.includes(t.id)).map(t=>'<article class="team-choice rarity-'+rc(t.rarity)+'"><span class="team-choice-icon">'+t.icon+'</span><div><strong>'+t.name+'</strong><small>'+t.rarity+' · '+t.role+'</small></div><button type="button" data-equip="'+t.id+'" '+(state.team.includes(t.id)||state.team.length>=TEAM_LIMIT?"disabled":"")+'>'+(state.team.includes(t.id)?"EQUIPPED":state.team.length>=TEAM_LIMIT?"TEAM FULL":"EQUIP")+'</button></article>').join("")+'</div></section>');
root.querySelectorAll("[data-inventory-tab]").forEach(b=>b.addEventListener("click",()=>{inventoryTab=b.dataset.inventoryTab;renderInventory();}));
root.querySelectorAll("[data-equip]").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.equip;if(!state.owned.includes(id)||state.team.length>=TEAM_LIMIT||state.team.includes(id))return;state.team.push(id);save();renderInventory();}));
root.querySelectorAll("[data-unequip]").forEach(b=>b.addEventListener("click",()=>{state.team=state.team.filter(id=>id!==b.dataset.unequip);save();renderInventory();}));
}
function chooseRarity(){if(state.pityMythic>=399)return"MYTHIC";if(state.pityLegendary>=49)return"LEGENDARY";const n=Math.random()*100;return n<1?"MYTHIC":n<8?"LEGENDARY":n<30?"EPIC":"RARE";}
function summonOne(){const rarity=chooseRarity(),pool=catalogue.filter(t=>t.rarity===rarity),tower=pool[Math.floor(Math.random()*pool.length)],duplicate=state.owned.includes(tower.id);if(!duplicate)state.owned.push(tower.id);state.totalSummons++;state.pityMythic=rarity==="MYTHIC"?0:Math.min(399,state.pityMythic+1);state.pityLegendary=(rarity==="LEGENDARY"||rarity==="MYTHIC")?0:Math.min(49,state.pityLegendary+1);return{tower,duplicate};}
function summon(count){if(window.isRiftboundRunActive?.())return;lastResults=Array.from({length:count},summonOne);save();renderSummoning();renderInventory();}
function renderSummoning(){
const root=document.getElementById("tower-summoning");if(!root)return;
const results=lastResults.length?'<section class="summon-results"><div class="summon-results-heading"><div><p class="prep-eyebrow">RIFT PORTAL · RESULTS</p><h3>'+lastResults.length+' TOWER'+(lastResults.length===1?"":"S")+' DISCOVERED</h3></div><button type="button" data-dismiss-results>DISMISS</button></div><div class="summon-result-grid">'+lastResults.map(({tower,duplicate})=>'<article class="summon-result rarity-'+rc(tower.rarity)+'"><span class="summon-result-rarity">'+tower.rarity+'</span><div class="summon-result-art">'+tower.icon+'</div><strong>'+tower.name+'</strong><small>'+(duplicate?"DUPLICATE · ALREADY OWNED":"NEW TOWER DISCOVERED")+'</small></article>').join("")+'</div></section>':"";
root.innerHTML='<div class="tower-page-heading"><div><p class="prep-eyebrow">THE RIFTBOUND SUMMONING GATE</p><h2>SUMMON TOWERS</h2><p>Call new defenders from beyond the Rift and expand your royal armoury.</p></div><div class="tower-collection-count"><strong>'+state.totalSummons.toLocaleString()+'</strong><span>TOTAL SUMMONS</span></div></div><section class="summon-banner"><div class="summon-banner-art"><div class="summon-orbit orbit-a"></div><div class="summon-orbit orbit-b"></div><div class="summon-gate"><span>R</span></div><span class="summon-star star-a">✦</span><span class="summon-star star-b">✧</span><span class="summon-star star-c">✦</span></div><div class="summon-banner-copy"><p class="prep-eyebrow">RIFT PORTAL · FOUNDERS BANNER</p><h3>CALL OF THE KINGDOM</h3><p>Summon new towers to defend the last fortress. These are free test summons for now; a dedicated summoning currency will be added later.</p><div class="summon-odds">'+rarityOdds.map(o=>'<div><span>'+o.rarity+'</span><strong>'+o.chance+'%</strong></div>').join("")+'</div><div class="summon-actions"><button type="button" data-summon="1">SUMMON ×1 <small>FREE TEST PULL</small></button><button type="button" data-summon="10">SUMMON ×10 <small>FREE TEST PULLS</small></button></div><small class="summon-disclaimer">No currency is spent yet. Duplicate towers do not create extra copies.</small></div></section><section class="summon-pity-grid"><article class="summon-pity"><div><span>LEGENDARY PITY</span><strong>'+state.pityLegendary+' / 50</strong></div><div class="summon-pity-track"><i style="width:'+(state.pityLegendary/50*100)+'%"></i></div><small>A Legendary is guaranteed on summon 50 if one has not appeared sooner. Mythics also reset this counter.</small></article><article class="summon-pity mythic"><div><span>MYTHIC PITY</span><strong>'+state.pityMythic+' / 400</strong></div><div class="summon-pity-track"><i style="width:'+(state.pityMythic/400*100)+'%"></i></div><small>A Mythic is guaranteed on summon 400. Only a Mythic resets this counter.</small></article></section><section class="summon-rates"><h3>SUMMON RATES</h3>'+rarityOdds.map(o=>'<div><span>'+o.rarity+'</span><strong>'+o.chance+'%</strong><small>'+catalogue.filter(t=>t.rarity===o.rarity).map(t=>t.name).join(" · ")+'</small></div>').join("")+'</section>'+results;
root.querySelectorAll("[data-summon]").forEach(b=>b.addEventListener("click",()=>summon(Number(b.dataset.summon))));
root.querySelector("[data-dismiss-results]")?.addEventListener("click",()=>{lastResults=[];renderSummoning();});
}
window.renderRiftboundTowerInventory=renderInventory;window.renderRiftboundTowerSummoning=renderSummoning;
function init(){renderInventory();renderSummoning();}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();