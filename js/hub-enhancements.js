/* RIFTBOUND — COMMAND HUB STATUS AND LOADOUT UI */
(() => {
  "use strict";
  function refreshLoadout(){
    const root=document.getElementById("hub-loadout-slots");
    const team=window.getRiftboundTowerTeamInstances?.()||[];
    if(root){
      root.replaceChildren();
      Array.from({length:6},(_,index)=>{
        const unit=team[index],tower=unit?.tower;
        const slot=document.createElement("span");
        slot.className="hub-loadout-slot";
        if(!unit||!tower){
          slot.classList.add("empty");
          slot.setAttribute("aria-label","Empty loadout slot "+(index+1));
          const number=document.createElement("span");
          number.className="hub-empty-number";
          number.textContent=String(index+1).padStart(2,"0");
          const copy=document.createElement("span");
          copy.className="hub-empty-copy";
          copy.textContent="OPEN SLOT";
          slot.append(number,copy);
        }else{
          const rarity=String(tower.rarity||"").toLowerCase();
          slot.classList.add("rarity-"+rarity);
          slot.title=tower.name+" · "+(tower.rarity||"Tower");
          const image=document.createElement("img");
          image.src=unit.evolved&&tower.evolvedImage?tower.evolvedImage:tower.image;
          image.alt=tower.name||"Equipped tower";
          image.loading="lazy";
          const copy=document.createElement("span");
          copy.className="hub-slot-copy";
          const name=document.createElement("span");
          name.className="hub-slot-name";
          name.textContent=tower.name||"UNKNOWN TOWER";
          const rank=document.createElement("span");
          rank.className="hub-slot-rarity";
          rank.textContent=tower.rarity||"TOWER";
          copy.append(name,rank);
          slot.append(image,copy);
        }
        root.append(slot);
      });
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
