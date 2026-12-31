// The same seed and the same orders give the same game, checked once for the whole game (owner, 24 December 2026; before, each phase had its
// own second game). Two games of 20 turns are played side by side, one with the whole log and one with two turns of it, with random orders for every tool: systems, taxes, borders, defence, forces,
// satellites of both kinds, atomic bombs, sharing, wars, peace, sanctions, science, diplomacy, spying, alliances, vassals, agreements, deals, loans and uprisings. After every
// turn the whole state and both logs must be equal. The second test makes sure that nothing is left out: every rule in src/game that writes to
// the log must have run in this game, so a new rule needs orders here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { loanPlan } from '../src/dev/loan-plan.ts';
import { playedGame, testSeed, type PlayedGame, type TestOrders } from '../src/dev/planned-turn.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import type { GameState } from '../src/game/state.ts';
import { risingIn } from '../src/game/uprising-terms.ts';
import { vassalsOf } from '../src/game/vassal-terms.ts';
import { enemiesOf, frontsOf } from '../src/game/war-terms.ts';
import { systemKeys } from '../src/game/world-turn1.ts';

const TURNS = 20;

/** Always the same number from 0 to 1 for the same turn, country and use. */
const pick = (turn: number, id: string, use: string): number => {
  let n = turn * 7919;
  for (const ch of `${use}/${id}`) n = (Math.imul(n ^ ch.charCodeAt(0), 16777619) + 97) >>> 0;
  return ((n ^ (n >>> 13)) >>> 0) % 10007 / 10007;
};

/** Early wars and cheap satellites, so that everything happens within 20 turns. */
const quick = (): Settings => {
  const s = structuredClone(settings) as unknown as Record<string, any>;
  s.war.firstTurn = 3;
  s.vassals.startRelation = 5; // the lowest relation while it lasts too
  s.vassals.lowestRelation = 5;
  s.war.weariness.slowYears = 2;
  s.atomicBombs.worldFrom = 1;
  for (const k of ['satellites', 'civilSatellites', 'atomicBombs']) {
    s[k].price /= k === 'atomicBombs' ? 500 : 50;
    s[k].needsLevel = Object.fromEntries(Object.keys(s[k].needsLevel).map((x) => [x, 1]));
    for (const r of Object.keys(s[k].materials)) s[k].materials[r] /= 50;
  }
  s.satelliteSharing.highestPrice /= 50;
  return s as unknown as Settings;
};

function randomOrders(): TestOrders {
  const loans = loanPlan(testSeed);
  const near = (g: GameState, id: string): string[] => {
    const c = g.countries.find((x) => x.data.id === id);
    return c === undefined ? [] : [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id);
  };
  const some = (g: GameState, id: string, use: string): string => { const n = near(g, id); return n[Math.floor(pick(g.turn, id, use) * n.length)] ?? 'none'; };
  const when = (g: GameState, id: string, use: string, share: number): boolean => pick(g.turn, id, `${use}?`) < share;
  const sharing = (use: 'satelliteShares' | 'civilShares', g: GameState) => (id: string) => {
    const accept = Object.values(g[use]).filter((x) => x.receiver === id && x.status === 1).map((x) => x.giver);
    if (accept.length > 0) return { accept };
    if (when(g, id, use, 0.4)) return { offer: [{ to: some(g, id, use), price: when(g, id, `${use}price`, 0.5) ? 0 : 100_000 }] };
    return when(g, id, `${use}end`, 0.1) ? { cancel: near(g, id) } : null;
  };
  return {
    rules: (g) => (id) => (g.turn === 1 ? { taxRate: 0.05 + 0.4 * pick(1, id, 'tax') } : when(g, id, 'system', 0.1) ? { system: systemKeys[Math.floor(pick(g.turn, id, 'system') * 6)] } : {}),
    borders: (g) => (id) => (when(g, id, 'border', 0.1) ? (when(g, id, 'open', 0.5) ? 'open' : 'closed') : null),
    disasters: (g) => loans.disasters(g),
    repay: (g) => loans.repay(g),
    orders: (g) => loans.orders(g),
    defence: (g) => (id) => (g.turn === 1 ? 0.05 + 0.25 * pick(1, id, 'defence') : null),
    forces: (g) => (id) => (g.turn === 1 && when(g, id, 'split', 0.7) ? { ground: 60, bombers: 25, drones: 5, airDefence: 10 } : null),
    satellites: (g) => (id) => (g.turn % 4 === 2 ? Math.floor(4 * pick(1, id, 'wanted')) : null),
    civilSatellites: (g) => (id) => (g.turn % 4 === 2 ? Math.floor(4 * pick(1, id, 'civil')) : null),
    atomicBombs: (g) => (id) => (g.turn % 4 === 2 ? Math.floor(4 * pick(1, id, 'bombs')) : null),
    retaliation: (g) => (id) => (g.turn === 3 ? Math.floor(3 * pick(1, id, 'answer')) : null),
    sharing: (g) => sharing('satelliteShares', g),
    civilSharing: (g) => sharing('civilShares', g),
    war: (g) => (id) => {
      const fronts = frontsOf(g, id);
      if (fronts.length === 0 || !when(g, id, 'war', 0.8)) return null;
      const { own, others } = enemiesOf(g, id);
      const target = [...own, ...others][Math.floor(pick(g.turn, id, 'target') * (own.length + others.length))];
      const plan = (use: string) => (['fastAttack', 'strongDefence', 'bombing'] as const)[Math.floor(pick(g.turn, id, use) * 3)];
      // Every front with its own part of the army, and its own plan or, for a helper, troops that cross the border.
      const single = Object.fromEntries(fronts.map((f) => [f.key, { ...(when(g, id, `army${f.key}`, 0.5) ? { army: 0.6 / fronts.length } : {}), ...(f.side === 3 ? {} : f.side === 2 ? { attack: { ground: 0.5 } } : when(g, id, `other${f.key}`, 0.5) ? { plan: plan(f.key) } : {}) }]));
      return { plan: plan('plan'), missiles: when(g, id, 'missiles', 0.5), attack: { ground: pick(g.turn, id, 'ground') }, ...(when(g, id, 'fronts', 0.6) ? { fronts: single } : {}), ...(when(g, id, 'space', 0.5) ? { spaceAttack: { [target]: 1 } } : {}), ...(when(g, id, 'bomb', 0.4) ? { bombs: { [target]: 1 } } : {}) };
    },
    uprisings: (g) => (id) => { const [first] = risingIn(g, id); return first !== undefined && when(g, id, 'garrison', 0.5) ? { [first.region]: pick(g.turn, id, 'garrison') } : null; },
    peace: (g) => (id) => { const w = Object.values(g.wars).find((x) => x.attacker === id || x.defender === id); return w === undefined || !when(g, id, 'peace', 0.15) ? null : { offer: [{ to: w.attacker === id ? w.defender : w.attacker, tribute: when(g, id, 'tribute', 0.5) }] }; },
    questions: (g) => (id) => ({ ...(when(g, id, 'ask', 0.8) ? { ask: some(g, id, 'ask'), ...(vassalsOf(g, id).length > 0 && when(g, id, 'my vassal', 0.5) ? { vassal: vassalsOf(g, id)[0] } : {}) } : {}), ...(when(g, id, 'no answer', 0.1) ? {} : { answer: when(g, id, 'yes', 0.9) }) }),
    declare: (g) => (id) => { const q = Object.values(g.warQuestions).find((x) => x.asker === id && x.status === 2); return q !== undefined ? q.target : when(g, id, 'declare', 0.1) ? some(g, id, 'declare') : null; },
    sanctions: (g) => (id) => (when(g, id, 'sanction', 0.03) ? { impose: [some(g, id, 'sanction')] } : when(g, id, 'lift', 0.05) ? { lift: near(g, id) } : null),
    science: (g) => (id) => (g.turn === 1 ? { space: 4, satellites: 4, semiconductors: 4, artificialIntelligence: 1, land: 1, air: 1 } : null),
    diplomacy: (g) => (id) => (when(g, id, 'friends', 0.1) ? Object.fromEntries(near(g, id).map((x) => [x, 1])) : null),
    spying: (g) => (id) => (when(g, id, 'spy', 0.2) ? { counterSpying: 1, actions: 3, [some(g, id, 'spy')]: 6 } : null),
    spyActions: (g) => (id) => { const on = Object.keys(g.countries.find((c) => c.data.id === id)?.spyingShares ?? {}).filter((x) => x !== 'counterSpying' && x !== 'actions'); return on.length === 0 ? null : { steal: [{ from: on[0], subBranch: 'space' as const }], unrest: { [on[0]]: 1 } }; },
    alliances: (g) => (id) => (when(g, id, 'ally', 0.3) ? { propose: near(g, id).map((x) => ({ with: x, type: (['research', 'trade', 'noSpying', 'military', 'military'] as const)[Math.floor(pick(g.turn, id, 'type') * 5)] })) } : null),
    vassals: (g) => (id) => (when(g, id, 'vassal', 0.4) ? { propose: near(g, id).map((x) => ({ with: x, as: when(g, id, x, 0.5) ? 'protector' as const : 'vassal' as const })) } : when(g, id, 'free', 0.1) ? { cancel: near(g, id) } : null),
    agreements: (g) => (id) => (when(g, id, 'agreement', 0.2) ? { propose: near(g, id) } : null),
    deals: (g) => (id) => (when(g, id, 'deal', 0.2) ? { offers: [{ side: when(g, id, 'side', 0.2) ? 'sell' as const : 'buy' as const, with: some(g, id, 'deal'), resource: (['forestKm2', 'coalKt', 'oilKbd'] as const)[g.turn % 3], amount: 1000, percent: 100 + (g.turn % 3) * 20, standing: when(g, id, 'standing', 0.7) }] } : when(g, id, 'dealEnd', 0.05) ? { cancel: Object.entries(g.deals).filter(([, d]) => d.seller === id || d.buyer === id).map(([n]) => Number(n)) } : null),
  };
}

/** Turns of the log kept, null = all: the page keeps only two, so no rule may read older entries. */
const start = (keep: number | null): PlayedGame => playedGame(testSeed, true, keep, randomOrders(), { settings: quick() });
const seen = new Set<string>();

test('20 turns with random orders for every tool: the same seed gives the same game after every turn, also when only two turns of the log are kept', () => {
  const [a, b] = [start(null), start(2)];
  const [empty, calcs] = [snapshot(a.state), calcSnapshot(a.state)];
  for (let turn = 1; turn <= TURNS; turn++) {
    a.play();
    b.play();
    const [g, h] = [a.state, b.state];
    assert.ok(JSON.stringify({ ...h, ledger: { ...h.ledger, moves: 0 }, calcLog: { ...h.calcLog, entries: 0 } }) === JSON.stringify({ ...g, ledger: { ...g.ledger, moves: 0 }, calcLog: { ...g.calcLog, entries: 0 } }), `the state differs after turn ${turn}`);
    const [moves, again] = [g, h].map((x) => x.ledger.moves.filter((m) => m.turn === turn));
    assert.ok(moves.length > 0 && JSON.stringify(again) === JSON.stringify(moves), `the moves of turn ${turn} differ`);
    const [entries, copies] = [g, h].map((x) => x.calcLog.entries.filter((e) => e.turn === turn));
    assert.equal(copies.length, entries.length);
    for (const [i, e] of entries.entries()) {
      if (JSON.stringify(copies[i]) !== JSON.stringify(e)) assert.fail(`calculation ${i} of turn ${turn} differs`);
      seen.add(e.rule);
    }
  }
  assert.deepEqual(checkLedger(empty, a.state), []);
  assert.deepEqual(checkCalcLog(calcs, a.state), []);
});

test('nothing is left out: every rule that src/game can log ran in this game', () => {
  const dir = new URL('../src/game/', import.meta.url);
  const rules = new Set<string>();
  for (const f of readdirSync(dir)) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/(?:\brule: |Rule = )'([A-Za-z]+)'/g)) rules.add(m[1]);
  assert.ok(rules.size > 90, `${rules.size}`);
  // sharing.ts only names the beginning of its rules.
  for (const kind of ['sharing', 'civilSharing']) {
    assert.ok(rules.delete(kind));
    for (const what of ['Offer', 'Answer', 'End', 'Payment']) rules.add(kind + what);
  }
  // The plan gives no orders for students; tests/education.test.ts plays those twice.
  assert.deepEqual([...rules].filter((r) => !seen.has(r)).sort(), ['enrolment']);
});
