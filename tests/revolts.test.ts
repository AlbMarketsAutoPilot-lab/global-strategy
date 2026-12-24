// Effects of happiness: births, migration and revolts (Phase 6 step 8, sections 8, 13 and 46).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import { systemKeys, type CountryState, type SystemKey } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { economicSectorKeys, skillKeys } from '../src/game/ledger.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { departmentStage } from '../src/game/departments.ts';
import { demandLimits } from '../src/game/demand.ts';
import { publicInvestmentStage, type InvestmentOrder } from '../src/game/investment.ts';
import { lastTurnInputs, populationStage } from '../src/game/population.ts';
import { economyStage } from '../src/game/production.ts';
import { revoltStage, strikeShare } from '../src/game/revolts.ts';
import { systemStage, type RuleOrders } from '../src/game/systems.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { scienceStage } from '../src/game/science.ts';
import { workforceStage } from '../src/game/workforce.ts';
import { developmentPlan } from '../src/dev/dev-plan.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const near = (a: number, b: number, by: number, what = ''): void => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const put = (g: GameState, id: string, values: Record<string, number>): void => {
  calculate(g, { rule: 'test', section: 'test', subject: id, inputs: {}, result: {}, sets: Object.entries(values).map(([k, value]) => ({ address: `${id}.${k}`, value })) });
};
/** One turn with these orders for systems and tax rates. */
const turn = (g: GameState, orders: Record<string, RuleOrders> = {}): ReturnType<typeof systemStage> => {
  let out = {} as ReturnType<typeof systemStage>;
  nextTurn(g, { stages: { ...stages, taxesAndBudget: (s) => { inflationStage(s); out = systemStage(s, (id) => orders[id] ?? {}); taxStage(s); departmentStage(s); } } });
  return out;
};

/** The state after each year that ends with this happiness: [unhappyTurns, revolt, systemChangeOpen, strike of the next turn in %]. */
function years(system: SystemKey, happiness: number[]): number[][] {
  const g = newGame(1, settings, { spain: system });
  const c = get(g, 'spain');
  return happiness.map((h) => {
    put(g, 'spain', { happiness: h });
    const before = calcSnapshot(g);
    revoltStage(g);
    assert.deepEqual(checkCalcLog(before, g), []);
    g.turn++;
    return [c.unhappyTurns, c.revolt, c.systemChangeOpen, Math.round(strikeShare(c, settings) * 1000) / 10];
  });
}

test('a revolt starts after 2 turns in a row below the threshold and ends one turn after happiness is back', () => {
  assert.deepEqual(years('autocracy', [-30, 5, -30, -30, -40, -4, 5, 5, 5, 5]), [
    [1, 0, 0, 0], [0, 0, 0, 0], [1, 0, 0, 0], [2, 1, 0, 15], [3, 1, 0, 20], // section 13: H = −30 gives −15%
    [0, 2, 0, 2], [0, 0, 3, 0], [0, 0, 2, 0], [0, 0, 1, 0], [0, 0, 0, 0]]); // the extra turn, then 3 turns to change the system
  assert.deepEqual(years('marketDemocracy', [-1, -1, 10, 10]), [[1, 0, 0, 0], [2, 1, 0, 0.5], [0, 2, 0, 0], [0, 0, 3, 0]]);
});

test('happiness at the threshold is not below it, for every system; just below it is', () => {
  for (const k of systemKeys) {
    const t = settings.systems[k].revoltThreshold;
    assert.deepEqual(years(k, [t, t, t]).map((x) => x[1]), [0, 0, 0], k);
    assert.deepEqual(years(k, [t - 0.1, t - 0.1, t, t]).map((x) => x[1]), [0, 1, 2, 0], k);
  }
});

test('a relapse in the extra turn: the revolt goes on without a new wait', () => {
  assert.deepEqual(years('autocracy', [-20, -20, 0, -20, 0, 0]).map((x) => x.slice(1, 3)), [[0, 0], [1, 0], [2, 0], [1, 0], [2, 0], [0, 3]]);
});

test('wrong settings are refused', () => {
  const g = (revolt: object): GameState => newGame(1, { ...settings, revolt: { ...settings.revolt, ...revolt } } as unknown as Settings);
  for (const bad of [0, 1.5, NaN]) for (const k of ['startTurns', 'systemChangeTurns']) assert.throws(() => revoltStage(g({ [k]: bad })), /whole number/);
  for (const bad of [-0.1, 1, NaN]) assert.throws(() => strikeShare(newGame(1).countries[0], g({ damageShare: bad }).settings), /damageShare/);
});

/** Some turns with the development plan, so that every sector works. */
function developed(turns: number): GameState {
  const g = newGame(12345);
  const plan = developmentPlan();
  for (let t = 1; t <= turns; t++) {
    nextTurn(g, { stages: { ...stages,
      workforce: (s) => { plan.startTurn(s); workforceStage(s, (id) => plan.workforce(s, get(s, id))); },
      nationalDevelopment: (s) => {
        const orders = new Map<string, InvestmentOrder[]>();
        economyStage(s, (id) => { const o = plan.invest(s, get(s, id)); orders.set(id, o.investment); return o.capacity; });
        scienceStage(s);
        publicInvestmentStage(s, (id) => orders.get(id) ?? []);
        populationStage(s, lastTurnInputs(s));
      } } });
  }
  return g;
}

test('a strike closes half of |H| of every sector, once, and makes nobody unemployed', () => {
  const calm = developed(6);
  // Scientists do not strike and take their metals first, so factories short of metals would lose a little more than the strike's share.
  for (const c of calm.countries) for (const k of skillKeys) { c.jobs[k].services += c.jobs[k].research; c.jobs[k].research = 0; }
  const struck = structuredClone(calm);
  const seen = new Set<string>();
  // Two years with the same strike: the demand limits follow last turn's output, and must not add to the damage.
  for (const year of [1, 2]) {
    for (const c of struck.countries) {
      put(calm, c.data.id, { revolt: 0 });
      put(struck, c.data.id, { happiness: -30, revolt: 1 });
    }
    for (const g of [calm, struck]) {
      const before = calcSnapshot(g);
      economyStage(g);
      assert.deepEqual(checkCalcLog(before, g), []);
    }
    for (const c of struck.countries) {
      const n = get(calm, c.data.id);
      near(c.strike, 0.15, 1e-12);
      for (const k of economicSectorKeys) {
        // A year with less need for materials can run closer to full where materials are short.
        if (k === 'industry' || k === 'manufacturing' || k === 'energy') { if (c.output[k] < 0.85 * n.output[k] * 0.999 - 20_000) assert.fail(`${c.data.id} ${k}: ${c.output[k]} of ${n.output[k]}`); }
        else near(c.output[k], 0.85 * n.output[k], 0.002 * n.output[k] + 20_000, `year ${year} ${c.data.id} ${k}`);
        if (c.output[k] > 0) seen.add(k);
      }
      assert.ok(c.unemploymentRate <= n.unemploymentRate + 0.002, `${c.data.id} unemployment ${c.unemploymentRate}, ${n.unemploymentRate} without a strike`);
      if (c.output.industry === n.output.industry && c.output.manufacturing === n.output.manufacturing) {
        near(demandLimits(struck, c).trade, demandLimits(calm, n).trade, 0.01 * demandLimits(calm, n).trade + 5000, `${c.data.id} trade limit`);
      }
    }
    calm.turn++;
    struck.turn++;
  }
  assert.equal(seen.size, 9, 'every sector had output');
});

test('no revolt: unhappiness alone closes nothing', () => {
  const g = newGame(1);
  const c = get(g, 'spain');
  put(g, 'spain', { happiness: -80 });
  assert.equal(strikeShare(c, settings), 0);
});

test('a forced revolt in a real game: start, damage, tax, end by a lower tax, then a change of system', () => {
  // Little food of its own: at 70% tax the people cannot buy enough, in a world where everyone else pays 50%.
  const id = 'oman';
  const taxed50 = { ...settings, taxRate: 0.5, qualityOfLife: { ...settings.qualityOfLife, power: 0 } } as unknown as Settings;
  const g = newGame(12345, taxed50, { [id]: 'singlePartyState' });
  const h = newGame(12345, taxed50, { [id]: 'singlePartyState' });
  const c = get(g, id);
  const refused = (r: ReturnType<typeof systemStage>): string => r.systems[0].reason;
  turn(g, { [id]: { taxRate: 0.7 } });
  turn(h);
  assert.ok(c.happiness < -20 && c.revolt === 0);
  turn(g);
  assert.deepEqual([c.unhappyTurns, c.revolt, c.strike], [2, 1, 0], 'starts after 2 turns, acts from the next');
  const last = c.happiness;
  const calm = structuredClone(g); // the same turn without the revolt
  put(calm, id, { revolt: 0 });
  turn(calm);
  assert.match(refused(turn(g, { [id]: { system: 'marketDemocracy' } })), /only after a revolt/);
  near(c.strike, -last / 200, 1e-12);
  assert.ok(c.strike > 0.1);
  for (const k of economicSectorKeys) near(c.output[k], get(calm, id).output[k] * (1 - c.strike), 1000, k);
  near(c.gdp / get(calm, id).gdp, 1 - c.strike, 0.001, 'GDP');
  assert.deepEqual(c.workers, get(calm, id).workers, 'nobody leaves the workforce');
  assert.equal(c.unemploymentRate, 0, 'strikers are not unemployed');
  const taxed = c.gdp - c.resourceSales;
  turn(g, { [id]: { taxRate: 0.2 } }); // the tax follows the lower GDP
  const tax = g.calcLog.entries.find((e) => e.turn === 4 && e.rule === 'taxes' && e.subject === id);
  near(tax?.result.tax as number, taxed * 0.2, 1);
  assert.equal(c.revolt, 2, 'fed again: the extra turn');
  assert.ok(c.happiness > -20);
  const extra = Math.max(0, -c.happiness) / 200;
  assert.match(refused(turn(g, { [id]: { system: 'marketDemocracy' } })), /only after a revolt/);
  near(c.strike, extra, 1e-12);
  assert.deepEqual([c.revolt, c.systemChangeOpen], [0, 3]);
  turn(g);
  assert.deepEqual([c.strike, c.systemChangeOpen], [0, 2]);
  const done = turn(g, { [id]: { system: 'marketDemocracy' } });
  assert.ok(done.systems[0].done);
  assert.deepEqual([c.system, c.systemChangeOpen], ['marketDemocracy', 0]);
  assert.match(refused(turn(g, { [id]: { system: 'autocracy' } })), /only after a revolt/);
  for (let t = 2; t <= 8; t++) turn(h);
  assert.equal(h.calcLog.entries.filter((e) => e.rule === 'revolt' && e.result.revolt > 0).length, 0, 'no revolt at 50% tax');
});

test('20 turns with all systems and many tax rates: births, migration and strikes follow last turn\'s happiness; migration nets to 0', (t) => {
  const ids = newGame(1).countries.map((c) => c.data.id);
  const g = newGame(12345, settings, Object.fromEntries(ids.map((id, i) => [id, systemKeys[i % 6]])));
  const orders: Record<string, RuleOrders> = {};
  ids.forEach((id, i) => { orders[id] = { taxRate: (settings.systems[systemKeys[i % 6]].highestTaxRate * ((i * 7) % 11)) / 10 }; });
  let migrants = 0, stayed = 0, moreBirths = 0;
  for (let year = 1; year <= 20; year++) {
    const h = new Map(g.countries.map((c) => [c.data.id, c.happiness]));
    const start = new Map(g.countries.map((c) => [c.data.id, { ...c.people, all: people(c) }]));
    if (year === 1) for (const x of h.values()) assert.equal(x, 0);
    const from = g.calcLog.entries.length;
    turn(g, year === 1 ? orders : {});
    let out = 0, into = 0, wouldLeave = 0, natural = 0;
    const open = [...h.values()].some((x) => x > 20);
    for (const e of g.calcLog.entries.slice(from)) {
      const x = h.get(e.subject) as number;
      const p = start.get(e.subject);
      if (e.rule === 'births' && p) {
        assert.equal(e.inputs.happiness, x);
        assert.equal(e.result.births, Math.round(p.workingAge * 0.026 * (x > 20 ? 1 + (x - 20) / 200 : 1) * e.inputs.foodFactor));
        if (x > 20) moreBirths++;
        natural += e.result.births;
      } else if (e.rule === 'deaths') natural -= e.result.children + e.result.workingAge + e.result.elderly;
      else if (e.rule === 'emigration' && p) {
        assert.ok(x < 0, `${e.subject} loses people only when unhappy`);
        out += e.result.emigrants;
        if (open) { assert.equal(e.result.emigrants + (e.result.stayHome ?? 0), Math.round((p.all * -x) / 2000)); wouldLeave += e.result.stayHome ?? 0; }
        else { assert.equal(e.result.emigrants, 0); wouldLeave += e.inputs.wouldLeave; }
      } else if (e.rule === 'immigration') {
        assert.ok(x > 20, `${e.subject} takes people in only when happy`);
        into += e.result.immigrants;
      }
    }
    assert.equal(out, into, `migration nets to 0 on turn ${year}`);
    assert.equal(g.ledger.outside['outside.migration.workers'] ?? 0, 0);
    let before = 0, after = 0;
    for (const p of start.values()) before += p.all;
    for (const c of g.countries) after += people(c);
    assert.equal(after - before, natural, 'nobody created or lost');
    migrants += out;
    stayed += wouldLeave;
  }
  assert.ok(migrants > 0 && moreBirths > 0, 'both happened'); // staying home: tests/balance.test.ts
  t.diagnostic(`${migrants} migrants, ${stayed} stayed home, ${moreBirths} country-turns with more births`);
});
