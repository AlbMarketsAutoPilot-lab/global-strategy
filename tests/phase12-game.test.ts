// Phase 12 step 13: all tools in one game, with separate books of every army (Part XIII; sections 8, 11 and 48). 24 turns of the game of random-orders.ts: wars, helpers,
// allies in an attack, bombs, satellites, vassals, conquests, debts, uprisings and freed countries at the same time. After every turn, for every country, what it has must be what it
// had − what it could not keep − what every kind of fight took + what it built; what it built must be paid in money, materials and soldiers; and who dies is gone
// from the people. The prices are written here again. The cost of each single action: phase12.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';
import { forceKeys, type CountryState, type ForceKey, type ResourceKey } from '../src/game/world-turn1.ts';
import { quick, randomOrders } from './random-orders.ts';

const PRICE: Record<ForceKey, number> = { ground: 100_000, bombers: 100_000, drones: 50_000, airDefence: 50_000, destroyers: 100_000, battleships: 200_000, carriers: 200_000 };
const MEN: Record<ForceKey, number> = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
const NEEDS: Partial<Record<ResourceKey, Record<ForceKey, number>>> = {
  ironOreKt: { ground: 2, bombers: 0, drones: 0, airDefence: 0, destroyers: 2, battleships: 4, carriers: 4 }, oilKbd: { ground: 1, bombers: 1, drones: 0, airDefence: 1, destroyers: 1, battleships: 2, carriers: 2 },
  bauxiteKt: { ground: 0, bombers: 1, drones: 0.5, airDefence: 1, destroyers: 0, battleships: 0, carriers: 0 }, rareEarthsT: { ground: 0, bombers: 0, drones: 0.5, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 } };
const TURNS = 24;
const sum = (f: Record<ForceKey, number>, by: Record<ForceKey, number>): number => forceKeys.reduce((n, k) => n + f[k] * by[k], 0);
const bonus: Record<string, number> = { marketDemocracy: 0, socialDemocracy: -0.05, singlePartyState: 0.05, militaryRule: 0.15, autocracy: 0.05, aiTechnocracy: 0 };

test('24 turns with every tool at once: no unit, satellite, bomb or soldier comes from nowhere or disappears without a reason', () => {
  const game = playedGame(testSeed, true, 1, randomOrders(), { settings: quick() });
  const g = game.state;
  const seen: Record<string, number> = {};
  const count = (what: string, n = 1): void => { seen[what] = (seen[what] ?? 0) + n; };
  let people = 0; // killed soldiers of the whole game
  for (let turn = 1; turn <= TURNS; turn++) {
    const before = new Map(g.countries.map((c) => [c.data.id, structuredClone({ forces: c.forces, military: c.military, milSatellites: c.milSatellites, civilSatellites: c.civilSatellites, atomicBombs: c.atomicBombs, system: c.system })]));
    const owned = new Map(Object.entries(g.conquered).map(([id, x]) => [id, x.by]));
    game.play();
    const log = g.calcLog.entries.filter((e) => e.turn === turn);
    const moves = g.ledger.moves.filter((m) => m.turn === turn);
    const of = (rule: string, id: string) => log.filter((e) => e.rule === rule && e.subject === id);
    const moved = (id: string, from: string, reason: string): number => moves.filter((m) => m.from === `${id}.${from}` && m.reason === reason).reduce((n, m) => n + m.amount, 0);
    const killed = (id: string, reason: string): number => moves.filter((m) => m.reason === reason && m.from.startsWith(`${id}.workers.`)).reduce((n, m) => n + m.amount, 0);
    /** The books of one country before the end of the year: what it had, lost and built. */
    const books = new Map<string, { forces: Record<ForceKey, number>; satellites: number; civil: number; bombs: number }>();
    for (const [id, was] of before) {
      const forces = { ...was.forces };
      const drop = (k: ForceKey, n: number, why: string): void => { forces[k] -= n; if (n > 0) count(why, n); };
      // Upkeep: a tenth of the price, in full, or all forces shrink alike.
      const [upkeep] = of('forcesUpkeep', id);
      const due = Math.round(sum(forces, PRICE) * 0.1);
      if (due > 0) {
        assert.ok(Math.abs(upkeep.result.due - due) <= 1, `${id} upkeep in turn ${turn}`);
        assert.equal(moved(id, 'money', 'upkeep of the forces'), upkeep.result.paid);
        for (const k of forceKeys) drop(k, forces[k] - (upkeep.result.paid >= upkeep.result.due ? forces[k] : upkeep.changes.find((x) => x.address === `${id}.forces.${k}`)?.after ?? forces[k]), 'disbanded');
        const kept = Math.min(1, upkeep.inputs.money / upkeep.result.due);
        assert.ok(Math.abs(upkeep.result.paid - sum(forces, PRICE) * 0.1) <= 1, `${id} pays for what it keeps`);
        for (const k of forceKeys) assert.ok(Math.abs(forces[k] - was.forces[k] * kept) <= 1, `${id} keeps ${forces[k]} ${k} of ${was.forces[k]}`);
      }
      // Building: paid, with materials.
      const [built] = of('forcesBuilt', id);
      if (built !== undefined) {
        const more = Object.fromEntries(forceKeys.map((k) => [k, built.result[k] ?? 0])) as Record<ForceKey, number>;
        const c = g.countries.find((x) => x.data.id === id);
        assert.ok(Math.abs(moved(id, 'money', 'new power of the forces') * built.inputs.militaryProduction - sum(more, PRICE)) <= 2, `${id} paid for its new forces`);
        if (c !== undefined && of('system', id).length === 0) assert.ok(built.inputs.militaryProduction <= 1 + Math.max(...Object.values(bonus)) + 0.05 * (c.research.level.transport ?? 0) + 1e-9);
        for (const [r, each] of Object.entries(NEEDS) as [ResourceKey, Record<ForceKey, number>][]) assert.ok(Math.abs(moved(id, `stocks.${r}`, 'forces') - Math.ceil(sum(more, each) - 1e-6)) <= 0, `${id}: ${r} for the new forces`);
        assert.ok(sum(forces, MEN) + sum(more, MEN) <= Math.max(built.inputs.soldiers, sum(forces, MEN)), `${id} has soldiers for its new forces`);
        for (const k of forceKeys) forces[k] += more[k];
        count('built', forceKeys.reduce((n, k) => n + more[k], 0));
      }
      // Atomic bombs, battles and uprisings.
      let dead = 0;
      for (const e of of('atomicDamage', id)) for (const x of e.changes) { const k = x.address.split('.')[2] as ForceKey; if (x.address.startsWith(`${id}.forces.`)) drop(k, x.before - x.after, 'by atomic bombs'); }
      for (const e of of('atomicStrike', id)) drop('bombers', e.result.bombersLost ?? 0, 'bombers with atomic bombs');
      for (const e of of('battleLosses', id)) {
        const lost = Object.fromEntries(forceKeys.map((k) => [k, e.result[`${k}Lost`] ?? 0])) as Record<ForceKey, number>;
        for (const k of forceKeys) drop(k, lost[k], 'in battles');
        assert.ok(Math.abs(e.result.dead - sum(lost, MEN)) <= 1, `${id}: the dead of a battle`);
        dead += e.result.dead;
      }
      assert.equal(killed(id, 'soldiers killed in war'), dead, `${id}: soldiers killed`);
      for (const e of of('uprisingBattle', id)) { drop('ground', e.result.unitsLost, 'in uprisings'); assert.equal(e.result.dead, e.result.unitsLost * 10); dead += e.result.dead; }
      people += dead;
      for (const k of forceKeys) assert.ok(forces[k] >= 0, `${id} ${k}`);
      // Satellites and bombs.
      const n = (rule: string, key: string): number => of(rule, id).reduce((x, e) => x + (e.result[key] ?? 0), 0);
      const space = n('spaceBattle', 'used') + n('spaceBattle', 'lost');
      const books1 = { forces, satellites: was.milSatellites - n('satelliteUpkeep', 'lost') + n('satellitesBuilt', 'built') - space, civil: was.civilSatellites - n('civilSatelliteUpkeep', 'lost') + n('civilSatellitesBuilt', 'built'),
        bombs: was.atomicBombs - n('atomicBombUpkeep', 'lost') + n('atomicBombsBuilt', 'built') - n('atomicStrike', 'sent') };
      count('satellites used in space', space);
      count('bombs dropped', n('atomicStrike', 'sent'));
      books.set(id, books1);
    }
    // The end of the year: a conquered country loses its army and its bombs, and its satellites go to the winner; a freed one begins with nothing.
    for (const e of log.filter((x) => x.rule === 'conquest')) {
      const loser = Object.keys(g.conquered).find((id) => g.conquered[id].turn === turn && g.conquered[id].conqueror === e.subject && books.has(id) && before.has(id) && (e.note ?? '').includes(id));
      assert.ok(loser !== undefined, e.note);
      const [winner, gone] = [books.get(e.subject), books.get(loser)];
      assert.ok(winner !== undefined && gone !== undefined);
      winner.satellites += gone.satellites; winner.civil += gone.civil;
      assert.deepEqual([e.result.forcesGone ?? 0, e.result.bombsGone ?? 0], [forceKeys.reduce((n, k) => n + gone.forces[k], 0), gone.bombs], 'the army and the bombs are gone');
      books.delete(loser);
      count(e.inputs.missed === undefined ? 'conquered' : 'absorbed');
    }
    for (const e of log.filter((x) => x.rule === 'freedom')) {
      const free = [...owned].find(([id]) => g.conquered[id] === undefined && !before.has(id) && (e.note ?? '').startsWith(id))?.[0];
      assert.ok(free !== undefined, e.note);
      books.set(free, { forces: Object.fromEntries(forceKeys.map((k) => [k, 0])) as Record<ForceKey, number>, satellites: 0, civil: 0, bombs: 0 });
      count('freed');
    }
    assert.deepEqual([...books.keys()].sort(), g.countries.map((c) => c.data.id).sort(), `countries after turn ${turn}`);
    for (const c of g.countries as CountryState[]) {
      const mine = books.get(c.data.id) as NonNullable<ReturnType<typeof books.get>>;
      assert.deepEqual({ forces: { ...c.forces }, satellites: c.milSatellites, civil: c.civilSatellites, bombs: c.atomicBombs }, mine, `${c.data.id} in turn ${turn}`);
      assert.equal(c.military, forceKeys.reduce((n, k) => n + c.forces[k], 0), c.data.id);
    }
  }
  // Everything really happened in this game, or the books prove nothing.
  for (const what of ['built', 'disbanded', 'in battles', 'in uprisings', 'by atomic bombs', 'satellites used in space', 'bombs dropped', 'conquered', 'absorbed', 'freed']) assert.ok((seen[what] ?? 0) > 0, `never: ${what}`);
  assert.ok(people > 1_000_000);
});
