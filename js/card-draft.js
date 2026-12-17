/* RIFTBOUND — TAG-DRIVEN CARD DRAFT DATABASE */
(() => {
  "use strict";

  const cards = [
    {id:"T01",name:"Sharpened Tips",rarity:"COMMON",category:"TOWER",icon:"➶",description:"All towers deal 8% more damage.",target:{},effects:{damagePct:.08},stackCap:3},
    {id:"T02",name:"Hardened Steel",rarity:"COMMON",category:"TOWER",icon:"⚒",description:"Physical towers deal 15% more damage.",target:{tagsAny:["physical"]},effects:{damagePct:.15},stackCap:2},
    {id:"T03",name:"Arcane Surge",rarity:"COMMON",category:"TOWER",icon:"✧",description:"Magic towers attack 10% faster.",target:{tagsAny:["magic"]},effects:{attackSpeedPct:.10},stackCap:2},
    {id:"T04",name:"Heavy Powder",rarity:"COMMON",category:"TOWER",icon:"✹",description:"Splash towers gain 20% splash radius.",target:{tagsAny:["splash"]},effects:{splashPct:.20},stackCap:2},
    {id:"T05",name:"Eagle Eye",rarity:"RARE",category:"TOWER",icon:"⌖",description:"All towers gain 10% range.",target:{},effects:{rangePct:.10},stackCap:1},
    {id:"T06",name:"Piercing Shots",rarity:"RARE",category:"TOWER",icon:"➳",description:"Single-target ranged towers pierce one additional enemy.",target:{tagsAll:["single-target","ranged"]},effects:{pierce:1},stackCap:1},
    {id:"T07",name:"Overcharge",rarity:"RARE",category:"TOWER",icon:"ϟ",description:"Every tenth attack from any tower deals double damage.",target:{},effects:{hook:"overcharge"},stackCap:1},
    {id:"T08",name:"Siege Doctrine",rarity:"EPIC",category:"TOWER",icon:"♜",description:"Splash towers deal 25% more damage and gain 10% range.",target:{tagsAny:["splash"]},effects:{damagePct:.25,rangePct:.10},stackCap:1},
    {id:"T09",name:"Conduit",rarity:"EPIC",category:"TOWER",icon:"⌁",description:"Magic hits arc to a nearby enemy for 50% damage.",target:{tagsAny:["magic"]},effects:{hook:"conduit",chainPct:.5},stackCap:1},
    {id:"T10",name:"Underdogs",rarity:"EPIC",category:"TOWER",icon:"♢",description:"Rare-rarity towers deal 30% more damage.",target:{tagsAny:["rare"]},effects:{damagePct:.30},stackCap:1},
    {id:"T11",name:"Burning Edge",rarity:"RARE",category:"TOWER",icon:"♨",description:"Fire towers apply a burning effect on hit.",target:{tagsAny:["fire"]},effects:{hook:"burn"},stackCap:1,dormant:true},
    {id:"T12",name:"Deep Freeze",rarity:"RARE",category:"TOWER",icon:"❄",description:"Ice towers slow enemies by an additional 10%.",target:{tagsAny:["ice"]},effects:{slowPct:.10},stackCap:1,dormant:true},
    {id:"T13",name:"Reinforced Ranks",rarity:"RARE",category:"TOWER",icon:"⛨",description:"Support auras are 20% stronger.",target:{tagsAny:["support"]},effects:{supportPct:.20},stackCap:1,dormant:true},
    {id:"T14",name:"Rift Attuned",rarity:"EPIC",category:"TOWER",icon:"✥",description:"Rift-themed towers deal 40% more damage and gain 15% range.",target:{tagsAny:["rift"]},effects:{damagePct:.40,rangePct:.15},stackCap:1,dormant:true},
    {id:"T15",name:"Legion Muster",rarity:"RARE",category:"TOWER",icon:"⚑",description:"Summoned units last 25% longer.",target:{tagsAny:["summoner"]},effects:{summonDurationPct:.25},stackCap:1},

    {id:"E01",name:"Pocket Change",rarity:"COMMON",category:"ECONOMY",icon:"◈",description:"Gain 1 extra gold for every enemy defeated.",target:{},effects:{goldPerKill:1},stackCap:2},
    {id:"E02",name:"Tithe",rarity:"COMMON",category:"ECONOMY",icon:"▤",description:"Gain 10 gold at the start of each wave.",target:{},effects:{goldPerWave:10},stackCap:3},
    {id:"E03",name:"Bargain Bin",rarity:"COMMON",category:"ECONOMY",icon:"⚖",description:"The first tower placed in each wave costs 15% less.",target:{},effects:{firstTowerDiscount:.15},stackCap:1},
    {id:"E04",name:"Salvage",rarity:"RARE",category:"ECONOMY",icon:"♻",description:"Selling a tower refunds an additional 10% of its investment.",target:{},effects:{sellRefundPct:.10},stackCap:1},
    {id:"E05",name:"Bounty Notice",rarity:"RARE",category:"ECONOMY",icon:"✦",description:"Elite enemies and bosses grant 25 extra gold when defeated.",target:{},effects:{eliteGold:25},stackCap:2},
    {id:"E06",name:"Compound Interest",rarity:"EPIC",category:"ECONOMY",icon:"⌘",description:"Gain 2% of your unspent gold at wave start, up to 30 gold.",target:{},effects:{interestPct:.02,interestCap:30},stackCap:1},

    {id:"F01",name:"Stragglers' Net",rarity:"COMMON",category:"FORTRESS",icon:"⌗",description:"The first three enemies in each wave move 10% slower.",target:{},effects:{firstEnemiesSlow:.10,firstEnemiesCount:3},stackCap:1},
    {id:"F02",name:"Ward Stone",rarity:"RARE",category:"FORTRESS",icon:"⬡",description:"Ignore the next castle leak. This card is consumed when it protects you.",target:{},effects:{ignoreLeaks:1},stackCap:2},
    {id:"F03",name:"Second Wind",rarity:"RARE",category:"FORTRESS",icon:"✚",description:"Recover 1 castle life after defeating a boss.",target:{},effects:{bossHeal:1},stackCap:1},
    {id:"F04",name:"Lesser Evil",rarity:"RARE",category:"FORTRESS",icon:"⛊",description:"Elite enemies deal one less castle damage when they leak.",target:{},effects:{eliteLeakReduction:1},stackCap:1},
    {id:"F05",name:"Last Stand",rarity:"EPIC",category:"FORTRESS",icon:"⚔",description:"At 1 castle life, all towers deal 25% more damage.",target:{},effects:{lastStandDamage:.25},stackCap:1},
    {id:"F06",name:"Phoenix Ember",rarity:"EPIC",category:"FORTRESS",icon:"♨",description:"Once per act, prevent defeat at 0 lives and restore 2 lives.",target:{},effects:{phoenixRevive:1},stackCap:1,hook:"phoenix"},

    {id:"U01",name:"Quick Hands",rarity:"COMMON",category:"UTILITY",icon:"⟳",description:"Commander ability cooldowns are reduced by 10%.",target:{},effects:{commanderCooldownPct:.10},stackCap:3},
    {id:"U02",name:"Early Bird",rarity:"COMMON",category:"UTILITY",icon:"☼",description:"Gain 15 gold when the first wave begins.",target:{},effects:{firstWaveGold:15},stackCap:1},
    {id:"U03",name:"Spare Hands",rarity:"RARE",category:"UTILITY",icon:"＋",description:"Increase the placement limit of one tower type by 1.",target:{},effects:{placementBonus:1},stackCap:1,hook:"placement"},
    {id:"U04",name:"Hunter's Eye",rarity:"RARE",category:"UTILITY",icon:"◎",description:"The highest-health enemy each wave takes 10% more damage.",target:{},effects:{highestHpDamage:.10},stackCap:1},
    {id:"U05",name:"Veteran Drill",rarity:"RARE",category:"UTILITY",icon:"⌁",description:"Towers gain 1% damage per wave cleared this act, up to 10%.",target:{},effects:{veteranDamagePerWave:.01,veteranDamageCap:.10},stackCap:1},
    {id:"U06",name:"Chrono Pulse",rarity:"EPIC",category:"UTILITY",icon:"◷",description:"Once per wave, using your commander ability refunds 50% of its cooldown.",target:{},effects:{abilityCooldownRefund:.50},stackCap:1},

    {id:"R01",name:"Greedy Rift",rarity:"RIFT",category:"RIFT",icon:"✥",description:"Immediately gain 150 gold, but enemies gain 10% health.",target:{},effects:{instantGold:150,enemyHealthPct:.10},stackCap:1},
    {id:"R02",name:"Glass Cannon",rarity:"RIFT",category:"RIFT",icon:"◇",description:"All towers deal 20% more damage, but tower placement costs 10% more.",target:{},effects:{damagePct:.20,towerCostPct:.10},stackCap:1},
    {id:"R03",name:"Blood Pact",rarity:"RIFT",category:"RIFT",icon:"♥",description:"Lose 1 castle life (requires at least 2), then immediately choose an additional Epic card.",target:{},effects:{loseLife:1,bonusEpicPick:1},stackCap:1,hook:"blood-pact"},
    {id:"R04",name:"Swift Tide",rarity:"RIFT",category:"RIFT",icon:"≫",description:"Enemies move 15% faster, but you gain 20 gold at the start of every wave.",target:{},effects:{enemySpeedPct:.15,goldPerWave:20},stackCap:1},
    {id:"R05",name:"Rift Gambler",rarity:"RIFT",category:"RIFT",icon:"⚄",description:"Each wave has a 50% chance to grant 40 gold, otherwise enemies in that wave gain 10% health.",target:{},effects:{gamble:1},stackCap:1},
    {id:"R06",name:"Fractured Reality",rarity:"RIFT",category:"RIFT",icon:"⌬",description:"All towers attack 15% faster, but commander cooldowns are 25% longer.",target:{},effects:{attackSpeedPct:.15,commanderCooldownIncrease:.25},stackCap:1},

    {id:"C01",name:"Bastion Extended",rarity:"RARE",category:"COMMANDER",commander:"warden",icon:"⛨",description:"Iron Bastion lasts 4 seconds longer.",target:{},effects:{bastionDuration:4},stackCap:1},
    {id:"C02",name:"Rift Resonance",rarity:"RARE",category:"COMMANDER",commander:"arcanist",icon:"✧",description:"Rift Surge deals 40 additional damage and slows for 2 seconds longer.",target:{},effects:{arcanistDamage:40,arcanistSlow:2},stackCap:1},
    {id:"C03",name:"Deep Mark",rarity:"RARE",category:"COMMANDER",commander:"huntmaster",icon:"◎",description:"Marked Prey deals 20% additional damage and lasts 4 seconds longer.",target:{},effects:{markedDamage:.20,markedDuration:4},stackCap:1},
    {id:"C04",name:"Gilded Decree",rarity:"RARE",category:"COMMANDER",commander:"treasurer",icon:"♛",description:"Royal Decree grants 50 additional gold.",target:{},effects:{decreeGold:50},stackCap:1},
    {id:"C05",name:"Spreading Flames",rarity:"RARE",category:"COMMANDER",commander:"pyromancer",icon:"♨",description:"Inferno burns 3 seconds longer, and burning enemies spread burn when they die.",target:{},effects:{infernoBurnDuration:3,burnSpread:1},stackCap:1},
    {id:"C06",name:"Lingering Dead",rarity:"RARE",category:"COMMANDER",commander:"necromancer",icon:"☠",description:"Raise the Fallen wraiths last 5 seconds longer, and Soul Harvest allies last 2 seconds longer.",target:{},effects:{wraithDuration:5,soulHarvestDuration:2},stackCap:1}
  ];

  const byId = Object.fromEntries(cards.map(card => [card.id, card]));
  const rarityWeight = {COMMON:60,RARE:30,EPIC:9,RIFT:1};

  function getEligibleCards(context={}) {
    const team = Array.isArray(context.team) ? context.team : [];
    const teamTags = new Set(team.flatMap(unit => {
      const tags = Array.isArray(unit.tags) ? unit.tags :
        (typeof window.getRiftboundTowerTags === "function" ? window.getRiftboundTowerTags(unit.towerId) : []);
      return tags || [];
    }));
    return cards.filter(card => {
      if ((context.ownedCounts?.[card.id] || 0) >= (card.stackCap || 1)) return false;
      if (card.id === "R03" && Number(context.currentLives || 0) < 2) return false;
      if (card.commander && card.commander !== context.commander) return false;
      const target = card.target || {};
      if (target.tagsAny?.length && !target.tagsAny.some(tag => teamTags.has(tag))) return false;
      if (target.tagsAll?.length && !target.tagsAll.every(tag => teamTags.has(tag))) return false;
      return true;
    });
  }

  function weightedPick(pool, rng=Math.random) {
    if (!pool.length) return null;
    const groups = Object.keys(rarityWeight).map(rarity => ({
      rarity,
      cards:pool.filter(card => card.rarity === rarity),
      weight:rarityWeight[rarity]
    })).filter(group => group.cards.length);
    const total = groups.reduce((sum, group) => sum + group.weight, 0);
    let roll = rng() * total;
    for (const group of groups) {
      roll -= group.weight;
      if (roll < 0) return group.cards[Math.floor(rng()*group.cards.length)];
    }
    const last=groups[groups.length-1];
    return last.cards[Math.floor(rng()*last.cards.length)];
  }

  function rollOffer(context={}, options={}) {
    const rng = options.rng || Math.random;
    const eligible = getEligibleCards(context);
    const offer = [];
    if (options.guaranteeRift) {
      const rift = weightedPick(eligible.filter(card => card.rarity === "RIFT"), rng);
      if (rift) offer.push(rift);
    }
    while (offer.length < 3) {
      const remaining = eligible.filter(card => !offer.some(item => item.id === card.id));
      const picked = weightedPick(remaining, rng);
      if (!picked) break;
      offer.push(picked);
    }
    const relevant = eligible.filter(card => {
      const target = card.target || {};
      return !!(target.tagsAny?.length || target.tagsAll?.length);
    });
    if (relevant.length && !offer.some(card => {
      const target = card.target || {};
      return !!(target.tagsAny?.length || target.tagsAll?.length);
    })) {
      const replacement = weightedPick(relevant.filter(card => !offer.some(item => item.id === card.id)), rng);
      const replaceIndex = offer.findIndex(card => card.rarity !== "RIFT");
      if (replacement && replaceIndex >= 0) offer[replaceIndex] = replacement;
    }
    return offer;
  }

  window.RiftboundCardDraft = Object.freeze({
    cards,
    getCard:id=>byId[id]||null,
    getEligibleCards,
    rollOffer,
    rarityWeight
  });
})();