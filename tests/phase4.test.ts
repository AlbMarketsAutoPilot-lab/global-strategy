// Phase 4 acceptance check (Part XIII: "No extracting, using or selling what a country does not have"). Step 7.
// 20 turns with the real stages and settings, given test orders for capacity, use and trade, an alliance, and test
// money through the ledger. The inputs exist only in this test; they are not game rules. The checks read the ledger's
// moves and the balances noted before each stage, not the game's own results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, noParts, type GameState } from '../src/game/state.ts';
import { resourceKeys, type CountryState, type ResourceKey } from '../src/game/world-turn1.ts';
import { snapshot, totalsByKind, type Move } from '../src/game/ledger.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import { nextTurn, stages, type Stage, type StageName } from '../src/game/turn.ts';
import { capacityInBuild, type CapacityOrder } from '../src/game/extraction.ts';
import { settings } from '../src/game/settings.ts';
import { fullMinesStage } from './full-mines.ts';
import { populationStage } from '../src/game/population.ts';
import { basePrices, pricedKeys, worldLimits } from '../src/game/prices.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { tradeStage, type TradeOrder } from '../src/game/trade.ts';
import { fuelKeys, useResources, type Needs } from '../src/game/use.ts';
import { openEconomy } from './open-budget.ts';

const SEED = 12345;
const TURNS = 20;
const HOLDERS = 5; // largest holders per resource that build capacity
const BUYERS = 20;
const ALLIES = ['australia', 'japan', 'germany', 'portugal'];
/** By place in the buyer list: one buyer gets too little money, one gets none. */
const POOR = 3;
const NO_MONEY = 4;

type Expect = RegExp | null; // null = must be accepted; a pattern = must be refused with a matching reason
interface Outcome { what: string; kind: 'capacity' | 'use' | 'trade'; refusal: string; calcId: number; expect: Expect }
interface Run { game: GameState; outcomes: Outcome[]; problems: string[]; stats: Record<string, number> }

function startGame(seed: number): GameState {
  const g = newGame(seed, { ...settings, capacityPayer: 'nobody' }); // the money here is for trade; paying for mines: investment.test.ts
  g.alliances.push({ id: 'test', name: 'Test', leaderId: ALLIES[0], budget: 0, shares: noParts(), split: noParts(), diplomacyShares: {}, scienceShares: {}, topUp: {}, independence: {}, growth: {}, members: ALLIES.map((countryId) => ({ countryId, type: 'voluntary' as const })) });
  for (const id of ALLIES) (g.countries.find((c) => c.data.id === id) as CountryState).allianceId = 'test';
  return g;
}

/** The countries that build capacity for each resource, and the buyers: allies, 6 landlocked, then coastal ones. */
function cast(g: GameState): { holders: Map<ResourceKey, CountryState[]>; buyers: CountryState[]; users: CountryState[] } {
  const holders = new Map<ResourceKey, CountryState[]>();
  const holding = new Set<CountryState>();
  for (const r of pricedKeys(g.settings)) {
    const top = [...g.countries].sort((a, b) => yearlyLimit(b, r, g.settings) - yearlyLimit(a, r, g.settings)).slice(0, HOLDERS);
    holders.set(r, top);
    for (const c of top) holding.add(c);
  }
  const others = g.countries.filter((c) => !holding.has(c) && !ALLIES.includes(c.data.id));
  const buyers = [...ALLIES.slice(1).map((id) => g.countries.find((c) => c.data.id === id) as CountryState),
    ...others.filter((c) => !c.data.coastal).slice(0, 6)];
  buyers.push(...others.filter((c) => c.data.coastal).slice(0, BUYERS - buyers.length));
  return { holders, buyers, users: g.countries.filter((c) => holding.has(c) || buyers.includes(c)) };
}

function play(seed: number): Run {
  const game = startGame(seed);
  const s = game.settings;
  const { holders, buyers, users } = cast(game);
  const priced = pricedKeys(s);
  const world = worldLimits(game);
  const base = basePrices(game);
  const outcomes: Outcome[] = [];
  const problems: string[] = [];
  const stats: Record<string, number> = { users: users.length };
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const bad = (what: string): void => { problems.push(`turn ${game.turn}: ${what}`); };
  /** Sum of the moves since `from` that `pick` gives an address for. */
  const sums = (from: number, pick: (m: Move) => string | null): Map<string, number> => {
    const out = new Map<string, number>();
    for (const m of game.ledger.moves.slice(from)) {
      const a = pick(m);
      if (a !== null) out.set(a, (out.get(a) ?? 0) + m.amount);
    }
    return out;
  };
  // This turn's own record, to compare with sales and prices.
  let need: Record<string, number> = {};
  let supply = new Map<string, number>();
  let surplus = new Map<string, number>();

  const money: Stage = (g) => {
    if (g.turn % 5 === 1) buyers.forEach((c, i) => {
      if (i === NO_MONEY) return;
      const amount = i === POOR ? 100_000 : 10_000_000_000_000;
      calculate(g, { rule: 'testMoney', section: 'test', subject: c.data.id, inputs: {}, result: { amount },
        moves: [{ from: 'outside.economy.money', to: `${c.data.id}.money`, amount, reason: 'test money' }] });
    });
    for (const c of g.countries) openEconomy(g, c.data.id);
  };

  const extraction = (g: GameState): void => {
    const may = new Map<string, number>();
    for (const c of g.countries) for (const r of resourceKeys) {
      const limit = yearlyLimit(c, r, s);
      let capacity = c.extractionCapacity[r];
      for (const [ready, n] of Object.entries(c.capacityBuilds[r])) if (Number(ready) <= g.turn) capacity += n;
      may.set(`${c.data.id}.stocks.${r}`, s.extractionNeedsCapacity[r] ? Math.min(capacity, limit) : limit);
    }
    const from = g.ledger.moves.length;
    const expect: Expect[] = [];
    const results = fullMinesStage(g, (id) => {
      const c = g.countries.find((x) => x.data.id === id) as CountryState;
      const orders: CapacityOrder[] = [];
      const add = (resource: ResourceKey, amount: number, e: Expect): void => { orders.push({ resource, amount }); expect.push(e); };
      for (const [r, list] of holders) {
        if (!list.includes(c)) continue;
        const limit = yearlyLimit(c, r, s);
        const room = limit - c.extractionCapacity[r] - capacityInBuild(c, r);
        add(r, room + 1, /^over the yearly limit/);
        const amount = g.turn === 1 ? Math.floor(limit / 2) : room;
        if (amount > 0) add(r, amount, null);
      }
      if (c === buyers[0]) {
        add('farmlandHa', 1, /needs no extraction capacity$/);
        add('fishT', 0.5, /^amount must be/);
      }
      if (c === buyers[NO_MONEY]) add('fishT', 1, /^the country has no fishT/); // landlocked
      return orders;
    });
    results.forEach((r, i) => outcomes.push({ what: `turn ${g.turn} capacity ${JSON.stringify(r.order)}`, kind: 'capacity', refusal: r.reason, calcId: r.calcId, expect: expect[i] }));
    const got = sums(from, (m) => (m.from.startsWith('outside.nature.') ? m.to : null));
    supply = new Map();
    for (const [a, n] of got) {
      if (n > (may.get(a) ?? 0)) bad(`${a} extracted ${n}, at most ${may.get(a)}`);
      const r = a.split('.')[2];
      supply.set(r, (supply.get(r) ?? 0) + n);
      count('extractions');
    }
    for (const c of g.countries) for (const r of resourceKeys) {
      if (c.extractionCapacity[r] + capacityInBuild(c, r) > yearlyLimit(c, r, s)) bad(`${c.data.id} ${r} capacity is above the limit`);
    }
  };

  const use = (g: GameState): void => {
    need = { fuel: 0 };
    for (const r of resourceKeys) need[r] = 0;
    users.forEach((c, i) => {
      const id = c.data.id;
      const has = { ...c.stocks };
      const wants: Needs = { farmlandHa: yearlyLimit(c, 'farmlandHa', s) / 2, waterKm3: yearlyLimit(c, 'waterKm3', s) / 3 };
      let fuel = 0;
      for (const f of fuelKeys) if (f !== 'lithiumT' || i % 3 === 2) fuel += has[f] / s.fuelAmounts[f];
      for (const r of priced) if (!(fuelKeys as readonly string[]).includes(r) && has[r] > 0) wants[r] = has[r] * 0.3;
      if (i % 3 === 0) wants.fuel = fuel * 0.4; // covered
      if (i % 3 === 1) { // too much: fuel, or iron it may not have at all
        wants.fuel = fuel * 1.5 + 10;
        wants.oilKbd = has.oilKbd * 0.1;
        if (g.turn % 4 === 0) wants.ironOreKt = has.ironOreKt * 2 + 7;
      }
      if (i % 3 === 2) { wants.fuel = fuel * 0.6; wants.lithiumT = has.lithiumT * 0.2; } // Renewable energy
      const from = g.ledger.moves.length;
      const res = useResources(g, id, wants, 'test use', i % 3 === 2 ? { renewableEnergy: true, fuelOrder: ['lithiumT', 'coalKt', 'gasBcm', 'uraniumTu', 'oilKbd'] } : {});
      outcomes.push({ what: `turn ${g.turn} use ${id}`, kind: 'use', refusal: res.refusal, calcId: res.calcId, expect: null });
      let burned = 0;
      for (const m of g.ledger.moves.slice(from)) if (m.reason.endsWith('(fuel)')) {
        const f = m.from.split('.')[2] as (typeof fuelKeys)[number];
        burned += m.amount / s.fuelAmounts[f];
      }
      for (const [k, n] of Object.entries(wants)) if (k !== 'fuel') need[k] += n;
      need.fuel += Math.max(wants.fuel ?? 0, burned); // whole units are rounded up, so slightly more may be burned
      for (const [a, n] of sums(from, (m) => m.from)) {
        const r = a.split('.')[2] as ResourceKey;
        if (a !== `${id}.stocks.${r}` || n > has[r]) bad(`${a} used ${n}, ${id} had ${has[r]}`);
      }
      count(res.share < 1 ? 'usesShort' : 'usesFull');
      // Impossible: change nothing, and must not count as demand.
      if (i === 0) for (const [w, e] of [[{ gold: 5, ironOreKt: 1000 }, /^unknown resource: gold/], [{ ironOreKt: -1 }, /must be a number, 0 or more/]] as [Needs, RegExp][]) {
        const no = useResources(g, id, w, 'test impossible use');
        outcomes.push({ what: `turn ${g.turn} use ${JSON.stringify(w)}`, kind: 'use', refusal: no.refusal, calcId: no.calcId, expect: e });
      }
    });
    surplus = new Map(g.countries.flatMap((c) => resourceKeys.map((r) => [`${c.data.id}.stocks.${r}`, c.stocks[r]] as [string, number])));
  };

  const trade: Stage = (g) => {
    const orders: TradeOrder[] = [];
    const expect: Expect[] = [];
    const add = (c: CountryState, resource: ResourceKey, amount: number, e: Expect): void => { orders.push({ countryId: c.data.id, resource, amount }); expect.push(e); };
    buyers.forEach((c, i) => {
      for (let k = 0; k < 3; k++) {
        const r = priced[(i + g.turn + k * 4) % priced.length];
        const amount = i % 5 === 0 ? world[r] * 2 : 200 * (i + 1); // every fifth buyer wants more than the world has
        add(c, r, amount, c.money < (g.prices[r] as number) ? /^not enough money/ : null);
        if (i === 0 && k === 0) add(c, r, 10, /is already ordered this turn$/);
      }
    });
    add(buyers[1], 'farmlandHa', 10, /has no world price/);
    add(buyers[1], 'uraniumTu', -5, /^amount must be/);
    const had = new Map(g.countries.map((c) => [`${c.data.id}.money`, c.money]));
    const from = g.ledger.moves.length;
    const res = tradeStage(g, orders);
    res.orders.forEach((o, i) => {
      outcomes.push({ what: `turn ${g.turn} trade ${JSON.stringify(o.order)}`, kind: 'trade', refusal: o.refusal, calcId: o.calcId, expect: expect[i] });
      if (o.cutForMoney > 0) count('cutForMoney');
      if (o.notAvailable > 0) count('notAvailable');
    });
    for (const [a, n] of sums(from, (m) => (m.from.includes('.stocks.') ? m.from : null))) {
      if (n > (surplus.get(a) as number)) bad(`${a} sold ${n}, surplus after home use ${surplus.get(a)}`);
    }
    for (const [a, n] of sums(from, (m) => (m.from.endsWith('.money') ? m.from : null))) {
      if (n > (had.get(a) as number)) bad(`${a} paid ${n}, had ${had.get(a)}`);
    }
    for (const t of res.trades) {
      count('trades');
      if (ALLIES.includes(t.buyer) && ALLIES.includes(t.seller)) {
        count('allyTrades');
        if (t.transport !== 0) bad(`${t.buyer} paid transport to its ally ${t.seller}`);
      }
    }
  };

  const results: Stage = (g) => {
    stages.annualResults(g);
    let last = g.calcLog.entries.length - 1;
    while (g.calcLog.entries[last].rule === 'relation') last--; // relations come last (Phase 8 step 2)
    const e = g.calcLog.entries[last - g.countries.length]; // before them, happiness of every country
    if (e.rule !== 'resourcePrices') bad('the last calculation before happiness is not the prices');
    const same = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, a, b);
    let fuelDemand = 0;
    let fuelNeed = need.fuel;
    for (const r of priced) {
      if (e.inputs[`${r}Supply`] !== (supply.get(r) ?? 0)) bad(`${r} supply ${e.inputs[`${r}Supply`]}, extracted ${supply.get(r) ?? 0}`);
      const f = fuelKeys.find((x) => x === r);
      if (f === undefined) { if (!same(e.inputs[`${r}Demand`], need[r])) bad(`${r} demand ${e.inputs[`${r}Demand`]}, needed ${need[r]}`); }
      else { fuelDemand += e.inputs[`${r}Demand`] / s.fuelAmounts[f]; fuelNeed += need[r] / s.fuelAmounts[f]; }
      // Prices are whole money, so a price may pass a limit by at most half a unit.
      const b = base[r] as number;
      const p = g.prices[r] as number;
      if (p < s.priceLimits.lowest * b - 0.5 || p > s.priceLimits.highest * b + 0.5) bad(`${r} price ${p}, base ${b}`);
      if (e.result[`${r}Ratio`] === s.priceLimits.lowest) count('pricesAtLowest');
      else if (e.result[`${r}Ratio`] === s.priceLimits.highest) count('pricesAtHighest');
      else count('pricesBetween');
    }
    if (!same(fuelDemand, fuelNeed)) bad(`fuel demand ${fuelDemand}, needed ${fuelNeed}`);
  };

  const run: Record<StageName, Stage> = { ...stages, taxesAndBudget: money, worldSimulation: trade, annualResults: results,
    nationalDevelopment: (g) => { extraction(g); use(g); populationStage(g); } };
  for (let t = 0; t < TURNS; t++) {
    try {
      nextTurn(game, { stages: run });
    } catch (e) { // show what the checks found before the game stopped
      throw new Error([...problems.slice(0, 5), `the game stopped: ${String(e)}`].join('\n'));
    }
  }
  return { game, outcomes, problems, stats };
}

const first = play(SEED);
const g = first.game;

test('20 turns played twice with one seed are identical', () => {
  const second = play(SEED);
  assert.equal(g.turn, TURNS + 1);
  assert.equal(JSON.stringify(second.game), JSON.stringify(g));
});

test('no extraction above capacity or limit, no use above holdings, no sale above surplus, no payment above money; prices within limits, purchases not counted', (t) => {
  assert.deepEqual(first.problems.slice(0, 20), []);
  // Every situation really happened.
  for (const k of ['extractions', 'usesFull', 'usesShort', 'trades', 'allyTrades', 'cutForMoney', 'notAvailable', 'pricesAtLowest', 'pricesAtHighest', 'pricesBetween']) {
    assert.ok(first.stats[k] > 0, `${k} happened`);
  }
  t.diagnostic(JSON.stringify(first.stats));
});

test('good orders are accepted; impossible orders are refused with a logged reason and change nothing', (t) => {
  const byId = new Map(g.calcLog.entries.map((e) => [e.id, e]));
  const seen: Record<string, number> = {};
  for (const x of first.outcomes) {
    const e = byId.get(x.calcId) as CalcEntry;
    if (x.expect === null) assert.equal(x.refusal, '', x.what);
    else {
      assert.match(x.refusal, x.expect, x.what);
      assert.equal(e.result.refused, 1, x.what);
      assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(x.refusal), `${x.what} has the reason in its note`);
      assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], `${x.what} changed nothing`);
    }
    const k = `${x.kind} ${x.expect === null ? 'accepted' : `refused ${x.expect}`}`;
    seen[k] = (seen[k] ?? 0) + 1;
  }
  assert.equal(Object.keys(seen).filter((k) => k.includes('refused')).length, 10, 'every kind of refusal happened');
  t.diagnostic(JSON.stringify(seen));
});

test('no stock and no money is below 0 after any single move', () => {
  const balances = { ...snapshot(startGame(SEED)).balances };
  for (const m of g.ledger.moves) {
    balances[m.from] = (balances[m.from] ?? 0) - m.amount;
    balances[m.to] = (balances[m.to] ?? 0) + m.amount;
    if (!m.from.startsWith('outside.')) assert.ok(balances[m.from] >= 0, `move ${m.id}: ${m.from} is ${balances[m.from]}`);
  }
  // The replay ends where the game ended.
  const end = snapshot(g).balances;
  for (const c of g.countries) {
    assert.equal(balances[`${c.data.id}.money`], c.money);
    for (const r of resourceKeys) assert.equal(balances[`${c.data.id}.stocks.${r}`], c.stocks[r]);
  }
  for (const a of Object.keys(end)) assert.equal(balances[a] ?? 0, end[a], a);
});

test('totals balance and every change is logged over all 20 turns', (t) => {
  const h = startGame(SEED);
  assert.deepEqual(totalsByKind(snapshot(g)), totalsByKind(snapshot(h)));
  assert.deepEqual(checkCalcLog(calcSnapshot(h), g), []);
  const ids = new Set(g.calcLog.entries.map((e) => e.id));
  for (const m of g.ledger.moves) assert.ok(m.calcId !== undefined && ids.has(m.calcId), `move ${m.id} has a calculation`);
  t.diagnostic(`${g.ledger.moves.length} moves, ${g.calcLog.entries.length} calculations`);
});
