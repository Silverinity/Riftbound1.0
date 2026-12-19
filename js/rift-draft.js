/* RIFTBOUND — RIFT DRAFT MODE CONFIGURATION */
(() => {
  "use strict";
  window.RIFT_DRAFT_CONFIG = Object.freeze({
    rosterCap: 6,
    maxRank: 3,
    rankDamagePerLevel: 0.10,
    rankRangePerLevel: 0.05,
    sellRefundPct: 0.70,
    firstOfferMaxCost: 100,
    baseEnemiesPerWave: 7,
    enemyGrowthPerWave: 0.8,
    bossHpMultiplier: 1.12,
    traitRerollMilestones: Object.freeze([10, 20, 30]),
    startingGold: 1000,
    goldPerWave: 300,
    startingLives: 5,
    gemsPerWave: 10,
    gemsPerBoss: 50,
    skipGold: 50,
    placementCaps: Object.freeze({ bank: 2, skyscraper: 1 }),
    draftWaves: Object.freeze([1, 2, 3, 4]),
    draftEvery: 3,
    firstRecurringDraftWave: 7,
    bossEvery: 5,
    bossLeakDamage: 3,
    hpBaseMultiplier: 1.25,
    hpPerWave: 1.06,
    enemiesPerThreeWaves: 1,
    rarityBands: Object.freeze([
      { min: 1, max: 4, weights: { RARE: 70, EPIC: 25, LEGENDARY: 5, MYTHIC: 0 } },
      { min: 5, max: 9, weights: { RARE: 50, EPIC: 35, LEGENDARY: 14, MYTHIC: 1 } },
      { min: 10, max: 19, weights: { RARE: 35, EPIC: 35, LEGENDARY: 25, MYTHIC: 5 } },
      { min: 20, max: Infinity, weights: { RARE: 25, EPIC: 35, LEGENDARY: 28, MYTHIC: 12 } }
    ]),
    mutations: Object.freeze([
      { id: "overclocked", name: "Overclocked", upside: "+25% attack speed", downside: "+15% placement cost", damage: 0, speed: .25, range: 0, cost: .15, weight: 20 },
      { id: "heavy", name: "Heavy", upside: "+30% damage", downside: "-15% attack speed", damage: .30, speed: -.15, range: 0, cost: 0, weight: 20 },
      { id: "longsight", name: "Longsight", upside: "+20% range", downside: "-10% damage", damage: -.10, speed: 0, range: .20, cost: 0, weight: 20 },
      { id: "frugal", name: "Frugal", upside: "-20% placement cost", downside: "-10% damage", damage: -.10, speed: 0, range: 0, cost: -.20, weight: 15 },
      { id: "volatile", name: "Volatile", upside: "15% chance to strike twice", downside: "-10% range", damage: 0, speed: 0, range: -.10, cost: 0, doubleChance: .15, weight: 15 },
      { id: "brittle-rift", name: "Brittle Rift", upside: "+40% damage", downside: "-1 placement limit", damage: .40, speed: 0, range: 0, cost: 0, placementPenalty: 1, weight: 10 },
      { id: "steady", name: "Steady", upside: "+10% damage and range", downside: "None", damage: .10, speed: 0, range: .10, cost: 0, weight: 5 },
      { id: "cursed-edge", name: "Cursed Edge", upside: "+50% damage", downside: "Enemies move 5% faster", damage: .50, speed: 0, range: 0, cost: 0, enemySpeed: .05, weight: 5 }
    ]),
    economyMutations: Object.freeze([
      { id: "prosperous", name: "Prosperous", upside: "+20% income", downside: "+15% placement cost", income: .20, cost: .15, weight: 1 },
      { id: "thrifty", name: "Thrifty", upside: "-20% placement cost", downside: "-15% income", income: -.15, cost: -.20, weight: 1 }
    ]),
    bosses: Object.freeze([
      "hollow-bear", "rift-alpha", "ash-colossus", "goblin-warlord", "frost-wyrm",
      "riftbound-knight", "treant", "cinder-revenant-boss", "glacier-wraith-boss"
    ]),
    enemyPools: Object.freeze([
      { min: 1, max: 4, types: ["riftling", "goblin"] },
      { min: 5, max: 9, types: ["riftling", "goblin", "briar-stalker", "riftwing"] },
      { min: 10, max: 14, types: ["riftling", "goblin", "briar-stalker", "riftwing", "brute"] },
      { min: 15, max: 24, types: ["riftling", "goblin", "briar-stalker", "riftwing", "brute", "cinder-revenant", "glacier-wraith"] },
      { min: 25, max: Infinity, types: ["riftling", "goblin", "briar-stalker", "riftwing", "brute", "cinder-revenant", "glacier-wraith"] }
    ])
  });
})();