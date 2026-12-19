/* RIFTBOUND — UNIT INVENTORY, SIX-SLOT LOADOUT AND SUMMONING */
(() => {
"use strict";
const KEY="riftbound-tower-collection-v1",TEAM_LIMIT=6;
let storageScope="guest";
function scopedCollectionKey(){return storageScope==="guest"?null:KEY+"::"+storageScope;}
// Canonical tower tags. "ranged" is included because Piercing Shots uses it.
const RIFTBOUND_TOWER_TAGS={
  damageType:["physical","magic","fire","ice","nature"],
  delivery:["single-target","splash","line","chain","ranged","melee","piercing"],
  role:["damage","control","support","economy","summoner"],
  rangeBand:["short-range","long-range"],
  rarity:["rare","epic","legendary","mythic"],
  theme:["rift"]
};
window.RiftboundTowerTagDefinitions=RIFTBOUND_TOWER_TAGS;
const catalogue=[
{id:"archer",name:"Archer Tower",short:"Archer",rarity:"RARE",tags:["ranged","single-target","physical","damage","long-range","rare"],icon:"➶",image:"assets/towers/archer.png",role:"RANGED DPS",description:"A reliable long-range defender that fires quick, accurate arrows."},
{id:"arcane",name:"Mage Tower",short:"Mage",rarity:"EPIC",tags:["ranged","single-target","magic","damage","long-range","epic"],icon:"✧",image:"assets/towers/arcane.png",role:"ARCANE DPS",description:"A focused mage channels rift energy into powerful magical bolts."},
{id:"cannon",name:"Cannon Tower",short:"Cannon",rarity:"LEGENDARY",tags:["ranged","splash","physical","damage","legendary"],icon:"◆",image:"assets/towers/cannon.png",role:"SPLASH DPS",description:"A heavy siege cannon that delivers devastating explosive shots."},
{id:"bank",name:"Royal Bank",short:"Bank",rarity:"EPIC",tags:["economy","epic"],icon:"♜",image:"assets/towers/bank/bank_preview.png?v=tower-art-5",role:"WAVE ECONOMY",description:"A fortified treasury that pays a growing gold dividend after every cleared wave."},
{id:"skyscraper",name:"Gilded Spire",short:"Spire",rarity:"LEGENDARY",tags:["economy","legendary"],icon:"▥",image:"assets/towers/skyscraper/skyscraper_preview.png?v=tower-art-5",role:"WAVE ECONOMY",description:"A towering royal investment that produces exceptional income without attacking."},
{id:"goblin-camp",name:"Goblin Camp",short:"Goblin Camp",rarity:"MYTHIC",tags:["summoner","mythic"],icon:"⚑",image:"assets/towers/goblin-camp/goblin_camp_preview.png?v=goblin-camp-art-2",role:"SUMMONER",description:"A rough war camp that sends goblin fighters onto the road to intercept enemies."},
{id:"shadow-assassin",name:"Shadow Assassin",short:"Assassin",rarity:"RARE",tags:["melee","single-target","physical","damage","short-range","rare"],icon:"✦",image:"assets/towers/shadow-assassin/frame_01.png",role:"MELEE BURST",description:"A cloaked killer that closes in with a rapid double slash."},
{id:"crossbowman",name:"Crossbowman",short:"Crossbowman",rarity:"EPIC",tags:["ranged","single-target","piercing","physical","damage","long-range","epic"],icon:"⌁",image:"assets/towers/crossbowman/idle_01.png?v=crossbowman-sprites-1",role:"PIERCING DPS",description:"A disciplined marksman whose heavy bolts pierce through a second target."},
{id:"pyromancer",name:"Pyromancer",short:"Pyromancer",rarity:"EPIC",tags:["ranged","splash","fire","damage","long-range","epic"],icon:"♨",image:"assets/towers/pyromancer/pyromancer.png?v=pyromancer-tower-assets-4",role:"FIRE SPLASH",description:"Hurls fire orbs that burst on impact and leave enemies burning."},
{id:"ballista-engineer",name:"Ballista Engineer",short:"Ballista",rarity:"LEGENDARY",tags:["ranged","line","physical","damage","long-range","legendary"],icon:"➤",image:"assets/towers/ballista-engineer/ballista_engineer.png?v=ballista-engineer-1",role:"SIEGE PIERCE",description:"A compact siege specialist whose heavy bolts punch through a line of enemies."},
{id:"rift-walker",name:"Rift Walker",short:"Rift Walker",rarity:"LEGENDARY",tags:["melee","single-target","magic","damage","short-range","rift","legendary"],icon:"◇",image:"assets/towers/rift-walker/idle_01.png?v=rift-walker-assets-2",role:"RIFT STRIKER",description:"Blinks between rifts to strike the most advanced enemy with a charged slash."},
{id:"runesmith",name:"Runesmith",short:"Runesmith",rarity:"EPIC",tags:["support","magic","short-range","epic"],icon:"⌘",image:"assets/towers/runesmith/idle_01.png?v=runesmith-idle-1",role:"PURE SUPPORT",description:"Continuously channels runes that increase the damage of nearby offensive towers. Does not attack."},
{id:"war-drummer",name:"War Drummer",short:"War Drummer",rarity:"EPIC",tags:["support","physical","control","short-range","epic"],icon:"◉",image:"assets/towers/war-drummer/idle_01.png?v=war-drummer-assets-1",role:"ATTACK-SPEED SUPPORT",description:"Drives a steady battle rhythm that increases nearby towers’ attack speed. Every few seconds, a heavy drum strike sends a damaging shockwave through nearby enemies."},
{id:"vael-zhar",name:"Sovereign Vael’Zhar",short:"Vael’Zhar",rarity:"MYTHIC",tags:["ranged","single-target","magic","damage","long-range","mythic"],icon:"◉",image:"assets/towers/vael-zhar/vael_zhar_unevolved.png?v=vael-zhar-hotbar-art-2",evolvedImage:"assets/towers/vael-zhar/vael_zhar_evolved.png?v=vael-zhar-hotbar-art-2",role:"GLOBAL DAMAGE · ULTIMATE",description:"A sovereign of the void. Evolve him to unleash piercing beams and Total Eclipse."}
];
const byId=Object.fromEntries(catalogue.map(t=>[t.id,t]));
window.getRiftboundTowerTags=id=>[...(byId[id]?.tags||[])];
const rarityOrder={MYTHIC:0,LEGENDARY:1,EPIC:2,RARE:3};
function sortTraitPickerUnits(units){
 return units.slice().sort((a,b)=>{
  const rarityA=towerFor(a)?.rarity,rarityB=towerFor(b)?.rarity;
  const rankA=Object.prototype.hasOwnProperty.call(rarityOrder,rarityA)?rarityOrder[rarityA]:99;
  const rankB=Object.prototype.hasOwnProperty.call(rarityOrder,rarityB)?rarityOrder[rarityB]:99;
  const uidA=Number(String(a.uid).replace(/^unit-/,""))||0;
  const uidB=Number(String(b.uid).replace(/^unit-/,""))||0;
  return rankA-rankB||uidA-uidB||String(a.uid).localeCompare(String(b.uid));
 });
}
const rarityOdds=[{rarity:"RARE",chance:70},{rarity:"EPIC",chance:22},{rarity:"LEGENDARY",chance:7},{rarity:"MYTHIC",chance:1}];
const SUMMON_COSTS={single:50,ten:500};
const SELL_VALUES={COMMON:40,RARE:100,EPIC:250,LEGENDARY:600,MYTHIC:1500};
const towerTraits=[
{id:"keen-edge",name:"Keen Edge",rarity:"COMMON",icon:"⚔",desc:"A universal edge that increases damage.",effects:{damage:0.08}},
{id:"long-sight",name:"Long Sight",rarity:"COMMON",icon:"⌖",desc:"Extends the reach of every combat unit.",effects:{range:0.08}},
{id:"swift-mechanism",name:"Swift Mechanism",rarity:"COMMON",icon:"⟳",desc:"Improves the attack speed of every combat unit.",effects:{attackSpeed:0.08}},
{id:"reinforced-craft",name:"Reinforced Craft",rarity:"COMMON",icon:"⬡",desc:"A sturdier design improves damage and range.",effects:{damage:0.05,range:0.05}},
{id:"prosperity",name:"Prosperity",rarity:"COMMON",icon:"◈",desc:"A measured blessing increases damage and attack speed.",effects:{damage:0.06,attackSpeed:0.04}},
{id:"piercing-volley",name:"Piercing Volley",rarity:"RARE",icon:"➶",desc:"A precise doctrine increases damage.",effects:{damage:0.14}},
{id:"arcane-resonance",name:"Arcane Resonance",rarity:"RARE",icon:"✧",desc:"Rift energy increases damage and range.",effects:{damage:0.12,range:0.08}},
{id:"siegecraft",name:"Siegecraft",rarity:"RARE",icon:"◆",desc:"A siege master's seal greatly increases damage.",effects:{damage:0.18}},
{id:"royal-ledger",name:"Royal Ledger",rarity:"RARE",icon:"♜",desc:"A royal doctrine strengthens combat damage.",effects:{damage:0.08}},
{id:"overclocked",name:"Overclocked",rarity:"EPIC",icon:"⟳",desc:"A powerful rhythm increases attack speed.",effects:{attackSpeed:0.18}},
{id:"kings-tribute",name:"King's Tribute",rarity:"EPIC",icon:"♛",desc:"A royal seal grants a substantial damage increase.",effects:{damage:0.16}},
{id:"rift-infusion",name:"Rift Infusion",rarity:"EPIC",icon:"✦",desc:"A rift current amplifies damage and range.",effects:{damage:0.18,range:0.06}},
{id:"sovereign-might",name:"Sovereign Might",rarity:"LEGENDARY",icon:"♜",desc:"A sovereign command raises damage and attack speed.",effects:{damage:0.25,attackSpeed:0.08}},
{id:"endless-fortune",name:"Endless Fortune",rarity:"LEGENDARY",icon:"◈",desc:"A legendary combat blessing increases damage and range.",effects:{damage:0.16,range:0.08}},
{id:"gilded",name:"GILDED",rarity:"LEGENDARY",icon:"♛",desc:"A legendary golden mark. Economy units gain +40% wave income.",effects:{income:0.4}},
{id:"rift-ascendant",name:"Rift Ascendant",rarity:"MYTHIC",icon:"✥",desc:"The rarest Rift resonance. Vastly amplifies damage, range and attack speed, while granting two extra placements.",effects:{damage:0.6,range:0.25,attackSpeed:0.25,placementBonus:2},chance:0.33},
{id:"titans-dominion",name:"Titan's Dominion",rarity:"MYTHIC",icon:"♜",desc:"A titanic command increases damage and grants one additional placement.",effects:{damage:0.35,placementBonus:1},chance:0.33},
{id:"chronoheart",name:"Chronoheart",rarity:"MYTHIC",icon:"◷",desc:"A living clockwork pulse increases damage, range and attack speed.",effects:{damage:0.3,range:0.2,attackSpeed:0.28},chance:0.33}
];
const towerTraitById=Object.fromEntries(towerTraits.map(t=>[t.id,t]));
const traitIconPaths={
 "keen-edge":"M4 20 14 10m-3-3 3-3 6 6-3 3M4 4l5 5m-2-2-3 3 6 6m6-6 4 4",
 "long-sight":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3v4m-2-2h4",
 "swift-mechanism":"M20 7v5h-5M4 17v-5h5M5.5 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.5-3",
 "reinforced-craft":"M12 2 20 5v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5l8-3Zm-4 10 3 3 5-6",
 "prosperity":"M12 21v-8m0 2c-5 0-7-3-7-7 4 0 7 2 7 7Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8ZM7 21h10",
 "piercing-volley":"M3 12h17m-6-6 6 6-6 6M5 6l4 6-4 6",
 "arcane-resonance":"M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2Zm7 14 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2",
 "siegecraft":"M4 4l9 9m-6-12 6 6-3 3-6-6m8 8 6 6m-4-8 4 4-6 6-4-4",
 "royal-ledger":"M6 3h12v18l-6-3-6 3V3Zm3 5h6m-6 4h6",
 "overclocked":"M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M12 8v4l3 2",
 "kings-tribute":"M3 7l5 5 4-8 4 8 5-5-2 12H5L3 7Zm2 15h14",
 "rift-infusion":"M12 2 5 12l7 10 7-10-7-10Zm0 5v10m-4-5h8",
 "sovereign-might":"M3 7l5 5 4-8 4 8 5-5-2 12H5L3 7Zm3 15h12",
 "endless-fortune":"M3 12c2-7 8-7 9 0 1 7 7 7 9 0-2-7-8-7-9 0-1 7-7 7-9 0Z",
 "rift-ascendant":"M12 21V9m0 0C8 3 3 4 3 9c0 4 4 6 9 6m0-6c4-6 9-5 9 0 0 4-4 6-9 6m-4-9 4-4 4 4",
 "titans-dominion":"M4 19 8 8l4 4 4-9 4 16H4Zm5 0v-3m6 3v-4",
 "chronoheart":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l4 2M9 2h6",
 "gilded":"M12 2 15 7l6 1-4 5 1 7-6-3-6 3 1-7-4-5 6-1 3-5Zm-4 10h8m-7 3h6"
};
function getTraitIconMarkup(trait,extra=""){
 if(!trait)return "";
 const path=traitIconPaths[trait.id]||"M12 2 15 9l7 3-7 3-3 7-3-7-7-3 7-3 3-7";
 return '<span class="trait-icon-wrap '+extra+'" title="'+trait.name+'"><svg class="trait-icon-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg></span>';
}

let state,selectedUid=null,selectedTraitUid=null,searchText="",rarityFilter="ALL",sortMode="rarity",lastResults=[],summonAnimationTimer=null,activeSummonOverlay=null,bulkSellMode=false,selectedSellUids=new Set(),evolutionExpandedUid=null;
let summonFeaturedTimer=null;
const EVOLUTION_REQUIREMENTS={bankedGold:15000,voidShards:10,riftCores:3};
function unitTowerIdFromList(owned,uid){return owned.find(x=>x.uid===uid)?.towerId||null;}
function normalize(raw){
 const s=raw&&typeof raw==="object"?raw:{},source=Array.isArray(s.owned)?s.owned:[];
 let next=Math.max(4,Math.floor(Number(s.nextUnitId)||4));
 const owned=[];
 source.forEach(item=>{
  const id=typeof item==="string"?item:item?.towerId||item?.id;
  if(!byId[id])return;
  let uid=typeof item==="object"&&item?.uid?String(item.uid):"";
  if(!uid||owned.some(x=>x.uid===uid)){uid="unit-"+next;next++;}
  const match=uid.match(/^unit-(\d+)$/);if(match)next=Math.max(next,Number(match[1])+1);
  const legacyStarter=(uid==="unit-1"&&id==="archer")||(uid==="unit-2"&&id==="arcane")||(uid==="unit-3"&&id==="cannon");
  if(legacyStarter)return;
  owned.push({uid,towerId:id,traitId:typeof item==="object"&&towerTraitById[item?.traitId]?item.traitId:null,evolved:!!(typeof item==="object"&&item?.evolved),locked:!!(typeof item==="object"&&item?.locked)});
 });
 const teamSource=Array.isArray(s.team)?s.team:[];
 const team=Array.from({length:TEAM_LIMIT},(_,index)=>{
  let item=teamSource[index];
  if(typeof item==="object"&&item?.uid)item=String(item.uid);
  if(typeof item!=="string")return null;
  const selected=owned.find(x=>x.uid===item)||owned.find(x=>x.towerId===item);
  if(!selected||teamSource.slice(0,index).some(previous=>{
   const prior=typeof previous==="object"&&previous?.uid?String(previous.uid):previous;
   const match=owned.find(x=>x.uid===prior)||owned.find(x=>x.towerId===prior);
   return match?.uid===selected.uid||match?.towerId===selected.towerId;
  }))return null;
  return selected.uid;
 });
 return{owned,team,storyClears:Array.from({length:4},(_,i)=>Math.max(0,Math.floor(Number(s.storyClears?.[i]??(s.storyActClears?.[i]||[]).reduce((a,b)=>a+b,0))||0))),
 storyActClears:Array.isArray(s.storyActClears)?Array.from({length:4},(_,i)=>Array.from({length:3},(_,j)=>Math.max(0,Math.floor(Number(s.storyActClears?.[i]?.[j])||0)))):Array.from({length:4},(_,i)=>[Math.max(0,Math.floor(Number(s.storyClears?.[i])||0)),0,0]),gems:Math.max(0,Math.floor(Number(s.gems)||0)),walletGold:Math.max(0,Math.floor(Number(s.walletGold)||0)),voidShards:Math.max(0,Math.floor(Number(s.voidShards)||0)),riftCores:Math.max(0,Math.floor(Number(s.riftCores)||0)),raidUnlockedStage:Math.max(1,Math.min(3,Math.floor(Number(s.raidUnlockedStage)||1))),vaelPity:Math.max(0,Math.min(30,Math.floor(Number(s.vaelPity)||0))),raidClears:Array.isArray(s.raidClears)?[0,1,2].map(i=>Math.max(0,Math.floor(Number(s.raidClears[i])||0))):[0,0,0],nextUnitId:next,pityLegendary:Math.max(0,Math.min(49,Math.floor(Number(s.pityLegendary)||0))),pityMythic:Math.max(0,Math.min(249,Math.floor(Number(s.pityMythic)||0))),totalSummons:Math.max(0,Math.floor(Number(s.totalSummons)||0)),tutorialSummonClaimed:!!s.tutorialSummonClaimed,tutorialSummonUnitUid:typeof s.tutorialSummonUnitUid==="string"?s.tutorialSummonUnitUid:null,skipTraitConfirmIds:Array.isArray(s.skipTraitConfirmIds)?[...new Set(s.skipTraitConfirmIds.filter(id=>["sovereign-might","endless-fortune","gilded","rift-ascendant","titans-dominion","chronoheart"].includes(id)))]:[],autoSell:{rarities:Array.isArray(s.autoSell?.rarities)?[...new Set(s.autoSell.rarities.filter(r=>["COMMON","RARE","EPIC","LEGENDARY","MYTHIC"].includes(r)))]:[]}};
}
function loadScopedCollection(fresh=false){
 if(fresh||storageScope==="guest"){state=normalize(null);return;}
 try{state=normalize(JSON.parse(localStorage.getItem(scopedCollectionKey())||"null"));}catch(_){state=normalize(null);}
}
loadScopedCollection();
window.setRiftboundTowerCollectionScope=function(scope,options={}){
 storageScope=typeof scope==="string"&&scope?scope:"guest";
 loadScopedCollection(storageScope==="guest"||!!options.fresh);
 if(storageScope!=="guest")try{localStorage.setItem(scopedCollectionKey(),JSON.stringify(state));}catch(e){console.warn("Could not store scoped tower collection:",e);}
 selectedUid=null;
 renderWallet();renderInventory();renderSummoning();renderTowerTraitHall();
 return window.getRiftboundTowerCollectionExport();
};
function save(){
 state=normalize(state);
 if(storageScope!=="guest")try{localStorage.setItem(scopedCollectionKey(),JSON.stringify(state));}catch(e){console.warn("Could not save tower collection:",e);}
 renderWallet();refreshItemInventory();window.dispatchEvent(new CustomEvent("riftbound:loadout-updated"));if(storageScope!=="guest")window.riftboundCloudSaveProfile?.();
}
window.getRiftboundTowerCollectionExport=()=>JSON.parse(JSON.stringify(state));
window.getRiftboundStoryProgress=()=>({clears:[...state.storyClears],acts:state.storyActClears.map(row=>[...row])});
window.awardRiftboundActReward=function(area,act=1){
 const areaIndex=Math.max(0,Math.min(3,Math.floor(Number(area)||1)-1));
 const actIndex=Math.max(0,Math.min(2,Math.floor(Number(act)||1)-1));
 const actClears=state.storyActClears[areaIndex];
 const firstClear=actClears[actIndex]===0;
 const reward={area:areaIndex+1,act:actIndex+1,firstClear,gold:firstClear?600:300,gems:firstClear?100:50};
 actClears[actIndex]++;
 state.storyClears[areaIndex]=actClears.reduce((sum,count)=>sum+count,0);
 state.walletGold+=reward.gold;state.gems+=reward.gems;save();
 return reward;
};
window.awardRiftboundStageReward=function(area,stage){
 const stageIndex=Math.max(1,Math.min(5,Math.floor(Number(stage)||1)));
 const reward={gold:20+stageIndex*5,gems:2+Math.floor(stageIndex/2)};
 state.walletGold+=reward.gold;state.gems+=reward.gems;save();return reward;
};
window.loadRiftboundTowerCollection=function(raw){
 if(!raw||typeof raw!=="object")return false;
 state=normalize(raw);
 if(storageScope!=="guest")try{localStorage.setItem(scopedCollectionKey(),JSON.stringify(state));}catch(e){console.warn("Could not restore tower collection:",e);}
 selectedUid=null;
 renderWallet();renderInventory();renderSummoning();renderTowerTraitHall();
 return true;
};
const oldExport=window.getRiftboundProgressionExport;
if(typeof oldExport==="function")window.getRiftboundProgressionExport=function(){const data=oldExport();data.towerCollection=window.getRiftboundTowerCollectionExport();return data;};
const oldLoad=window.loadRiftboundProgression;
if(typeof oldLoad==="function")window.loadRiftboundProgression=function(data){const loaded=oldLoad(data);if(data?.towerCollection)window.loadRiftboundTowerCollection(data.towerCollection);return loaded;};
function unit(uid){return state.owned.find(x=>x.uid===uid)||null;}
function towerFor(unitData){return unitData?byId[unitData.towerId]:null;}
function getIconMarkup(t,extra="",evolved=false){
 const image=evolved&&t.evolvedImage?t.evolvedImage:t.image;
 return image?'<img class="unit-art-image '+extra+'" src="'+image+'" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="unit-art-fallback" hidden>'+t.icon+'</span>':'<span class="unit-art-fallback '+extra+'">'+t.icon+'</span>';
}
function getUnitCardMarkup(u){
 const t=towerFor(u),equipped=state.team.includes(u.uid),locked=!!u.locked,selectedForSale=selectedSellUids.has(u.uid),trait=towerTraitById[u.traitId];
 return '<article class="inventory-unit-card rarity-'+t.rarity.toLowerCase()+(selectedUid===u.uid?" selected":"")+(equipped?" equipped":"")+(selectedForSale?" bulk-selected":"")+(locked?" locked":"")+'"><button type="button" class="inventory-unit-select" data-select-unit="'+u.uid+'" aria-pressed="'+(bulkSellMode?String(selectedForSale):String(selectedUid===u.uid))+'"><span class="inventory-card-rarity">'+t.rarity+'</span><span class="inventory-card-status">'+(equipped?"EQUIPPED":locked?"LOCKED":selectedForSale?"SELECTED":"UNIT")+'</span><span class="inventory-card-art">'+getIconMarkup(t,"",u.evolved)+(trait?getTraitIconMarkup(trait,"unit-trait-badge"):"")+'</span><strong>'+t.name+'</strong><span class="inventory-card-role">'+(trait?trait.name+" · "+t.role:t.role)+'</span><span class="inventory-card-id">UNIT #'+u.uid.replace("unit-","").padStart(3,"0")+'</span></button>'+(equipped&&!bulkSellMode?'<button type="button" class="inventory-card-unequip" data-card-unequip="'+u.uid+'" aria-label="Unequip '+t.name+'">UNEQUIP</button>':"")+'</article>';
}
function filteredUnits(){
 const equipped=state.team.map(uid=>unit(uid)).filter(Boolean);
 let list=state.owned.filter(u=>!state.team.includes(u.uid)).filter(u=>{const tower=towerFor(u),q=searchText.trim().toLowerCase();return(!q||tower.name.toLowerCase().includes(q)||tower.role.toLowerCase().includes(q))&&(rarityFilter==="ALL"||tower.rarity===rarityFilter);});
 if(sortMode==="rarity")list.sort((a,b)=>rarityOrder[towerFor(a).rarity]-rarityOrder[towerFor(b).rarity]||a.uid.localeCompare(b.uid));
 else if(sortMode==="name")list.sort((a,b)=>towerFor(a).name.localeCompare(towerFor(b).name));
 else list.sort((a,b)=>Number(b.uid.replace("unit-",""))-Number(a.uid.replace("unit-","")));
 return [...equipped,...list];
}
function selectAllUnitsOfRarity(rarity){
 if(!bulkSellMode||!["MYTHIC","LEGENDARY","EPIC","RARE"].includes(rarity))return;
 if(window.isRiftboundRunActive?.()){window.alert("Multi Sell is unavailable during an expedition.");return;}
 const selectedCounts={};
 [...selectedSellUids].forEach(uid=>{const u=unit(uid);if(u)selectedCounts[u.towerId]=(selectedCounts[u.towerId]||0)+1;});
 let added=0;
 state.owned.filter(u=>towerFor(u)?.rarity===rarity).forEach(u=>{
  if(selectedSellUids.has(u.uid)||u.locked||state.team.includes(u.uid))return;
  const copies=state.owned.filter(x=>x.towerId===u.towerId).length,already=selectedCounts[u.towerId]||0;
  
  selectedSellUids.add(u.uid);selectedCounts[u.towerId]=already+1;added++;
 });
 if(!added)window.alert("There are no additional sellable "+rarity.toLowerCase()+" units to select.");
 renderUnitGrid();
}
function renderUnitGrid(){
 const grid=document.getElementById("inventory-unit-grid"),detail=document.getElementById("inventory-unit-detail"),count=document.getElementById("inventory-total-count");
 if(!grid||!detail)return;
 const units=filteredUnits();if(!unit(selectedUid)||!units.some(x=>x.uid===selectedUid))selectedUid=units[0]?.uid||null;
 if(count)count.textContent=state.owned.length+" UNITS";
 grid.innerHTML=units.length?units.map(getUnitCardMarkup).join(""):'<div class="inventory-empty"><span>✧</span><strong>NO UNITS FOUND</strong><p>Try changing your search or rarity filter.</p></div>';
 grid.querySelectorAll("[data-select-unit]").forEach(b=>b.addEventListener("click",()=>{
  const uid=b.dataset.selectUnit;
  if(bulkSellMode){
   if(selectedSellUids.has(uid))selectedSellUids.delete(uid);
   else{
    const candidate=unit(uid),copies=candidate?state.owned.filter(x=>x.towerId===candidate.towerId).length:0,already=[...selectedSellUids].filter(x=>unit(x)?.towerId===candidate?.towerId).length;
    if(!candidate||candidate.locked||state.team.includes(uid)||window.isRiftboundRunActive?.()){window.alert(candidate?.locked?"Unlock this unit before selecting it for sale.":"Equipped units cannot be sold.");return;}
    selectedSellUids.add(uid);
   }
  }else{selectedUid=uid;evolutionExpandedUid=null;}
  renderUnitGrid();
 }));
 grid.querySelectorAll("[data-card-unequip]").forEach(b=>b.addEventListener("click",event=>{event.stopPropagation();unequipUnit(b.dataset.cardUnequip);}));
 const u=unit(selectedUid),t=towerFor(u);
 updateBulkSellControls();
 if(!u||!t){detail.innerHTML='<div class="inventory-detail-empty"><span>♜</span><strong>SELECT A UNIT</strong><p>Select one of your units to view its details and equip it.</p></div>';return;}
 const equipped=state.team.includes(u.uid),locked=!!u.locked,full=state.team.filter(Boolean).length>=TEAM_LIMIT;
 const evolutionOpen=evolutionExpandedUid===u.uid;
 const evolutionReady=state.walletGold>=EVOLUTION_REQUIREMENTS.bankedGold&&state.voidShards>=EVOLUTION_REQUIREMENTS.voidShards&&state.riftCores>=EVOLUTION_REQUIREMENTS.riftCores;
 const evolutionPanel=t.evolvedImage&&!u.evolved&&evolutionOpen?'<section class="evolution-requirements-panel" role="dialog" aria-modal="true" aria-label="Evolution requirements"><header class="evolution-modal-header"><div><small>UNIT ASCENSION</small><h3>EVOLUTION REQUIREMENTS</h3></div><button type="button" class="evolution-modal-close" data-close-evolution aria-label="Close evolution preview">×</button></header><div class="evolution-modal-content"><div class="evolution-model-row"><div class="evolution-model"><small>YOUR UNIT</small><img src="'+t.image+'" alt="'+t.name+' current form"><strong>BASE FORM</strong></div><span class="evolution-arrow">➜</span><div class="evolution-model evolved"><small>EVOLUTION</small><img src="'+t.evolvedImage+'" alt="'+t.name+' evolved form"><strong>ASCENDED FORM</strong></div></div><div class="evolution-materials"><h4>EVOLUTION REQUIREMENTS</h4><div class="evolution-cost-row '+(state.walletGold>=EVOLUTION_REQUIREMENTS.bankedGold?"met":"missing")+'"><span>Banked Gold</span><strong>'+state.walletGold.toLocaleString()+' / '+EVOLUTION_REQUIREMENTS.bankedGold.toLocaleString()+'</strong></div><div class="evolution-cost-row '+(state.voidShards>=EVOLUTION_REQUIREMENTS.voidShards?"met":"missing")+'"><span>Void Shards</span><strong>'+state.voidShards.toLocaleString()+' / '+EVOLUTION_REQUIREMENTS.voidShards.toLocaleString()+'</strong></div><div class="evolution-cost-row '+(state.riftCores>=EVOLUTION_REQUIREMENTS.riftCores?"met":"missing")+'"><span>Rift Cores</span><strong>'+state.riftCores.toLocaleString()+' / '+EVOLUTION_REQUIREMENTS.riftCores.toLocaleString()+'</strong></div><button type="button" class="inventory-evolve-action evolution-confirm-action" data-confirm-evolve '+(evolutionReady?"":"disabled")+'>EVOLVE UNIT</button></div></div></section>':'';
 detail.innerHTML='<div class="inventory-detail-art rarity-'+t.rarity.toLowerCase()+'">'+getIconMarkup(t,"",u.evolved)+'</div><p class="prep-eyebrow">'+t.rarity+' · '+t.role+'</p><h3>'+t.name+'</h3><p class="inventory-detail-description">'+t.description+'</p><div class="inventory-detail-meta"><span>UNIT ID</span><strong>#'+u.uid.replace("unit-","").padStart(3,"0")+'</strong></div><div class="inventory-detail-meta"><span>LOADOUT STATUS</span><strong>'+(equipped?"EQUIPPED":"IN INVENTORY")+'</strong></div><div class="inventory-detail-meta"><span>SALE PROTECTION</span><strong>'+(locked?"LOCKED":"UNLOCKED")+'</strong></div><button type="button" class="inventory-unit-lock" data-toggle-unit-lock aria-pressed="'+String(locked)+'">'+(locked?"UNLOCK UNIT":"LOCK UNIT")+'</button><button type="button" class="inventory-equip-action" data-detail-equip '+(equipped||full?"disabled":"")+'>'+(equipped?"ALREADY EQUIPPED":full?"ALL SIX SLOTS FILLED":"EQUIP TO TEAM")+'</button>'+(t.evolvedImage?'<div class="unit-evolution-status">'+(u.evolved?'<span>✦ EVOLVED FORM UNLOCKED</span>':'<span>EVOLUTION · 15,000 GOLD · 10 SHARDS · 3 CORES</span>')+'</div>'+(u.evolved?'':'<button type="button" class="inventory-evolve-action" data-toggle-evolution aria-expanded="'+String(evolutionOpen)+'">'+(evolutionOpen?'CLOSE EVOLUTION DETAILS':'VIEW EVOLUTION REQUIREMENTS')+'</button>'+evolutionPanel):'')+'<button type="button" class="inventory-detail-sell" data-detail-sell '+(equipped||locked||window.isRiftboundRunActive?.()?"disabled":"")+'>'+(equipped?"UNEQUIP TO SELL":locked?"UNIT LOCKED · UNLOCK TO SELL":"SELL UNIT · "+(SELL_VALUES[t.rarity]||0).toLocaleString()+" GOLD")+'</button>'+(equipped?'<button type="button" class="inventory-unequip-action" data-detail-unequip>REMOVE FROM TEAM</button>':"");
 detail.querySelector("[data-toggle-unit-lock]")?.addEventListener("click",()=>toggleUnitLock(u.uid));
 detail.querySelector("[data-detail-equip]")?.addEventListener("click",()=>equipUnit(u.uid));
 detail.querySelector("[data-detail-sell]")?.addEventListener("click",()=>sellUnit(u.uid));
 detail.querySelector("[data-detail-unequip]")?.addEventListener("click",()=>unequipUnit(u.uid));
 detail.querySelector("[data-toggle-evolution]")?.addEventListener("click",()=>{evolutionExpandedUid=evolutionOpen?null:u.uid;renderUnitGrid();});
 detail.querySelector("[data-close-evolution]")?.addEventListener("click",()=>{evolutionExpandedUid=null;renderUnitGrid();});
 detail.querySelector("[data-confirm-evolve]")?.addEventListener("click",()=>evolveUnit(u.uid));
}
function renderTeamBar(){
 const bar=document.getElementById("inventory-team-slots");if(!bar)return;
 bar.innerHTML=Array.from({length:TEAM_LIMIT},(_,i)=>{
  const u=unit(state.team[i]),t=towerFor(u);
  return '<button type="button" class="inventory-team-slot '+(u?"filled rarity-"+t.rarity.toLowerCase():"empty")+'" '+(u?'data-team-remove="'+u.uid+'"':'disabled')+'><span class="inventory-team-index">0'+(i+1)+'</span>'+(u?'<span class="inventory-team-art">'+getIconMarkup(t,"",u.evolved)+'</span><strong>'+t.short+'</strong><small>'+t.rarity+'</small><span class="inventory-team-remove">×</span>':'<span class="inventory-team-plus">+</span><strong>EMPTY</strong><small>OPEN SLOT</small>')+'</button>';
 }).join("");
 bar.querySelectorAll("[data-team-remove]").forEach(b=>b.addEventListener("click",()=>unequipUnit(b.dataset.teamRemove)));
 const summary=document.getElementById("inventory-team-count");if(summary)summary.textContent=state.team.filter(Boolean).length+" / "+TEAM_LIMIT+" EQUIPPED";
}
function canSellUnit(uid){
 const u=unit(uid);if(!u||u.locked||window.isRiftboundRunActive?.()||state.team.includes(uid))return false;
 return true;
}
function sellUnit(uid){
 if(window.isRiftboundRunActive?.())return false;
 const u=unit(uid);if(!u)return false;
 if(state.team.includes(uid)){window.alert("Unequip this unit before selling it.");return false;}
 if(u.locked){window.alert("Unlock this unit before selling it.");return false;}
 const t=towerFor(u);
 const value=SELL_VALUES[t.rarity]||0;
 if((t.rarity==="LEGENDARY"||t.rarity==="MYTHIC")&&!window.confirm("Sell "+t.name+" for "+value.toLocaleString()+" gold? This cannot be undone."))return false;
 state.owned=state.owned.filter(x=>x.uid!==uid);state.walletGold+=value;
 if(selectedTraitUid===uid)selectedTraitUid=null;
 selectedUid=null;selectedSellUids.delete(uid);save();renderInventory();renderSummoning();return true;
}
function toggleUnitLock(uid){
 const u=unit(uid);if(!u)return false;
 u.locked=!u.locked;
 if(u.locked)selectedSellUids.delete(uid);
 save();renderInventory();return u.locked;
}
function bulkSellUnits(){
 if(window.isRiftboundRunActive?.())return false;
 const ids=[...selectedSellUids].filter(canSellUnit);if(!ids.length)return false;
 const total=ids.reduce((sum,uid)=>sum+(SELL_VALUES[towerFor(unit(uid)).rarity]||0),0);
 if(!window.confirm("Sell "+ids.length+" selected units for "+total.toLocaleString()+" gold? This cannot be undone."))return false;
 const removed=new Set(ids);state.owned=state.owned.filter(x=>!removed.has(x.uid));state.walletGold+=total;
 if(removed.has(selectedTraitUid))selectedTraitUid=null;
 if(removed.has(selectedUid))selectedUid=null;
 selectedSellUids.clear();bulkSellMode=false;save();renderInventory();renderSummoning();return true;
}
function updateBulkSellControls(){
 const toggle=document.getElementById("inventory-multi-sell"),sell=document.getElementById("inventory-sell-selected"),cancel=document.getElementById("inventory-cancel-sell"),rarity=document.getElementById("inventory-bulk-rarity");
 if(toggle)toggle.textContent=bulkSellMode?"SELECT UNITS TO SELL":"MULTI SELL";
 if(sell){sell.hidden=!bulkSellMode;sell.textContent="SELL SELECTED ("+selectedSellUids.size+")";sell.disabled=!selectedSellUids.size;}
 if(cancel)cancel.hidden=!bulkSellMode;
 if(rarity){rarity.hidden=!bulkSellMode;rarity.value="";}
}
function evolveUnit(uid){
 if(window.isRiftboundRunActive?.())return false;
 const u=unit(uid),t=towerFor(u);
 if(!u||!t?.evolvedImage||u.evolved)return false;
 if(state.walletGold<EVOLUTION_REQUIREMENTS.bankedGold||state.voidShards<EVOLUTION_REQUIREMENTS.voidShards||state.riftCores<EVOLUTION_REQUIREMENTS.riftCores){window.alert("You need 15,000 banked gold, 10 Void Shards and 3 Rift Cores to evolve Vael’Zhar.");return false;}
 if(!window.confirm("Evolve Sovereign Vael’Zhar? This consumes 15,000 banked gold, 10 Void Shards and 3 Rift Cores."))return false;
 state.walletGold-=EVOLUTION_REQUIREMENTS.bankedGold;state.voidShards-=EVOLUTION_REQUIREMENTS.voidShards;state.riftCores-=EVOLUTION_REQUIREMENTS.riftCores;
 u.evolved=true;evolutionExpandedUid=null;save();renderInventory();renderSummoning();return true;
}
function equipUnit(uid){
 const candidate=unit(uid);if(!candidate||state.team.includes(uid)||state.team.filter(Boolean).length>=TEAM_LIMIT)return;
 if(state.team.some(equippedUid=>unit(equippedUid)?.towerId===candidate.towerId)){window.alert("Your team can only equip one copy of each tower type.");return;}
 const emptySlot=state.team.findIndex(slot=>!slot);if(emptySlot<0)return;
 state.team[emptySlot]=uid;save();renderInventory();
}
function unequipUnit(uid){
 const slot=state.team.indexOf(uid);if(slot<0)return;
 state.team[slot]=null;save();renderInventory();
}
function renderWallet(){
 let tray=document.getElementById("riftbound-wallet");
 const host=document.querySelector(".hub-topbar-right");
 if(!tray&&host){tray=document.createElement("div");tray.id="riftbound-wallet";tray.className="riftbound-wallet";host.insertBefore(tray,host.firstChild);}
 if(tray)tray.innerHTML='<div class="wallet-currency gems"><span class="wallet-gem-icon">◆</span><span><small>GEMS</small><strong>'+state.gems.toLocaleString()+'</strong></span></div><div class="wallet-currency gold"><span class="wallet-gold-icon">◈</span><span><small>BANKED GOLD</small><strong>'+state.walletGold.toLocaleString()+'</strong></span></div>';
}
function awardRunCurrencies(stats,victory){
 const s=stats||{},waves=Math.max(0,Math.floor(Number(s.wavesCompleted)||0)),kills=Math.max(0,Math.floor(Number(s.enemiesKilled)||0)),bosses=Math.max(0,Math.floor(Number(s.bossesDefeated)||0));
 const gems=10+waves*3+Math.floor(kills/20)+bosses*12+(victory?50:0);
 const gold=60+waves*12+kills*2+bosses*30+(victory?120:0);
 state.gems+=gems;state.walletGold+=gold;
 save();return{gems,gold,totalGems:state.gems,totalGold:state.walletGold};
}
function traitRarityForRoll(){
 const p=window.getRiftboundTraitRollState?.()||{};
 if((p.pityMythic||0)>=499)return"MYTHIC";
 const n=Math.random()*100;let r=n<.99?"MYTHIC":n<3.99?"LEGENDARY":n<15.99?"EPIC":n<45.49?"RARE":"COMMON";
 if((p.pityLegendary||0)>=49&&r!=="MYTHIC"&&r!=="LEGENDARY")r="LEGENDARY";
 return r;
}
function chooseTraitForRarity(rarity){
 const pool=towerTraits.filter(t=>t.rarity===rarity);
 if(rarity==="MYTHIC"){
  let roll=Math.random()*.99;
  for(const trait of pool){roll-=Number(trait.chance)||0;if(roll<0)return trait;}
  return pool[pool.length-1];
 }
 return pool[Math.floor(Math.random()*pool.length)];
}
function performUnitTraitRoll(uid){
 const u=unit(uid);if(!u||!window.consumeRiftboundTraitRoll?.())return false;
 const rarity=traitRarityForRoll(),trait=chooseTraitForRarity(rarity);
 if(!trait)return false;
 u.traitId=trait.id;window.recordRiftboundTraitRarity?.(rarity);save();renderTowerTraitHall();renderInventory();return true;
}
function requestUnitTraitRoll(uid){
 const u=unit(uid);if(!u||window.isRiftboundRunActive?.())return;
 const current=towerTraitById[u.traitId];
 if(current&&(current.rarity==="LEGENDARY"||current.rarity==="MYTHIC")&&!state.skipTraitConfirmIds.includes(current.id)){
  const overlay=document.createElement("div");overlay.className="trait-confirm-overlay";
  overlay.innerHTML='<div class="trait-confirm-card"><p class="prep-eyebrow">IMPORTANT · RARE TRAIT PROTECTED</p><h2>REPLACE '+current.name.toUpperCase()+'?</h2><p>Rolling again may replace this '+current.rarity.toLowerCase()+' trait with a lower rarity. One trait token will be spent.</p><div class="trait-confirm-actions"><button type="button" class="trait-confirm-keep">KEEP TRAIT</button><button type="button" class="trait-confirm-equip">CONFIRM ROLL</button></div></div>';
  document.body.appendChild(overlay);overlay.querySelector(".trait-confirm-keep").addEventListener("click",()=>overlay.remove());
  overlay.querySelector(".trait-confirm-equip").addEventListener("click",()=>{overlay.remove();performUnitTraitRoll(uid);});return;
 }
 performUnitTraitRoll(uid);
}

function getTraitEffectsForTower(trait,towerId){
 const source=trait?.effects||{};
 if(towerId==="bank"||towerId==="skyscraper")return trait?.id==="gilded"?{income:source.income||0}:{};
 if(trait?.id==="gilded")return {};
 const mapped={};
 if(source.damage)mapped[towerId==="goblin-camp"?"goblinDamage":"damage"]=source.damage;
 if(source.range&&towerId!=="goblin-camp")mapped.range=source.range;
 if(source.attackSpeed)mapped[towerId==="goblin-camp"?"summonSpeed":"attackSpeed"]=source.attackSpeed;
 if(source.placementBonus)mapped.placementBonus=source.placementBonus;
 return mapped;
}
function traitEffectSummary(trait,towerId){
 const e=getTraitEffectsForTower(trait,towerId),labels={damage:"damage",range:"range",attackSpeed:"attack speed",income:"wave income",goblinDamage:"goblin damage",goblinHealth:"goblin HP",summonSpeed:"summon speed",placementBonus:"extra placement"};
 return Object.entries(e).map(([key,value])=>key==="summonCountBonus"?"+"+value+" max goblins":key==="placementBonus"?"+"+value+" tower placement"+(value===1?"":"s"):(value>=0?"+":"")+Math.round(value*100)+"% "+(labels[key]||key)).join(" · ")||"No additional effect";
}
function traitChanceLabel(trait){
 if(trait.rarity==="MYTHIC")return (Number(trait.chance)||0).toFixed(3).replace(/0+$/,"").replace(/\.$/,"")+"%";
 const totals={COMMON:54.51,RARE:29.5,EPIC:12,LEGENDARY:3};
 const counts={COMMON:5,RARE:4,EPIC:3,LEGENDARY:3};
 return ((totals[trait.rarity]||0)/(counts[trait.rarity]||1)).toFixed(3).replace(/0+$/,"").replace(/\.$/,"")+"%";
}
function traitIndexEffectsMarkup(trait){
 const labels={damage:"damage",range:"range",attackSpeed:"attack speed",income:"wave income",placementBonus:"extra placement"};
 return Object.entries(trait.effects||{}).map(([key,value])=>'<span class="trait-index-effect-line">'+(key==="placementBonus"?"+"+value+" placement":(value>=0?"+":"")+Math.round(value*100)+"% "+(labels[key]||key))+'</span>').join("")||'<span class="trait-index-effect-line">No stat bonus</span>';
}
function renderTowerTraitHall(){
 const root=document.getElementById("trait-collection");if(!root)return;
 const p=window.getRiftboundTraitRollState?.()||{rolls:0,pityLegendary:0,pityMythic:0,totalRolls:0};
 if(!unit(selectedTraitUid))selectedTraitUid=null;
 const chosen=unit(selectedTraitUid),tower=towerFor(chosen),active=chosen&&towerTraitById[chosen.traitId],units=sortTraitPickerUnits(state.owned);
 root.innerHTML='<div class="trait-heading"><div><p class="prep-eyebrow">THE RIFTBOUND TRAIT HALL</p><h2>TRAIT SUMMONING HALL</h2><p>Select an owned tower, then summon a trait for that individual copy.</p></div><span>PER-UNIT TRAITS · 18 DISCOVERABLE</span></div><div class="tower-trait-overview"><div><strong>'+p.rolls+'</strong><span>TRAIT TOKENS</span></div></div><div class="trait-summon-layout tower-trait-summon-layout"><section class="trait-summon-stage"><div class="trait-stage-top"><span>UNIT TRAIT CHAMBER</span><span>'+(window.isRiftboundRunActive?.()?'EXPEDITION ACTIVE':'SANCTUM READY')+'</span></div><div class="tower-trait-selected">'+(tower?'<div class="tower-trait-selected-art">'+getIconMarkup(tower,"",chosen.evolved)+(active?getTraitIconMarkup(active,"trait-model-badge"):"")+'</div><div><small>'+tower.rarity+' · UNIT #'+chosen.uid.replace("unit-","")+'</small><h3>'+tower.name+'</h3><p>'+tower.role+'</p></div>':'<div class="tower-trait-selected-placeholder">♜</div><div><small>NO UNIT SELECTED</small><h3>CHOOSE YOUR TOWER</h3><p>Select an owned copy to begin.</p></div>')+'</div><div class="tower-trait-slot-wrap"><p class="prep-eyebrow">PERSONAL TRAIT SLOT</p>'+(active?'<div class="trait-slot-filled"><span class="trait-slot-symbol">'+getTraitIconMarkup(active)+'</span><div><small>'+active.rarity+' TRAIT</small><strong>'+active.name+'</strong><em>'+traitEffectSummary(active,tower.id)+'</em></div><button type="button" id="trait-unit-picker">CHANGE TOWER</button></div>':'<button type="button" class="trait-empty-slot" id="trait-unit-picker"><span>✧</span><strong>'+(tower?'NO TRAIT ASSIGNED':'SELECT A UNIT')+'</strong><small>CLICK TO CHOOSE OR CHANGE TOWER</small><b class="trait-slot-plus">+</b></button>')+'</div><div class="trait-stage-actions"><button type="button" id="trait-open-index">✧ OPEN TRAIT INDEX</button><span>Each duplicate keeps its own trait.</span></div></section><aside class="trait-roll-panel"><p class="prep-eyebrow">SUMMONING RITES</p><h3>RIFT ROLLS</h3><div class="trait-roll-count"><strong>'+p.rolls+'</strong><span>AVAILABLE TOKENS</span></div><button type="button" id="tower-trait-roll" '+(!chosen||p.rolls<1||window.isRiftboundRunActive?.()?'disabled':'')+'>'+(active?'✦ REROLL TRAIT · 1 TOKEN':'✦ ROLL TRAIT · 1 TOKEN')+'</button><p class="trait-roll-lock">'+(!chosen?'Choose a tower before rolling.':p.rolls<1?'You need a trait token.':'Only '+tower.name+' #'+chosen.uid.replace("unit-","")+' will receive this trait.')+'</p><div class="trait-pity-block"><div class="trait-pity-heading"><span>LEGENDARY PITY</span><strong>'+p.pityLegendary+' / 50</strong></div><div class="trait-pity-track"><i style="width:'+(p.pityLegendary/50*100)+'%"></i></div><small>Legendary or Mythic guaranteed by roll 50</small></div><div class="trait-pity-block mythic-pity"><div class="trait-pity-heading"><span>MYTHIC PITY</span><strong>'+p.pityMythic.toLocaleString()+' / 500</strong></div><div class="trait-pity-track"><i style="width:'+(p.pityMythic/500*100)+'%"></i></div><small>Mythic guaranteed by roll 500</small></div><div class="trait-roll-total"><span>TOTAL ROLLS USED</span><strong>'+p.totalRolls.toLocaleString()+'</strong></div></aside></div><div class="trait-index-overlay" id="tower-trait-archive" hidden><section class="trait-index-panel" role="dialog" aria-modal="true" aria-labelledby="trait-index-title"><div class="trait-index-heading"><div><p class="prep-eyebrow">TRAIT ARCHIVE · 18 DISCOVERABLE</p><h3 id="trait-index-title">TRAIT INDEX</h3><p>Global stat bonuses are the same for every eligible combat unit. Economy units only benefit from GILDED.</p></div><button type="button" id="trait-close-archive">CLOSE</button></div><div class="tower-trait-index">'+towerTraits.map(x=>'<article class="tower-trait-index-card rarity-'+x.rarity.toLowerCase()+'"><span class="trait-index-icon">'+getTraitIconMarkup(x)+'</span><div class="trait-index-card-main"><div class="trait-index-card-title"><strong>'+x.name+'</strong><small class="trait-rarity-label">'+x.rarity+'</small><b class="trait-chance-label">'+traitChanceLabel(x)+'</b></div><p class="trait-index-effects">'+traitIndexEffectsMarkup(x)+'</p></div>'+(x.rarity==="LEGENDARY"||x.rarity==="MYTHIC"?'<button type="button" class="trait-skip-confirm '+(state.skipTraitConfirmIds.includes(x.id)?"is-enabled":"")+'" data-skip-trait-confirm="'+x.id+'" aria-pressed="'+state.skipTraitConfirmIds.includes(x.id)+'">'+(state.skipTraitConfirmIds.includes(x.id)?"CONFIRM SKIPPED":"SKIP CONFIRM")+'</button>':'')+'</article>').join('')+'</div></section></div><div class="trait-unit-picker-overlay" id="trait-unit-picker-overlay" hidden><div class="trait-unit-picker-card" role="dialog" aria-modal="true"><div class="trait-index-heading"><div><p class="prep-eyebrow">SELECT A UNIT</p><h3>CHOOSE YOUR TOWER</h3><p>Select the exact copy to receive the trait. Sorted: MYTHIC → LEGENDARY → EPIC → RARE.</p></div><button type="button" id="trait-picker-close">CLOSE</button></div><div class="trait-unit-picker-grid">'+(units.length?units.map(u=>{const x=towerFor(u),rank=Object.prototype.hasOwnProperty.call(rarityOrder,x.rarity)?rarityOrder[x.rarity]:99,tr=towerTraitById[u.traitId];return '<button type="button" class="trait-unit-choice" style="order:'+rank+'" data-rarity-rank="'+rank+'" data-trait-unit="'+u.uid+'"><span class="trait-unit-choice-art">'+getIconMarkup(x,"",u.evolved)+(tr?getTraitIconMarkup(tr,"unit-trait-badge"):"")+'</span><span><strong>'+x.name+'</strong><small>'+x.rarity+' · #'+u.uid.replace("unit-","")+'</small><em>'+(tr?tr.name:'EMPTY TRAIT SLOT')+'</em></span></button>';}).join(''):'<p class="trait-picker-empty">You do not own any towers yet.</p>')+'</div></div></div>';
 root.querySelector("#trait-unit-picker")?.addEventListener("click",()=>root.querySelector("#trait-unit-picker-overlay").hidden=false);
 root.querySelector("#trait-open-index")?.addEventListener("click",()=>{root.querySelector("#tower-trait-archive").hidden=false;});
 root.querySelector("#trait-close-archive")?.addEventListener("click",()=>root.querySelector("#tower-trait-archive").hidden=true);
 root.querySelector("#tower-trait-archive")?.addEventListener("click",e=>{if(e.target.id==="tower-trait-archive")e.currentTarget.hidden=true;});
 root.querySelectorAll("[data-skip-trait-confirm]").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.skipTraitConfirm;state.skipTraitConfirmIds=state.skipTraitConfirmIds.includes(id)?state.skipTraitConfirmIds.filter(x=>x!==id):[...state.skipTraitConfirmIds,id];save();renderTowerTraitHall();root.querySelector("#tower-trait-archive").hidden=false;}));
 root.querySelector("#trait-picker-close")?.addEventListener("click",()=>root.querySelector("#trait-unit-picker-overlay").hidden=true);
 root.querySelectorAll("[data-trait-unit]").forEach(b=>b.addEventListener("click",()=>{selectedTraitUid=b.dataset.traitUnit;renderTowerTraitHall();}));
 root.querySelector("#tower-trait-roll")?.addEventListener("click",()=>requestUnitTraitRoll(selectedTraitUid));
}
window.renderRiftboundTowerTraitHall=renderTowerTraitHall;
let activeInventoryTab="units",selectedItemId="gems",itemSearch="";
const inventoryItemData=()=>{
 const rolls=window.getRiftboundTraitRollState?.().rolls||0;
 return [
  {id:"gems",name:"Gems",type:"PREMIUM CURRENCY",icon:"◆",amount:state.gems,description:"Used to summon new units from the Riftbound banner.",accent:"gems"},
  {id:"gold",name:"Banked Gold",type:"KINGDOM CURRENCY",icon:"◈",amount:state.walletGold,description:"Permanent gold stored in your account. Used for unit evolution and future kingdom systems.",accent:"gold"},
  {id:"trait-rolls",name:"Trait Rerolls",type:"SUMMONING TOKEN",icon:"✧",amount:rolls,description:"Spend one token to roll a new trait for the selected individual unit.",accent:"traits"},
  {id:"void-shards",name:"Void Shards",type:"RAID MATERIAL",icon:'<img src="assets/items/void-shard.svg" alt="">',amount:state.voidShards,description:"Rare fragments recovered from Shardfall Pass. Required to evolve Sovereign Vael’Zhar.",accent:"shards"},
  {id:"rift-cores",name:"Rift Cores",type:"RAID MATERIAL",icon:'<img src="assets/items/rift-core.svg" alt="">',amount:state.riftCores,description:"Unstable cores recovered from Core of Ruin. Required to evolve Sovereign Vael’Zhar.",accent:"cores"}
 ];
};
function renderItemInventory(root,tabs){
 const items=inventoryItemData().filter(item=>!itemSearch||item.name.toLowerCase().includes(itemSearch.toLowerCase())||item.type.toLowerCase().includes(itemSearch.toLowerCase()));
 if(!items.some(x=>x.id===selectedItemId))selectedItemId=items[0]?.id||"gems";
 const selected=inventoryItemData().find(x=>x.id===selectedItemId);
 root.innerHTML=tabs+'<div class="inventory-heading"><div><p class="prep-eyebrow">ROYAL ARMOURY · ACCOUNT ITEMS</p><h2>YOUR ITEMS</h2><p>Permanent currencies and tokens held in your account.</p></div><div class="inventory-heading-count"><strong>5 ITEMS</strong><span>IN YOUR COLLECTION</span></div></div><div class="inventory-toolbar item-inventory-toolbar"><label class="inventory-search"><span>⌕</span><input id="inventory-item-search" type="search" placeholder="Search your items..." value="'+itemSearch.replace(/"/g,"&quot;")+'"></label><span class="item-inventory-note">ACCOUNT-WIDE BALANCES</span></div><div class="inventory-workspace item-inventory-workspace"><div id="inventory-item-grid" class="inventory-item-grid">'+(items.length?items.map(item=>'<button type="button" class="inventory-item-card '+(selectedItemId===item.id?"selected":"")+' item-'+item.accent+'" data-select-item="'+item.id+'"><span class="inventory-item-type">'+item.type+'</span><span class="inventory-item-art">'+item.icon+'</span><strong>'+item.name+'</strong><b>'+Number(item.amount).toLocaleString()+'</b><small>OWNED</small></button>').join(""):'<div class="inventory-empty"><strong>NO ITEMS FOUND</strong><p>Try a different search.</p></div>')+'</div><aside class="inventory-item-detail">'+(selected?'<span class="inventory-item-detail-art item-'+selected.accent+'">'+selected.icon+'</span><p class="prep-eyebrow">'+selected.type+'</p><h3>'+selected.name+'</h3><strong class="inventory-item-amount">'+Number(selected.amount).toLocaleString()+'</strong><p class="inventory-detail-description">'+selected.description+'</p><div class="inventory-detail-meta"><span>ITEM STATUS</span><strong>AVAILABLE</strong></div><div class="inventory-detail-meta"><span>ITEM TYPE</span><strong>'+selected.type+'</strong></div>':'<div class="inventory-detail-empty"><strong>SELECT AN ITEM</strong></div>')+'</aside></div>';
 root.querySelectorAll("[data-inventory-tab]").forEach(button=>button.addEventListener("click",()=>{activeInventoryTab=button.dataset.inventoryTab;renderInventory();}));
 root.querySelector("#inventory-item-search")?.addEventListener("input",event=>{itemSearch=event.target.value;renderItemInventory(root,tabs);});
 root.querySelectorAll("[data-select-item]").forEach(button=>button.addEventListener("click",()=>{selectedItemId=button.dataset.selectItem;renderItemInventory(root,tabs);}));
}
function renderTowerIndex(root,tabs){
 const query=(document.getElementById("tower-index-search")?.value||"").trim().toLowerCase();
 const indexRarityOrder={MYTHIC:0,LEGENDARY:1,EPIC:2,RARE:3};
 const towers=catalogue.filter(t=>!query||t.name.toLowerCase().includes(query)||t.tags.some(tag=>tag.toLowerCase().includes(query))||t.rarity.toLowerCase().includes(query)).sort((a,b)=>indexRarityOrder[a.rarity]-indexRarityOrder[b.rarity]);
 root.innerHTML=tabs+'<div class="inventory-heading"><div><p class="prep-eyebrow">ROYAL ARMOURY · TOWER DIRECTORY</p><h2>TOWER INDEX</h2><p>Every tower currently in Riftbound, with its classification tags. Tags determine which future draft cards can affect each tower.</p></div><div class="inventory-heading-count"><strong>'+catalogue.length+' TOWERS</strong><span>COMPLETE CATALOGUE</span></div></div><div class="inventory-toolbar tower-index-toolbar"><label class="inventory-search"><span>⌕</span><input id="tower-index-search" type="search" placeholder="Search towers or tags..." value="'+query.replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'"></label><span class="item-inventory-note">TAGS USED BY THE CARD SYSTEM</span></div><div class="tower-index-grid">'+(towers.length?towers.map(t=>'<article class="tower-index-card rarity-'+t.rarity.toLowerCase()+'"><div class="tower-index-card-top"><span class="tower-index-rarity">'+t.rarity+'</span><span class="tower-index-id">'+t.id.toUpperCase()+'</span></div><h3>'+t.name+'</h3><p>'+t.role+'</p><div class="tower-index-tags">'+t.tags.map(tag=>'<span>'+tag+'</span>').join("")+'</div></article>').join(""):'<div class="inventory-empty"><strong>NO TOWERS FOUND</strong><p>Try another tower name or tag.</p></div>')+'</div>';
 root.querySelectorAll("[data-inventory-tab]").forEach(button=>button.addEventListener("click",()=>{activeInventoryTab=button.dataset.inventoryTab;renderInventory();}));
 root.querySelector("#tower-index-search")?.addEventListener("input",()=>renderTowerIndex(root,tabs));
}
function renderInventory(){
 const root=document.getElementById("tower-inventory");if(!root)return;
 const tabs='<nav class="inventory-tabs" aria-label="Inventory category"><button type="button" data-inventory-tab="units" class="'+(activeInventoryTab==="units"?"active":"")+'" aria-pressed="'+(activeInventoryTab==="units")+'">INVENTORY</button><button type="button" data-inventory-tab="items" class="'+(activeInventoryTab==="items"?"active":"")+'" aria-pressed="'+(activeInventoryTab==="items")+'">ITEMS</button><button type="button" data-inventory-tab="index" class="'+(activeInventoryTab==="index"?"active":"")+'" aria-pressed="'+(activeInventoryTab==="index")+'">INDEX</button></nav>';
 if(activeInventoryTab==="items"){renderItemInventory(root,tabs);return;}
 if(activeInventoryTab==="index"){renderTowerIndex(root,tabs);return;}
 root.innerHTML=tabs+'<div class="inventory-heading"><div><p class="prep-eyebrow">ROYAL ARMOURY · UNIT MANAGEMENT</p><h2>YOUR UNITS</h2><p>Manage your collection and prepare the six defenders for your next expedition.</p></div><div class="inventory-heading-count"><strong id="inventory-total-count">'+state.owned.length+' UNITS</strong><span>IN YOUR COLLECTION</span></div></div><div class="inventory-toolbar"><label class="inventory-search"><span>⌕</span><input id="inventory-search" type="search" placeholder="Search your units..." value="'+searchText.replace(/"/g,"&quot;")+'"></label><label class="inventory-filter"><span>RARITY</span><select id="inventory-rarity"><option value="ALL">ALL RARITIES</option><option>MYTHIC</option><option>LEGENDARY</option><option>EPIC</option><option>RARE</option></select></label><label class="inventory-filter"><span>SORT BY</span><select id="inventory-sort"><option value="rarity">RARITY</option><option value="recent">RECENT</option><option value="name">NAME</option></select></label><div class="inventory-bulk-actions"><button type="button" id="inventory-multi-sell">MULTI SELL</button><select id="inventory-bulk-rarity" aria-label="Select all units by rarity" hidden><option value="">SELECT RARITY</option><option value="MYTHIC">ALL MYTHIC</option><option value="LEGENDARY">ALL LEGENDARY</option><option value="EPIC">ALL EPIC</option><option value="RARE">ALL RARE</option></select><button type="button" id="inventory-sell-selected" hidden disabled>SELL SELECTED (0)</button><button type="button" id="inventory-cancel-sell" hidden>CANCEL</button></div></div><div class="inventory-workspace"><div id="inventory-unit-grid" class="inventory-unit-grid"></div><aside id="inventory-unit-detail" class="inventory-unit-detail"></aside></div><section class="inventory-loadout"><div class="inventory-loadout-heading"><div><p class="prep-eyebrow">EXPEDITION LOADOUT</p><h3>YOUR EQUIPPED TEAM</h3></div><strong id="inventory-team-count">'+state.team.filter(Boolean).length+' / '+TEAM_LIMIT+' EQUIPPED</strong></div><p class="inventory-loadout-hint">Select a unit above and equip it. Select an occupied slot below to remove it. Duplicate units can each occupy their own slot.</p><div id="inventory-team-slots" class="inventory-team-slots"></div></section>';
 root.querySelectorAll("[data-inventory-tab]").forEach(button=>button.addEventListener("click",()=>{activeInventoryTab=button.dataset.inventoryTab;renderInventory();}));
 const rarity=document.getElementById("inventory-rarity"),sort=document.getElementById("inventory-sort");
 rarity.value=rarityFilter;sort.value=sortMode;
 document.getElementById("inventory-search").addEventListener("input",e=>{searchText=e.target.value;renderUnitGrid();});
 rarity.addEventListener("change",e=>{rarityFilter=e.target.value;renderUnitGrid();});
 sort.addEventListener("change",e=>{sortMode=e.target.value;renderUnitGrid();});
 document.getElementById("inventory-multi-sell").addEventListener("click",()=>{bulkSellMode=!bulkSellMode;selectedSellUids.clear();renderUnitGrid();updateBulkSellControls();});
 document.getElementById("inventory-bulk-rarity").addEventListener("change",e=>{const rarity=e.target.value;e.target.value="";if(rarity)selectAllUnitsOfRarity(rarity);});
 document.getElementById("inventory-sell-selected").addEventListener("click",bulkSellUnits);
 document.getElementById("inventory-cancel-sell").addEventListener("click",()=>{bulkSellMode=false;selectedSellUids.clear();renderUnitGrid();updateBulkSellControls();});
 renderUnitGrid();renderTeamBar();
}
function refreshItemInventory(){
 const root=document.getElementById("tower-inventory");
 if(root&&activeInventoryTab==="items")renderItemInventory(root,root.querySelector(".inventory-tabs")?.outerHTML||"");
}
function chooseRarity(){
 if(state.pityMythic>=249)return"MYTHIC";
 if(state.pityLegendary>=49)return"LEGENDARY";
 const n=Math.random()*100;return n<1?"MYTHIC":n<8?"LEGENDARY":n<30?"EPIC":"RARE";
}
function summonOne(){
 const rarity=chooseRarity(),pool=catalogue.filter(t=>t.rarity===rarity&&t.id!=="vael-zhar");
 let tower;
 if(rarity==="MYTHIC"){
  const featured=getHourlyFeaturedMythic(),alternatives=pool.filter(t=>t.id!==featured?.id);
  tower=featured&&Math.random()<0.5?featured:alternatives.length?alternatives[Math.floor(Math.random()*alternatives.length)]:pool[Math.floor(Math.random()*pool.length)];
 }else tower=pool[Math.floor(Math.random()*pool.length)];
 const created={uid:"unit-"+state.nextUnitId++,towerId:tower.id};state.totalSummons++;
 const autoSold=state.autoSell.rarities.includes(rarity);
 if(autoSold)state.walletGold+=SELL_VALUES[rarity]||0;else state.owned.push(created);
 state.pityMythic=rarity==="MYTHIC"?0:Math.min(249,state.pityMythic+1);
 state.pityLegendary=(rarity==="LEGENDARY"||rarity==="MYTHIC")?0:Math.min(49,state.pityLegendary+1);
 return autoSold?{unit:null,tower,sold:true,gold:SELL_VALUES[rarity]||0}:{unit:created,tower,sold:false,gold:0};
}
window.riftboundPerformTutorialSummon=function(){
 if(state.tutorialSummonClaimed){
  const existing=unit(state.tutorialSummonUnitUid);
  const tower=existing?towerFor(existing):null;
  if(existing&&tower)return{unit:{...existing},name:tower.name,rarity:tower.rarity,alreadyClaimed:true};
  // Older guest profiles could mark the tutorial summon as claimed while
  // normalize() removed its reserved unit-1/2/3 identifier. Recover it once.
  state.tutorialSummonClaimed=false;state.tutorialSummonUnitUid=null;state.nextUnitId=Math.max(4,state.nextUnitId||4);
 }
 const pool=catalogue.filter(t=>t.rarity==="RARE"&&t.id!=="vael-zhar");
 if(!pool.length)return null;
 const tower=pool[Math.floor(Math.random()*pool.length)];
 const created={uid:"unit-"+state.nextUnitId++,towerId:tower.id};
 state.owned.push(created);
 state.tutorialSummonClaimed=true;
 state.tutorialSummonUnitUid=created.uid;
 save();renderInventory();renderSummoning();
 showSummonAnimation([{unit:created,tower,sold:false,gold:0}]);
 return{unit:{...created},name:tower.name,rarity:tower.rarity};
};
function summon(count){
 if(window.isRiftboundRunActive?.())return;
 const cost=count===10?SUMMON_COSTS.ten:SUMMON_COSTS.single;
 if(state.gems<cost)return;
 state.gems-=cost;
 lastResults=Array.from({length:count},summonOne);save();renderSummoning();renderInventory();showSummonAnimation(lastResults);
}
function showSummonAnimation(results){
 if(window.riftboundSettings?.skipSummonAnimation)return;
 if(typeof window.riftboundShowRiftTear==="function")window.riftboundShowRiftTear(results);
 else window.riftboundPlayCommanderSfx?.("summon-open");
}

function escapeSummonText(value){
 return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function getFeaturedMythics(){
 return catalogue.filter(t=>String(t.rarity||"").toLowerCase()==="mythic"&&t.id!=="vael-zhar");
}
function getHourlyFeaturedMythic(now=Date.now()){
 const mythics=getFeaturedMythics();
 if(!mythics.length)return null;
 const hourIndex=Math.floor(now/3600000);
 return mythics[hourIndex%mythics.length];
}
function summonFeaturedMarkup(tower){
 if(!tower)return "";
 const name=escapeSummonText(tower.name||tower.short||"Unknown Mythic");
 const image=String(tower.image||"").trim();
 const icon=escapeSummonText(tower.icon||"");
 return '<div class="summon-featured" data-featured-id="'+escapeSummonText(tower.id)+'"><div class="summon-featured-frame"><span class="summon-featured-ribbon">FEATURED</span><div class="summon-featured-art">'+(image?'<img class="summon-featured-image" src="'+escapeSummonText(image)+'" alt="'+name+'" loading="lazy" decoding="async">':'')+'<span class="summon-featured-icon" '+(image||!icon?'hidden':'')+'>'+icon+'</span><span class="summon-featured-fallback" '+(image||icon?'hidden':'')+'>R</span></div></div><div class="summon-featured-meta"><strong>'+name+'</strong><span>MYTHIC</span></div></div>';
}
function summonRosterMarkup(featured){
 if(!catalogue.length)return '<p class="summon-roster-empty">The tower roster is currently empty.</p>';
 const groups=["MYTHIC","LEGENDARY","EPIC","RARE"];
 return groups.map(rarity=>{
  const towers=catalogue.filter(t=>String(t.rarity||"").toUpperCase()===rarity);
  if(!towers.length)return "";
  return '<section class="summon-roster-group"><h4 class="rarity-'+rarity.toLowerCase()+'">'+rarity+'</h4><div class="summon-roster-grid">'+towers.map(t=>{
   const owned=state.owned.some(u=>u.towerId===t.id),isFeatured=featured?.id===t.id;
   return '<article class="summon-roster-unit rarity-'+rarity.toLowerCase()+(owned?'':' is-unowned')+(isFeatured?' is-featured':'')+'"><div class="summon-roster-art">'+getIconMarkup(t,"summon-roster-model")+'</div><strong>'+escapeSummonText(t.name||t.short||"Unknown Unit")+'</strong><small>'+rarity+'</small>'+(isFeatured?'<b class="summon-roster-featured">FEATURED</b>':'')+'</article>';
  }).join("")+'</div></section>';
 }).join("");
}
function updateSummonFeatured(root,featured){
 const panel=root.querySelector("#summon-featured-panel");
 if(panel)panel.innerHTML=summonFeaturedMarkup(featured);
 const roster=root.querySelector("#summon-roster-content");
 if(roster)roster.innerHTML=summonRosterMarkup(featured);
 const modal=root.querySelector("#summon-roster-modal");
 if(modal)modal.setAttribute("aria-label",featured?"Tower roster. Featured Mythic: "+featured.name:"Tower roster");
 const image=panel?.querySelector(".summon-featured-image");
 if(image){
  image.addEventListener("error",()=>{
   image.hidden=true;
   const icon=image.parentElement.querySelector(".summon-featured-icon");
   const fallback=image.parentElement.querySelector(".summon-featured-fallback");
   if(icon&&icon.textContent.trim())icon.hidden=false;
   else if(fallback)fallback.hidden=false;
  },{once:true});
 }
}
function formatFeaturedCountdown(now=Date.now()){
 const remaining=Math.max(0,3600000-(now%3600000));
 const totalSeconds=Math.floor(remaining/1000);
 const minutes=String(Math.floor(totalSeconds/60)).padStart(2,"0");
 const seconds=String(totalSeconds%60).padStart(2,"0");
 return minutes+":"+seconds;
}
function renderSummoning(){
 const root=document.getElementById("tower-summoning");if(!root)return;
 if(summonFeaturedTimer){clearInterval(summonFeaturedTimer);summonFeaturedTimer=null;}
 const featured=getHourlyFeaturedMythic();
 const hasFeatured=!!featured;
 const costs=SUMMON_COSTS;
 const results="";
 const rateColors={RARE:"#4DA3FF",EPIC:"#B866FF",LEGENDARY:"#FFD34D",MYTHIC:"#FF3B4D"};
 root.innerHTML='<div class="tower-page-heading"><div><p class="prep-eyebrow">THE RIFTBOUND SUMMONING GATE</p><h2>SUMMON TOWERS</h2><p>Call new defenders from beyond the Rift and expand your royal armoury.</p></div><div class="tower-collection-count"><strong>'+state.totalSummons.toLocaleString()+'</strong><span>TOTAL SUMMONS</span></div></div><section class="summon-banner'+(hasFeatured?'':' summon-banner-no-feature')+'">'+(hasFeatured?'<div class="summon-featured-column"><div id="summon-featured-panel">'+summonFeaturedMarkup(featured)+'</div><p class="summon-featured-countdown">Changes in <strong id="summon-featured-countdown">'+formatFeaturedCountdown()+'</strong></p></div>':'')+'<div class="summon-banner-copy"><p class="prep-eyebrow">RIFT PORTAL · FOUNDERS BANNER</p><h3>CALL OF THE KINGDOM</h3><p class="summon-description"><span>Summon defenders to strengthen your armoury.</span><span>Single: '+costs.single+' gems · Ten: '+costs.ten+' gems.</span></p><div class="summon-odds">'+rarityOdds.map(o=>'<div class="rarity-'+o.rarity.toLowerCase()+'" style="--summon-rarity-color:'+rateColors[o.rarity]+'"><span>'+o.rarity+'</span><strong>'+o.chance+'%</strong></div>').join("")+'</div><button type="button" class="summon-view-all" id="summon-view-all">VIEW ALL UNITS</button><div class="summon-actions"><button type="button" data-summon="1">SUMMON ×1 <small>'+costs.single+' GEMS</small></button><button type="button" data-summon="10">SUMMON ×10 <small>'+costs.ten+' GEMS</small></button></div><small class="summon-disclaimer">Every summon adds a separate unit copy.</small></div></section><section class="summon-auto-sell"><button type="button" class="summon-auto-sell-trigger" id="summon-auto-sell-toggle" aria-expanded="false"><span><small>SUMMON SETTINGS</small><strong>⚒ AUTO SELL</strong><em>'+(state.autoSell.rarities.length?state.autoSell.rarities.length+' RARITIES ACTIVE':'SELECT RARITIES TO AUTO SELL')+'</em></span><b>⌄</b></button><div class="summon-auto-sell-panel" id="summon-auto-sell-panel" hidden><div class="auto-sell-header"><div><p class="prep-eyebrow">AUTOMATED ARMOURY POLICY</p><h3>AUTO SELL</h3><p>Selected rarities are immediately converted into gold when summoned. Existing and equipped units are never touched.</p></div></div><div class="auto-sell-rarities">'+["RARE","EPIC","LEGENDARY","MYTHIC"].map(r=>'<label class="auto-sell-rarity rarity-'+r.toLowerCase()+'"><input type="checkbox" data-auto-sell-rarity="'+r+'" '+(state.autoSell.rarities.includes(r)?"checked":"")+'><span><b>'+r+'</b><small>SELL · '+SELL_VALUES[r].toLocaleString()+' GOLD</small></span></label>').join("")+'</div><div class="auto-sell-footer"><span>Auto-sold pulls still count toward banner pity.</span><strong>Only affects future summons</strong></div></div></section><section class="summon-pity-grid"><article class="summon-pity"><div><span>LEGENDARY PITY</span><strong>'+state.pityLegendary+' / 50</strong></div><div class="summon-pity-track"><i style="width:'+(state.pityLegendary/50*100)+'%"></i></div><small>A Legendary is guaranteed on summon 50 if one has not appeared sooner. Mythics also reset this counter.</small></article><article class="summon-pity mythic"><div><span>MYTHIC PITY</span><strong>'+state.pityMythic+' / 250</strong></div><div class="summon-pity-track"><i style="width:'+(state.pityMythic/250*100)+'%"></i></div><small>A Mythic is guaranteed on summon 250. Only a Mythic resets this counter.</small></article></section><div class="summon-roster-overlay" id="summon-roster-modal" hidden role="dialog" aria-modal="true" aria-labelledby="summon-roster-title"><section class="summon-roster-dialog"><header class="summon-roster-header"><div><p class="prep-eyebrow">ROYAL ARMOURY · COMPLETE CATALOGUE</p><h3 id="summon-roster-title">ALL UNITS</h3></div><button type="button" id="summon-roster-close">CLOSE</button></header><div class="summon-roster-content" id="summon-roster-content">'+summonRosterMarkup(featured)+'</div></section></div>'+results;
 updateSummonFeatured(root,featured);
 root.querySelectorAll("[data-summon]").forEach(b=>{const n=Number(b.dataset.summon),cost=n===10?costs.ten:costs.single;b.disabled=state.gems<cost;b.title=state.gems<cost?"You need "+cost+" gems.":"Spend "+cost+" gems.";b.addEventListener("click",()=>summon(n));});
 root.querySelector("#summon-auto-sell-toggle")?.addEventListener("click",()=>{const p=root.querySelector("#summon-auto-sell-panel"),b=root.querySelector("#summon-auto-sell-toggle");p.hidden=!p.hidden;b.setAttribute("aria-expanded",String(!p.hidden));});
 root.querySelectorAll("[data-auto-sell-rarity]").forEach(input=>input.addEventListener("change",()=>{state.autoSell.rarities=[...root.querySelectorAll("[data-auto-sell-rarity]:checked")].map(x=>x.dataset.autoSellRarity);save();renderSummoning();root.querySelector("#summon-auto-sell-panel").hidden=false;root.querySelector("#summon-auto-sell-toggle").setAttribute("aria-expanded","true");}));
 const modal=root.querySelector("#summon-roster-modal"),viewAll=root.querySelector("#summon-view-all"),closeButton=root.querySelector("#summon-roster-close");
 let previousFocus=null;
 const closeRoster=()=>{
  if(!modal||modal.hidden)return;
  modal.hidden=true;
  document.removeEventListener("keydown",onRosterKeydown);
  if(previousFocus?.isConnected)previousFocus.focus();
 };
 const onRosterKeydown=event=>{if(event.key==="Escape"){event.preventDefault();closeRoster();}};
 viewAll?.addEventListener("click",()=>{
  previousFocus=document.activeElement;
  modal.hidden=false;
  closeButton?.focus();
  document.addEventListener("keydown",onRosterKeydown);
 });
 closeButton?.addEventListener("click",closeRoster);
 modal?.addEventListener("click",event=>{if(event.target===modal)closeRoster();});
 if(hasFeatured){
  let lastMinute=Math.floor(Date.now()/60000);
  let lastHour=Math.floor(Date.now()/3600000);
  const featuredColumn=root.querySelector(".summon-featured-column");
  summonFeaturedTimer=window.setInterval(()=>{
   if(!root.isConnected||document.getElementById("hub-summoning-view")?.hidden){clearInterval(summonFeaturedTimer);summonFeaturedTimer=null;return;}
   const now=Date.now();
   const countdown=root.querySelector("#summon-featured-countdown");
   if(countdown)countdown.textContent=formatFeaturedCountdown(now);
   const minute=Math.floor(now/60000);
   if(minute!==lastMinute){
    lastMinute=minute;
    const hour=Math.floor(now/3600000);
    if(hour!==lastHour){
     lastHour=hour;
     updateSummonFeatured(root,getHourlyFeaturedMythic(now));
    }
   }
  },1000);
 }
}

window.renderRiftboundTowerInventory=renderInventory;window.renderRiftboundTowerSummoning=renderSummoning;
window.getRiftboundTowerCollectionState=()=>JSON.parse(JSON.stringify(state));
window.getRiftboundTowerTraitCatalogue=()=>towerTraits.map(t=>({...t}));
window.getRiftboundUnitTrait=function(uid){const u=unit(uid);return u?({...towerTraitById[u.traitId]||{id:null,name:"No Trait",rarity:"NONE",icon:"—",desc:"No trait assigned."}}):null;};
window.getRiftboundUnitTraitEffects=function(uid,towerId){const u=unit(uid),trait=u&&towerTraitById[u.traitId];return trait?getTraitEffectsForTower(trait,towerId):{};};
window.getRiftboundWallet=()=>({gems:state.gems,gold:state.walletGold});

window.getRiftboundRaidProgress=()=>({unlockedStage:state.raidUnlockedStage,vaelPity:state.vaelPity,clears:[...state.raidClears],voidShards:state.voidShards,riftCores:state.riftCores});
window.completeRiftboundRaid=function(stage){const n=Math.max(1,Math.min(3,Math.floor(Number(stage)||1)));if(n>state.raidUnlockedStage)return{message:"This stage is locked.",drop:""};state.raidClears[n-1]++;let drop="",message="";if(n===1){if(Math.random()<.5){const amount=1+(Math.random()<.5?1:0);state.voidShards+=amount;drop="VOID SHARDS ×"+amount;message="Shardfall cleared. "+amount+" Void Shards recovered.";}else message="Shardfall cleared. No Void Shards this time.";state.raidUnlockedStage=Math.max(2,state.raidUnlockedStage);}else if(n===2){if(Math.random()<.15){state.riftCores++;drop="RIFT CORE ×1";message="Core of Ruin cleared. A Rift Core has been secured.";}else message="Core of Ruin cleared. No Rift Core this time.";state.raidUnlockedStage=3;}else{const guaranteed=state.vaelPity>=29,won=guaranteed||Math.random()<.05;if(won){state.owned.push({uid:"unit-"+state.nextUnitId++,towerId:"vael-zhar",evolved:false});state.vaelPity=0;drop="SOVEREIGN VAEL’ZHAR";message=guaranteed?"30-CLEAR PITY · VAEL’ZHAR HAS JOINED YOUR ARMOURY.":"A 5% drop succeeded · VAEL’ZHAR HAS JOINED YOUR ARMOURY.";}else{state.vaelPity=Math.min(30,state.vaelPity+1);message="Vael’Zhar did not answer. Pity: "+state.vaelPity+" / 30.";}}save();renderInventory();renderSummoning();return{ok:true,drop,message};};

window.awardRiftboundRunCurrencies=awardRunCurrencies;
window.devRiftboundGrantCurrency=function(kind,amount){const n=Math.max(0,Math.floor(Number(amount)||0));if(kind==="gems")state.gems+=n;else if(kind==="gold")state.walletGold+=n;else return false;save();return window.getRiftboundWallet();};
window.getRiftboundTowerCatalogue=()=>catalogue.map(t=>({...t,evolvable:!!t.evolvedImage,owned:state.owned.some(u=>u.towerId===t.id),ownedCount:state.owned.filter(u=>u.towerId===t.id).length,equippedCount:state.team.filter(uid=>unit(uid)?.towerId===t.id).length}));
window.getRiftboundUnitEvolution=uid=>{const u=unit(uid);return u?{evolvable:!!towerFor(u)?.evolvedImage,evolved:!!u.evolved}:null;};
window.getRiftboundUnitTraitInfo=uid=>{const u=unit(uid),trait=u&&towerTraitById[u.traitId];return trait?{id:trait.id,name:trait.name,rarity:trait.rarity,icon:trait.icon}:null;};
window.getRiftboundTowerTeam=()=>[...new Set(state.team.filter(Boolean).map(uid=>unit(uid)?.towerId).filter(Boolean))];
window.getRiftboundTowerTeamInstances=()=>state.team.map(uid=>{const u=unit(uid);return u?{...u,tower:{...towerFor(u)}}:null;}).filter(Boolean);
window.isRiftboundTowerOwned=id=>state.owned.some(u=>u.towerId===id);
function init(){renderWallet();renderInventory();renderSummoning();renderTowerTraitHall();}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();