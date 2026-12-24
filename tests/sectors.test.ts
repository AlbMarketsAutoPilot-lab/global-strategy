// Phase 5 step 3: sector needs, energy, mines and jobs. Capital, workers and stocks are set by the tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { settings } from '../src/game/settings.ts';
import { allUnassigned, economicSectorKeys, skillKeys, type SectorKey } from '../src/game/ledger.ts';
import { minersNeeded, mineValue, staffShare } from '../src/game/mining.ts';
import { formulaOutput } from '../src/game/formula.ts';
import { economyStage, produce } from '../src/game/production.ts';
import { basePrices, demandAndSupply } from '../src/game/prices.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { nextTurn } from '../src/game/turn.ts';
import type { CalcEntry } from '../src/game/calclog.ts';

const near = (a: number, b: number, tolerance: number, what = ''): void => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not near ${b}`);
const byId = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
/** Unskilled workers in the sectors named, skilled in manufacturing and finance. */
function staff(c: CountryState, places: Partial<Record<SectorKey, number>>): void {
  c.jobs = { unskilled: allUnassigned(0), skilled: allUnassigned(0), expert: allUnassigned(0) };
  for (const [k, n] of Object.entries(places)) c.jobs[k === 'manufacturing' || k === 'finance' ? 'skilled' : 'unskilled'][k as SectorKey] = n;
}
const last = (g: GameState, rule: string, note = ''): CalcEntry =>
  [...g.calcLog.entries].reverse().find((e) => e.rule === rule && (e.note ?? '').startsWith(note)) as CalcEntry;
const run = (g: GameState, c: CountryState): CalcEntry => { produce(g, c, basePrices(g)); return last(g, 'production'); };

const at = (scienceLevel: number) => ({ scienceLevel, productivity: 1 });

test('mine workers: the number that makes the formula give exactly the mine’s full value', () => {
  near(minersNeeded(1000, at(0), settings), (Math.sqrt(76) - 8) / 2, 1e-9);
  assert.equal(minersNeeded(0, at(0), settings), 0);
  for (const science of [0, 5]) {
    const w = minersNeeded(1e6, at(science), settings);
    near(formulaOutput({ effective: w, capital: 3e6, ...at(science), supply: 1 }, settings), 1e6, 1e-3);
    assert.equal(staffShare(1e6, w, at(science), settings), 1);
    assert.equal(staffShare(1e6, w * 100, at(science), settings), 1, 'never above the capacity');
    const half = staffShare(1e6, w / 2, at(science), settings);
    assert.ok(half > 0.5 && half < 0.52, `${half}`);
  }
});

test('a mine without workers extracts nothing; fuel mines run on their own fuel without any energy sector', () => {
  const g = newGame(1);
  const c = byId(g, 'australia');
  c.extractionCapacity.coalKt = 100000;
  c.extractionCapacity.ironOreKt = 100000;
  staff(c, {});
  run(g, c);
  assert.deepEqual([c.stocks.coalKt, c.stocks.ironOreKt, c.output.mining], [0, 0, 0]);
  staff(c, { mining: 1e6 });
  const e = run(g, c);
  const price = basePrices(g).coalKt as number;
  const own = Math.ceil(100000 * price * 0.5 / 1000);
  assert.equal(c.stocks.coalKt, 100000 - own);
  assert.equal(g.ledger.outside['outside.use.coalKt'], own);
  assert.equal(c.stocks.ironOreKt, 0, 'iron needs energy');
  assert.equal(c.output.mining, Math.floor(100000 * price), 'output = units extracted × base price');
  assert.equal(e.inputs.energyShare, 0);
  near(e.inputs.miningCapital, 3 * mineValue(g, c, basePrices(g)), 1e-3);
});

/** Australia with every sector running and `power` of energy capital and workers. */
function industrial(power: number): { g: GameState; c: CountryState } {
  const g = newGame(1);
  const c = byId(g, 'australia');
  c.qualityOfLife = 1; // tests/balance.test.ts
  for (const r of ['coalKt', 'ironOreKt', 'copperKt', 'bauxiteKt', 'forestKm2', 'rareEarthsT', 'lithiumT'] as const) {
    c.extractionCapacity[r] = Math.min(yearlyLimit(c, r), 1000000);
  }
  staff(c, { mining: 5000000, energy: power, industry: 100000, manufacturing: 50000, tourism: 10000, trade: 10000, finance: 10000 });
  c.output.agriculture = 1e12; // last year's goods output, so no demand limit is reached (demand.test.ts)
  Object.assign(c.capital, { energy: power * 1000, industry: 1e8, manufacturing: 5e7, tourism: 1e7, trade: 1e7, finance: 1e7 });
  return { g, c };
}
const used = (g: GameState, r: ResourceKey): number => g.ledger.outside[`outside.use.${r}`] ?? 0;

test('enough of everything: every sector gives its full formula output and uses exactly what section 53 says', () => {
  const { g, c } = industrial(1000000);
  const e = run(g, c);
  assert.equal(e.inputs.energyShare, 1);
  assert.equal(c.output.industry, 2e8); // 100,000 workers, capital boost ×2
  assert.equal(c.output.manufacturing, Math.floor(1000 * 100000 * (1 + 2 * 0.5 / 1.5))); // skilled count twice, k = 0.5
  assert.equal(c.output.tourism, 2e7);
  assert.equal(used(g, 'ironOreKt'), 200000);
  assert.equal(used(g, 'copperKt'), 60000);
  assert.equal(used(g, 'rareEarthsT'), Math.ceil(c.output.manufacturing / 10000));
  // Energy made = energy needed, not the most the plants could make; 1 coal per unit.
  assert.ok(c.output.energy < 2e9);
  near(c.output.energy, e.inputs.energyNeeded * 1000, 1);
  assert.equal(last(g, 'resourceUse', 'energy').result.coalKt, Math.ceil(e.inputs.energyNeeded));
});

test('energy short: mines, industry, manufacturing and the rest all run at the same share, and nothing is wasted', () => {
  const full = industrial(1000000);
  run(full.g, full.c);
  const { g, c } = industrial(50000);
  const e = run(g, c);
  const share = e.inputs.energyShare;
  assert.ok(share > 0.1 && share < 0.9, `${share}`);
  for (const k of ['industry', 'manufacturing', 'tourism', 'trade', 'finance'] as const) near(c.output[k], full.c.output[k] * share, 1, k);
  const iron = (x: { g: GameState }): number => -(x.g.ledger.outside['outside.nature.ironOreKt']);
  near(iron({ g }), iron(full) * share, 1);
  near(used(g, 'ironOreKt'), c.output.industry / 1000, 1);
  // The full need still counts as demand.
  near(demandAndSupply(g).demand.ironOreKt, full.c.output.industry / 1000, 1e-6);
  assert.equal(c.output.energy, 1e8);
});

test('materials short: a sector asks only for the energy it can use, and the others lose nothing', () => {
  const { g, c } = industrial(1000000);
  c.extractionCapacity.ironOreKt = 50000; // industry needs 200,000
  const e = run(g, c);
  assert.equal(e.inputs.energyShare, 1);
  assert.equal(c.output.industry, 5e7);
  assert.equal(c.output.tourism, 2e7);
  near(e.inputs.industrySupply, 0.25, 1e-9);
});

test('manufacturing is held back by its own country’s industry products', () => {
  const { g, c } = industrial(1000000);
  c.capital.industry = 1e6; // 1,000 jobs: 2,000 per worker = 2,000 products
  const e = run(g, c);
  assert.equal(c.output.industry, 2e6);
  near(c.output.manufacturing, 2e6 / 0.3, 1);
  assert.ok(e.inputs.manufacturingSupply < 0.05);
  c.capital.industry = 0;
  run(g, c);
  assert.equal(c.output.manufacturing, 0);
});

test('jobs come from capital: workers beyond them add nothing', () => {
  const a = industrial(1000000);
  const b = industrial(1000000);
  b.c.jobs.unskilled.industry *= 10;
  run(a.g, a.c);
  run(b.g, b.c);
  assert.equal(a.c.output.industry, b.c.output.industry);
});

test('random economies in all 140 countries: energy and materials balance, no output without its supplies', () => {
  const g = newGame(1);
  let seed = 42;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const c of g.countries) {
    const n = c.workforce / 20;
    const places = {} as Partial<Record<SectorKey, number>>;
    for (const k of ['mining', 'energy', 'industry', 'manufacturing', 'tourism', 'trade', 'finance'] as const) {
      places[k] = Math.floor(rnd() * n);
      if (k !== 'mining') c.capital[k] = rnd() < 0.15 ? 0 : Math.floor(rnd() * n * 2000);
    }
    staff(c, places);
    c.output.agriculture = 1e14; // no demand limits here
    for (const r of resourceKeys) if (settings.extractionNeedsCapacity[r]) c.extractionCapacity[r] = Math.floor(rnd() * yearlyLimit(c, r));
  }
  economyStage(g);
  let short = 0, plenty = 0;
  for (const e of g.calcLog.entries.filter((x) => x.rule === 'production')) {
    const c = byId(g, e.subject);
    const base = basePrices(g);
    const share = e.inputs.energyShare ?? 1;
    if (share < 1) short++; else plenty++;
    const uses = g.calcLog.entries.filter((x) => x.rule === 'resourceUse' && x.subject === e.subject);
    const of = (note: string, r: string): number => uses.find((x) => x.note?.startsWith(note))?.result[r] ?? 0;
    // Energy used by the sectors = energy made (whole units of each mine are rounded down).
    let otherMines = 0, slack = 1;
    for (const x of g.calcLog.entries.filter((y) => y.rule === 'extraction' && y.subject === e.subject)) {
      for (const r of ['fishT', 'forestKm2', 'ironOreKt', 'copperKt', 'bauxiteKt', 'rareEarthsT', 'lithiumT'] as const) {
        otherMines += (x.result[r] ?? 0) * (base[r] as number);
      }
    }
    for (const r of resourceKeys) slack += 2 * (base[r] ?? 0);
    const usedEnergy = 0.5 * otherMines + c.output.industry + 0.5 * c.output.manufacturing + 0.2 * (c.output.tourism + c.output.trade + c.output.finance);
    assert.ok(usedEnergy <= c.output.energy + slack, `${e.subject}: used ${usedEnergy}, made ${c.output.energy}`);
    assert.ok(usedEnergy >= c.output.energy - slack - 0.001 * c.output.energy, `${e.subject}: used ${usedEnergy}, made ${c.output.energy}`);
    // Materials: exactly the section 53 amounts, rounded up.
    for (const [r, per] of [['ironOreKt', 1], ['copperKt', 0.3], ['bauxiteKt', 0.3], ['forestKm2', 0.3]] as const) near(of('industry', r), c.output.industry * per / 1000, 1.001, `${e.subject} ${r}`);
    for (const r of ['rareEarthsT', 'lithiumT'] as const) near(of('manufacturing', r), c.output.manufacturing * 0.1 / 1000, 1.001, `${e.subject} ${r}`);
    assert.ok(0.3 * c.output.manufacturing <= c.output.industry + 1, e.subject);
    for (const r of resourceKeys) assert.ok(c.stocks[r] >= 0);
  }
  assert.ok(short > 10 && plenty > 10, `${short} short, ${plenty} with enough`);
});

test('10 turns of a running economy: checks pass, twice identical, outputs fall as the mines wear', () => {
  const play = (): GameState => {
    const { g, c } = industrial(1000000);
    g.settings = { ...g.settings, defaultEnrolment: { workforceShare: 0, expertShare: 0 }, qualityOfLife: { ...g.settings.qualityOfLife, power: 0 } as unknown as typeof g.settings.qualityOfLife }; // graduates would fill missing miners' jobs
    // Keep the accounts consistent: workers come from the country's own workforce.
    const all = { ...c.workers };
    staff(c, { mining: 1500000, energy: 300000, industry: 100000, manufacturing: 50000, tourism: 10000, trade: 10000, finance: 10000 });
    for (const k of skillKeys) {
      let placed = 0;
      for (const p of economicSectorKeys) placed += c.jobs[k][p];
      assert.ok(placed <= all[k]);
      c.jobs[k].services += all[k] - placed;
    }
    for (let t = 0; t < 10; t++) nextTurn(g);
    return g;
  };
  const a = play();
  const mined = a.calcLog.entries.filter((e) => e.rule === 'production' && e.subject === 'australia').map((e) => e.result.mining);
  assert.ok(mined.every((v, i) => v > 0 && (i === 0 || v < mined[i - 1])), JSON.stringify(mined));
  assert.equal(JSON.stringify(play()), JSON.stringify(a));
});
