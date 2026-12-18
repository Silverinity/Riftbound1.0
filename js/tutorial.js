/* RIFTBOUND FIRST-TIME PLAYER TUTORIAL
 * Tutorial state is intentionally separate from Story and collection progression.
 * Discord completion is stored per account in localStorage; guest progress is session-only.
 */
(()=>{
"use strict";
const KEY="riftbound-tutorial-v1";
const root=document.createElement("div");
root.id="riftbound-tutorial";
root.className="riftbound-tutorial";
root.hidden=true;
root.innerHTML='<div class="rift-tutorial-scrim"></div><section class="rift-tutorial-card" role="dialog" aria-modal="true" aria-live="polite" aria-labelledby="rift-tutorial-title"><div class="rift-tutorial-top"><span class="rift-tutorial-kicker">RIFTBOUND · FIELD GUIDE</span><button type="button" class="rift-tutorial-skip" id="rift-tutorial-skip">SKIP TUTORIAL</button></div><div class="rift-tutorial-body"><div class="rift-tutorial-portrait" aria-hidden="true"><span>R</span></div><div class="rift-tutorial-copy"><h2 id="rift-tutorial-title">WELCOME TO RIFTBOUND</h2><p id="rift-tutorial-text"></p></div></div><div class="rift-tutorial-footer"><span id="rift-tutorial-step">INTRODUCTION</span><button type="button" id="rift-tutorial-next">CONTINUE <span aria-hidden="true">→</span></button></div></section><div class="rift-tutorial-skip-confirm" id="rift-tutorial-skip-confirm" hidden role="dialog" aria-modal="true"><section><p class="rift-tutorial-kicker">LEAVE THE FIELD GUIDE?</p><h3>Skip the tutorial?</h3><p>You can explore Riftbound on your own. The free tutorial summon will not be granted.</p><div><button type="button" id="rift-tutorial-skip-cancel">CONTINUE TUTORIAL</button><button type="button" id="rift-tutorial-skip-confirmed">SKIP TUTORIAL</button></div></section></div>';
document.addEventListener("DOMContentLoaded",()=>document.body.appendChild(root));
if(document.body)document.body.appendChild(root);
let active=false,step="welcome",highlight=null,waitFor=null,accountScope="guest",freeSummonGranted=false,summonedName="your new unit",positionFrame=0,waitingForBattleReady=false;
const $=id=>document.getElementById(id);
const battleSteps=new Set(["place-select","archer-selected","place-unit","tower-placed","start-wave","wave-started","select-placed","tower-selected","upgrade-damage","tower-upgraded","battle-ready","battle-finish","battle-won","return-lobby"]);
function scheduleDialogPosition(){
 if(positionFrame)cancelAnimationFrame(positionFrame);
 positionFrame=requestAnimationFrame(()=>{positionFrame=0;positionDialog();});
}
function positionDialog(){
 if(!active||root.hidden)return;
 const panel=root.querySelector(".rift-tutorial-card");
 if(!panel)return;
 const viewportHeight=window.visualViewport?.height||window.innerHeight;
 const margin=8;
 const compactPortrait=window.matchMedia("(max-width: 700px) and (orientation: portrait)").matches;
 const compactLandscape=window.matchMedia("(max-width: 700px) and (orientation: landscape)").matches;
 const cardLimit=compactPortrait?Math.min(210,viewportHeight*.27):compactLandscape?viewportHeight*.48:viewportHeight-16;
 panel.style.maxHeight=Math.max(96,cardLimit)+"px";
 panel.style.top="8px";
 const target=highlight&&highlight.isConnected?highlight:null;
 let top=margin;
 if(target){
  const rect=target.getBoundingClientRect();
  const above=Math.max(0,rect.top-margin);
  const below=Math.max(0,viewportHeight-rect.bottom-margin);
  const needed=panel.offsetHeight;
  const keepBattlefieldControlsClear=compactPortrait&&target.id==="battlefield";
  if(keepBattlefieldControlsClear){
   top=margin;
   panel.style.maxHeight=Math.max(120,Math.min(cardLimit,Math.max(above,120)))+"px";
  }else if(above>=needed){
   top=margin;
   panel.style.maxHeight=Math.min(cardLimit,above)+"px";
  }else if(below>=needed){
   top=rect.bottom+margin;
   panel.style.maxHeight=Math.min(cardLimit,below)+"px";
  }else if(above>=below){
   top=margin;
   panel.style.maxHeight=Math.max(96,Math.min(cardLimit,above))+"px";
  }else{
   top=rect.bottom+margin;
   panel.style.maxHeight=Math.max(96,Math.min(cardLimit,below))+"px";
  }
 }else if(!battleSteps.has(step)){
  top=Math.max(margin,viewportHeight-panel.offsetHeight-margin);
 }
 const maxTop=Math.max(margin,viewportHeight-Math.min(panel.offsetHeight,viewportHeight-2*margin)-margin);
 panel.style.top=Math.min(top,maxTop)+"px";
 root.dataset.dialogPosition=target?(top<=margin?"above-target":"below-target"):(battleSteps.has(step)?"battle-clearance":"default");
}
window.addEventListener("resize",scheduleDialogPosition,{passive:true});
window.visualViewport?.addEventListener("resize",scheduleDialogPosition,{passive:true});
const isAuthed=()=>!!window.riftboundIsDiscordAuthenticated?.();
function storageKey(){return KEY+"::"+accountScope;}
function readState(){
 try{return JSON.parse((accountScope==="guest"?sessionStorage:localStorage).getItem(storageKey())||"null")||{};}catch(_){return{};}
}
function writeState(patch={}){
 const store=accountScope==="guest"?sessionStorage:localStorage;
 try{store.setItem(storageKey(),JSON.stringify({...readState(),...patch}));}catch(e){console.warn("Could not save tutorial progress:",e);}
 if(accountScope!=="guest")window.riftboundCloudSaveProfile?.();
}
function syncScope(){
 accountScope=isAuthed()?"discord-"+String(window.riftboundGetDiscordUserId?.()||"account"):"guest";
}
function clearHighlight(){
 if(highlight)highlight.classList.remove("rift-tutorial-highlight");
 highlight=null;
 root.classList.remove("has-highlight");
}
function setHighlight(selector){
 clearHighlight();
 const target=typeof selector==="string"?document.querySelector(selector):selector;
 if(!target)return false;
 highlight=target;target.classList.add("rift-tutorial-highlight");root.classList.add("has-highlight");
 target.scrollIntoView?.({block:"nearest",inline:"nearest",behavior:"smooth"});
 return true;
}
function show({title="FIELD GUIDE",text="",label="TUTORIAL",button="CONTINUE",target=null,wait=null}){
 root.hidden=false;active=true;waitFor=wait;setHighlight(target);
 $("rift-tutorial-title").textContent=title;
 $("rift-tutorial-text").textContent=text;
 $("rift-tutorial-step").textContent=label;
 $("rift-tutorial-next").innerHTML=button+' <span aria-hidden="true">→</span>';
 $("rift-tutorial-next").hidden=!!wait;
 scheduleDialogPosition();
 writeState({step,completed:false});
}
function finishStep(nextStep){step=nextStep;writeState({step,completed:false});}
function beginBattle(){
 const saved=readState();
 const lobbySteps=["lobby-intro","open-summon","summoning-opened","free-summon","summon-revealed","open-inventory","inventory-opened","inventory-explain","complete"];
 if(saved.step&&lobbySteps.includes(saved.step)&&!saved.completed){
  window.riftboundTutorialReturnToHub?.();active=true;step=saved.step;
  if(step==="lobby-intro"){
   show({title:"THE COMMAND SANCTUM",text:"Welcome to the main lobby! This is where you'll prepare your forces, manage your collection and explore the game's other systems.",label:"6 · THE LOBBY",button:"CONTINUE"});
  }else if(step==="open-summon"){
   show({title:"DISCOVER SUMMONING",text:"You can obtain new units through Summoning. Let's open the Summoning page.",label:"7 · SUMMONING",target:'[data-hub-view="summoning"]',wait:"summoning-opened"});
  }else if(step==="summoning-opened"||step==="free-summon"){
   window.riftboundTutorialShowHubView?.("summoning");installTutorialSummonButton();
   show({title:"YOUR FIRST SUMMON",text:"Your free tutorial summon is ready. Click the free single summon button to reveal your unit.",label:"8 · FREE TUTORIAL SUMMON",target:"#riftbound-tutorial-free-summon",wait:"tutorial-summon-completed"});
  }else if(step==="summon-revealed"||step==="open-inventory"){
   window.riftboundTutorialShowHubView?.("home");
   show({title:"YOUR COLLECTION",text:"Open Inventory to see your units and manage your team.",label:"10 · INVENTORY",target:'[data-hub-view="inventory"]',wait:"inventory-opened"});
  }else if(step==="inventory-opened"||step==="inventory-explain"){
   window.riftboundTutorialShowHubView?.("inventory");
   show({title:"MANAGE YOUR UNITS",text:"This is your Inventory. Here you can view the units you've collected, equip units for expeditions and manage your collection. Equipping your new unit is optional for this tutorial.",label:"11 · INVENTORY",button:"CONTINUE"});
  }else if(step==="complete"){
   show({title:"YOUR JOURNEY BEGINS",text:"And that's everything you need to know to get started! There's much more to discover, powerful units to collect, and challenging stages waiting for you. I hope you enjoy your journey through Riftbound.\n\n- Silv",label:"TUTORIAL COMPLETE",button:"START PLAYING"});
  }
  return;
 }
 step="welcome";writeState({step,completed:false});
 waitingForBattleReady=true;
 window.startRiftboundTutorialBattle?.();
}
function next(){
 if(!active||waitFor)return;
 clearHighlight();
 switch(step){
 case"welcome":step="place-select";show({title:"PLACE YOUR FIRST UNIT",text:"You can defend your fortress by placing units along the battlefield. Select the Archer to get started.",label:"1 · UNIT PLACEMENT",target:'.tower-button[data-tower="archer"]',wait:"archer-selected"});break;
 case"archer-selected":step="place-unit";show({title:"CHOOSE A POSITION",text:"Now click an open spot on the battlefield, then confirm the placement.",label:"1 · UNIT PLACEMENT",wait:"tower-placed"});break;
 case"tower-placed":step="start-wave";show({title:"START THE WAVES",text:"Your Archer is ready. Press Start Wave to send the first enemies onto the battlefield.",label:"2 · START THE BATTLE",target:"#start-wave",wait:"wave-started"});break;
 case"wave-started":step="select-placed";show({title:"MAKE YOUR ARCHER STRONGER",text:"Your units attack enemies automatically. Select your Archer on the battlefield to open its upgrade panel.",label:"3 · TOWER UPGRADES",target:"#battlefield",wait:"tower-selected"});break;
 case"select-placed":step="upgrade-damage";show({title:"UPGRADE DAMAGE",text:"Select your Archer on the battlefield to open its upgrade panel, then choose the damage upgrade to increase its attack power.",label:"3 · TOWER UPGRADES",target:"#battlefield",wait:"tower-selected"});break;
 case"tower-selected":step="upgrade-damage";show({title:"UPGRADE DAMAGE",text:"Choose the damage upgrade to increase your Archer's attack power.",label:"3 · TOWER UPGRADES",target:'.tower-upgrade-button[data-upgrade="damage"]',wait:"tower-upgraded"});break;
 case"tower-upgraded":step="battle-ready";show({title:"YOUR TURN",text:"Great work! Your Archer is stronger. Now defeat the remaining enemies and complete the stage.",label:"4 · COMPLETE THE STAGE",button:"GOT IT"});break;
 case"battle-ready":step="battle-finish";waitFor=null;root.hidden=true;writeState({step,completed:false});break;
 case"battle-finish":step="battle-finish";show({title:"YOUR TURN",text:"Defeat the remaining enemies and complete the stage. Your field guide will be here when you need it.",label:"4 · COMPLETE THE STAGE",button:"",wait:"boss-defeated"});break;
 case"battle-won":step="return-lobby";show({title:"WELL DONE!",text:"You've completed your first stage. Let's head back to the lobby to discover the rest of Riftbound.",label:"5 · RETURN TO THE LOBBY",target:"#act-reward-continue",wait:"lobby-returned"});break;
 case"lobby-returned":step="lobby-intro";show({title:"THE COMMAND SANCTUM",text:"Welcome to the main lobby! This is where you'll prepare your forces, manage your collection and explore the game's other systems.",label:"6 · THE LOBBY",button:"CONTINUE"});break;
 case"lobby-intro":step="open-summon";show({title:"DISCOVER SUMMONING",text:"You can obtain new units through Summoning. Let's open the Summoning page.",label:"7 · SUMMONING",target:'[data-hub-view="summoning"]',wait:"summoning-opened"});break;
 case"summoning-opened":step="free-summon";installTutorialSummonButton();show({title:"YOUR FIRST SUMMON",text:"This is where you call new defenders. Your first tutorial summon is free and will not use your gems. Click the free single summon button to reveal your unit.",label:"8 · FREE TUTORIAL SUMMON",target:"#riftbound-tutorial-free-summon",wait:"tutorial-summon-completed"});break;
 case"tutorial-summon-completed":step="summon-revealed";show({title:"A NEW DEFENDER!",text:"You've obtained "+summonedName+"! Your new unit has been added to your collection. Let's find it in Inventory.",label:"9 · YOUR NEW UNIT",button:"CONTINUE"});break;
 case"summon-revealed":step="open-inventory";show({title:"YOUR COLLECTION",text:"Open Inventory to see your units and manage your team.",label:"10 · INVENTORY",target:'[data-hub-view="inventory"]',wait:"inventory-opened"});break;
 case"inventory-opened":step="inventory-explain";show({title:"MANAGE YOUR UNITS",text:"This is your Inventory. Here you can view the units you've collected, equip units for expeditions and manage your collection. Equipping your new unit is optional for this tutorial.",label:"11 · INVENTORY",button:"CONTINUE"});break;
 case"inventory-explain":step="complete";show({title:"YOUR JOURNEY BEGINS",text:"And that's everything you need to know to get started! There's much more to discover, powerful units to collect, and challenging stages waiting for you. I hope you enjoy your journey through Riftbound.\n\n- Silv",label:"TUTORIAL COMPLETE",button:"START PLAYING"});break;
 case"complete":complete();break;
 }
}
function complete(){
 clearHighlight();active=false;root.hidden=true;$("riftbound-tutorial-free-summon")?.remove();step="complete";writeState({step,completed:true,freeSummonGranted});
}
function skip(){
 $("rift-tutorial-skip-confirm").hidden=false;
}
function confirmSkip(){
 $("rift-tutorial-skip-confirm").hidden=true;
 clearHighlight();active=false;root.hidden=true;$("riftbound-tutorial-free-summon")?.remove();step="complete";writeState({step,completed:true,skipped:true,freeSummonGranted:false});
 if(!document.getElementById("game-screen")?.hidden)window.riftboundAbandonTutorialBattle?.();
 window.riftboundTutorialReturnToHub?.();
}
function event(name){if(!active||!waitFor||name!==waitFor)return;waitFor=null;clearHighlight();const map={"archer-selected":"archer-selected","tower-placed":"tower-placed","wave-started":"wave-started","tower-selected":"tower-selected","tower-upgraded":"tower-upgraded","lobby-returned":"lobby-returned","summoning-opened":"summoning-opened","tutorial-summon-completed":"tutorial-summon-completed","inventory-opened":"inventory-opened"};step=map[name]||step;next();}
function installTutorialSummonButton(){
 const page=$("tower-summoning");if(!page)return;
 let button=$("riftbound-tutorial-free-summon");
 if(!button){button=document.createElement("button");button.id="riftbound-tutorial-free-summon";button.type="button";button.className="rift-tutorial-free-summon";button.textContent="FREE TUTORIAL SUMMON · ×1";page.prepend(button);}
 button.onclick=()=>{
  const result=window.riftboundPerformTutorialSummon?.();
  if(!result?.unit)return;
  freeSummonGranted=true;summonedName=result.name||"your new unit";
  document.dispatchEvent(new CustomEvent("riftbound:tutorial-summon-completed"));
 };
}
$("rift-tutorial-next").addEventListener("click",next);
$("rift-tutorial-skip").addEventListener("click",skip);
$("rift-tutorial-skip-cancel").addEventListener("click",()=>$("rift-tutorial-skip-confirm").hidden=true);
$("rift-tutorial-skip-confirmed").addEventListener("click",confirmSkip);
document.addEventListener("riftbound:battlefield-ready",()=>{
 if(!waitingForBattleReady)return;
 waitingForBattleReady=false;
 show({title:"WELCOME TO RIFTBOUND",text:"Hello, and welcome to Riftbound! I'll be guiding you through the basics so you can get started on your journey.",label:"YOUR FIRST EXPEDITION",button:"LET'S BEGIN"});
});
document.addEventListener("riftbound:tower-selected",e=>{if(e.detail?.source==="build"&&e.detail?.type==="archer")event("archer-selected");else if((step==="select-placed"||step==="upgrade-damage")&&e.detail?.type==="archer")event("tower-selected");});
document.addEventListener("riftbound:tower-placed",e=>{if(e.detail?.type==="archer")event("tower-placed");});
document.addEventListener("riftbound:wave-started",()=>event("wave-started"));
document.addEventListener("riftbound:tower-upgraded",e=>{if(e.detail?.type==="archer"&&e.detail?.stat==="damage")event("tower-upgraded");});
document.addEventListener("riftbound:tutorial-summon-completed",()=>event("tutorial-summon-completed"));
document.addEventListener("riftbound:act-completed",()=>{if(active){clearHighlight();waitFor=null;step="battle-won";next();}});
document.addEventListener("riftbound:lobby-opened",e=>{
 const resultTitle=String(e.detail?.resultTitle||"").toUpperCase();
 if(!active||!resultTitle.includes("DEFEAT")||!battleSteps.has(step))return;
 clearHighlight();waitFor=null;step="lobby-intro";
 writeState({step,completed:false});
 show({title:"THE COMMAND SANCTUM",text:"Your first attempt didn't go as planned, but that's okay. Welcome back to the lobby! From here you can prepare your forces, manage your collection and explore the game's other systems.",label:"6 · THE LOBBY",button:"CONTINUE"});
});
document.addEventListener("riftbound:lobby-returned",()=>event("lobby-returned"));
document.addEventListener("riftbound:hub-view",e=>{
 if(e.detail?.view==="summoning")event("summoning-opened");
 if(e.detail?.view==="inventory")event("inventory-opened");
});
window.riftboundTutorialExport=function(){syncScope();return readState();};
window.riftboundTutorialImport=function(data){
 syncScope();if(!data||typeof data!=="object")return false;
 const local=readState();const merged={...data,...local,completed:!!(data.completed||local.completed)};freeSummonGranted=!!merged.freeSummonGranted;
 try{localStorage.setItem(storageKey(),JSON.stringify(merged));return true;}catch(error){console.warn("Could not restore tutorial progress:",error);return false;}
};
window.riftboundTutorialShouldStart=function(){
 syncScope();
 if(isAuthed())return !readState().completed;
 return !readState().completed;
};
window.riftboundStartTutorial=beginBattle;
window.riftboundTutorialIsActive=()=>active;
window.riftboundTutorialComplete=complete;
window.riftboundTutorialReturnFromBattle=()=>{
 clearHighlight();root.hidden=true;active=true;window.riftboundTutorialReturnToHub?.();
 document.dispatchEvent(new CustomEvent("riftbound:lobby-returned"));
};
window.riftboundTutorialMarkExistingPlayer=function(){syncScope();if(accountScope!=="guest"&&!readState().step)writeState({step:"complete",completed:true,skipped:true,legacyPlayer:true});};
})();