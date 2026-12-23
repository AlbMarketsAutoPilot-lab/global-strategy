// Alliances (Phase 9 step 1): start, length, renewal, end, limits, refusals, sanctions between allies and the Research bonus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { allianceStage, type AllianceOrder, type AllianceResult } from '../src/game/alliances.ts';
import { allianceResearchBonus, allyOf, type AllianceType } from '../src/game/alliance-terms.ts';
import { agreementStage } from '../src/game/agreements.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { minimumTurns, researchPoints, topSpeed } from '../src/game/science.ts';
import { yearlyReport } from '../src/game/report.ts';
import { playedGame, testSeed } from '../src/dev/planned-turn.ts';

const pairOf = (a: string, b: string): string => [a, b].sort().join('|');
const like = (g: GameState, a: string, b: string, value: number): void => {
  calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: `world.relations.${pairOf(a, b)}`, value }] });
};
/** The alliances in stage 6 with these orders; every other country has none. Checks the log. */
function talk(g: GameState, orders: Record<string, AllianceOrder> = {}): AllianceResult[] {
  const v = calcSnapshot(g);
  const res = allianceStage(g, (id) => orders[id] ?? null);
  assert.deepEqual(checkCalcLog(v, g), []);
  return res;
}
const status = (g: GameState, a: string, b: string): number => g.alliances[pairOf(a, b)]?.status ?? 0;
const offer = (to: string, type: AllianceType = 'research'): AllianceOrder => ({ propose: [{ with: to, type }] });
const last = (g: GameState): string => g.calcLog.entries.at(-1)?.note as string;
/** Spain and France, allied on turn 1. */
function allies(type: AllianceType = 'research'): GameState {
  const g = newGame(1);
  like(g, 'spain', 'france', 50);
  talk(g, { spain: offer('france', type) });
  assert.equal(status(g, 'spain', 'france'), 2);
  return g;
}

test('a country without orders accepts from relation 50, in the same turn; stored, logged and in both reports', () => {
  const g = newGame(1);
  like(g, 'spain', 'france', 50);
  const res = talk(g, { spain: offer('france') });
  assert.deepEqual(res.map((r) => [r.countryId, r.what, r.with, r.refusal]), [['spain', 'propose', 'france', ''], ['france', 'accept', 'spain', '']]);
  assert.deepEqual(g.alliances, { 'france|spain': { type: 'research', proposedBy: 'spain', proposedTurn: 1, status: 2, ends: 11, renewal: 0 } });
  assert.deepEqual([allyOf(g, 'spain', 'research'), allyOf(g, 'france', 'research'), allyOf(g, 'spain', 'trade'), allyOf(g, 'portugal', 'research')], ['france', 'spain', null, null]);
  for (const id of ['spain', 'france']) assert.ok(yearlyReport(g, 1, id).significant.some((x) => x.address === 'world.alliances.france|spain'), id);
  assert.ok(!yearlyReport(g, 1, 'portugal').significant.some((x) => x.address.startsWith('world.alliances')));
});

test('a country with orders answers now or the next turn; both proposing is an agreement; else the proposal lapses', () => {
  const start = (): GameState => {
    const g = newGame(1);
    like(g, 'spain', 'france', 60);
    talk(g, { spain: offer('france'), france: {} });
    assert.equal(status(g, 'spain', 'france'), 1);
    assert.equal(allyOf(g, 'spain', 'research'), null);
    assert.equal(allianceResearchBonus(g, 'spain'), 0);
    g.turn = 2;
    return g;
  };
  const cases: [AllianceOrder, AllianceOrder, number][] = [
    [{}, { accept: ['spain'] }, 2], [{}, { refuse: ['spain'] }, 0], [{ cancel: ['france'] }, {}, 0], [{}, offer('spain'), 2], [{}, {}, 0], [{}, offer('spain', 'trade'), 0]];
  for (const [spain, france, after] of cases) {
    const g = start();
    talk(g, { spain, france });
    assert.equal(status(g, 'spain', 'france'), after);
    if (after === 2) assert.equal(g.alliances['france|spain'].ends, 12);
  }
  const colder = start();
  like(colder, 'spain', 'france', 49);
  assert.match(talk(colder, { spain: {}, france: { accept: ['spain'] } })[0].refusal, /below 50/);
  assert.equal(status(colder, 'spain', 'france'), 0);
  assert.match(last(colder), /^nobody answered/);
  const auto = start(); // france has no orders any more
  like(auto, 'spain', 'france', 49);
  assert.equal(talk(auto)[0].what, 'refuse');
  assert.equal(status(auto, 'spain', 'france'), 0);
});

test('it lasts exactly 10 turns and can be renewed in the last two, without a gap', () => {
  const g = allies();
  for (g.turn = 2; g.turn <= 10; g.turn++) {
    talk(g);
    assert.equal(status(g, 'spain', 'france'), 2, `turn ${g.turn}`);
  }
  const other = structuredClone(g); // the old one ends first, so one of another type may start in the same turn
  assert.ok(talk(other, { spain: offer('france', 'trade') }).every((r) => r.refusal === ''));
  assert.deepEqual([allyOf(other, 'spain', 'research'), allyOf(other, 'spain', 'trade')], [null, 'france']);
  talk(g); // turn 11
  assert.equal(status(g, 'spain', 'france'), 0);
  assert.match(last(g), /^its turns are over/);
  assert.equal(talk(g, { spain: offer('france') }).length, 2); // a new one may start in the same turn
  assert.equal(g.alliances['france|spain'].ends, 21);

  const r = allies();
  r.turn = 8;
  assert.match(talk(r, { spain: offer('france') })[0].refusal, /only in its last 2 turns/);
  r.turn = 9;
  assert.deepEqual(talk(r, { france: offer('spain') }).map((x) => x.what), ['propose', 'accept']);
  assert.deepEqual([r.alliances['france|spain'].ends, r.alliances['france|spain'].renewal, status(r, 'spain', 'france')], [21, 0, 2]);

  const late = allies(); // proposed on the last turn, answered on the turn it would end
  late.turn = 10;
  talk(late, { spain: offer('france'), france: {} });
  assert.equal(late.alliances['france|spain'].renewal, 1);
  late.turn = 11;
  const silent = structuredClone(late);
  talk(late, { spain: {}, france: { accept: ['spain'] } });
  assert.equal(late.alliances['france|spain'].ends, 21);
  talk(silent, { spain: {}, france: {} });
  assert.equal(status(silent, 'spain', 'france'), 0);
  const refused = structuredClone(r);
  refused.turn = 19;
  talk(refused, { spain: offer('france'), france: {} });
  refused.turn = 20;
  talk(refused, { spain: {}, france: { refuse: ['spain'] } });
  assert.deepEqual([status(refused, 'spain', 'france'), refused.alliances['france|spain'].ends], [2, 21]);

  const cold = allies();
  like(cold, 'spain', 'france', 45);
  cold.turn = 9;
  assert.match(talk(cold, { spain: offer('france') })[0].refusal, /the relation is 45, below 50/);
  assert.equal(status(cold, 'spain', 'france'), 2);
});

test('it stays from relation 40, ends below 40 and by either side, without a penalty', () => {
  const g = allies();
  like(g, 'spain', 'france', 40);
  assert.deepEqual(talk(g), []);
  assert.equal(status(g, 'spain', 'france'), 2);
  like(g, 'spain', 'france', 39.999);
  talk(g);
  assert.equal(status(g, 'spain', 'france'), 0);
  assert.match(last(g), /^the relation is below 40/);
  for (const [side, other] of [['spain', 'france'], ['france', 'spain']]) {
    const c = allies();
    talk(c, { [side]: { cancel: [other] } });
    assert.deepEqual([status(c, 'spain', 'france'), c.relations['france|spain']], [0, 50]);
  }
});

test('one alliance per pair, one of each type per country; the first acceptance ends the other proposals of that type', () => {
  const g = newGame(1);
  for (const [a, b, r] of [['spain', 'france', 55], ['spain', 'portugal', 65], ['france', 'germany', 60], ['france', 'italy', 52]] as const) like(g, a, b, r);
  // Everyone without orders: the highest relation first, so spain gets portugal and france gets germany.
  const res = talk(g, { spain: { propose: [{ with: 'france', type: 'research' }, { with: 'portugal', type: 'research' }] },
    france: { propose: [{ with: 'germany', type: 'research' }, { with: 'italy', type: 'research' }] } });
  assert.ok(res.every((r) => r.refusal === ''));
  assert.deepEqual([allyOf(g, 'spain', 'research'), allyOf(g, 'france', 'research'), Object.keys(g.alliances).length], ['portugal', 'germany', 2]);
  const refusal = (id: string, order: AllianceOrder): string => talk(g, { [id]: order })[0].refusal;
  assert.match(refusal('spain', offer('france')), /spain already has a research alliance/);
  assert.match(refusal('italy', offer('france')), /france already has a research alliance/);
  assert.match(refusal('spain', offer('portugal', 'trade')), /already have a research alliance/);
  assert.equal(refusal('spain', offer('france', 'trade')), ''); // another type with another country
  assert.deepEqual([allyOf(g, 'spain', 'trade'), allyOf(g, 'france', 'trade')], ['france', 'spain']);
});

test('allies cannot sanction each other: the alliance ends first, the sanction follows a turn later', () => {
  const g = allies();
  const sanction = (): string => sanctionStage(g, (id) => (id === 'spain' ? { impose: ['france'] } : null))[0].refusal;
  assert.match(sanction(), /allies/);
  assert.deepEqual(g.sanctions, {});
  talk(g, { spain: { cancel: ['france'] } });
  g.turn = 2;
  assert.equal(sanction(), '');
  assert.match(talk(g, { france: offer('spain') })[0].refusal, /sanction/);
  const p = newGame(1); // a sanction also ends an open proposal
  like(p, 'spain', 'france', 60);
  talk(p, { spain: offer('france'), france: {} });
  sanctionStage(p, (id) => (id === 'france' ? { impose: ['spain'] } : null));
  talk(p, { spain: {}, france: {} });
  assert.deepEqual(p.alliances, {});
});

test('impossible orders are refused with a logged reason and change nothing', () => {
  const g = allies();
  like(g, 'spain', 'portugal', 60);
  like(g, 'spain', 'chile', 90);
  talk(g, { spain: offer('portugal', 'trade'), portugal: {} });
  const before = JSON.stringify(g.alliances);
  const cases: [string, AllianceOrder, RegExp][] = [
    ['spain', offer('spain'), /with itself/], ['spain', offer('atlantis'), /unknown country/], ['spain', offer('chile'), /only neighbours/],
    ['france', offer('germany', 'trade'), /the relation is 0, below 50/], ['spain', offer('portugal', 'trade'), /still open/], ['spain', offer('portugal'), /trade alliance is still open/],
    ['spain', offer('france', 'military' as AllianceType), /unknown type/], ['spain', { accept: ['portugal'] }, /no open proposal/], ['france', { refuse: ['spain'] }, /no open proposal/],
    ['spain', { cancel: ['chile'] }, /no alliance or own proposal/], ['portugal', { cancel: ['spain'] }, /refused, not cancelled/],
  ];
  for (const [id, order, why] of cases) {
    const [r] = talk(g, { spain: {}, portugal: {}, [id]: order });
    assert.match(r.refusal, why);
    const e = g.calcLog.entries[r.calcId - 1];
    assert.deepEqual([e.result, e.changes.length], [{ refused: 1 }, 0]);
    assert.equal(JSON.stringify(g.alliances), before);
  }
});

test('Research adds 10% points to both, added to the system and AI speed; Trade adds none; wrong settings are refused', () => {
  const g = allies();
  assert.deepEqual(['spain', 'france', 'portugal'].map((id) => allianceResearchBonus(g, id)), [0.1, 0.1, 0]);
  assert.equal(allianceResearchBonus(allies('trade'), 'spain'), 0);
  const c = g.countries.find((x) => x.data.id === 'spain') as CountryState;
  const points = (bonus: number): number => researchPoints(c, 1000, 1, 1, settings, bonus);
  assert.ok(Math.abs(points(0.1) / points(0) - 1.1) < 1e-12);
  c.system = 'marketDemocracy';
  assert.ok(Math.abs(points(0.1) / points(0) - 1.15 / 1.05) < 1e-12);
  for (const wrong of [{ startRelation: 101 }, { endRelation: 51 }, { turns: 0 }, { renewalTurns: 10 }, { offerTurns: 0.5 }]) {
    const bad = newGame(1, { ...settings, alliances: { ...settings.alliances, ...wrong } } as unknown as Settings);
    assert.throws(() => allianceStage(bad), /alliances\./);
  }
  const n = newGame(1);
  const logged = n.calcLog.entries.length;
  assert.deepEqual(allianceStage(n), []);
  assert.equal(n.calcLog.entries.length, logged);
});

test('a game of 12 turns in which every country seeks an ally: the bonus counts from the next turn, never above a top speed, and replays', () => {
  const play = (check: boolean): GameState => {
    const g = playedGame(testSeed, true, 2, { repay: () => () => null, orders: () => () => null,
      alliances: (s) => (id) => {
        const c = s.countries.find((x) => x.data.id === id) as CountryState;
        const near = [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id).filter((x) => allyOf(s, x, 'research') === null && (s.relations[pairOf(id, x)] ?? 0) >= 50);
        const open = Object.entries(s.alliances).filter(([k, a]) => k.split('|').includes(id) && a.status === 1 && a.proposedBy !== id).map(([, a]) => a.proposedBy);
        return allyOf(s, id, 'research') !== null ? {} : { accept: open.slice(0, 1), propose: near.filter((x) => s.alliances[pairOf(id, x)] === undefined).slice(0, 1).map((x) => ({ with: x, type: 'research' as const })) };
      } });
    let withBonus = 0;
    for (let t = 1; t <= 12; t++) {
      const turn = g.state.turn;
      const allied = new Set(Object.entries(g.state.alliances).filter(([, a]) => a.status === 2 && a.type === 'research').flatMap(([k]) => k.split('|')));
      g.play();
      if (!check) continue;
      const v = g.state.settings.research;
      for (const e of g.state.calcLog.entries) {
        if (e.turn !== turn) continue;
        if (e.rule === 'sciencePayment') {
          const has = allied.has(e.subject);
          assert.equal(e.inputs.allianceBonus, has ? 0.1 : undefined, `${e.subject}, turn ${turn}`);
          const expected = (e.inputs.scientists * e.result.funding * e.result.supply * e.inputs.speed) / (e.inputs.population / v.peoplePerScale);
          assert.ok(Math.abs(e.result.points - expected) <= 1e-9 * expected);
          if (has) withBonus++;
        }
        if (e.rule === 'research' && allied.has(e.subject)) for (const k of ['mining', 'agriculture', 'services']) {
          const next = 1 + ((g.state.countries.find((x) => x.data.id === e.subject) as CountryState).research.level as Record<string, number>)[k] || 1;
          assert.ok((e.result[k] ?? 0) <= topSpeed(next, g.state.settings) * (1 + 1e-9) && minimumTurns(next, g.state.settings) > 1);
        }
      }
    }
    if (check) assert.ok(withBonus > 10, `${withBonus} payments with the bonus`);
    return g.state;
  };
  const g = play(true);
  assert.equal(JSON.stringify(g), JSON.stringify(play(false)));
});
