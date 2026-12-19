/* RIFTBOUND — COMMAND HUB STATUS AND LOADOUT UI */
(() => {
  "use strict";
  function refreshLoadout(){
    const root=document.getElementById("hub-loadout-slots");
    const team=window.getRiftboundTowerTeamInstances?.()||[];
    if(root){
      root.innerHTML=Array.from({length:6},(_,index)=>{
        const unit=team[index],tower=unit?.tower;
        if(!unit||!tower)return '<span class="hub-loadout-slot empty" aria-label="Empty loadout slot"></span>';
        const image=unit.evolved&&tower.evolvedImage?tower.evolvedImage:tower.image;
        const rarity=String(tower.rarity||"").toLowerCase();
        return '<span class="hub-loadout-slot rarity-'+rarity+'" title="'+tower.name+' · '+tower.rarity+'"><img src="'+image+'" alt="'+tower.name+'" loading="lazy"></span>';
      }).join("");
    }
    const count=document.getElementById("hub-party-count");
    if(count)count.textContent=team.length+" / 6 EQUIPPED";
    const status=document.getElementById("hub-expedition-status");
    if(status)status.textContent=team.length===0
      ?"NO TOWERS EQUIPPED · OPEN INVENTORY TO BUILD YOUR PARTY."
      :team.length+" OF 6 TOWER SLOTS FILLED";
    const headerPortrait=document.getElementById("hub-commander-portrait");
    const homePortrait=document.getElementById("hub-home-commander-portrait");
    if(headerPortrait&&homePortrait){
      homePortrait.src=headerPortrait.currentSrc||headerPortrait.src;
      homePortrait.alt=headerPortrait.alt||"Active commander";
    }
    const selected=document.getElementById("hub-selected-commander");
    const homeName=document.getElementById("hub-home-commander-name");
    if(selected&&homeName){
      homeName.textContent=selected.textContent.replace(/\s+SELECTED\s*$/i,"").trim()||"ACTIVE COMMANDER";
    }
  }
  function refreshClaimable(){
    const nav=document.querySelector('.hub-nav-button[data-hub-view="skills"]');
    if(!nav)return;
    const profile=window.getRiftboundClassProfile?.(window.riftboundCommanderId||"warden");
    const points=Number(profile?.skillPoints)||0;
    nav.classList.toggle("has-claimable",points>0);
    nav.setAttribute("aria-label",points>0?"Class skill tree, "+points+" unspent skill points":"Class skill tree");
    nav.title=points>0?points+" unspent skill point"+(points===1?"":"s"):"Class skill tree";
  }
  function init(){
    refreshLoadout();refreshClaimable();
    document.getElementById("hub-edit-loadout")?.addEventListener("click",()=>{
      document.querySelector('.hub-nav-button[data-hub-view="inventory"]')?.click();
    });
    window.addEventListener("riftbound:loadout-updated",refreshLoadout);
    window.addEventListener("riftbound:commander-profile-updated",()=>{refreshLoadout();refreshClaimable();});
    window.addEventListener("riftbound:skill-points-updated",refreshClaimable);
    document.addEventListener("riftbound:hub-view",()=>{refreshLoadout();refreshClaimable();});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();
