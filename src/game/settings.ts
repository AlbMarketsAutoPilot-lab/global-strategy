// Starting settings for the turn-1 world (Phase 1 step 9). Values marked OPEN are provisional: the master concept
// gives them but marks them "to test", so they are set later by testing, not decided here.

export const settings = {
  /** OPEN — to test. Constant A: money units per effective worker per year on turn 1 (section 7). */
  productionConstantA: 1000,
  /** OPEN — to test. Starting age split, same for every country (section 8). Shares add up to 1. */
  ageSplit: { children: 0.25, workingAge: 0.65, elderly: 0.10 },
  /** OPEN — to test. Births per turn = working age × this rate × happiness factor × food factor (section 8). */
  birthRate: 0.026,
  /** OPEN — to test. Base death rate per turn of each age group, before the health and famine factors (section 8). */
  deathRates: { children: 0.005, workingAge: 0.003, elderly: 0.06 },
  /** OPEN — to test. Share of children who become working age, and of working age who become elderly, per turn
   *  (section 8); the second is 1 ÷ working years, and each Longevity level adds a year (section 47). */
  ageingShares: { childrenToWorkingAge: 1 / 15, workingAgeToElderly: 1 / 45 },
  /** OPEN — to test. Workforce = working age × this share (section 8). */
  workforceShare: 0.70,
  /** OPEN — to test. Emigrants per turn when H is below 0 = population × |H| ÷ this divisor (section 8). */
  emigrationDivisor: 2000,
  /** OPEN — not in the concept (owner, 17 December 2026: option "stayHome" until decided). What happens to a turn's
   *  emigrants when no country has H above +20: "stayHome" = nobody leaves that turn, so nobody is created or lost. */
  emigrantsWithNoDestination: 'stayHome',
  /** OPEN — to test (section 8; owner, 24 December 2026, Phase 12 step 5e-4). A country takes in at most highestShare of its people a year; who
   *  finds no place in another country with open doors stays home. Every percent of arrivals above freeShare costs pointsPerPercent of happiness
   *  in that year only (section 13). */
  immigration: { highestShare: 0.03, freeShare: 0.01, pointsPerPercent: 5 },
  /** OPEN — to test (section 8; owner, 24 December 2026, Phase 12 step 5e-4). Quality of life = (averagePeople ÷ people of the country) ^ power, at
   *  most `highest`; averagePeople = the people of the world on turn 1 ÷ 140. It multiplies the output per worker outside agriculture, mining and energy;
   *  happiness: points for a factor of 2, so 10 × (factor − 1). power 0 switches it off. */
  qualityOfLife: { averagePeople: 57_842_090, power: 0.1, highest: 1.5, happiness: 10 },
  /** OPEN — not in the concept (section 8; owner, 22 December 2026, Phase 5 steps 1 and 4; "allUnassigned" before). Where
   *  each country's workers are on turn 1: "feedThenServices" = enough unskilled farmers to feed the people, up to the
   *  land, water and labour limits, plus farmers for export (food.farmForExport), government staff (governmentStaff), and everyone else in services; "allUnassigned" = nobody is in a sector. */
  startAllocation: 'feedThenServices' as 'feedThenServices' | 'allUnassigned',
  /** OPEN — not in the concept (owner, 22 December 2026, Phase 5 steps 1 and 3). What happens to workers still unassigned
   *  after the orders of stage 3: "autoPlace" = they follow placementOrder; "wait" = they stay unassigned, produce
   *  nothing and count as unemployed. The 20% move limit does not apply to this placement. */
  unassignedWorkers: 'autoPlace' as 'autoPlace' | 'wait',
  /** OPEN — not in the concept (owner, 22 December 2026, Phase 5 step 3). The default priority list for new workers:
   *  farming until the country feeds itself (unskilled only), then the free jobs of each sector (highest skill first), then
   *  farming for export (step 4) and services, which take everyone left (no limit on services workers: section 6 stands). Each economic sector exactly
   *  once. The player's own list comes with player orders. */
  placementOrder: ['agriculture', 'mining', 'energy', 'industry', 'manufacturing', 'tourism', 'trade', 'finance', 'services'],
  /** OPEN — to test (sections 8 and 11: 1 skilled administration worker per 100 people, 1 skilled health or teaching
   *  worker per 200). Not in the concept (owner, 22 December 2026, Phase 6 step 2): an expert also counts as one; staff are
   *  placed on turn 1 and gaps are filled from unassigned skilled workers before any sector gets them; teachingShare of
   *  the health and teaching staff go to teaching. */
  governmentStaff: { peoplePerAdministrator: 100, peoplePerServiceWorker: 200, teachingShare: 0.5 },
  /** OPEN — to test (section 11, agreed). Budget efficiency = base + fromStaff × administration workers ÷ needed + perAiLevel ×
   *  level of Artificial intelligence (section 47), at most 1. */
  budgetEfficiency: { base: 0.80, fromStaff: 0.20, perAiLevel: 0.05 },
  /** OPEN — to test (not in the concept; owner, 22 December 2026, Phase 6 step 3). Share of the available money (tax +
   *  reserve) each department gets at the start (science since Phase 7 step 2 and diplomacy since Phase 8 step 1 and spying since Phase 11 step 1, all taken from health; defence starts at 0, Phase 12 step 1); a country may change its own shares. Together at most 1. */
  departmentShares: { economy: 0.40, health: 0.16, infrastructure: 0.20, education: 0.15, science: 0.05, diplomacy: 0.03, spying: 0.01, defence: 0 },
  /** OPEN — to test (sections 11, 46, 48 and 53, agreed). The seven forces (forces.ts), per unit of power: list price in money,
   *  soldiers and materials. upkeepShare: a year's upkeep as a share of the price; perTransportLevel: more new power for the same
   *  money per level of Transport, added to the system's militaryProduction. Not in the concept (owner, 23 December 2026, Phase 12
   *  step 1): the department buys materialMargin × the materials it could use next turn. */
  forces: {
    kinds: {
      ground: { price: 100_000, soldiers: 10, materials: { ironOreKt: 2, oilKbd: 1 } },
      bombers: { price: 100_000, soldiers: 3, materials: { bauxiteKt: 1, oilKbd: 1 } },
      drones: { price: 50_000, soldiers: 3, materials: { rareEarthsT: 0.5, bauxiteKt: 0.5 } },
      airDefence: { price: 50_000, soldiers: 3, materials: { bauxiteKt: 1, oilKbd: 1 } },
      destroyers: { price: 100_000, soldiers: 3, materials: { ironOreKt: 2, oilKbd: 1 } },
      battleships: { price: 200_000, soldiers: 6, materials: { ironOreKt: 4, oilKbd: 2 } },
      carriers: { price: 200_000, soldiers: 6, materials: { ironOreKt: 4, oilKbd: 2 } },
    },
    upkeepShare: 0.10, perTransportLevel: 0.05, materialMargin: 1.25,
  },
  /** OPEN — to test (section 48, agreed; war-terms.ts and wars.ts). No war is declared before firstTurn. Strength of a unit = (1 +
   *  perLevel × science level, for the air also perSemiconductorsLevel) × morale × plan (better or worse) × homeBonus. morale:
   *  perLevel per military level up to mostFromLevels, `happiness` at ±100, `victory` for the side that won the last battle. The front moves
   *  by frontSpeed × (share of the strength − 0.5) of the country; peoplePerGround people need 1 unit of ground forces to be held.
   *  Not in the concept (owner, 23 December 2026, Phase 12 step 3): the largest shares lost in a battle, each × the enemy's share
   *  of the two strengths that meet: airDefenceLoss of the drones, bombers, bombers with missiles and atomic bombs (owner, 24 December 2026: 80% is only for drones), bombingLoss and groundLoss of the ground forces,
   *  navalLoss of the ships; dronesUsed of the drones are gone after an attack; ships (step 3b): the strength of each kind at sea; a carrier
   *  without a destroyer loses loneCarrier × as much; perCarrier units of ground forces or planes on a carrier; from land planes reach
   *  coasts up to planeRangeKm away; guns = what a battleship is worth against ground forces until the first wave has fallen; a plan's own ground losses (…Loss), front (…Front) and air damage (bombingDamage); bombingNeeds = smallest share of
   *  bombers and drones; missiles: money per bomber and year, more bomber damage, and the Space level they need.
   *  Step 4 (agreed): tributeFromWaves is no rule of peace, only how a country without its own orders answers an offer (automaticAnswer in peace.ts);
   *  relationPenalty is taken from the relation target of the two, not added to that of a sanction; every lost wave closes outputPerWave of the output. peace: tributeShare of the payer's
   *  national income for `turns` turns, over after breaksAfter missed ones in a row. Not in the concept (owner, 23 December 2026): after
   *  a peace without tribute neither attacks the other for `turns` turns; economy: in a bombing campaign every bomber that survives
   *  the air defence destroys perBomber of capital, mines and infrastructure, together at most `highest` of the enemy's a year.
   *  weariness (owner, 24 December 2026, step 5c; section 13): a year of battle on foreign land counts one year, at most highestYears; `fade`
   *  goes each year of peace. Happiness lost = (slowPoints per year up to slowYears + steepPoints per year after) × warWeariness of the system.
   *  Step 5d (owner, 24 December 2026): morale.weary = morale lost per year of weariness, slowCost for each of the first slowYears and steepCost
   *  after, × the same factor; it never falls below morale.lowest; an army whose morale without science is below givesUpBelow gives up and the
   *  war ends. supplies, per attacking soldier and year on land, × acrossSea over the sea; moraleCost = morale lost when all are missing;
   *  margin: this × the oil that is not dug at home is bought, because mines and armies change within a year.
   *  conquest (step 6, section 48): a region is regionUnhappiness points less happy than the rest, so its owner loses that × its share of the
   *  people; relationPenalty is taken from the conqueror's relation target with every other country for penaltyTurns turns, for each conquest;
   *  two within that time stay for ever. Not in the concept: the penalties add up, also with that of a war, and the unhappiness does not fade.
   *  uprising (step 12, owner, 31 December 2026): a region less happy than startBelow for startTurns turns in a row rises; fighterShare × its happiness
   *  below 0 (in hundredths) of its workforce fights, fightersPerUnit of them are worth one unit of ground forces × morale. They start with startFront of the old country, win
   *  at all of it, and lose at 0 or after longestYears; then the region rests for restTurns turns. relation = between a freed country and its old conqueror.
   *  Step 9 (owner, 25 December 2026): helper.leastShare = of its forces, what a military ally without a war of its own must at least send to the country
   *  that was attacked; ownWars = wars that a country can lead at the same time that it declared itself.
   *  Step 9b (owner, 25 December 2026): attackersAtOnce = how many others can be at war with a country that they attacked; defeat = what a war costs a country
   *  that declared it and got neither the land nor a tribute: `morale` less for `years` years, and the attacked country learns up to `levels` levels in
   *  Land and Air, and in Sea after a war across the sea, where the attacker is ahead (war-results.ts). */
  war: {
    firstTurn: 11, perLevel: 0.10, perSemiconductorsLevel: 0.03, homeBonus: 1.2, frontSpeed: 4, peoplePerGround: 2000,
    morale: { perLevel: 0.03, mostFromLevels: 0.60, happiness: 0.20, victory: 0.10, weary: { slowYears: 4, slowCost: 0.02, steepCost: 0.15 }, lowest: 0.10, givesUpBelow: 0.50 },
    supplies: { foodPerSoldier: 1, oilPerSoldier: 5, acrossSea: 2, moraleCost: 0.40, margin: 1.05 },
    plans: { better: 0.25, worse: 0.20, fastFront: 1.25, fastLoss: 1.25, bombingFront: 0.5, bombingDamage: 1, defenceLoss: 0.5 },
    bombingNeeds: 0.10, airDefenceLoss: { drones: 0.80, bombers: 0.40, missiles: 0.20, atomicBombs: 0.10 }, bombingLoss: 0.70, groundLoss: 0.30, navalLoss: 0.30, dronesUsed: 0.50,
    ships: { strength: { destroyers: 1, battleships: 1, carriers: 0.25 }, loneCarrier: 2, perCarrier: 8, planeRangeKm: 400, guns: 1 },
    missiles: { spaceLevel: 3, price: 20_000, damage: 0.50 },
    tributeFromWaves: 2, weariness: { slowYears: 5, slowPoints: 1, steepPoints: 4, highestYears: 15, fade: 0.5 }, relationPenalty: 50, outputPerWave: 0.10, economy: { perBomber: 100_000, highest: 0.10 }, peace: { turns: 10, tributeShare: 0.10, breaksAfter: 3 },
    conquest: { regionUnhappiness: 40, relationPenalty: 5, penaltyTurns: 10 },
    uprising: { startBelow: -30, startTurns: 2, fighterShare: 0.5, fightersPerUnit: 100, morale: 2, startFront: 0.5, longestYears: 5, restTurns: 10, relation: -50 },
    helper: { leastShare: 0.50 }, ownWars: 1, attackersAtOnce: 1, defeat: { morale: 0.10, years: 10, levels: 1 },
  },
  /** OPEN — to test, not in the concept (sections 45 and 48; owner, 24 December 2026, Phase 12 step 5f). The Minister of Defence only informs; no rule
   *  reads this. An attack is suggested from an average gain of attackGain of the country and with suppliesNeeded of its oil and food; peace when the
   *  will to fight will be below lowWill or lostWaves are lost; a tribute from heldWaves on. moreForces = by how much of the army's value each force
   *  is made larger to see which helps most. Emergency: any of the upkeep is not paid, or armyShort of the soldiers or supplies, or materialsShort of a material, is missing. */
  generals: { attackGain: 0.03, suppliesNeeded: 0.90, lowWill: 0.60, lostWaves: 2, heldWaves: 2, moreForces: 0.10, armyShort: 0.10, materialsShort: 0.25 },
  /** OPEN — to test (sections 47 to 49; owner, 24 December 2026, Phase 12 step 5e). Military satellites: price of one, upkeep a year as a share
   *  of it, science it needs, materials; battleBonus = strength of all forces per satellite, for at most mostInBattle. sees: from how many
   *  satellites a country sees the forces of its neighbours and of the whole world, rounded or exact. */
  satellites: {
    price: 2_000_000_000, upkeepShare: 0.15, needsLevel: { space: 3, semiconductors: 2 },
    materials: { rareEarthsT: 40_000, lithiumT: 20_000, bauxiteKt: 100_000, oilKbd: 100_000 },
    battleBonus: 0.02, mostInBattle: 5, sees: { neighbours: 1, neighboursExact: 2, world: 3, worldExact: 5 },
  },
  /** OPEN — to test (sections 47 to 49; owner, 24 December 2026, Phase 12 step 8). Atomic bombs: price of one, upkeep a year as a share of it, science
   *  and materials as above. Each military satellite of the victim stops perSatellite of the bombs that air defence leaves, for at most mostSatellites.
   *  Each bomb that arrives takes this share of what is left: forces; workers = those outside farms and the army; others = children and the
   *  elderly; economy = machines, mines and infrastructure. Nobody bombs farms (owner). From bomb number worldFrom within worldWindow turns each one takes
   *  worldFood of the harvests of the whole world for worldTurns turns. The user pays relationPenalty points in the relation target with everybody
   *  for relationTurns turns and unhappiness points for unhappyTurns turns, and nobody trades with it for sanctionTurns turns.
   *  It never gets foreign uranium again, like a country that spies find preparing its first bomb (sanctions.ts). */
  atomicBombs: {
    price: 5_000_000_000, upkeepShare: 0.10, needsLevel: { air: 8, space: 8 }, materials: { uraniumTu: 2_000 },
    perSatellite: 0.05, mostSatellites: 5, forces: 0.30, workers: 0.10, others: 0.03, economy: 0.30,
    worldFrom: 3, worldWindow: 10, worldFood: 0.01, worldTurns: 5,
    relationPenalty: 100, relationTurns: 30, unhappiness: 60, unhappyTurns: 15, sanctionTurns: 10,
  },
  /** OPEN — to test (sections 47 and 48; owner, 24 December 2026, Phase 12 step 5e-3). Civil satellites: price, upkeep, science and materials
   *  as above. What each one that works adds, for at most mostCounted, own and received ones together: food per hectare, output of services,
   *  trade and finance, and like a level of Civil satellites to the transport cost per km. */
  civilSatellites: {
    price: 2_000_000_000, upkeepShare: 0.15, needsLevel: { satellites: 3, semiconductors: 2 },
    materials: { rareEarthsT: 40_000, lithiumT: 20_000, bauxiteKt: 100_000, oilKbd: 100_000 },
    mostCounted: 5, food: 0.01, output: 0.01, transport: 0.05,
  },
  /** OPEN — to test (sections 48 and 49; owner, 24 December 2026, Phase 12 step 5e-2). Sharing what military satellites see: points in the
   *  relation target while it is free, the highest price a year (owner, after the trial of this step: 100 million), and the turns an offer stays open. */
  satelliteSharing: { relationGain: 10, highestPrice: 100_000_000, offerTurns: 1 },
  /** OPEN — to test (section 49, agreed): diplomacy score = scorePerBudget × money spent on a country ÷ its national budget, at
   *  most highestScore. Not in the concept (owner, 22 December 2026, Phase 8): without an order the money goes to the neighbours
   *  and to partners whose trade last turn was at least partnerTradeShare of the smaller GDP of the two. */
  diplomacy: { scorePerBudget: 4000, highestScore: 40, partnerTradeShare: 0.01 },
  /** OPEN — to test (sections 6, 47 and 49, agreed). Spying power grows by perSatellitesLevel per level of Space and satellites,
   *  counter-spying by perComputingLevel per level of Computing; counter-spying × (1 − tourism share of GDP × tourismLoss). A caught spy
   *  takes caughtPenalty from the relation at once; a report is valid in its turn and reportTurns more (0 or 1; owner, 23 December
   *  2026, Phase 11 step 2). After a success (step 4, spy-actions.ts): unrest takes unrestPerBudget × money ÷ the target's national
   *  income happiness points, at most highestUnrest per target and turn from all spies; a stolen level costs theftPriceShare of the
   *  pay its research would cost, at most theftsPerTurn a turn and once per target every turnsBetweenThefts turns. */
  spying: { perSatellitesLevel: 0.05, perComputingLevel: 0.05, tourismLoss: 0.5, caughtPenalty: 10, reportTurns: 1,
    unrestPerBudget: 1000, highestUnrest: 10, theftPriceShare: 0.5, turnsBetweenThefts: 5, theftsPerTurn: 1 },
  /** OPEN — to test (section 49, agreed). Each turn a relation moves by `move` of the way to its target; trade score = tradePerGdp ×
   *  trade between the two ÷ the smaller GDP, at most highestTradeScore. Not in the concept (owner, 22 December 2026, Phase 8
   *  step 2): a relation closer to 0 than smallest becomes 0. */
  relations: { move: 0.20, tradePerGdp: 300, highestTradeScore: 30, smallest: 0.1 },
  /** OPEN — to test (sections 17 and 50; the numbers are not in the concept; owner, 22 December 2026, Phase 8 step 3). Prices of
   *  deals in whole percent of the world price; offerTurns = turns after the offer in which it can still be answered. A country
   *  without its own orders sells its surplus from autoLowestPercent and while the relation is autoLowestRelation or more. */
  deals: { lowestPercent: 50, highestPercent: 200, offerTurns: 1, autoLowestPercent: 100, autoLowestRelation: -20 },
  /** OPEN — to test (sections 16 and 17; the numbers are not in the concept; owner, 22 December 2026, Phase 8 step 4). A trade
   *  agreement needs a relation of startRelation and ends below endRelation; the two pay transportShare of the transport cost
   *  between them; offerTurns = turns after the proposal in which it can still be answered. */
  tradeAgreements: { startRelation: 20, endRelation: 10, transportShare: 0.5, offerTurns: 1 },
  /** OPEN — to test (sections 21 and 22; owner, 23 December 2026, Phase 9 step 1). An alliance needs a relation of startRelation and
   *  lasts `turns` turns. ★ It ends below endRelation; it can be renewed in its last renewalTurns turns; offerTurns = turns after a
   *  proposal in which it can still be answered. A Research alliance adds researchBonus to both sides' research speed. A Trade
   *  alliance (step 2) leaves tradeTransportShare of the transport cost between the two and raises the output of both sides' trade
   *  sector and its demand limit by tradeBonus. A No spying alliance (Phase 11 step 3) raises the counter-spying of both by
   *  counterSpyingBonus. */
  alliances: { startRelation: 50, endRelation: 40, turns: 10, renewalTurns: 2, offerTurns: 1, researchBonus: 0.10, tradeTransportShare: 0, tradeBonus: 0.10, counterSpyingBonus: 0.10, militaryBonus: 0.50 },
  /** OPEN — to test (sections 25 and 26, agreed; vassals.ts, Phase 12 step 10). A protector and its vassal need a relation of startRelation; while it lasts it is
   *  never below lowestRelation. fee = share of the vassal's national income that it pays every turn. Not in the concept (owner, 25 December 2026): a
   *  proposal lapses offerTurns turns after it was made; neither attacks the other in the restTurns full turns after the end; a country without its own orders becomes
   *  a vassal only if another neighbour has at least threatGdp × its GDP. surplusPrice (section 26, agreed; step 11) = share of the world price that a protector
   *  pays for the surplus of its vassal, without transport. */
  vassals: { startRelation: 50, lowestRelation: 50, fee: 0.25, offerTurns: 1, restTurns: 1, threatGdp: 2, surplusPrice: 0.5 },
  /** OPEN — to test (sections 17 and 49, agreed: the same as war). What a sanction takes from the relation target of every pair it
   *  hits, once whatever the number of sanctions. */
  sanctions: { relationPenalty: 50 },
  /** Fixed by the concept (section 35.4): interest of `rate` a year on what is still owed, equal instalments over `turns` turns, at
   *  most highestShare of the borrower's GDP. Not in the concept (owner, 23 December 2026, Phase 10): offerTurns = turns after an
   *  offer or request in which it can still be answered.
   *  absorbAfter (owner, 23 December 2026) = missed full instalments in a row after which the lender absorbs the borrower at the end of the turn (conquest.ts). */
  loans: { rate: 0.07, turns: 10, highestShare: 0.30, offerTurns: 1, absorbAfter: 3 },
  /** OPEN — not in the concept (owner, 22 December 2026, Phase 7 step 2). The most of its experts a country makes scientists
   *  without an order of its own. */
  defaultScientists: { highestExpertShare: 0.5 },
  /** OPEN — to test (section 11, agreed). Inflation on the reserve: it loses reserve ÷ last turn's GDP, at most highest. */
  reserveInflation: { highest: 0.50 },
  /** OPEN — to test (section 47). Level n costs firstCost × costGrowth^(n − 1) points and takes at least baseTurns +
   *  ⌈n ÷ levelsPerExtraTurn⌉ turns. Not in the concept (owner, 22 December 2026, Phase 7): a country's points are divided by
   *  its population ÷ peoplePerScale, so large and small countries need the same effort per person. metals = units needed per 100
   *  scientist-points, before that scale (section 53); speedPerAiLevel = extra points per level of Artificial intelligence.
   *  ★ metalMargin (owner, 22 December 2026, Phase 7 step 3): the science department buys this × the metals it needs now,
   *  because the number of scientists grows. */
  research: { highestLevel: 20, firstCost: 500, costGrowth: 1.3, baseTurns: 2, levelsPerExtraTurn: 2, peoplePerScale: 500_000,
    metals: { rareEarthsT: 0.1, lithiumT: 0.1, copperKt: 0.2 }, metalMargin: 1.25, speedPerAiLevel: 0.05 },
  /** OPEN — to test (section 6, agreed). Effective workers per worker of each level, in every sector (owner, 22 December
   *  2026: section 6 wins over "wasted" in section 8). */
  skillProductivity: { unskilled: 1, skilled: 2, expert: 3 },
  /** OPEN — to test (section 6, agreed). Capital boost = 1 + this × k ÷ (k + 1), so it never goes above 1 + this. */
  capitalBoostMax: 2,
  /** OPEN — to test (section 6, agreed). Science levels that add +100%: science boost = 1 + level ÷ this, with the levels that
   *  raise the same output added (effects.ts). Not in the concept (owner, 22 December 2026, Phase 7 step 4): the materials per
   *  output of industry and manufacturing are divided by the same boost of their own level. Also used for Biotechnology. */
  scienceLevelsToDouble: 10,
  /** OPEN — to test (section 6, agreed). Robotics levels that double the capital one job needs: jobs = capital ÷
   *  (A × (1 + level ÷ this)); the output per worker is multiplied by the same factor (section 47). */
  roboticsLevelsToDouble: 10,
  /** OPEN — to test (section 8: "At most 20% of a sector's workers can move to another sector per turn"). People
   *  leaving one sector in a turn, all levels together, are at most this share of the sector's workers at the start
   *  of stage 3, rounded down to whole people. */
  sectorMoveLimit: 0.20,
  /** OPEN — not in the concept (owner, 17 December 2026: false until decided). Whether the limit above also applies to
   *  unassigned workers. false = unassigned is not a sector, so unassigned workers (turn 1 and new workers every turn)
   *  can always be placed freely. */
  moveLimitAppliesToUnassigned: false,
  /** OPEN — to test (section 8 course table; Phase 3 step 5, Phase 6 step 4). Course length in turns, students per teacher
   *  and cost per student and turn as a share of last turn's GDP per worker.
   *  Skilled course: unskilled students, skilled teachers; expert course: skilled students, expert teachers. A year
   *  group enrolled on turn t graduates at the start of stage 3 on turn t + length. */
  courses: { skilled: { length: 4, studentsPerTeacher: 20, costShare: 0.30 }, expert: { length: 6, studentsPerTeacher: 20, costShare: 0.60 } },
  /** OPEN — not in the concept (owner, 22 December 2026, Phase 6 step 4). Enrolment of a country that gives no order: at
   *  most workforceShare of the workforce per turn, of which expertShare in the expert course, all from services. */
  defaultEnrolment: { workforceShare: 0.02 as number, expertShare: 0.10 as number },
  /** OPEN — not in the concept (owner, 17 December 2026: false until decided). Whether expert teachers may also teach
   *  the skilled course (section 8: a higher level can fill a lower job, but the course table names skilled
   *  teachers). false = each course is taught only by its own teacher level. */
  expertsTeachSkilledCourse: false,
  /** Fixed by the owner (section 8): every country starts with these worker shares. Shares add up to 1. */
  skillSplit: { unskilled: 0.89, skilled: 0.10, expert: 0.01 },
  /** Fixed by the owner (section 4.2): yearly timber in m³ per km² of forest, the same for every country. World
   *  average: about 4 billion m³ of wood removed per year ÷ 40.6 million km² of forest (FAO), rounded to 100. */
  timberM3PerKm2: 100,
  /** OPEN — to test (Phase 4 step 1; not in the concept; owner approved these as a start, 22 December 2026). Real
   *  units per game unit; the real unit is the one in the key, except timber (forestKm2), which is in m³. Sized so
   *  full world extraction roughly covers the section 53 needs of the world's workers; one unit of oil, gas or coal
   *  holds about the same energy (roughly 10 tonnes of oil). Farmland and fish are still to be checked against the
   *  food formula (Phase 5). */
  resourceUnits: {
    farmlandHa: 1, //         1 ha
    waterKm3: 0.000001, //    1,000 m³ (owner, 22 December 2026, Phase 5; 10,000 m³ before)
    fishT: 1, //              1 t
    forestKm2: 10, //         10 m³ of timber
    oilKbd: 0.0002, //        0.2 barrels per day, for a year
    gasBcm: 0.00001, //       10,000 m³
    coalKt: 0.02, //          20 t
    ironOreKt: 0.005, //      5 t
    copperKt: 0.0001, //      100 kg
    bauxiteKt: 0.002, //      2 t
    rareEarthsT: 0.01, //     10 kg
    lithiumT: 0.005, //       5 kg
    uraniumTu: 0.01, //       10 kg
  },
  /** OPEN — to test (section 53, resource use table). What each sector needs per 1,000 output, in game units. "energy" =
   *  units of the energy sector (its output ÷ 1,000); "fuel" = energy fuel (fuelAmounts); "industryProducts" = industry
   *  output ÷ 1,000 of the same country and turn (0.3 ★ not in the concept; owner, 22 December 2026). Mining also needs
   *  the resource it mines, and fuel mines burn their own fuel instead of energy. Services need no energy (owner:
   *  section 6 wins over section 53). Agriculture also needs farmland, which comes from food.perHectare. */
  sectorNeeds: {
    agriculture: { waterKm3: 1 },
    mining: { energy: 0.5 },
    energy: { fuel: 1 },
    industry: { ironOreKt: 1, copperKt: 0.3, bauxiteKt: 0.3, forestKm2: 0.3, energy: 1 },
    manufacturing: { industryProducts: 0.3, rareEarthsT: 0.1, lithiumT: 0.1, energy: 0.5 },
    tourism: { energy: 0.2 },
    trade: { energy: 0.2 },
    finance: { energy: 0.2 },
  },
  /** OPEN — to test (section 6 and the section 53 table; perHectare ★ not in the concept, owner, 22 December 2026).
   *  perPerson: food units each person needs a turn. outputPerUnit: agriculture output, in money units, that gives 1
   *  food unit, and so also the base price of food. perHectare: the most food 1 ha of farmland gives a year. perFishTonne:
   *  food units in 1 tonne of fish (★ owner, 22 December 2026, Phase 5 step 4). farmForExport: countries with spare land and
   *  water also farm the food other countries cannot grow (★ the same; false = each country farms only for its own
   *  people). */
  food: { perPerson: 1, outputPerUnit: 250, perHectare: 10, perFishTonne: 1, farmForExport: true },
  /** OPEN — to test (Phase 4 step 5; not in the concept; owner, 22 December 2026). One unit of yearly extraction
   *  capacity costs this many years of its output at base price. With 5% wear, 3 pays back in about 3.2 years at base
   *  price, 7 years at half price and 1 year at 3× the base price, the same for every resource. */
  capacityCostYears: 3,
  /** OPEN — not in the concept (owner, 22 December 2026: "country" since Phase 5 step 7, "nobody" before). Who pays
   *  the cost of capacity: "nobody" = the cost is only logged; "country" = economy department → outside.economy, and an order
   *  above what that department has left is refused. */
  capacityPayer: 'country' as 'nobody' | 'country',
  /** OPEN — to test (not in the concept; owner, 22 December 2026). Capacity ordered on turn t works from turn t + this
   *  many turns. A whole number, 1 or more. */
  capacityBuildTurns: 1,
  /** OPEN — to test (not in the concept for extraction; owner, 22 December 2026: same as capital wear, section 6).
   *  Share of capacity lost each turn after extracting, to the nearest whole unit. */
  capacityWear: 0.05,
  /** OPEN — to test (section 6, agreed). Share of every sector's capital lost each turn after production, to the nearest
   *  whole unit. Mines wear through capacityWear instead. */
  capitalWear: 0.05,
  /** OPEN — to test (section 47). Every Materials science level takes this much off capitalWear and capacityWear, never below 0;
   *  not off the wear of infrastructure. */
  wearPerMaterialsLevel: 0.002,
  /** OPEN — to test (section 6: share 15% of GDP − taxes; margin and energyReserve ★ not in the concept, owner, 22
   *  December 2026, Phase 5 step 7). A sector gets only the private money it can use. margin: a sector this close to its
   *  limit counts as full, one with more than this share of its goods unsold as unable to sell, and one with less than 1 −
   *  this of its supplies as short of them. energyReserve: private money builds power plants up to this much above the need. */
  privateInvestment: { share: 0.15, margin: 0.01, energyReserve: 0.1 },
  /** OPEN — to test (★ not in the concept; owner, 22 December 2026, Phase 5 step 8). The most a country can sell in a year,
   *  as a share of last turn's goods output (agriculture, mining, energy, industry, manufacturing). servicesCapital: only the
   *  part of services output that capital adds. Tourism is also multiplied by the culture factor. */
  demandLimits: { trade: 0.20, finance: 0.10, tourism: 0.10, servicesCapital: 0.50 },
  /** OPEN — to test (section 6, agreed). Lowest and highest culture factor of tourism. */
  cultureFactor: { lowest: 0.5, highest: 3 },
  /** OPEN — to test (section 6, agreed). Shares of tourism output that tourists pay into the national budget and into
   *  the infrastructure stock. */
  tourism: { budgetShare: 0.05, infrastructureShare: 0.05 },
  /** OPEN — to test (section 11, agreed). Share of the infrastructure stock lost each turn. */
  infrastructureWear: 0.05,
  /** OPEN — to test (section 2, agreed). Infrastructure cost multiplier = base + fromLand × land per person ÷ world land per
   *  person, at most highest. */
  geographyCost: { base: 0.75, fromLand: 0.25, highest: 2 },
  /** OPEN — not in the concept (owner, 22 December 2026). Whether a resource needs capacity to be extracted. Farmland
   *  and water do not: they are used up to their yearly limit from turn 1, or nobody could farm on turn 1. */
  extractionNeedsCapacity: {
    farmlandHa: false, waterKm3: false, fishT: true, forestKm2: true, oilKbd: true, gasBcm: true, coalKt: true,
    ironOreKt: true, copperKt: true, bauxiteKt: true, rareEarthsT: true, lithiumT: true, uraniumTu: true,
  },
  /** OPEN — to test (Phase 4 step 4; owner, 22 December 2026: 0 for all, from section 17: "Unsold surplus is not
   *  stored"). How much of each resource a country may keep at the end of a turn, in years of its yearly limit; null =
   *  no cap. Goods bought this turn are always kept as well, until the end of the next turn. Farmland and water
   *  should stay 0: last year's land cannot be used again. */
  stockCarryOver: {
    farmlandHa: 0, waterKm3: 0, fishT: 0, forestKm2: 0, oilKbd: 0, gasBcm: 0, coalKt: 0, ironOreKt: 0, copperKt: 0,
    bauxiteKt: 0, rareEarthsT: 0, lithiumT: 0, uraniumTu: 0,
  },
  /** OPEN — to test (section 53, resource use table). Units of each resource that give 1 unit of energy fuel. Lithium
   *  counts only from level 1 of Renewable energy; every level gives 10% more energy per unit (scienceLevelsToDouble). */
  fuelAmounts: { coalKt: 1, gasBcm: 1, oilKbd: 1, uraniumTu: 0.1, lithiumT: 0.2 },
  /** OPEN — to test (not in the concept; owner approved as a start, 22 December 2026). The order fuels are taken in
   *  when an order for fuel does not give its own; each fuel exactly once. Coal and gas come first because section 53
   *  gives them no other use in amounts; oil is also needed by the military, lithium by manufacturing and research. */
  fuelChoiceOrder: ['coalKt', 'gasBcm', 'uraniumTu', 'oilKbd', 'lithiumT'],
  /** OPEN — to test (Phase 4 step 5; not in the concept; owner, 22 December 2026). Which resources have a world price.
   *  Farmland and water cannot be shipped and are used at home, so they have none. */
  pricedResources: {
    farmlandHa: false, waterKm3: false, fishT: true, forestKm2: true, oilKbd: true, gasBcm: true, coalKt: true,
    ironOreKt: true, copperKt: true, bauxiteKt: true, rareEarthsT: true, lithiumT: true, uraniumTu: true,
  },
  /** OPEN — to test (section 53: "a typical resource costs about A per unit"; owner, 22 December 2026: typical = the
   *  median world yearly limit of the priced resources). Base price of the typical resource, in A; it sets K. 0.1 since
   *  Phase 5 step 3 (owner; 1 before): at 1, the inputs of 1,000 industry output cost more than the output and a
   *  uranium mine burned more than it dug. */
  typicalPrice: 0.1,
  /** OPEN — to test (section 53). Lowest and highest price, as a multiple of the base price. */
  priceLimits: { lowest: 0.5, highest: 3 },
  /** OPEN — not in the concept (owner, 22 December 2026). Demand ÷ supply on turn 1, and for a resource with neither
   *  demand nor supply. 1 = the base price. */
  firstTurnDemandSupply: 1,
  /** OPEN — not in the concept (owner, 22 December 2026). How fuel that was needed but not burned counts as demand:
   *  "worldLimits" = split over coal, gas, oil and uranium (and lithium with Renewable energy) by their world yearly
   *  limits, in fuel units. */
  unburnedFuelSplit: 'worldLimits',
  /** OPEN — to test (section 2, geography costs, agreed). Transport cost as a share of the price: base + perKm × km
   *  between centres; land and sea neighbours pay only the base; landlockedExtra is added on trade between
   *  non-neighbours. Science of the buyer (section 47) lowers only the part per km:
   *  ÷ (1 + perTransportLevel × Transport level + perSatellitesLevel × Satellites level). */
  transportCost: { base: 0.02, perKm: 0.00001, landlockedExtra: 0.05, perTransportLevel: 0.05, perSatellitesLevel: 0.03 },
  /** OPEN — (owner, 22 December 2026, from the example in section 2). Who must be landlocked for landlockedExtra:
   *  "buyer" = only the buyer; "either" = the buyer or the seller. The buyer always pays it. */
  landlockedPays: 'buyer' as 'buyer' | 'either',
  /** OPEN — not in the concept (owner, 22 December 2026). How buyers and sellers are matched. "equalShareNearest" =
   *  every buyer first gets the same share of what it asked, then the goods come from the lowest transport cost first.
   *  The only way built so far. */
  tradeMatching: 'equalShareNearest',
  /** OPEN — not in the concept (owner, 22 December 2026). The outside account transport money goes to. */
  transportMoneyTo: 'economy',
  /** OPEN — (owner, 22 December 2026, from section 17: "what it has or legitimately acquired"). Goods bought last turn
   *  and not used may be sold. Only true is built so far. */
  resaleAllowed: true,
  /** OPEN — not in the concept (owner, 22 December 2026). A buyer with too little money: "cutAllEqually" = all its
   *  orders are cut by the same proportion and the goods go to the other buyers. The only way built so far. */
  shortOfMoney: 'cutAllEqually',
  /** OPEN — not in the concept (owner, 22 December 2026). When money earned by selling can be spent: "nextTurn", so
   *  the order of trades does not matter. The only way built so far. */
  salesIncomeUsable: 'nextTurn',
  /** OPEN — to test (section 12; 20% is the rate of the concept's examples; owner, 22 December 2026). Tax rate every
   *  country starts with, 0 to 1; each changes its own by an order (systems.ts). */
  taxRate: 0.20,
  /** OPEN — to test (section 46, agreed there; owner, 22 December 2026). The premade systems of government: highest tax rate;
   *  economic productivity and public services efficiency as a change (0.10 = +10%); score and weight of freedom in
   *  happiness (section 13; high 15, medium 10, low 5); revolt threshold (revolts.ts); research speed as a change
   *  (science.ts); military production as a change (forces.ts). Declaring war and "My own system" come with their phases. */
  systems: {
    marketDemocracy: { highestTaxRate: 0.40, productivity: 0.10, servicesEfficiency: 0, freedomScore: 50, freedomWeight: 15, revoltThreshold: 0, researchSpeed: 0.05, militaryProduction: 0, warNeedsHappiness: true, warWeariness: 1.5 },
    socialDemocracy: { highestTaxRate: 0.60, productivity: 0, servicesEfficiency: 0.10, freedomScore: 50, freedomWeight: 15, revoltThreshold: 0, researchSpeed: 0.05, militaryProduction: -0.05, warNeedsHappiness: true, warWeariness: 1.5 },
    singlePartyState: { highestTaxRate: 0.70, productivity: -0.05, servicesEfficiency: 0, freedomScore: -50, freedomWeight: 5, revoltThreshold: -20, researchSpeed: 0, militaryProduction: 0.05, warNeedsHappiness: false, warWeariness: 0.75 },
    militaryRule: { highestTaxRate: 0.60, productivity: -0.10, servicesEfficiency: -0.10, freedomScore: -50, freedomWeight: 5, revoltThreshold: -30, researchSpeed: 0, militaryProduction: 0.15, warNeedsHappiness: false, warWeariness: 0.5 },
    autocracy: { highestTaxRate: 0.50, productivity: 0, servicesEfficiency: 0, freedomScore: 0, freedomWeight: 10, revoltThreshold: -10, researchSpeed: 0, militaryProduction: 0.05, warNeedsHappiness: false, warWeariness: 1 },
    aiTechnocracy: { highestTaxRate: 0.50, productivity: 0.05, servicesEfficiency: 0.10, freedomScore: -50, freedomWeight: 5, revoltThreshold: -10, researchSpeed: 0.10, militaryProduction: 0, warNeedsHappiness: false, warWeariness: 1 },
  },
  /** OPEN — to test (section 13, agreed there; owner, 22 December 2026). Happiness (happiness.ts): the weight of each input
   *  (freedom has its own in systems); the scores of food, jobs and taxes = value at 0 − perShare × share (500 = −5 per 1%);
   *  peace = security of every country until later phases. ★ foodCapFrom: a food shortage of at least this share keeps
   *  happiness at 0 or below (the concept says any shortage). Points per science level (section 47): publicHealthPoints on
   *  the services score, wellbeingPoints on the total; 3 and 2 before, halved by the owner
   *  (22 December 2026), because by turn 40 half of the world was above +20. */
  happiness: {
    weights: { food: 20, income: 15, jobs: 15, taxes: 10, services: 10, infrastructure: 10, security: 10, culture: 5 },
    food: { fed: 20, perShare: 500 }, jobs: { none: 50, perShare: 1000 }, taxes: { none: 50, perShare: 250 }, peace: 20, war: -50, tribute: 30, foodCapFrom: 0.01,
    publicHealthPoints: 1.5, wellbeingPoints: 1,
  },
  /** OPEN — to test (section 13, agreed there; owner, 22 December 2026). Revolts (revolts.ts): turns in a row below the revolt
   *  threshold before one starts; damage = this share of |H| (0.5: H = −30 closes 15% of every economic sector). ★ Turns after
   *  a revolt in which the country may change its system of government. */
  revolt: { startTurns: 2, damageShare: 0.5, systemChangeTurns: 3 },
  /** ★ OPEN — not in the concept (owner, 22 December 2026). System of every country that does not choose one. */
  startSystem: 'autocracy' as 'marketDemocracy' | 'socialDemocracy' | 'singlePartyState' | 'militaryRule' | 'autocracy' | 'aiTechnocracy',
  /** OPEN — not chosen (sections 39, 53.1). How the start seed is chosen, for example from the clock at game start
   *  or typed in by the player. Until the owner decides, newGame(seed) needs an explicit seed. */
  startSeed: null,
  /** Fixed by the owner (section 42 rule 3, 17 December 2026): the smallest amount the accounts hold. Money and debt
   *  move in whole money units, every resource in whole game units (resourceUnits); workers are always whole people.
   *  Only whole numbers (1, 10, 1000 …) are accepted, so totals add up exactly. */
  roundingUnit: { money: 1, resources: 1 },
  /** OPEN — not chosen (section 41 item 9, section 42 rule 5). The yearly report explains a change as significant
   *  when its size is at least this share of the value at the start of the year (0.05 = 5%); any change from a
   *  start of 0 always counts. Smaller changes are only counted. Until the owner decides, 0: every change is shown. */
  significantChange: 0,
  /** OPEN — final order not chosen (section 41: "The exact order may change to avoid calculation dependencies and
   *  unfair timing"). The order nextTurn runs the 9 stages in; each stage must appear exactly once. Until the owner
   *  decides, the order given in section 41. */
  turnStageOrder: [
    'nationalReport', //        1 national report
    'taxesAndBudget', //        2 taxes and budget allocation
    'workforce', //             3 workforce allocation
    'nationalDevelopment', //   4 production, consumption, investment, research, infrastructure, population, happiness
    'loanPayments', //          5 loan payments and default check
    'internationalActions', //  6 diplomacy, trade, loans, intelligence and permitted military actions
    'aiDecisions', //           7 AI decisions
    'worldSimulation', //       8 trade, diplomacy, military interactions
    'annualResults', //         9 annual results, explaining each significant change
  ],
} as const;

export type Settings = typeof settings;
