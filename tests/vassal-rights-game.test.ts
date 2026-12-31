// 11 turns with many vassals, sanctions, spies, deals and purchases (Phase 12 step 11) against sums written here: what every protector gets from its vassals, that
// nobody trades with a country that its protector sanctions, and who has which spy report. Stocks, money and orders are taken before the trade, not from the log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foodMissing } from '../src/game/food.ts';
import { reportsOf } from '../src/game/knowledge.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import type { GameState } from '../src/game/state.ts';
import type { TradeOrder } from '../src/game/trade.ts';
import { resourceKeys, type CountryState, type GoodKey } from '../src/game/world-turn1.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const TURNS = 11;
const pick = (t: number, id: string, k: number): number => { let n = t * 7919 + k * 1299709; for (const x of id) n = (n * 31 + x.charCodeAt(0)) % 1_000_003; return ((n * 7331) % 10007) / 10007; };
const pair = (a: string, b: string): string => [a, b].sort().join('|');

test('11 turns: first right, sanctions of protectors and one-way reports follow sums written here', () => {
  const s = structuredClone(settings) as unknown as Record<string, any>;
  s.war.firstTurn = 99;
  s.vassals.startRelation = s.vassals.lowestRelation = 5;
  s.alliances.startRelation = 6; s.alliances.endRelation = 2;
  s.tradeAgreements.startRelation = 5; s.tradeAgreements.endRelation = 2;
  const seen: Record<string, number> = {};
  const count = (k: string, n: number | boolean = 1): void => { seen[k] = (seen[k] ?? 0) + Number(n); };
  const near = (g: GameState, id: string): string[] => { const c = g.countries.find((x) => x.data.id === id) as CountryState; return [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id); };
  const vassals = (g: GameState): [string, string][] => Object.values(g.vassals).filter((v) => v.status === 2).map((v) => [v.protector, v.vassal]);

  let orders: TradeOrder[] = [];
  let stocks = new Map<string, Record<string, number>>();
  let money = new Map<string, number>();
  let purse = new Map<string, number>();
  let hungry = new Map<string, number>();
  let prices: Partial<Record<GoodKey, number>> = {};
  let deals = 0;
  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    defence: (g) => (id) => (g.turn === 1 ? 0.05 + 0.1 * pick(1, id, 1) : null),
    vassals: (g) => (id) => ({ accept: Object.values(g.vassals).filter((v) => v.status === 1 && v.proposedBy !== id && (v.protector === id || v.vassal === id)).map((v) => (v.protector === id ? v.vassal : v.protector)),
      propose: pick(g.turn, id, 2) < 0.5 ? near(g, id).slice(0, 4).map((x) => ({ with: x, as: 'vassal' as const })) : [], cancel: pick(g.turn, id, 3) < 0.05 ? near(g, id) : [] }),
    sanctions: (g) => (id) => ({ impose: pick(g.turn, id, 4) < 0.12 ? [g.countries[Math.floor(pick(g.turn, id, 5) * g.countries.length)].data.id, near(g, id)[0]] : [], lift: pick(g.turn, id, 6) < 0.2 ? Object.values(g.sanctions).filter((x) => x.by === id).map((x) => x.target) : [] }),
    alliances: (g) => (id) => (pick(g.turn, id, 7) < 0.4 ? { propose: near(g, id).map((x) => ({ with: x, type: (['trade', 'noSpying', 'research'] as const)[Math.floor(pick(g.turn, id + x, 8) * 3)] })) } : null),
    agreements: (g) => (id) => (pick(g.turn, id, 9) < 0.3 ? { propose: near(g, id) } : null),
    spying: (g) => (id) => (g.turn % 3 === 1 && near(g, id).length > 0 ? { [near(g, id)[Math.floor(pick(g.turn, id, 10) * near(g, id).length)]]: 3, counterSpying: 1 } : null),
    deals: (g) => (id) => (pick(g.turn, id, 11) < 0.4 ? { offers: resourceKeys.filter((r) => (g.countries.find((x) => x.data.id === id) as CountryState).stocks[r] >= 4 && g.prices[r] !== undefined).slice(0, 3)
      .map((r) => ({ side: 'buy' as const, with: g.countries[Math.floor(pick(g.turn, id + r, 12) * g.countries.length)].data.id, resource: r, amount: 5, standing: true })) } : null),
    purchases: (g, planned) => {
      const more: TradeOrder[] = [];
      const tied = vassals(g);
      for (const c of g.countries) {
        const mine = tied.filter(([p]) => p === c.data.id).map(([, v]) => g.countries.find((x) => x.data.id === v) as CountryState);
        for (const r of resourceKeys) {
          if (g.prices[r] === undefined || planned.some((o) => o.countryId === c.data.id && o.resource === r)) continue;
          const surplus = mine.reduce((n, v) => n + v.stocks[r], 0);
          // Protectors order less, all, or more than their vassals have; others now and then a little.
          const amount = surplus > 0 ? Math.ceil(surplus * [0.5, 1, 1.7][Math.floor(pick(g.turn, c.data.id + r, 13) * 3)]) : pick(g.turn, c.data.id + r, 14) < 0.05 ? 20 : 0;
          if (amount > 0) more.push({ countryId: c.data.id, resource: r, amount });
        }
      }
      orders = [...planned, ...more];
      stocks = new Map(g.countries.map((c) => [c.data.id, { ...c.stocks }]));
      money = new Map(g.countries.map((c) => [c.data.id, c.budget.economy]));
      purse = new Map(g.countries.map((c) => [c.data.id, c.peopleMoney]));
  
      hungry = new Map(g.countries.map((c) => [c.data.id, foodMissing(c)]));
      prices = { ...g.prices };
      deals = Object.values(g.deals).filter((d) => d.status === 2).length;
      return orders;
    },
  };

  const game = playedGame(testSeed, true, 3, own, { settings: s as unknown as Settings });
  const g = game.state;
  const attempts: { spy: string; target: string; turn: number }[] = [];
  for (let turn = 1; turn <= TURNS; turn++) {
    game.play();
    const tied = vassals(g);
    const bossOf = new Map(tied.map(([p, v]) => [v, p]));
    const barred = new Set([...Object.values(g.sanctions).map((x) => pair(x.by, x.target)), ...Object.values(g.sanctions).flatMap((x) => tied.filter(([p]) => p === x.by).map(([, v]) => pair(v, x.target)))]);
    count('vassals', tied.length); count('barred by a protector', barred.size > new Set(Object.values(g.sanctions).map((x) => pair(x.by, x.target))).size); count('deals', deals);

    // Every sale of the year, in the order in which it was made.
    const byId = new Map(g.calcLog.entries.map((e) => [e.id, e]));
    const cashOf = new Map(g.ledger.moves.filter((m) => m.turn === turn && m.to.endsWith('.money')).map((m) => [`${m.calcId} ${m.to}`, m]));
    const asked = new Map(g.calcLog.entries.filter((e) => e.turn === turn && e.rule === 'tradeOrder' && e.result.refused === 0).map((e) => [`${e.subject} ${Object.keys(e.inputs).find((k) => k.endsWith('Asked'))}`, e]));
    const sales: { seller: string; buyer: string; good: GoodKey; amount: number; paid: number; transport: number; group: string; order: number }[] = [];
    for (const m of g.ledger.moves) {
      if (m.turn !== turn || !m.from.includes('.stocks.') || !m.to.includes('.stocks.')) continue;
      const e = byId.get(m.calcId as number) as NonNullable<ReturnType<typeof byId.get>>;
      const cash = cashOf.get(`${e.id} ${m.from.split('.')[0]}.money`);
      const [seller, , good] = m.from.split('.');
      sales.push({ seller, buyer: m.to.split('.')[0], good: good as GoodKey, amount: m.amount, paid: e.rule === 'foodTrade' ? e.result.paid : cash?.amount ?? 0, transport: e.result.transport,
        group: e.rule === 'foodTrade' ? 'food' : e.rule === 'dealTrade' ? 'deal' : cash?.department as string, order: m.id });
    }
    for (const x of sales) {
      const what = (): string => `${x.seller} sells ${x.amount} ${x.good} to ${x.buyer}, turn ${turn}`;
      assert.ok(!barred.has(pair(x.seller, x.buyer)), what());
      const right = bossOf.get(x.seller) === x.buyer;
      if (right) assert.equal(x.transport, 0, what());
      if (x.group === 'deal') continue;
      const full = x.amount * (prices[x.good] as number);
      if (right) assert.ok(x.paid >= full / 2 - 0.5 && x.paid < full / 2 + 1, what()); else assert.equal(x.paid, full, what()); // very large amounts: roundUp ignores tiny parts
      count(`half price, ${x.group}`, right); count('full price', !right);
      if (right || !bossOf.has(x.seller)) continue;
      // Somebody else got goods of a vassal: then its protector had got all it wanted in this group of purchases, or had no money left.
      const boss = bossOf.get(x.seller) as string;
      if (x.group === 'economy') {
        const o = asked.get(`${boss} ${x.good}Asked`);
        if (o !== undefined) { assert.ok(o.result.notAvailable === 0, `${what()}, but ${boss} missed ${o.result.notAvailable}`); count('others got the rest'); }
      }
    }

    // The orders of every protector: what its vassals had left after the departments of all countries, in proportion, at half price.
    for (const p of new Set(tied.map(([x]) => x))) {
      const mine = tied.filter(([x]) => x === p).map(([, v]) => v);
      const plan = orders.filter((o) => o.countryId === p && (money.get(p) as number) >= (prices[o.resource] as number)).map((o) => {
        const have = mine.map((v) => (stocks.get(v) as Record<string, number>)[o.resource] - sales.filter((x) => x.seller === v && x.good === o.resource && (x.group === 'science' || x.group === 'defence')).reduce((n, x) => n + x.amount, 0));
        const total = have.reduce((n, x) => n + x, 0);
        return { good: o.resource, have, total, take: Math.min(total, o.amount) };
      }).filter((x) => x.take > 0);
      if (plan.length === 0) continue;
      const price = plan.reduce((n, x) => n + x.have.reduce((m, h) => m + (h / x.total) * x.take * (prices[x.good] as number) / 2, 0), 0);
      const got = (v: string, good: string): number => sales.filter((x) => x.seller === v && x.buyer === p && x.good === good && x.group === 'economy').reduce((n, x) => n + x.amount, 0);
      const cost = sales.filter((x) => x.buyer === p && x.group === 'economy').reduce((n, x) => n + x.paid + x.transport, 0);
      assert.ok(cost <= (money.get(p) as number));
      if (price > (money.get(p) as number)) {
        const share = (money.get(p) as number) / price;
        for (const x of plan) assert.ok(mine.reduce((n, v) => n + got(v, x.good), 0) <= Math.max(x.take * share, 0) + 1.001, `${p} is short of money, turn ${turn}`);
        assert.ok(!sales.some((x) => x.buyer === p && x.group === 'economy' && !mine.includes(x.seller)), `${p} has no money for others, turn ${turn}`);
        count('short of money');
        continue;
      }
      for (const x of plan) {
        assert.equal(mine.reduce((n, v) => n + got(v, x.good), 0), x.take, `${p} and ${x.good}, turn ${turn}`);
        mine.forEach((v, i) => assert.ok(Math.abs(got(v, x.good) - (x.have[i] * x.take) / x.total) < 1, `${v} gives ${got(v, x.good)} ${x.good} to ${p}, turn ${turn}`));
        count('from several vassals', x.have.filter((n) => n > 0).length > 1); count('all of the surplus', x.take === x.total); count('a part of it', x.take < x.total);
      }
    }
    for (const p of new Set(tied.map(([x]) => x))) {
      const mine = tied.filter(([x]) => x === p).map(([, v]) => v);
      const total = mine.reduce((n, v) => n + (stocks.get(v) as Record<string, number>).food, 0);
      const take = Math.min(total, hungry.get(p) as number);
      const got = sales.filter((x) => x.group === 'food' && x.buyer === p && mine.includes(x.seller)).reduce((n, x) => n + x.amount, 0);
      if ((take * (prices.food as number)) / 2 + 1000 > (purse.get(p) as number)) { assert.ok(got <= take); continue; }
      assert.equal(got, take, `food of ${p}, turn ${turn}`);
      count('food from vassals', take > 0);
    }

    // Relations: only an own sanction takes points.
    for (const e of g.calcLog.entries) if (e.turn === turn && e.rule === 'relation') {
      const [a, b] = (e.note as string).split(' and ');
      const direct = g.sanctions[`${a}|${b}`] !== undefined || g.sanctions[`${b}|${a}`] !== undefined;
      assert.equal(e.result.sanction !== undefined, direct, `${e.note}, turn ${turn}`);
      count('no points lost, not its choice', !direct && barred.has(pair(a, b)));
    }
    for (const [k, a] of Object.entries(g.alliances)) count('an alliance goes on', a.status === 2 && barred.has(k));
    for (const k of Object.keys(g.agreements)) assert.ok(!barred.has(k), k);

    // Reports, in the next year already: those of the last year.
    for (const e of g.calcLog.entries) if (e.turn === turn && e.rule === 'spyingAttempt') { const [k, v] = Object.entries(e.result).find(([x]) => x.startsWith('success.')) as [string, number]; if (v === 1) attempts.push({ spy: e.subject, target: k.slice(8), turn }); }
    const valid = attempts.filter((x) => x.turn === g.turn - 1);
    for (const c of g.countries) {
      const id = c.data.id;
      const mine = tied.filter(([p]) => p === id).map(([, v]) => v);
      const quiet = new Set(Object.entries(g.alliances).filter(([k, a]) => a.status === 2 && a.type === 'noSpying' && k.split('|').includes(id)).map(([k]) => k.split('|').find((x) => x !== id)));
      const want = new Map<string, string>(mine.map((v) => [v, `${id} ${g.turn}`]));
      for (const x of valid) if (mine.includes(x.spy) && !mine.includes(x.target)) { if (quiet.has(x.target)) count('hidden by a No spying alliance'); else { want.set(x.target, `vassal ${x.turn}`); count('from a vassal'); count('on the protector itself', x.target === id); } }
      for (const x of valid) if (x.spy === id && !mine.includes(x.target)) { count('both have one', want.has(x.target)); want.set(x.target, `${id} ${x.turn}`); }
      assert.deepEqual([...reportsOf(g, id)].map(([t, r]) => `${t} ${mine.includes(r.by) ? 'vassal' : r.by} ${r.turn}`).sort(), [...want].map(([t, w]) => `${t} ${w}`).sort(), `${id}, turn ${turn}`);
    }
  }
  for (const k of ['vassals', 'barred by a protector', 'deals', 'half price, food', 'half price, science', 'half price, defence', 'half price, economy', 'full price', 'others got the rest', 'from several vassals', 'all of the surplus', 'a part of it',
    'short of money', 'food from vassals', 'no points lost, not its choice', 'an alliance goes on', 'from a vassal', 'both have one', 'on the protector itself', 'hidden by a No spying alliance']) assert.ok(seen[k] > 0, k);
});
