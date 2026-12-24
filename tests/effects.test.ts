// Phase 7 steps 4 and 5: what science levels do to production, jobs, materials, food, budget efficiency, fuel and wear (sections 6 and 47).
// Levels are set by hand; the expected numbers are worked out here, not with effects.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, subBranchKeys, type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { allUnassigned, economicSectorKeys, type SectorKey } from '../src/game/ledger.ts';
import type { CalcEntry } from '../src/game/calclog.ts';
import { boostsOf, foodPerHectare, materialsPerOutput, wearRate } from '../src/game/effects.ts';
import { totalBoost } from '../src/game/formula.ts';
import { farmersWanted, farmLabourLimit, farmOutputLimits, newFarmers } from '../src/game/farming.ts';
import { administratorsWanted, budgetEfficiency, newStaff, staffNeeded } from '../src/game/government.ts';
import { labourOnlyGdp } from '../src/game/budget.ts';
import { economyStage } from '../src/game/production.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { nextTurn } from '../src/game/turn.ts';

const near = (a: number, b: number, by: number, what = ''): void => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, expected ${b}`);
const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
type Levels = Partial<Record<SubBranchKey, number>>;
const entry = (g: GameState, rule: string, id = 'australia'): CalcEntry => [...g.calcLog.entries].reverse().find((e) => e.rule === rule && e.subject === id) as CalcEntry;
/** Units used of a resource for one reason. */
const used = (g: GameState, resource: string, reason: string): number =>
  g.ledger.moves.reduce((a, m) => a + (m.from === `australia.stocks.${resource}` && m.to.startsWith('outside.use.') && m.reason === reason ? m.amount : 0), 0);

/** Australia with power plants, factories, trade and materials for everything, and these science levels. */
function factories(level: Levels, change: (c: CountryState) => void = () => {}): { g: GameState; c: CountryState; made: () => Record<string, number> } {
  const g = newGame(1);
  const c = get(g, 'australia');
  c.qualityOfLife = 1; // quality of life: tests/balance.test.ts
  c.jobs = {
    unskilled: { ...allUnassigned(0), services: 1000000, energy: 900000, industry: 100000, trade: 50000 },
    skilled: { ...allUnassigned(0), manufacturing: 20000 },
    expert: allUnassigned(0),
  };
  c.workforce = 2070000;
  c.output.agriculture = 1e12; // no demand limit is reached
  Object.assign(c.capital, { energy: 1e9, industry: 1e8, manufacturing: 2e7, trade: 5e7 });
  for (const r of resourceKeys) c.stocks[r] = 1e7;
  c.research.level = level;
  change(c);
  return { g, c, made: () => { economyStage(g); return { ...c.output }; } };
}

test('each level acts on its own sectors only; levels on the same output are added, Robotics is multiplied', () => {
  const c = newGame(1).countries[0];
  c.qualityOfLife = 1;
  const boosted: Partial<Record<SubBranchKey, Partial<Record<SectorKey, number>>>> = {
    agriculture: { agriculture: 1.3 }, mining: { mining: 1.3 }, energy: { energy: 1.3 }, industry: { industry: 1.3 }, manufacturing: { manufacturing: 1.3 }, services: { services: 1.3 },
    semiconductors: { manufacturing: 1.3 }, computing: { services: 1.3, trade: 1.3, finance: 1.3 }, robotics: { mining: 1.3, industry: 1.3, manufacturing: 1.3 },
  };
  for (const b of subBranchKeys) {
    c.research.level = { [b]: 3 };
    for (const k of economicSectorKeys) near(totalBoost(boostsOf(c, settings, k), settings), boosted[b]?.[k] ?? 1, 1e-12, `${b} on ${k}`);
  }
  c.research.level = { manufacturing: 2, semiconductors: 3, robotics: 4, services: 1, computing: 5 };
  near(totalBoost(boostsOf(c, settings, 'manufacturing'), settings), 1.5 * 1.4, 1e-12);
  near(totalBoost(boostsOf(c, settings, 'services'), settings), 1.6, 1e-12);
  c.system = 'marketDemocracy';
  near(totalBoost(boostsOf(c, settings, 'manufacturing'), settings), 1.5 * 1.4 * 1.1, 1e-12);
});

test('turn 1: every level is 0, so nothing changes; the labour-only GDP never counts science', () => {
  const c = newGame(1).countries[0];
  c.qualityOfLife = 1;
  assert.deepEqual(c.research.level, {});
  for (const k of economicSectorKeys) assert.equal(totalBoost(boostsOf(c, settings, k), settings), 1);
  assert.deepEqual([foodPerHectare(c, settings), materialsPerOutput(c, 'industry', settings), administratorsWanted(c, settings)], [10, 1, staffNeeded(c, settings).administration]);
  const before = labourOnlyGdp(c, settings);
  c.research.level = Object.fromEntries(subBranchKeys.map((k) => [k, 5]));
  assert.equal(labourOnlyGdp(c, settings), before);
});

test('sector science, Semiconductors and Computing raise the output of a year', () => {
  const plain = factories({}).made();
  // Section 6: capital = A × workers gives ×2 in industry; manufacturing is skilled, k = 0.5, ×1.667.
  assert.equal(plain.industry, 2e8);
  near(plain.manufacturing, 4e7 * (1 + 1 / 1.5), 1);
  const more = factories({ industry: 5, manufacturing: 1, semiconductors: 2, computing: 3, services: 1 });
  const o = more.made();
  near(o.industry, 2e8 * 1.5, 1);
  near(o.manufacturing, plain.manufacturing * 1.3, 2);
  near(o.trade, plain.trade * 1.3, 2);
  near(o.services, plain.services * 1.4, 2);
  const log = entry(more.g, 'production').inputs;
  assert.deepEqual([log.industryScience, log.manufacturingScience, log.tradeScience, log.servicesScience, log.agricultureScience], [5, 3, 3, 4, undefined]);
});

test('Robotics: fewer jobs for the same capital, more output per worker; the workers without a job are unemployed', () => {
  const plain = factories({});
  plain.made();
  const powerIdle = plain.c.unemployed; // more power workers than needed, in every variant of this test
  const { g, c, made } = factories({ robotics: 5 });
  const o = made();
  // Jobs 100,000 ÷ 1.5 and 20,000 ÷ 1.5. k = 1.5, so the capital boost is 2.2 and a worker makes 1.5 × 2.2.
  near(o.industry, 1000 * 66666 * (1 + (2 * 1e8) / (1e8 + 66666000)) * 1.5, 2);
  assert.ok(o.industry > 2e8);
  const jobless = entry(g, 'employment').inputs;
  assert.deepEqual([jobless.industryWithoutJob, jobless.manufacturingWithoutJob, jobless.tradeWithoutJob], [100000 - 66666, 20000 - 13333, undefined]);
  assert.ok(powerIdle > 0 && c.unemployed > jobless.industryWithoutJob);
  assert.equal(entry(g, 'production').inputs.robotics, 5);
});

test('new workers fill only the jobs that Robotics leaves', () => {
  const placed = (level: Levels): number => {
    const { g, c } = factories(level, (x) => {
      x.capital.manufacturing = 0;
      x.jobs.unskilled = { ...allUnassigned(200000), agriculture: 2e7, services: 1800000, industry: 60000 }; // farmers and staff enough
      x.jobs.skilled = { ...allUnassigned(0), administration: 1e7, health: 1e7, teaching: 1e7 };
    });
    workforceStage(g, undefined, () => []);
    return c.jobs.unskilled.industry;
  };
  assert.equal(placed({}), 100000);
  assert.equal(placed({ robotics: 2 }), Math.floor(100000 / 1.2));
  assert.equal(placed({ robotics: 10 }), 60000, 'no free job: nobody joins');
});

test('mines: science and Robotics lower the miners needed, never the ore; no extra cut of the jobs', () => {
  const mine = (level: Levels): { ore: number; miners: number } => {
    const { g, c, made } = factories(level, (x) => {
      x.extractionCapacity.ironOreKt = 100000;
      x.jobs.unskilled.mining = 500000;
    });
    c.stocks.ironOreKt = 0;
    made();
    return { ore: g.ledger.moves.filter((m) => m.from === 'outside.nature.ironOreKt' && m.to === 'australia.stocks.ironOreKt').reduce((a, m) => a + m.amount, 0), miners: entry(g, 'production').inputs.miningWorkersNeeded };
  };
  const plain = mine({});
  const both = mine({ mining: 2, robotics: 5 });
  assert.equal(plain.ore, 100000);
  assert.equal(both.ore, 100000);
  // y = A × miners, V = value, K = 3V, g = 1.2 × 1.5: g × y × (1 + 2K ÷ (K + y)) = V.
  const value = (miners: number, boost: number, v: number): number => boost * 1000 * miners * (1 + (6 * v) / (3 * v + 1000 * miners));
  const v = 1000 * plain.miners / ((Math.sqrt(76) - 8) / 2);
  near(value(plain.miners, 1, v), v, v * 1e-9);
  near(value(both.miners, 1.8, v), v, v * 1e-9);
  assert.ok(both.miners < plain.miners / 1.8);
});

test('Industry and Manufacturing science lower the materials per output, not the energy; Semiconductors do not', () => {
  const plain = factories({});
  plain.made();
  const more = factories({ industry: 5, manufacturing: 5 });
  const o = more.made();
  // 50% more output from the same materials.
  for (const r of ['ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2']) near(used(more.g, r, 'industry'), used(plain.g, r, 'industry'), 1, r);
  assert.equal(used(more.g, 'ironOreKt', 'industry'), 200000);
  near(used(more.g, 'rareEarthsT', 'manufacturing'), (o.manufacturing / 1e6) * 100 / 1.5, 1);
  near(entry(more.g, 'production').inputs.industryProductsNeeded, ((o.manufacturing / 1000) * 0.3) / 1.5, 0.01);
  // Energy per 1,000 of output: industry 1, manufacturing 0.5, trade 0.2.
  near(entry(more.g, 'production').inputs.energyNeeded, (o.industry + 0.5 * o.manufacturing + 0.2 * o.trade) / 1000, 0.01);
  const chips = factories({ semiconductors: 5 });
  const p = chips.made();
  near(used(chips.g, 'rareEarthsT', 'manufacturing'), (p.manufacturing / 1e6) * 100, 1);
});

test('short of iron: the same iron makes 10% more per level', () => {
  const short = (c: CountryState): void => { c.stocks.ironOreKt = 50000; };
  assert.equal(factories({}, short).made().industry, 5e7);
  near(factories({ industry: 4 }, short).made().industry, 7e7, 2);
});

test('Energy science and Computing at a limit: the same output with fewer workers', () => {
  const plain = factories({});
  const a = plain.made();
  const science = factories({ energy: 5 });
  const b = science.made();
  assert.equal(b.energy, a.energy);
  assert.equal(used(science.g, 'coalKt', 'energy (fuel)'), used(plain.g, 'coalKt', 'energy (fuel)'), 'the same fuel');
  assert.ok(entry(science.g, 'production').inputs.energyWorkersNeeded < entry(plain.g, 'production').inputs.energyWorkersNeeded / 1.4);
  assert.ok(science.c.unemployed > plain.c.unemployed);

  const lowDemand = (c: CountryState): void => { c.output.agriculture = 2e8; }; // trade may sell 20% of it
  const t0 = factories({}, lowDemand);
  const t5 = factories({ computing: 5 }, lowDemand);
  assert.deepEqual([t0.made().trade, t5.made().trade], [4e7, 4e7]);
  assert.ok(entry(t5.g, 'employment').inputs.tradeWithoutJob > entry(t0.g, 'employment').inputs.tradeWithoutJob);
});

test('Agriculture science needs fewer farmers; Biotechnology raises the food per hectare, not the water limit', () => {
  const g = newGame(1);
  const japan = get(g, 'japan'); // cannot feed itself: too little land
  const egypt = get(g, 'egypt'); // too little water
  const before = { japan: farmOutputLimits(japan, settings), egypt: farmOutputLimits(egypt, settings), farmers: farmersWanted(japan, settings).wanted, dry: farmersWanted(egypt, settings).wanted };
  assert.ok(before.japan.land < before.japan.water && before.egypt.water < before.egypt.land);
  for (const c of [japan, egypt]) c.research.level = { biotechnology: 2 };
  near(farmOutputLimits(japan, settings).land, before.japan.land * 1.2, 1);
  assert.equal(farmOutputLimits(japan, settings).water, before.japan.water);
  near(farmersWanted(japan, settings).wanted, before.farmers * 1.2, 2, 'more farmers: the country grows more of its own food');
  assert.equal(farmersWanted(egypt, settings).wanted, before.dry);
  for (const c of [japan, egypt]) c.research.level = { agriculture: 2 };
  near(farmOutputLimits(japan, settings).land, before.japan.land, 1);
  near(farmersWanted(japan, settings).wanted, before.farmers / 1.2, 2);
  near(farmLabourLimit(japan, settings), before.japan.land / 1200, 1);
});

test('Biotechnology on the farm: the same hectares feed more people, and exporters are needed less', () => {
  const grow = (level: Levels) => {
    const g = newGame(1);
    const c = get(g, 'uk');
    c.research.level = level;
    c.jobs.unskilled.agriculture += 5e6; // more than the land can use
    c.jobs.unskilled.services -= 5e6;
    economyStage(g);
    const land = g.ledger.moves.filter((m) => m.from === 'uk.stocks.farmlandHa' && m.to.startsWith('outside.use.')).reduce((a, m) => a + m.amount, 0);
    return { output: c.output.agriculture, land, inputs: entry(g, 'production', 'uk').inputs };
  };
  const plain = grow({});
  const bio = grow({ biotechnology: 3 });
  near(bio.output, plain.output * 1.3, plain.output * 1e-4);
  near(bio.land, plain.land, 1);
  assert.deepEqual([plain.inputs.foodPerHectare, bio.inputs.foodPerHectare], [undefined, 13]);

  const exporters = (biotechnology: number): number => {
    const g = newGame(1, { ...settings, startAllocation: 'allUnassigned' } as Settings);
    for (const c of g.countries) c.research.level = { biotechnology };
    return [...newFarmers(g.countries, settings).values()].reduce((a, f) => a + f.forExport, 0);
  };
  assert.ok(exporters(5) < exporters(0));
});

test('Artificial intelligence: +5 points of budget efficiency per level, at most 100%; fewer administrators are then wanted', () => {
  const g = newGame(1);
  const c = get(g, 'uk');
  const needed = staffNeeded(c, settings).administration;
  const at = (administrators: number, level: number): number => {
    c.jobs.skilled.administration = administrators;
    c.research.level = { artificialIntelligence: level };
    return budgetEfficiency(c, settings).efficiency;
  };
  near(at(0, 1), 0.85, 1e-12);
  near(at(needed / 2, 1), 0.95, 1e-12);
  assert.deepEqual([at(needed, 1), at(needed / 2, 3), at(0, 20)], [1, 1, 1]);
  const wanted = (level: number): number => { at(0, level); return administratorsWanted(c, settings); };
  assert.deepEqual([0, 1, 2, 3, 4, 9].map(wanted), [needed, Math.ceil(needed * 0.75), Math.ceil(needed * 0.5), Math.ceil(needed * 0.25), 0, 0]);
  // Placement stops there, and that is enough for 100%; administrators already there stay.
  at(0, 1);
  assert.equal(newStaff(c, 1e7, settings).administration, Math.ceil(needed * 0.75));
  near(at(Math.ceil(needed * 0.75), 1), 1, 1e-12);
  at(needed, 4);
  workforceStage(g);
  assert.equal(c.jobs.skilled.administration, needed);
  assert.throws(() => budgetEfficiency(c, { ...settings, budgetEfficiency: { ...settings.budgetEfficiency, perAiLevel: -1 } } as unknown as Settings), /perAiLevel/);
});

test('Artificial intelligence is written in the log of the budget efficiency', () => {
  const g = newGame(1);
  const c = get(g, 'uk');
  c.jobs.skilled.services += c.jobs.skilled.administration;
  c.jobs.skilled.administration = 0;
  c.research.level = { artificialIntelligence: 2 };
  workforceStage(g);
  near(c.budgetEfficiency, 0.9, 1e-12);
  near(entry(g, 'budgetEfficiency', 'uk').inputs.fromAi, 0.1, 1e-12);
});

test('private investment in services counts the science of the services', () => {
  const g = newGame(1);
  nextTurn(g);
  const c = get(g, 'uk');
  c.research.level = { services: 12, computing: 8 }; // three times the output, so capital has to add only a third as much per worker
  c.capital.services = 0;
  nextTurn(g);
  const w = 1000 * entry(g, 'production', 'uk').inputs.servicesEffectiveWorkers;
  const goods = c.output.agriculture + c.output.mining + c.output.energy + c.output.industry + c.output.manufacturing;
  // Capital may add half of the goods output: w × 3 × 2K ÷ (K + w) = goods ÷ 2.
  const extra = goods / 2 / (3 * w * c.qualityOfLife);
  assert.ok(extra < 2);
  const i = entry(g, 'privateInvestment', 'uk');
  near(i.inputs.servicesCanUse, Math.min((w * extra) / (2 - extra) - (c.capital.services - (i.result.services ?? 0)), i.result.planned), 2);
  assert.ok(i.inputs.servicesCanUse > 0);
});

/** Australia with lithium as its only fuel, and mines of these sizes with enough miners. */
function onLithium(level: Levels, lithium: number, mine = 0, change: (c: CountryState) => void = () => {}): ReturnType<typeof factories> {
  return factories(level, (c) => {
    for (const r of ['coalKt', 'gasBcm', 'oilKbd', 'uraniumTu'] as const) c.stocks[r] = 0;
    c.stocks.lithiumT = lithium;
    c.extractionCapacity.lithiumT = mine;
    c.jobs.unskilled.services -= 100000;
    c.jobs.unskilled.mining = 100000;
    change(c);
  });
}

test('Renewable energy: from level 1 a country runs on lithium alone, with 10% more energy per unit and level', () => {
  const without = onLithium({}, 1e7);
  assert.equal(without.made().energy, 0);
  assert.equal(without.c.output.industry, 0);
  const burned = (level: number): number => {
    const f = onLithium({ renewableEnergy: level }, 1e7);
    const energy = f.made().energy / 1000;
    near(f.c.output.energy / 1000, entry(f.g, 'production').inputs.energyNeeded, 1);
    near(used(f.g, 'lithiumT', 'energy (fuel)'), (energy * 0.2) / (1 + level / 10), 1.01);
    return energy;
  };
  near(burned(1), burned(10), 1);
});

test('power plants burn only the lithium that research and factories leave', () => {
  const full = onLithium({ renewableEnergy: 1 }, 1e7, 0, (c) => { c.jobs.expert.research = 10000; });
  full.made();
  const forFactories = used(full.g, 'lithiumT', 'manufacturing');
  assert.ok(forFactories > 1000);
  // No science money, so research takes nothing; the factories' lithium is kept although energy is short.
  const { g, c, made } = onLithium({ renewableEnergy: 1 }, forFactories + 550);
  made();
  assert.equal(used(g, 'lithiumT', 'energy (fuel)'), 550);
  near(c.output.energy, (550 * 1.1 * 1000) / 0.2, 1);
  assert.ok(entry(g, 'production').inputs.energyShare < 0.5);
  // With money for its scientists, research (0.1 per 100) keeps its part too.
  const r = onLithium({ renewableEnergy: 1 }, forFactories + 550, 0, (x) => { x.jobs.expert.research = 10000; x.gdp = 1e9; x.budget.science = 1e9; });
  r.made();
  assert.equal(used(r.g, 'lithiumT', 'research'), 10);
  assert.equal(used(r.g, 'lithiumT', 'energy (fuel)'), 540);
});

test('with Renewable energy lithium mines run first, on their own lithium, and feed the power plants the same turn', () => {
  const plain = onLithium({}, 0, 1e5);
  plain.made();
  assert.equal(plain.c.stocks.lithiumT, 0); // no fuel, no energy, no lithium
  const { g, c, made } = onLithium({ renewableEnergy: 1 }, 0, 1e5);
  made();
  assert.equal(g.ledger.moves.reduce((a, m) => a + (m.from === 'outside.nature.lithiumT' && m.to === 'australia.stocks.lithiumT' ? m.amount : 0), 0), 1e5);
  const own = used(g, 'lithiumT', 'fuel mines');
  const price = c.output.mining / 1e5;
  near(own, ((0.5 * 1e5 * price) / 1000) * (0.2 / 1.1), 1.01);
  assert.ok(used(g, 'lithiumT', 'energy (fuel)') > 0 && c.output.energy > 0);
});

test('Materials science lowers the wear of capital and mines by 0.2 points per level, never of infrastructure', () => {
  assert.deepEqual([0, 5, 20].map((n) => {
    const c = get(newGame(1), 'uk');
    c.research.level = { materials: n };
    return Math.round(1e6 * wearRate(c, 0.05, settings));
  }), [50000, 40000, 10000]);
  const c = get(newGame(1), 'uk');
  c.research.level = { materials: 20 };
  assert.equal(wearRate(c, 0.03, settings), 0);
  assert.throws(() => wearRate(c, 0.05, { ...settings, wearPerMaterialsLevel: -1 } as unknown as Settings), /wearPerMaterialsLevel/);

  const year = (level: number) => {
    const g = newGame(1);
    const x = get(g, 'australia');
    x.research.level = { materials: level };
    x.capital.industry = 1e6;
    x.extractionCapacity.coalKt = 1e6;
    x.infrastructure = 1e6;
    nextTurn(g);
    return { capital: entry(g, 'capitalWear').result.industry, mines: entry(g, 'capacityWear').result.coalKt, infrastructure: x.infrastructure };
  };
  const [none, five] = [year(0), year(5)];
  assert.deepEqual([none.capital, none.mines, five.capital, five.mines], [50000, 50000, 40000, 40000]);
  assert.equal(five.infrastructure, none.infrastructure);
});
