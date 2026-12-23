// 20 turns with random army orders (Phase 12 step 1): upkeep, new power, materials and soldiers against formulas written here, which take
// their numbers from the countries and the moves of money, goods and people, not from the results in the log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/game/state.ts';
import { forceKeys, systemKeys, type CountryState, type ForceKey, type ResourceKey } from '../src/game/world-turn1.ts';
import { resourceKeys } from '../src/game/world-turn1.ts';
import type { Move } from '../src/game/ledger.ts';
import type { ForceOrder } from '../src/game/forces.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const PRICE: Record<ForceKey, number> = { ground: 100_000, bombers: 100_000, drones: 50_000, airDefence: 100_000, destroyers: 100_000, battleships: 200_000, carriers: 200_000 };
const SHIPS: readonly ForceKey[] = ['destroyers', 'battleships', 'carriers'];
const PEOPLE: Record<ForceKey, number> = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
const GOODS: Record<ForceKey, Partial<Record<ResourceKey, number>>> = { ground: { ironOreKt: 2, oilKbd: 1 }, destroyers: { ironOreKt: 2, oilKbd: 1 },
  battleships: { ironOreKt: 4, oilKbd: 2 }, carriers: { ironOreKt: 4, oilKbd: 2 },
  bombers: { bauxiteKt: 1, oilKbd: 1 }, airDefence: { bauxiteKt: 1, oilKbd: 1 }, drones: { rareEarthsT: 0.5, bauxiteKt: 0.5 } };
const SYSTEM = { marketDemocracy: 0, socialDemocracy: -0.05, singlePartyState: 0.05, militaryRule: 0.15, autocracy: 0.05, aiTechnocracy: 0 };
const sum = (f: (k: ForceKey) => number): number => forceKeys.reduce((n, k) => n + f(k), 0);
const military = (c: CountryState): number => c.jobs.unskilled.military + c.jobs.skilled.military + c.jobs.expert.military;
const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;

test('20 turns with random army orders follow formulas written here', () => {
  const seen = { built: 0, short: 0, disbanded: 0, refused: 0, fewSoldiers: 0, bought: 0, sentBack: 0 };
  const start = new Map<string, { forces: Record<ForceKey, number>; money: number }>();
  const wantedSplit = new Map<string, Partial<Record<ForceKey, number>>>();
  const share = new Map<string, number>();
  const WRONG = 7;
  const BROKE = 21; // builds an army, then takes no taxes
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    rules: (g) => (id) => (g.countries[BROKE].data.id === id && (g.turn === 2 || g.turn === 12) ? { taxRate: g.turn === 2 ? 0.4 : 0 } : {}),
    defence: (g) => (id) => {
      const i = g.countries.findIndex((c) => c.data.id === id);
      let to: number | null = null;
      if (i === BROKE) to = g.turn === 2 ? 0.5 : g.turn === 12 ? 0 : null;
      else if (i % 4 !== 0 && (g.turn === 1 + (i % 5) || pick(g.turn, i, 1) < 0.1)) to = pick(g.turn, i, 2) < 0.2 ? 0 : 0.12 * pick(g.turn, i, 3);
      if (to !== null) share.set(id, to);
      return to;
    },
    forces: (g) => (id) => {
      const i = g.countries.findIndex((c) => c.data.id === id);
      if (i === WRONG) return { ground: -1 };
      if (i % 4 === 0 || pick(g.turn, i, 4) > 0.2) return null;
      const order: ForceOrder = {};
      forceKeys.forEach((k, n) => { if (pick(g.turn, i, 5 + n) > 0.4) order[k] = 1 + Math.floor(5 * pick(g.turn, i, 11 + n)); });
      const total = sum((k) => order[k] ?? 0);
      if (total > 0 && !(SHIPS.some((k) => (order[k] ?? 0) > 0) && !g.countries[i].data.coastal)) wantedSplit.set(id, Object.fromEntries(Object.entries(order).map(([k, n]) => [k, n / total])));
      return order;
    },
    afterForces: (g, results) => {
      for (const r of results) if (!r.done) { seen.refused++; assert.match(r.reason, /./); }
      for (const c of g.countries) {
        assert.deepEqual(c.forceShares, wantedSplit.get(c.data.id) ?? {}, c.data.id);
        const s = share.get(c.data.id) ?? 0;
        assert.ok(Math.abs(c.departmentShares.defence - s) < 1e-12 && Math.abs(c.budget.defence - c.money * s) <= 1, `${c.data.id} share`);
      }
    },
  };
  const game = playedGame(testSeed, true, 2, orders);
  const g = game.state;
  for (let turn = 1; turn <= 20; turn++) {
    for (const c of g.countries) start.set(c.data.id, { forces: { ...c.forces }, money: c.money });
    game.play();
    const moves = g.ledger.moves.filter((m) => m.turn === turn);
    const byMoney = new Map<string, Move[]>();
    const goods = new Map<string, number>();
    const soldiersIn = new Map<string, number>();
    for (const m of moves) {
      const [id, kind] = m.from.split('.');
      if (kind === 'money') byMoney.set(id, [...(byMoney.get(id) ?? []), m]);
      if (m.to.endsWith('.money')) byMoney.set(m.to.split('.')[0], [...(byMoney.get(m.to.split('.')[0]) ?? []), m]);
      if (m.reason === 'forces') goods.set(`${id} ${m.from.split('.')[2]}`, m.amount);
      if (m.reason === 'soldiers no longer needed, back to services') { seen.sentBack++; soldiersIn.set(id, -m.amount); }
    }
    for (let i = 0; i < g.countries.length; i++) {
      const c = g.countries[i];
      const id = c.data.id;
      const at = start.get(id) as { forces: Record<ForceKey, number>; money: number };
      const mine = byMoney.get(id) ?? [];
      const defence = mine.filter((m) => m.department === 'defence' && m.from === `${id}.money`);
      const upkeep = mine.filter((m) => m.reason === 'upkeep of the forces');
      const what = `turn ${turn} ${id}`;
      assert.equal(c.military, sum((k) => c.forces[k]), what);
      if (i % 4 === 0 && i !== BROKE) { assert.equal(c.military + military(c) + defence.length + upkeep.length, 0, what); continue; }

      // Upkeep, from the money after inflation, taxes and loans.
      const due = sum((k) => at.forces[k] * PRICE[k]) / 10;
      let money = at.money;
      for (const m of mine) { if (!['taxes', 'inflation on the reserve'].includes(m.reason)) break; money += m.to === `${id}.money` ? m.amount : -m.amount; }
      const kept = { ...at.forces };
      if (due > money) for (const k of forceKeys) kept[k] = Math.floor((at.forces[k] * money) / due);
      const paid = sum((k) => kept[k] * PRICE[k]) / 10;
      assert.equal(upkeep.reduce((n, m) => n + m.amount, 0), paid, `${what} upkeep`);
      if (due > money) seen.disbanded++;
      const available = money - paid;

      // New power.
      const s = share.get(id) ?? 0;
      const budget = available * s;
      const built = Object.fromEntries(forceKeys.map((k) => [k, c.forces[k] - kept[k]])) as Record<ForceKey, number>;
      const split = wantedSplit.get(id) ?? Object.fromEntries(forceKeys.filter((k) => !SHIPS.includes(k) || c.data.coastal).map((k) => [k, !c.data.coastal ? 0.25 : SHIPS.includes(k) ? 0.2 / 3 : 0.2]));
      const production = 1 + SYSTEM[c.system] + 0.05 * (c.research.level.transport ?? 0);
      const log = g.calcLog.entries.find((e) => e.turn === turn && e.rule === 'forcesBuilt' && e.subject === id);
      const spentOnPower = defence.filter((m) => m.reason === 'new power of the forces' || m.reason === 'lost to budget efficiency');
      const buys = defence.filter((m) => !spentOnPower.includes(m));
      for (const k of forceKeys) {
        const most = (budget * (split[k] ?? 0) * c.budgetEfficiency * production * 1.06) / PRICE[k]; // 1.06: a Transport level of this very turn
        assert.ok(built[k] >= 0 && built[k] <= most + 1e-6, `${what} ${k} built ${built[k]}, at most ${most}`);
        const wanted = log?.inputs[`${k}Wanted`] ?? 0;
        // The money for next turn's materials costs less than 3% of the power.
        assert.ok(wanted >= (most / 1.06) * 0.97 * 0.95 - 2 && wanted <= most + 1e-6, `${what} ${k} wanted ${wanted} of ${most}`);
        if (wanted > 0 && log?.note === undefined) assert.equal(built[k], wanted, what);
      }
      const total = sum((k) => built[k]);
      if (total > 0) seen.built++;
      if (log?.note !== undefined) seen.short++;
      if (log?.note?.includes('soldiers')) seen.fewSoldiers++;
      const price = sum((k) => built[k] * PRICE[k]);
      const effective = spentOnPower.filter((m) => m.reason.startsWith('new')).reduce((n, m) => n + m.amount, 0);
      assert.ok(Math.abs(effective * (log?.inputs.militaryProduction ?? 1) - price) <= 2 + 2e-9 * price && Math.abs((log?.inputs.militaryProduction ?? production) - production) <= 0.05 + 1e-9, `${what} price`);
      const all = spentOnPower.reduce((n, m) => n + m.amount, 0);
      assert.ok(Math.abs(all * c.budgetEfficiency - effective) <= 2 + 2e-9 * all, `${what} efficiency`);
      assert.ok(defence.reduce((n, m) => n + m.amount, 0) <= budget + 1, `${what} budget`);
      for (const r of resourceKeys) {
        const need = sum((k) => built[k] * (GOODS[k][r] ?? 0));
        assert.equal(goods.get(`${id} ${r}`) ?? 0, Math.ceil(need), `${what} ${r}`);
      }

      // Purchases: only materials, for at most 1.25 × what the money could buy.
      for (const r of resourceKeys) {
        const bought = g.calcLog.entries.filter((e) => e.turn === turn && e.rule === 'materialPurchase' && e.subject === id && e.result[`${r}Bought`] !== undefined).reduce((n, e) => n + e.result[`${r}Bought`], 0);
        const wanted = sum((k) => (log?.inputs[`${k}Wanted`] ?? 0) * (GOODS[k][r] ?? 0));
        assert.ok(bought <= Math.ceil(1.25 * wanted), `${what} bought ${r}`);
        if (bought > 0) seen.bought++;
      }
      assert.ok(buys.every((m) => /^((ironOreKt|oilKbd|bauxiteKt|rareEarthsT) bought from|transport of (ironOreKt|oilKbd|bauxiteKt|rareEarthsT) from) /.test(m.reason)), what);

      // Nothing is built that has no soldiers; people leave the workforce only after the building.
      if (total > 0) assert.ok((log?.inputs.soldiers ?? 0) >= sum((k) => c.forces[k] * PEOPLE[k]), `${what} soldiers`);
      const placed = log?.inputs.soldiers;
      if (placed !== undefined) assert.ok(Math.abs(placed - military(c)) <= 0.05 * placed + 5, `${what} soldiers in the log`);
      if (soldiersIn.has(id) && total === 0 && i !== BROKE) assert.ok(military(c) <= sum((k) => (kept[k] + (log?.inputs[`${k}Wanted`] ?? 0)) * PEOPLE[k]), `${what} sent back`);
    }
    if (turn === 20) for (const i of [1, 2, BROKE]) assert.ok(reportText(yearlyReport(g, turn, g.countries[i].data.id)).length > 0);
  }
  assert.ok(g.countries.some((c) => c.military > 1000));
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `never seen: ${k} ${JSON.stringify(seen)}`);
  assert.equal(systemKeys.length, 6);
  console.log(JSON.stringify(seen));
});
