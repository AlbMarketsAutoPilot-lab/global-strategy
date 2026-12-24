// 16 turns in which about half of the countries share, sell and buy what satellites see (Phase 12 step 5e-2), with random orders, sanctions,
// wars and changing numbers of satellites, against a model written here. It takes its numbers from the countries, not from the log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { calculate, inflationReason, inflationRule } from '../src/game/calclog.ts';
import { satelliteView } from '../src/game/knowledge.ts';
import { yearlyReport } from '../src/game/report.ts';
import type { SharingOrder } from '../src/game/sharing.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
interface Share { giver: string; receiver: string; price: number; turn: number; on: boolean }

test('16 turns with shared and sold satellite images follow a model written here', () => {
  const seen: Record<string, number> = {};
  const count = (k: string, when = true): void => { if (when) seen[k] = (seen[k] ?? 0) + 1; };
  let shares: Share[] = [];
  let before = new Map<string, { money: number; spying: number }>();
  let orders = new Map<string, SharingOrder>();
  let refused = 0;
  let sold = new Map<string, number>();
  let lastSold = new Map<string, number>();
  const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
  const age = (a: Share, b: Share): number => a.turn - b.turn || (`${a.giver}|${a.receiver}` < `${b.giver}|${b.receiver}` ? -1 : 1);
  const enemies = (g: GameState, a: string, b: string): boolean => [...Object.keys(g.sanctions), ...Object.keys(g.wars)].some((k) => k === `${a}|${b}` || k === `${b}|${a}`);
  /** Only what the satellites can serve stays: agreements before offers, old before new. */
  const cut = (g: GameState): void => {
    shares = shares.filter((x) => {
      const better = shares.filter((y) => y.giver === x.giver && y !== x && (y.on !== x.on ? y.on : age(y, x) < 0)).length;
      const stays = better < get(g, x.giver).milSatellites;
      count('ended, too few satellites', !stays);
      return stays;
    });
  };
  const same = (g: GameState): void => assert.deepEqual(Object.values(g.satelliteShares).map((x) => `${x.giver}|${x.receiver}|${x.price}|${x.offeredTurn}|${x.status}`).sort(), shares.map((x) => `${x.giver}|${x.receiver}|${x.price}|${x.turn}|${x.on ? 2 : 1}`).sort());

  const own: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    afterPayments: (g) => { // some buyers lose most of their money, so that they cannot go on
      for (const [i, c] of g.countries.entries()) {
        if (c.money === 0 || pick(g.turn, i, 4) > 0.2 || !shares.some((x) => x.receiver === c.data.id && x.on && x.price > 0)) continue;
        calculate(g, { rule: inflationRule, section: 'test', subject: c.data.id, inputs: {}, result: {}, moves: [{ from: `${c.data.id}.money`, to: 'outside.economy.money', amount: Math.ceil(c.money * 0.95), reason: inflationReason }] });
      }
    },
    defence: (g) => () => (g.turn === 1 ? 0.05 : null),
    sanctions: (g) => (id) => {
      const i = g.countries.findIndex((c) => c.data.id === id);
      const lift = Object.values(g.sanctions).filter((x) => x.by === id).map((x) => x.target);
      const partner = shares.filter((x) => x.giver === id || x.receiver === id)[0];
      return { lift, impose: partner !== undefined && pick(g.turn, i, 1) < 0.08 ? [partner.giver === id ? partner.receiver : partner.giver].filter((x) => !lift.includes(x)) : [] };
    },
    declare: (g) => (id) => { // on a neighbour with satellites, so that some are lost in space
      const i = g.countries.findIndex((c) => c.data.id === id);
      return g.turn >= 4 && g.countries[i].milSatellites > 0 && pick(g.turn, i, 2) < 0.4 ? g.countries[i].landNeighbours.find((x) => get(g, x.id).milSatellites > 0)?.id ?? null : null;
    },
    war: (g) => (id) => (Object.values(g.wars).some((w) => w.attacker === id || w.defender === id) ? { plan: 'strongDefence', spaceAttack: get(g, id).milSatellites } : null),
    sharing: (g) => {
      orders = new Map();
      for (const [i, c] of g.countries.entries()) {
        if (i % 3 === 0) continue; // a third has no orders of its own
        const id = c.data.id;
        const o = { cancel: [] as string[], leave: [] as string[], refuse: [] as string[], accept: [] as string[], offer: [] as { to: string; price: number }[] };
        for (const [k, x] of [...shares].sort(age).entries()) {
          const n = pick(g.turn, i, 10 + k);
          if (x.giver === id && n < 0.07) o.cancel.push(x.receiver);
          if (x.receiver === id && x.on && n < 0.07) o.leave.push(x.giver);
          if (x.receiver === id && !x.on) { if (n < 0.7) o.accept.push(x.giver); else if (n < 0.85) o.refuse.push(x.giver); }
        }
        for (let k = 0; k < 2; k++) if (c.milSatellites > 0 && pick(g.turn, i, 3 + k) < 0.5) {
          const near = [...c.landNeighbours, ...c.seaNeighbours];
          const to = k === 0 && near.length > 0 ? near[g.turn % near.length].id : g.countries[Math.floor(pick(g.turn, i, 5 + k) * 140)].data.id;
          if (!o.offer.some((x) => x.to === to)) o.offer.push({ to, price: pick(g.turn, i, 7 + k) < 0.4 ? 0 : Math.floor(pick(g.turn, i, 8 + k) * 6e7) + 1 });
        }
        orders.set(id, o);
      }
      before = new Map(g.countries.map((c) => [c.data.id, { money: c.money, spying: c.budget.spying }]));
      sold = new Map();
      // The model.
      refused = 0;
      const pay = (x: Share): boolean => {
        const [buyer, seller] = [before.get(x.receiver) as { money: number; spying: number }, before.get(x.giver) as { money: number }];
        if (buyer.spying < x.price) return false;
        buyer.spying -= x.price; buyer.money -= x.price; seller.money += x.price;
        sold.set(x.giver, (sold.get(x.giver) ?? 0) + x.price);
        return true;
      };
      const drop = (x: Share): void => { shares = shares.filter((y) => y !== x); };
      const find = (giver: string, receiver: string): Share | undefined => shares.find((x) => x.giver === giver && x.receiver === receiver);
      for (const x of [...shares]) if (enemies(g, x.giver, x.receiver)) { drop(x); count('ended, war or sanction'); }
      cut(g);
      for (const [id, o] of orders) for (const [list, giving] of [[o.cancel, true], [o.leave, false], [o.refuse, false]] as const) for (const other of list ?? []) {
        const x = giving ? find(id, other) : find(other, id);
        if (x === undefined) refused++; else { drop(x); count(giving ? 'cancelled' : 'left or refused'); }
      }
      for (const x of [...shares].sort(age)) if (x.on && x.price > 0) { if (pay(x)) count('paid again'); else { drop(x); count('ended, no money'); } }
      for (const [id, o] of orders) for (const other of o.accept ?? []) {
        const x = find(other, id);
        if (x === undefined || !pay(x)) { refused++; count('cannot accept'); } else { x.on = true; count(x.price > 0 ? 'sold' : 'gift accepted'); }
      }
      for (const [id, o] of orders) for (const { to, price } of o.offer ?? []) {
        if (to === id || find(id, to) !== undefined || enemies(g, id, to) || shares.filter((x) => x.giver === id).length >= get(g, id).milSatellites) { refused++; count('offer refused'); }
        else { shares.push({ giver: id, receiver: to, price, turn: g.turn, on: false }); count('offered'); }
      }
      for (const x of [...shares]) {
        if (x.on) continue;
        if (!orders.has(x.receiver)) { if (x.price === 0) { x.on = true; count('gift without orders'); } else { drop(x); count('not bought without orders'); } }
        else if (g.turn > x.turn) { drop(x); count('lapsed'); }
      }
      return (id) => orders.get(id) ?? null;
    },
    afterSharing: (g, results) => {
      same(g);
      assert.equal(results.filter((r) => r.refusal !== '').length, refused);
      for (const c of g.countries) assert.deepEqual({ money: c.money, spying: c.budget.spying }, before.get(c.data.id), c.data.id);
    },
    agreements: (g) => { const n = shares.length; cut(g); count('ended after a battle', shares.length < n); same(g); return () => null; },
  };
  const game = playedGame(testSeed, true, 2, own);
  const g = game.state;
  g.settings = { ...g.settings, war: { ...g.settings.war, firstTurn: 3 as 11 } };
  for (let t = 1; t <= 16; t++) {
    // Satellites come and go without a price here; those of small countries are lost when the upkeep is not paid.
    for (const [i, c] of g.countries.entries()) if (i % 2 === 0 && pick(t, i, 9) < 0.4) c.milSatellites = Math.floor(pick(t, i, 91) * 5);
    game.play();
    for (const e of g.calcLog.entries) {
      if (e.turn !== t) continue;
      if (e.rule === 'taxes') assert.equal(e.inputs.lateIncome >= (lastSold.get(e.subject) ?? 0), true, 'the price counts in the next income');
      if (e.rule !== 'relation') continue;
      const pair = e.changes[0]?.address.split('.')[2] ?? (e.note as string).replace(' and ', '|');
      const gift = shares.some((x) => x.on && x.price === 0 && [`${x.giver}|${x.receiver}`, `${x.receiver}|${x.giver}`].includes(pair)) ? 10 : 0;
      assert.equal(e.result.satellites ?? 0, gift, pair);
      assert.ok(Math.abs(e.result.target - (e.result.diplomacy + e.result.trade + gift + (e.result.war ?? 0) + (e.result.sanction ?? 0))) < 1e-9);
      count('gift in a relation', gift > 0);
    }
    lastSold = sold;
    // What they see: the best of the own satellites and of each giver's.
    for (const [i, c] of g.countries.entries()) {
      if (i % 5 !== t % 5) continue;
      const eyes = [c, ...shares.filter((x) => x.on && x.receiver === c.data.id).map((x) => get(g, x.giver))];
      for (const x of g.countries) {
        if (x === c) continue;
        const levels = eyes.map((e) => { const n = e === x ? 0 : e.milSatellites; const near = [...e.landNeighbours, ...e.seaNeighbours].some((y) => y.id === x.data.id); return n > 4 || (near && n > 1) ? 2 : n > 2 || (near && n > 0) ? 1 : 0; });
        const v = satelliteView(g, c.data.id, x.data.id);
        assert.equal(v === null ? 0 : v.exact ? 2 : 1, Math.max(...levels), `${c.data.id} sees ${x.data.id}, turn ${t}`);
        if (v !== null) { assert.equal(v.forces.ground, v.exact ? x.forces.ground : Number(x.forces.ground.toPrecision(1))); count('sees by another country', Math.max(...levels) > levels[0]); }
      }
    }
    for (const x of shares.slice(0, 3)) {
      const r = yearlyReport(g, t, x.giver).satellites;
      assert.ok(r.shares.some((y) => y.with === x.receiver && y.gives && y.price === x.price && y.open === !x.on));
      assert.equal(r.sold, sold.get(x.giver) ?? 0);
    }
  }
  console.log(JSON.stringify(seen));
  for (const k of ['ended, too few satellites', 'ended after a battle', 'ended, war or sanction', 'ended, no money', 'cancelled', 'left or refused', 'paid again', 'cannot accept', 'sold', 'gift accepted', 'gift without orders', 'not bought without orders', 'offer refused', 'lapsed', 'gift in a relation', 'sees by another country']) assert.ok((seen[k] ?? 0) > 0, `the game must have this: ${k}`);
});
