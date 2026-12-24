// 14 turns in which many countries build, share and sell civil satellites (Phase 12 step 5e-3), with random goals, prices, answers, sanctions
// and empty treasuries, against a model written here, which takes its numbers from the countries and its own list of agreements, not from the log.
// Satellites cost a fiftieth here and a sale at most 3 million, so that many countries have some.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CountryState } from '../src/game/world-turn1.ts';
import { calculate, inflationReason, inflationRule } from '../src/game/calclog.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import type { GameState } from '../src/game/state.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const PRICE = 40_000_000;
const UPKEEP = 6_000_000;
const HIGHEST = 3_000_000;
const MATERIALS = { rareEarthsT: 800, lithiumT: 400, bauxiteKt: 2000, oilKbd: 2000 };
const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
interface Share { giver: string; receiver: string; price: number; turn: number; on: boolean }

test('14 turns with civil satellites follow a model written here', () => {
  const seen: Record<string, number> = {};
  const count = (k: string, when = true): void => { if (when) seen[k] = (seen[k] ?? 0) + 1; };
  const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
  const may = (c: CountryState): boolean => (c.research.level.satellites ?? 0) > 2 && (c.research.level.semiconductors ?? 0) > 1;
  let shares: Share[] = [];
  const goals = new Map<string, number>();
  let was = new Map<string, { have: number; money: number }>();
  let ready = new Map<string, { have: number; economy: number }>();
  let goods = new Map<string, number>();
  let mine = new Map<string, { offer: { to: string; price: number }[]; accept: string[]; leave: string[]; cancel: string[] }>();
  let help = new Map<string, number>();
  const old = (a: Share, b: Share): number => a.turn - b.turn || (`${a.giver}|${a.receiver}` < `${b.giver}|${b.receiver}` ? -1 : 1);
  /** Only so many agreements and offers stay as there are satellites: offers go first, then the newest. */
  const cut = (g: GameState): void => {
    for (const c of g.countries) {
      const own = shares.filter((x) => x.giver === c.data.id).sort((a, b) => Number(b.on) - Number(a.on) || old(a, b));
      count('ended, too few', own.length > c.civilSatellites);
      for (const x of own.slice(c.civilSatellites)) shares.splice(shares.indexOf(x), 1);
    }
  };
  const same = (g: GameState): void => assert.deepEqual(Object.values(g.civilShares).map((x) => `${x.giver}|${x.receiver} ${x.price} ${x.status}`).sort(), shares.map((x) => `${x.giver}|${x.receiver} ${x.price} ${x.on ? 2 : 1}`).sort());

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    afterPayments: (g) => {
      for (const [i, c] of g.countries.entries()) {
        if (c.civilSatellites === 0 || pick(g.turn, i, 1) > 0.1) continue;
        const lost = c.money - Math.floor(c.civilSatellites * UPKEEP * pick(g.turn, i, 2));
        if (lost > 0) calculate(g, { rule: inflationRule, section: 'test', subject: c.data.id, inputs: {}, result: {}, moves: [{ from: `${c.data.id}.money`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
      }
      was = new Map(g.countries.map((c) => [c.data.id, { have: c.civilSatellites, money: c.money }]));
      goods = new Map(g.countries.map((c) => [c.data.id, (c.output.agriculture + c.output.mining + c.output.energy + c.output.industry + c.output.manufacturing) / (1 - c.strike)]));
    },
    defence: (g) => {
      for (const c of g.countries) { // no wars and no forces here, so nothing else is paid before
        const w = was.get(c.data.id) as { have: number; money: number };
        const kept = Math.min(w.have, Math.floor(w.money / UPKEEP));
        assert.equal(c.civilSatellites, kept);
        assert.equal(c.money, w.money - kept * UPKEEP);
        count('lost, not paid', kept < w.have);
      }
      return () => null;
    },
    science: (g) => {
      // Right after the payments in stage 2.
      cut(g);
      const spent = new Map<string, number>();
      for (const x of [...shares].sort(old)) {
        if (!x.on || x.price === 0) continue;
        const c = get(g, x.receiver);
        const paid = g.ledger.moves.some((m) => m.turn === g.turn && m.from === `${x.receiver}.money` && m.to === `${x.giver}.money` && m.amount === x.price && m.reason === 'use of a civil satellite');
        const total = Math.floor(c.money + g.ledger.moves.filter((m) => m.turn === g.turn && m.reason === 'use of a civil satellite').reduce((n, m) => n + (m.from === `${x.receiver}.money` ? m.amount : 0) - (m.to === `${x.receiver}.money` ? m.amount : 0), 0));
        const budget = Math.floor(total * c.departmentShares.economy) - (spent.get(x.receiver) ?? 0);
        assert.equal(paid, budget >= x.price, `${x.receiver} pays ${x.giver}, turn ${g.turn}`);
        if (paid) { spent.set(x.receiver, (spent.get(x.receiver) ?? 0) + x.price); count('paid'); } else { shares.splice(shares.indexOf(x), 1); count('ended, no money'); }
      }
      same(g);
      help = new Map(g.countries.map((c) => [c.data.id, Math.min(5, c.civilSatellites + shares.filter((x) => x.on && x.receiver === c.data.id).length)]));
      for (const c of g.countries) {
        assert.equal(c.civilBenefit, help.get(c.data.id), c.data.id);
        count('5 help', c.civilBenefit === 5);
        count('only a received one helps', c.civilBenefit > 0 && c.civilSatellites === 0);
      }
      ready = new Map(g.countries.map((c) => [c.data.id, { have: c.civilSatellites, economy: c.budget.economy }]));
      return () => null;
    },
    civilSatellites: (g) => (id) => { const i = g.countries.findIndex((c) => c.data.id === id); return pick(g.turn, i, 3) < 0.3 ? Math.floor(pick(g.turn, i, 4) * 8) : null; },
    afterSatellites: (g, results) => {
      for (const r of results) {
        assert.equal(r.refusal === '', r.goal === 0 || may(get(g, r.countryId)));
        if (r.refusal === '') goals.set(r.countryId, r.goal);
        count('refused', r.refusal !== '');
      }
    },
    sanctions: (g) => {
      for (const c of g.countries) {
        const id = c.data.id;
        const r = ready.get(id) as { have: number; economy: number };
        const n = c.civilSatellites - r.have;
        const moves = g.ledger.moves.filter((m) => m.turn === g.turn && m.from.startsWith(`${id}.`));
        assert.equal(moves.filter((m) => m.reason === 'new civil satellites').reduce((x, m) => x + m.amount, 0), n * PRICE);
        assert.ok(n >= 0 && n <= Math.max(0, (goals.get(id) ?? 0) - r.have) && (n * PRICE) / c.budgetEfficiency <= r.economy + 1);
        for (const [k, each] of Object.entries(MATERIALS)) assert.equal(moves.filter((m) => m.from === `${id}.stocks.${k}` && m.reason === 'civil satellites').reduce((x, m) => x + m.amount, 0), n * each);
        count('built', n > 0);
        // Services: A × workers × capital × science × system × satellites, and the part of the capital only up to its limit.
        const e = g.calcLog.entries.find((x) => x.turn === g.turn && x.rule === 'production' && x.subject === id);
        if (e === undefined) continue;
        const more = 1 + 0.01 * (help.get(id) as number);
        const people = e.inputs.constantA * e.inputs.servicesEffectiveWorkers;
        const k = e.inputs.servicesCapital / people;
        const each = people * (1 + (e.inputs.servicesScience ?? 0) / 10) * e.inputs.productivity * more * c.qualityOfLife;
        const limit = 0.5 * (goods.get(id) as number) * more;
        const work = c.output.services / Math.min(each * (1 + (2 * k) / (k + 1)), each + limit);
        assert.ok(Math.abs(work - 1) < 1e-6 || c.strike > 0, `services of ${id}: ${work}`);
        assert.equal(e.inputs.civilSatellites ?? 0, help.get(id));
        count('helps services', more > 1);
        // Food per hectare.
        const level = c.research.level.biotechnology ?? 0; // it may have risen this turn, after the harvest
        assert.ok([level, level - 1].some((l) => Math.abs((e.inputs.foodPerHectare ?? 10) - 10 * (1 + l / 10) * more) < 1e-9), `food per hectare of ${id}`);
      }
      return (id) => { const i = g.countries.findIndex((c) => c.data.id === id); const near = get(g, id).landNeighbours[0]?.id; return pick(g.turn, i, 5) < 0.06 && near !== undefined ? { lift: [], impose: [near] } : null; };
    },
    civilSharing: (g) => {
      mine = new Map();
      const blocked = (a: string, b: string): boolean => g.sanctions[`${a}|${b}`] !== undefined || g.sanctions[`${b}|${a}`] !== undefined;
      for (const [i, c] of g.countries.entries()) {
        if (i % 3 === 0) continue; // these have no orders
        const id = c.data.id;
        const near = c.landNeighbours.map((x) => x.id);
        const offer = near.filter((_, k) => pick(g.turn, i, 10 + k) < 0.5).map((to, k) => ({ to, price: pick(g.turn, i, 30 + k) < 0.3 ? 0 : Math.round(pick(g.turn, i, 50 + k) * 1.2 * HIGHEST) }));
        mine.set(id, { offer, accept: shares.filter((x) => x.receiver === id && !x.on && pick(g.turn, i, 7) < 0.8).map((x) => x.giver),
          leave: shares.filter((x) => x.receiver === id && x.on && pick(g.turn, i, 8) < 0.05).map((x) => x.giver), cancel: shares.filter((x) => x.giver === id && pick(g.turn, i, 9) < 0.05).map((x) => x.receiver) });
      }
      // The model, in the order of the rules.
      const before = shares.length;
      shares = shares.filter((x) => !blocked(x.giver, x.receiver));
      count('ended by a sanction', shares.length < before);
      cut(g);
      for (const [id, o] of mine) shares = shares.filter((x) => !(x.giver === id && o.cancel.includes(x.receiver)) && !(x.receiver === id && x.on && o.leave.includes(x.giver)));
      for (const [id, o] of mine) for (const x of shares) if (x.receiver === id && !x.on && o.accept.includes(x.giver)) { x.on = true; count(x.price > 0 ? 'sold' : 'given, by order'); }
      for (const [id, o] of mine) for (const { to, price } of o.offer) {
        const ok = price <= HIGHEST && !blocked(id, to) && !shares.some((x) => x.giver === id && x.receiver === to) && shares.filter((x) => x.giver === id).length < get(g, id).civilSatellites;
        if (ok) shares.push({ giver: id, receiver: to, price, turn: g.turn, on: false });
        count('too dear', price > HIGHEST);
      }
      shares = shares.filter((x) => x.on || (mine.has(x.receiver) ? g.turn === x.turn : x.price === 0));
      for (const x of shares) if (!x.on && !mine.has(x.receiver)) { x.on = true; count('gift, no orders'); }
      return (id) => mine.get(id) ?? null;
    },
    afterCivilSharing: (g) => same(g),
  };
  const game = playedGame(testSeed, true, 2, own);
  const g: GameState = game.state;
  g.settings = { ...g.settings, satelliteSharing: { ...g.settings.satelliteSharing, highestPrice: HIGHEST as 100_000_000 },
    civilSatellites: { ...g.settings.civilSatellites, price: PRICE as 2_000_000_000, materials: MATERIALS as unknown as typeof g.settings.civilSatellites.materials } };
  for (const [i, c] of g.countries.entries()) if (i % 5 > 0) Object.assign(c.research.level, { satellites: 3, semiconductors: 2 });
  for (let t = 1; t <= 14; t++) {
    game.play();
    const some = g.countries.find((c) => c.civilSatellites > 0 && shares.some((x) => x.giver === c.data.id));
    if (some === undefined || t % 4 !== 0) continue;
    const r = yearlyReport(g, t, some.data.id);
    assert.deepEqual([r.civilSatellites.now, r.civilSatellites.helped, r.satellites.now], [some.civilSatellites, help.get(some.data.id), 0]);
    assert.deepEqual(r.civilSatellites.shares.filter((x) => x.gives).map((x) => x.with).sort(), shares.filter((x) => x.giver === some.data.id).map((x) => x.receiver).sort());
    assert.match(reportText(r).join('\n'), /civil satellites: [\s\S]*a civil satellite of ours helps /);
  }
  console.log(JSON.stringify(seen));
  for (const k of ['built', 'refused', 'lost, not paid', 'paid', 'ended, no money', 'ended, too few', '5 help', 'only a received one helps', 'helps services', 'ended by a sanction', 'sold', 'given, by order', 'gift, no orders', 'too dear']) assert.ok((seen[k] ?? 0) > 0, `the game must have this: ${k}`);
});
