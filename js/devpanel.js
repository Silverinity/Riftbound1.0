/* RIFTBOUND - LOCAL DEVELOPER / DEBUG PANEL */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const panel = $("developer-panel");
  const toggle = $("dev-panel-toggle");
  const header = $("developer-panel-header");
  const feedback = $("dev-feedback");
  if (!panel || !toggle || !header) return;

  function say(message) { feedback.textContent = message; }
  function enabled() { return !!(window.riftboundSettings && window.riftboundSettings.developerMode); }
  window.updateDeveloperModeUI = function() {
    const on = enabled();
    toggle.hidden = !on;
    if (!on) panel.hidden = true;
  };
  function openPanel() {
    if (!enabled() || $("game-screen").hidden) return;
    panel.hidden = false;
    // Recalculate on every open so dragging, rotation, or a viewport change
    // cannot leave the panel partly outside the visible screen.
    const mobile = innerWidth <= 560;
    const margin = 8;
    const width = Math.max(240, Math.min(430, innerWidth - margin * 2));
    const top = Math.min(mobile ? 75 : 110, Math.max(margin, innerHeight - 160));
    panel.style.position = "fixed";
    panel.style.width = width + "px";
    panel.style.maxWidth = "calc(100vw - 16px)";
    panel.style.maxHeight = Math.max(140, innerHeight - top - margin) + "px";
    panel.style.left = Math.max(margin, innerWidth - width - (mobile ? margin : 24)) + "px";
    panel.style.right = "auto";
    panel.style.top = top + "px";
  }
  toggle.addEventListener("click", () => panel.hidden ? openPanel() : panel.hidden = true);
  $("dev-panel-close").addEventListener("click", () => panel.hidden = true);
  window.updateDeveloperModeUI();

  function active() {
    if (!enabled() || !currentRun) { say("Start a run and enable Developer Mode in Settings first."); return false; }
    return true;
  }
  function refresh() { updateGameDisplay(); drawBattlefield(); }
  function amount(id, fallback=0, max=100000000) {
    const n=Number($(id).value);
    return Number.isFinite(n) ? Math.max(0,Math.min(max,Math.floor(n))) : fallback;
  }
  document.querySelectorAll("[data-dev-gold]").forEach(button => button.addEventListener("click", () => {
    if(!active())return; currentRun.gold=Math.min(100000000,currentRun.gold+Number(button.dataset.devGold));refresh();say("Added "+button.dataset.devGold+" gold.");
  }));
  $("dev-add-gold").addEventListener("click",()=>{if(!active())return;const n=amount("dev-gold-amount");currentRun.gold=Math.min(100000000,currentRun.gold+n);refresh();say("Added "+n+" gold.");});
  $("dev-remove-gold").addEventListener("click",()=>{if(!active())return;const n=amount("dev-gold-amount");currentRun.gold=Math.max(0,currentRun.gold-n);refresh();say("Removed "+n+" gold.");});

  $("dev-grant-gems").addEventListener("click",()=>{if(!active())return;const n=amount("dev-gems-amount");const wallet=window.devRiftboundGrantCurrency?.("gems",n);if(!wallet){say("Could not grant gems. Wallet system is unavailable.");return;}say("Granted "+n.toLocaleString()+" gems. New balance: "+wallet.gems.toLocaleString()+".");});
  $("dev-grant-wallet-gold").addEventListener("click",()=>{if(!active())return;const n=amount("dev-wallet-gold-amount");const wallet=window.devRiftboundGrantCurrency?.("gold",n);if(!wallet){say("Could not grant banked gold. Wallet system is unavailable.");return;}say("Granted "+n.toLocaleString()+" banked gold. New balance: "+wallet.gold.toLocaleString()+".");});

  function clearCombat() {
    currentRun.enemies=[];currentRun.spawnBatches=[];currentRun.projectiles=[];
    currentRun.vfxParticles=[];currentRun.spectralAllies=[];currentRun.goblinUnits=[];currentRun.vaelBeams=[];
    currentRun.abilityEffects=[];currentRun.markedEnemy=null;currentRun.markedTimer=0;currentRun.vaelEclipseTimer=0;
    currentRun.waveActive=false;currentRun.waveIntervalTimer=0;
  }
  function finishDebugStage(){clearCombat();currentRun.finalized=false;currentRun.pendingCardSelection=false;currentRun._lastCountedWave=0;currentRun.currentWave=currentRun.waveLimit||15;currentRun.waveActive=true;$("card-overlay").hidden=true;$("progress-overlay").hidden=true;$("result-overlay").hidden=true;$("act-reward-overlay").hidden=true;$("campsite-screen").hidden=true;checkWaveCompletion();refresh();}
  function jumpToDebugWave(wave=5){clearCombat();currentRun.gameOver=false;currentRun.runFinished=false;currentRun.finalized=false;currentRun.pendingCardSelection=false;currentRun._lastCountedWave=0;currentRun.currentWave=Math.max(0,Math.min(currentRun.waveLimit||15,Math.floor(Number(wave)||1)-1));$("card-overlay").hidden=true;$("progress-overlay").hidden=true;$("result-overlay").hidden=true;$("act-reward-overlay").hidden=true;$("campsite-screen").hidden=true;startWave(false);startGameLoop();refresh();say("Developer control started wave "+currentRun.currentWave+".");}
  function jumpToDebugWaveFive(){jumpToDebugWave(5);}
  $("dev-skip-wave").addEventListener("click",()=>{if(!active())return;jumpToDebugWaveFive();});
  $("dev-complete-stage").addEventListener("click",()=>{if(!active())return;finishDebugStage();say("Act completed. Rewards granted.");});
  $("dev-clear-enemies").addEventListener("click",()=>{if(!active())return;const wasActive=currentRun.waveActive;clearCombat();if(wasActive){currentRun.waveActive=true;checkWaveCompletion();}refresh();say("All active enemies, queued spawns, and temporary combat effects cleared.");});
  $("dev-jump-wave").addEventListener("click",()=>{if(!active())return;jumpToDebugWave(amount("dev-wave-number",1,15));});

  $("dev-set-health").addEventListener("click",()=>{if(!active())return;currentRun.castleHealth=amount("dev-health-amount",100,1000000);currentRun.maxCastleHealth=Math.max(currentRun.maxCastleHealth,currentRun.castleHealth);if(currentRun.castleHealth>0)currentRun.gameOver=false;refresh();say("Castle HP set to "+currentRun.castleHealth+".");});
  $("dev-heal").addEventListener("click",()=>{if(!active())return;currentRun.castleHealth=currentRun.maxCastleHealth;if(currentRun.castleHealth>0)currentRun.gameOver=false;refresh();say("Castle fully restored.");});
  $("dev-invincible").addEventListener("change",e=>{if(!active())return;currentRun.devInvincible=e.target.checked;say("Invincibility "+(e.target.checked?"enabled.":"disabled."));});

  function addFreeTower(type) {
    const spots=[];for(let y=45;y<=495;y+=42)for(let x=35;x<=925;x+=42)spots.push({x,y});
    for(const p of spots){if(canBuild(p.x,p.y,false)){currentRun.towers.push({type,x:p.x,y:p.y,cooldown:0,level:1,upgrades:{damage:0,range:0,speed:0}});return true;}}
    return false;
  }
  $("dev-add-tower").addEventListener("click",()=>{if(!active())return;const type=$("dev-tower-type").value;if(addFreeTower(type)){refresh();say("Added a free "+type+" tower at the first available location.");}else say("No valid free placement location was found.");});
  $("dev-max-towers").addEventListener("click",()=>{if(!active())return;currentRun.towers.forEach(t=>{t.level=4;t.upgrades={damage:1,range:1,speed:1};t.cooldown=0;});selectedTowerEntity=null;updateTowerPanel();refresh();say("All towers set to level 4 with one of each upgrade.");});
  $("dev-reset-cooldowns").addEventListener("click",()=>{if(!active())return;currentRun.towers.forEach(t=>t.cooldown=0);refresh();say("All tower cooldowns reset.");});

  function jumpProgress(area,act) {
    clearCombat();currentRun.area=Math.max(1,Math.min(4,area));currentRun.storyAct=Math.max(1,Math.min(3,act));currentRun.story=true;currentRun.raid=null;
    currentRun.campsite=1;currentRun.stage=currentRun.storyAct;currentRun.currentWave=0;currentRun.waveLimit=15;currentRun.totalWaves=15;
    currentRun.actStartedAt=null;currentRun._lastCountedWave=0;currentRun.pendingCardSelection=false;currentRun.waveActive=false;
    const info=window.getRiftboundStoryActInfo?.(currentRun.area,currentRun.storyAct);
    if(info){currentRun.actName=info.name;currentRun.actBoss=info.boss;currentRun.encounter={id:"debug-story-"+currentRun.area+"-"+currentRun.storyAct,name:info.boss.name,kind:"BOSS",bossId:info.boss.id};}
    currentRun.gameOver=false;currentRun.runFinished=false;currentRun.finalized=false;currentRun.devInvincible=$("dev-invincible").checked;
    currentRun.cards=[];currentRun.towerDamageBonus=0;currentRun.towers=[];currentRun.goblinUnits=[];selectedTower=null;selectedTowerEntity=null;
    $("card-overlay").hidden=true;$("progress-overlay").hidden=true;$("result-overlay").hidden=true;$("act-reward-overlay").hidden=true;$("campsite-screen").hidden=true;
    updateAreaLabels();refresh();setWaveStatus("READY WHEN YOU ARE");showBattleMessage("DEVELOPER MODE · STORY ACT SELECTED");if(!gameRunning)startGameLoop();
  }
  $("dev-jump-progress").addEventListener("click",()=>{if(!active())return;jumpProgress(Number($("dev-area").value),Number($("dev-stage").value));say("Moved to the selected story and act.");});
  $("dev-all-cards").addEventListener("click",()=>{if(!active())return;["arrows","arcane","siege","greed","walls"].forEach(id=>{currentRun.cards.push(id);if(id==="walls"){currentRun.maxCastleHealth+=20;currentRun.castleHealth+=20;}});currentRun.castleHealth=Math.min(currentRun.castleHealth,currentRun.maxCastleHealth);refresh();say("Added one stack of every card, including the wall bonus.");});
  $("dev-trigger-boss").addEventListener("click",()=>{if(!active())return;const area=amount("dev-area",1,4)||1,act=amount("dev-stage",1,3)||1;jumpProgress(area,act);currentRun.currentWave=currentRun.waveLimit-1;currentRun._lastCountedWave=0;startWave(false);startGameLoop();say("Started the "+(currentRun.actName||"selected act")+" boss test.");});

  $("dev-inspect-boss").addEventListener("click",()=>{if(!active())return;const boss=currentRun.enemies.find(e=>e.isBoss);const queued=currentRun.spawnBatches.reduce((n,b)=>n+(b.queue?.length||0),0);say((boss?"BOSS HP · "+Math.max(0,Math.ceil(boss.health))+" / "+Math.ceil(boss.maxHealth):"NO ACTIVE BOSS")+" · ENEMIES "+currentRun.enemies.length+" · QUEUED "+queued+" · WAVE ACTIVE "+!!currentRun.waveActive+" · LOOP "+!!gameRunning+" · PROJECTILES "+currentRun.projectiles.length+" · TOWERS "+currentRun.towers.length+" · LAST ERROR "+(window.riftboundLastGameError||"NONE"));});
  $("dev-pause-rendering").addEventListener("change",e=>{window.riftboundDiagnosticPauseRendering=!!e.target.checked;say(e.target.checked?"DIAGNOSTIC ON · Battlefield drawing paused; combat simulation remains active.":"DIAGNOSTIC OFF · Battlefield drawing resumed.");});
  $("dev-pause").addEventListener("click",()=>{if(!active())return;stopGameLoop();say("Game loop paused. Use Resume Game to continue.");});
  $("dev-resume").addEventListener("click",()=>{if(!active())return;const visible=["card-overlay","progress-overlay","result-overlay","act-reward-overlay","campsite-screen"].filter(id=>!$(id).hidden);if(!visible.length)startGameLoop();say(visible.length?"RESUME BLOCKED · "+visible.join(", "):"RESUME CLICKED · LOOP "+!!gameRunning+" · RAF "+(animationFrame===null?"NONE":"SCHEDULED")+" · ENEMIES "+currentRun.enemies.length+" · QUEUED "+currentRun.spawnBatches.length+" · LAST ERROR "+(window.riftboundLastGameError||"NONE"));});
  $("dev-rift-force-wave").addEventListener("click",()=>{if(!active())return;if(!window.devRiftDraftForceWave?.(amount("dev-rift-wave",1,9999)))say("Start a Rift Draft run first.");else say("Forced Rift Draft offer for wave "+amount("dev-rift-wave",1,9999)+".");});
  $("dev-rift-force-offer").addEventListener("click",()=>{if(!active())return;say(window.devRiftDraftForceOffer?.()?"Rift Draft tower offer opened.":"Start a Rift Draft run first.");});
  $("dev-rift-force-mutation").addEventListener("click",()=>{if(!active())return;say(window.devRiftDraftForceMutation?.($("dev-rift-mutation").value)?"Applied mutation to first roster tower.":"Add a tower to the Rift Draft roster first.");});
  $("dev-rift-grant-gold").addEventListener("click",()=>{if(!active())return;say(window.devRiftDraftGrantGold?.(1000)?"Granted 1,000 Rift Draft gold.":"Start a Rift Draft run first.");});
  $("dev-add-class-xp").addEventListener("click",()=>{
    if(!active())return;
    const id=$("dev-class").value,n=amount("dev-xp-amount",500,100000);
    const result=window.devRiftboundGrantClassXP?.(id,n);
    if(!result){say("Could not grant class XP.");return;}
    say("Granted "+n+" XP to "+id.toUpperCase()+" · LEVEL "+result.level+".");
  });
  $("dev-add-skill-points").addEventListener("click",()=>{
    if(!active())return;
    const id=$("dev-class").value,n=amount("dev-points-amount",2,1000);
    const total=window.devRiftboundGrantSkillPoints?.(id,n);
    say("Granted "+n+" skill points to "+id.toUpperCase()+" · TOTAL "+total+".");
  });
  $("dev-grant-trait-rolls").addEventListener("click",()=>{
    if(!enabled()){say("Enable Developer Mode in Settings first.");return;}
    const n=Math.max(1,amount("dev-trait-rolls-amount",10,100000));
    const before=window.getRiftboundTraitRollState?.()?.rolls;
    const total=window.devRiftboundGrantTraitRolls?.(n);
    const after=window.getRiftboundTraitRollState?.()?.rolls;
    if(typeof total!=="number"||typeof after!=="number"||after!==Number(before||0)+n){
      say("Trait rerolls were not added. Check that the progression system loaded, then try again.");
      return;
    }
    window.renderRiftboundTowerTraitHall?.();
    say("SUCCESS · Added "+n.toLocaleString()+" trait rerolls · NEW TOTAL "+after.toLocaleString()+".");
  });
  $("dev-apply-speed").addEventListener("click",()=>{if(!active())return;currentRun.devGameSpeed=Math.max(.5,Math.min(4,Number($("dev-speed").value)||1));say("Game speed set to "+currentRun.devGameSpeed+"×.");});

  // Drag by the title bar; clamp the panel so its header remains reachable.
  let dragging=false,startX=0,startY=0,left=0,top=0;
  header.addEventListener("pointerdown",e=>{
    if(e.target.closest("button"))return;
    const r=panel.getBoundingClientRect();dragging=true;startX=e.clientX;startY=e.clientY;left=r.left;top=r.top;
    panel.style.left=left+"px";panel.style.top=top+"px";panel.style.right="auto";
    header.setPointerCapture(e.pointerId);e.preventDefault();
  });
  header.addEventListener("pointermove",e=>{
    if(!dragging)return;
    const r=panel.getBoundingClientRect(),maxLeft=Math.max(0,innerWidth-r.width),maxTop=Math.max(0,innerHeight-48);
    panel.style.left=Math.max(0,Math.min(maxLeft,left+e.clientX-startX))+"px";
    panel.style.top=Math.max(0,Math.min(maxTop,top+e.clientY-startY))+"px";
  });
  const stopDrag=()=>{dragging=false;};
  header.addEventListener("pointerup",stopDrag);header.addEventListener("pointercancel",stopDrag);
})();
