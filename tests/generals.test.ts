// The yearly report of the Minister of Defence and his emergencies (Phase 12 step 5f, sections 45 and 48; owner, 24 December 2026).
import { conquestStage } from '../src/game/conquest.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newEmergencies, type Player } from '../src/dev/player.ts';
import { calculate } from '../src/game/calclog.ts';
import { defenceEmergencies, defenceReport, type DefenceReport } from '../src/game/generals.ts';
import { secretNumbers } from '../src/game/knowledge.ts';
import { yearlyReport, type YearlyReport } from '../src/game/report.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { battleStage, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';
import type { CountryState, ForceKey } from '../src/game/world-turn1.ts';

const KEY = 'peru|chile';
type Army = Partial<CountryState['forces']>;
const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (x: number, y: number, what = ''): void => assert.ok(Math.abs(x - y) < 1e-9, `${what}: ${x}, expected ${y}`);
const each = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };

function arm(c: CountryState, forces: Army): void {
  Object.assign(c.forces, { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, forces);
  c.military = Object.values(c.forces).reduce((n, x) => n + x, 0);
  const need = Object.entries(c.forces).reduce((n, [k, x]) => n + x * each[k as ForceKey], 0);
  c.jobs.unskilled.services -= need - c.jobs.unskilled.military;
  c.jobs.unskilled.military = need;
}
/** Peru has declared war on Chile, both have fought the battle of turn 12, and it is the start of turn 13. */
function war(peru: Army, chile: Army, plans: Record<string, WarOrder> = { peru: { plan: 'fastAttack' } }): GameState {
  const g = newGame(1);
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === 'peru' ? 'chile' : null))[0].refusal, '');
  g.turn = 12;
  arm(get(g, 'peru'), peru); arm(get(g, 'chile'), chile);
  assert.ok(warOrderStage(g, (id) => plans[id] ?? null).every((x) => x.refusal === ''));
  battleStage(g);
  g.turn = 13;
  for (const c of g.countries) c.stocks.oilKbd = 1e9;
  return g;
}
/** A successful report of the spies of `spy`, made this turn. */
const spied = (g: GameState, spy: string, target: string): void => { calculate(g, { rule: 'spyingAttempt', section: 'test', subject: spy, inputs: {}, result: { [`success.${target}`]: 1, ...secretNumbers(g, get(g, target)) } }); };
const reportOf = (g: GameState, id = 'peru'): DefenceReport => defenceReport(g, id) as DefenceReport;

test('own troops see only the forces that fought them, rounded; what stayed at home is not known', () => {
  const g = war({ ground: 6240, bombers: 512 }, { ground: 5437, airDefence: 149 });
  const r = reportOf(g);
  assert.deepEqual(r.seen.ground, { units: 5000, source: 'troops', exact: false, turn: 12 });
  assert.equal(r.seen.airDefence?.units, 100);
  assert.equal(r.seen.bombers?.units, 0, 'the defender fought with everything');
  assert.equal(r.advice?.look, true);
  // Chile sees what Peru sent; it cannot know what else there is.
  const c = reportOf(g, 'chile');
  assert.equal(c.seen.ground?.units, 6000);
  assert.equal(c.seen.bombers?.units, 500);
  assert.equal(c.seen.drones, undefined);
});

test('the report never depends on what the country cannot know', () => {
  const change = (g: GameState): void => {
    const c = get(g, 'chile');
    arm(c, { ground: 90000, bombers: 4000, drones: 7 });
    Object.assign(c, { happiness: -80, warYears: 9, milSatellites: 5, warPlan: 1, money: 1, nationalIncome: 7, debt: 5 });
    Object.assign(c.research.level, { land: 9, air: 9, semiconductors: 4, space: 7 });
    c.stocks.oilKbd = 0;
    for (const e of g.calcLog.entries) {
      if (e.rule !== 'battleLosses' || e.subject !== 'chile') continue;
      Object.assign(e.inputs, { ground: 5011, morale: 0.2, groundStrength: 9, soldiers: 1, missiles: 1 });
      Object.assign(e.result, { groundLost: 1, dead: 5 });
    }
  };
  const [a, b] = [0, 1].map(() => war({ ground: 6240, bombers: 512 }, { ground: 5437, airDefence: 149 }));
  change(b);
  assert.deepEqual(defenceReport(b, 'peru'), defenceReport(a, 'peru'));
  assert.deepEqual(defenceEmergencies(b, 'peru'), defenceEmergencies(a, 'peru'));
  spied(a, 'chile', 'peru'); // the reports of others do not help us
  assert.deepEqual(defenceReport(a, 'peru'), defenceReport(b, 'peru'));
});

test('the best source counts: exact satellites, spies, rounded satellites, own troops', () => {
  const g = war({ ground: 6000 }, { ground: 5437, airDefence: 149 });
  const now = get(g, 'chile').forces.ground;
  const seen = () => { const x = reportOf(g).seen.ground; return [x?.source, x?.exact, x?.units]; };
  assert.deepEqual(seen(), ['troops', false, 5000]);
  get(g, 'peru').milSatellites = 1;
  arm(get(g, 'chile'), { ground: 7437 });
  assert.deepEqual(seen(), ['satellites', false, 7000]);
  spied(g, 'peru', 'chile');
  arm(get(g, 'chile'), { ground: 8437 });
  assert.deepEqual(seen(), ['spies', true, 7437]);
  assert.equal(reportOf(g).advice?.look, false);
  get(g, 'peru').milSatellites = 2;
  assert.deepEqual(seen(), ['satellites', true, 8437]);
  assert.ok(now < 5437);
});

test('the outlook is what the real battle would do', () => {
  const plans = ['fastAttack', 'bombing', 'strongDefence'] as const;
  for (const [front, forces, id] of [[0, 5500, 'peru'], [0.3, 5500, 'peru'], [-0.3, 5500, 'peru'], [0, 5500, 'chile'], [0.3, 6500, 'chile'], [-0.2, 5000, 'chile']] as const) {
    const make = (): GameState => {
      const g = war({ ground: 4000 }, { ground: 4000 });
      Object.assign(get(g, 'peru').research.level, { land: 2, air: 1 });
      Object.assign(get(g, 'chile').research.level, { land: 1, air: 3, semiconductors: 2 });
      arm(get(g, 'peru'), { ground: forces, bombers: 900, drones: 300, airDefence: 200 }); arm(get(g, 'chile'), { ground: 5000, bombers: 700, airDefence: 400 });
      get(g, 'chile').happiness = 30; get(g, 'peru').happiness = 10;
      Object.assign(g.wars[KEY], { front, winner: 1 });
      return g;
    };
    const g = make();
    spied(g, id, id === 'peru' ? 'chile' : 'peru');
    // The spy sees everything but the years of weariness, which count as 0.
    const r = reportOf(g, id);
    assert.equal(r.supply, 1);
    assert.equal(r.outlook.length, 3);
    for (const x of r.outlook) {
      const gains = plans.map((theirs) => {
        const h = make();
        get(h, id === 'peru' ? 'chile' : 'peru').warYears = 0;
        const orders: Record<string, WarOrder> = { [id]: { plan: x.plan }, [id === 'peru' ? 'chile' : 'peru']: { plan: theirs } };
        assert.ok(warOrderStage(h, (c) => orders[c] ?? null).every((y) => y.refusal === ''));
        battleStage(h);
        const e = h.calcLog.entries.find((y) => y.turn === 13 && y.rule === 'battle');
        const to = e?.result.front ?? h.wars[KEY]?.front ?? front;
        return id === 'peru' ? to - front : front - to;
      });
      near(x.gain, gains.reduce((n, y) => n + y, 0) / 3, `${id} ${front} ${x.plan}`);
      near(x.worst, Math.min(...gains)); near(x.best, Math.max(...gains));
      assert.deepEqual([x.forward, x.of], [gains.filter((y) => y > 1e-9).length, 3]);
    }
  }
});

test('the outlook across the sea is what the real battle would do, also when only one side has carriers', () => {
  const plans = ['fastAttack', 'bombing', 'strongDefence'] as const;
  const fleet = { ground: 9000, bombers: 3000, airDefence: 300, destroyers: 1500, carriers: 1200 };
  let landed = 0;
  for (const [front, japan, korea, id] of [[0, fleet, { ...fleet, destroyers: 4000 }, 'japan'], [0, { ...fleet, destroyers: 200 }, { ...fleet, destroyers: 4000, carriers: 0 }, 'japan'], [0, fleet, { ...fleet, destroyers: 700 }, 'japan'], [0.2, fleet, { ...fleet, destroyers: 700 }, 'korea']] as [number, Army, Army, string][]) {
    const make = (): GameState => {
      const g = newGame(1);
      g.turn = 11;
      assert.equal(declareStage(g, (c) => (c === 'japan' ? 'korea' : null))[0].refusal, '');
      g.turn = 13;
      arm(get(g, 'japan'), japan); arm(get(g, 'korea'), korea);
      for (const c of g.countries) c.stocks.oilKbd = 1e9;
      get(g, 'japan').research.level.sea = 2;
      g.wars['japan|korea'].front = front;
      return g;
    };
    const other = id === 'japan' ? 'korea' : 'japan';
    const g = make();
    spied(g, id, other);
    for (const x of reportOf(g, id).outlook) {
      const gains = plans.map((theirs) => {
        const h = make();
        assert.ok(warOrderStage(h, (c) => (c === id ? { plan: x.plan } : c === other ? { plan: theirs } : null)).every((y) => y.refusal === ''));
        battleStage(h);
        const to = h.calcLog.entries.find((y) => y.rule === 'battle')?.result.front ?? front;
        if (to !== front) landed++;
        return id === 'japan' ? to - front : front - to;
      });
      near(x.gain, gains.reduce((n, y) => n + y, 0) / 3, `${id} ${front} ${x.plan}`);
    }
  }
  assert.ok(landed > 0);
});

test('the plan: attack only if it gains enough and is supplied; on own land the best plan counts', () => {
  const g = war({ ground: 5000 }, { ground: 5000 }, {});
  const set = (peru: Army, chile: Army, front = 0): DefenceReport => { arm(get(g, 'peru'), peru); arm(get(g, 'chile'), chile); g.wars[KEY].front = front; g.calcLog.entries = g.calcLog.entries.filter((e) => e.rule !== 'spyingAttempt'); spied(g, 'peru', 'chile'); return reportOf(g); };
  let r = set({ ground: 12000 }, { ground: 4000 });
  assert.deepEqual([r.advice?.plan, r.advice?.why], ['fastAttack', 'bestPlan']);
  const need = 12000 * 10 * 5;
  get(g, 'peru').stocks.oilKbd = 0.89 * need;
  r = reportOf(g);
  near(r.supply, 0.89);
  assert.deepEqual([r.advice?.plan, r.advice?.why], ['strongDefence', 'supplies']);
  get(g, 'peru').stocks.oilKbd = 0.9 * need;
  assert.equal(reportOf(g).advice?.plan, 'fastAttack');
  get(g, 'peru').stocks.oilKbd = 1e9;
  get(g, 'peru').food.shortage = 0.2;
  near(reportOf(g).supply, 0.8);
  get(g, 'peru').food.shortage = 0;
  r = set({ ground: 4000 }, { ground: 4500 });
  assert.deepEqual([r.advice?.plan, r.advice?.why], ['strongDefence', 'smallGain']);
  // On own land everybody fights: neither the smallest gain nor the supplies count.
  get(g, 'peru').stocks.oilKbd = 0;
  r = set({ ground: 12000 }, { ground: 4000 }, -0.4);
  const best = r.outlook.reduce((a, b) => (b.gain > a.gain + 1e-9 ? b : a));
  near(r.outlook.find((x) => x.plan === r.advice?.plan)?.gain as number, best.gain);
  assert.equal(r.advice?.why, 'bestPlan');
  r = set({ ground: 5000, bombers: 2000 }, { ground: 5000, bombers: 1000 }, -0.3);
  assert.deepEqual([r.advice?.plan, r.advice?.why, r.supply], ['fastAttack', 'bestPlan', 0], 'also without supplies');
  // The smallest gain is the setting itself.
  get(g, 'peru').stocks.oilKbd = 1e9;
  r = set({ ground: 12000 }, { ground: 4000 });
  const s = structuredClone(g.settings) as { generals: { attackGain: number } };
  g.settings = s as unknown as GameState['settings'];
  const gain = r.outlook.find((x) => x.plan === 'fastAttack')?.gain as number;
  s.generals.attackGain = gain + 1e-6;
  assert.equal(reportOf(g).advice?.plan, 'strongDefence');
  s.generals.attackGain = gain;
  assert.equal(reportOf(g).advice?.plan, 'fastAttack');
});

test('nobody saw the enemy: strong defence and better eyes; new money goes where it helps', () => {
  const g = war({ ground: 5000 }, { ground: 5000 }, {}); // both stayed at home
  let r = reportOf(g);
  assert.equal(r.war.quiet, true);
  assert.deepEqual([r.seen, r.outlook], [{}, []]);
  assert.deepEqual([r.advice?.plan, r.advice?.why, r.advice?.force, r.advice?.look], ['strongDefence', 'unknownEnemy', null, true]);
  // For the same money, 10% of the army's value, the force that gives the largest part of the strength on the ground in real battles.
  const price: [ForceKey, number][] = [['ground', 100_000], ['bombers', 100_000], ['drones', 50_000], ['airDefence', 100_000]];
  const found = new Set<string>();
  for (const [peru, chile, front] of [[{ ground: 5000 }, { ground: 5000 }, -0.2], [{ ground: 5000, bombers: 3000 }, { ground: 3000, bombers: 4000, drones: 3000 }, -0.2], [{ ground: 5000, bombers: 6000, drones: 6000 }, { ground: 3000, bombers: 9000 }, 0.2], [{ ground: 900, bombers: 6000 }, { ground: 3000, airDefence: 9000 }, -0.2]] as [Army, Army, number][]) {
    const make = (more: Army = {}): GameState => {
      const h = war({ ground: 5000 }, { ground: 5000 }, {});
      arm(get(h, 'peru'), Object.fromEntries(price.map(([k]) => [k, (peru[k] ?? 0) + (more[k] ?? 0)]))); arm(get(h, 'chile'), chile);
      h.wars[KEY].front = front;
      return h;
    };
    const h = make();
    spied(h, 'peru', 'chile');
    const advice = reportOf(h).advice;
    const money = 0.1 * price.reduce((n, [k, x]) => n + x * (peru[k] ?? 0), 0);
    const plans = (['fastAttack', 'bombing', 'strongDefence'] as const).filter((x) => x !== 'bombing' || (chile.bombers ?? 0) > 0);
    const share = (more: Army): number => plans.reduce((n, theirs) => {
      const b = make(more);
      assert.ok(warOrderStage(b, (id) => (id === 'peru' ? { plan: advice?.plan ?? 'strongDefence' } : id === 'chile' ? { plan: theirs } : null)).every((x) => x.refusal === ''));
      battleStage(b);
      return n + (b.calcLog.entries.find((x) => x.turn === 13 && x.rule === 'battle')?.result.attackerShare as number);
    }, 0);
    const best = price.map(([k, x]) => [k, share({ [k]: Math.floor(money / x) })] as const).sort((a, b) => b[1] - a[1])[0][0];
    assert.equal(advice?.force, best);
    found.add(best);
  }
  assert.ok(found.size >= 2, [...found].join());
});

test('peace: what to propose and what to answer', () => {
  const g = war({ ground: 5000 }, { ground: 5000 }, {});
  const w = g.wars[KEY];
  spied(g, 'peru', 'chile'); spied(g, 'chile', 'peru');
  const both = (front: number, offer = 0) => { w.front = front; w.offer = offer; return [reportOf(g, 'peru').advice, reportOf(g, 'chile').advice]; };
  assert.deepEqual(both(0).map((a) => a?.peace), [null, null]);
  arm(get(g, 'peru'), { ground: 5000 });
  // Two waves; the holder is too weak to take the capital next year.
  assert.deepEqual(both(0.5).map((a) => a?.peace), ['askTribute', 'payTribute']);
  assert.deepEqual(both(0.49).map((a) => a?.peace), [null, null]);
  assert.deepEqual(both(-0.5).map((a) => a?.peace), ['payTribute', 'askTribute']);
  // Chile (2) offers to pay (2), without conditions (4); Peru (1) asks for tribute (5). Only who is asked gets an answer.
  assert.deepEqual(both(0.5, 2).map((a) => a?.answer), ['yes', null]);
  assert.equal(both(0.5, 2)[0]?.peace, null, 'after a yes there is nothing to propose');
  assert.deepEqual(both(0.5, 4).map((a) => a?.answer), ['no', null]);
  assert.deepEqual(both(0.5, 5).map((a) => a?.answer), [null, 'yes']);
  assert.deepEqual(both(0.3, 5).map((a) => a?.answer), [null, 'no']);
  assert.deepEqual(both(0, 0).map((a) => a?.answer), [null, null]);
  // Tired: 5 years cost 23 points, so after one more year less than 60% would be left.
  get(g, 'peru').warYears = 6; get(g, 'peru').happiness = 0; w.winner = 0;
  const [p] = both(0);
  near(reportOf(g).will, 1 - (4 * 0.02 + 3 * 0.15), 'one year more');
  assert.equal(p?.peace, 'noConditions');
  get(g, 'peru').warYears = 5;
  assert.equal(both(0)[0]?.peace, null, '62% is not tired');
  // Nobody makes peace a year before the capital falls.
  arm(get(g, 'peru'), { ground: 60000 });
  assert.equal(both(0.75, 2)[0]?.peace, null);
  assert.equal(both(0.75, 2)[0]?.answer, 'no');
});

test('a report only for years of war, the last one without advice, and reading changes nothing', () => {
  assert.equal(defenceReport(newGame(1), 'peru'), null, 'before turn 1');
  const g = war({ ground: 6000 }, { ground: 5000 });
  const before = JSON.stringify(g);
  if (g.wars[KEY] === undefined) assert.fail('the war should go on');
  assert.equal(defenceReport(g, 'france'), null);
  assert.ok(reportOf(g).advice);
  assert.deepEqual(defenceEmergencies(g, 'france'), []);
  assert.equal(JSON.stringify(g), before);
  g.wars[KEY].front = 0.8;
  arm(get(g, 'peru'), { ground: 60000 });
  warOrderStage(g, (id) => (id === 'peru' ? { plan: 'fastAttack' } : null));
  battleStage(g);
  assert.equal(g.wars[KEY].front, 1, 'the capital has fallen');
  conquestStage(g);
  g.turn = 14;
  for (const id of ['peru']) {
    const r = reportOf(g, id);
    assert.match(r.war.end, /capital of chile/);
    assert.deepEqual([r.advice, r.outlook, r.turn], [null, [], 13]);
  }
  g.turn = 15;
  assert.equal(defenceReport(g, 'peru'), null, 'peace again');
});

test('emergencies of the war and of the army, at their limits', () => {
  const g = war({ ground: 5000 }, { ground: 5000 }, {});
  const year = (part: object): YearlyReport => { const y = yearlyReport(g, 12, 'chile'); return { ...y, ...part } as YearlyReport; };
  const what = (part: object, id = 'chile') => defenceEmergencies(g, id, id === 'chile' ? year(part) : undefined).map((e) => `${e.area} ${e.what}`);
  assert.deepEqual(what({}), []);
  const [w] = year({}).wars;
  assert.deepEqual(what({ wars: [{ ...w, sinceTurn: 12 }] }), ['war declared']);
  assert.deepEqual(what({ wars: [{ ...w, sinceTurn: 12, declaredBy: 'chile' }] }), [], 'our own war');
  assert.deepEqual(what({ wars: [{ ...w, ownWaves: 2, ownLost: 0.6 }] }), []);
  assert.deepEqual(what({ wars: [{ ...w, ownWaves: 3, ownLost: 0.8 }] }), ['war capital']);
  const army = year({}).army;
  assert.deepEqual(what({ army: { ...army, upkeepDue: 100, upkeepPaid: 99 } }), ['army upkeep']);
  assert.deepEqual(what({ army: { ...army, missing: { ironKt: 25, oilKbd: 1 }, bought: { ironKt: 75, oilKbd: 99 } } }), ['army materials']);
  assert.deepEqual(what({ army: { ...army, missing: { ironKt: 24 }, bought: { ironKt: 76 } } }), []);
  assert.deepEqual(what({ supplies: { soldiers: 1, food: 1, oil: 1, oilShare: 1, foodShare: 0.89 } }), ['army supplies']);
  assert.deepEqual(what({ supplies: { soldiers: 1, food: 1, oil: 1, oilShare: 0.95, foodShare: 0.91 } }), []);
  assert.deepEqual(what({ oilForAttack: { bought: 90, missing: 10 } }), ['army supplies']);
  get(g, 'chile').jobs.unskilled.military = 44999;
  assert.deepEqual(what({}), ['army soldiers']);
  get(g, 'chile').jobs.unskilled.military = 45001;
  assert.deepEqual(what({}), []);
  // In peace only the upkeep is an emergency.
  get(g, 'chile').jobs.unskilled.military = 0;
  g.wars = {};
  assert.deepEqual(what({ wars: [], army: { ...army, upkeepDue: 100, upkeepPaid: 0, missing: { ironKt: 9 } } }), ['army upkeep']);
});

test('an emergency is shown once, again when it doubles, after 5 years, or when it comes back', () => {
  const g = war({ ground: 5000 }, { ground: 5000 }, {});
  const player: Player = { id: 'chile', orders: {}, refused: [] };
  const shown: number[] = [];
  const missing = [0, 0.11, 0.15, 0.23, 0.23, 0.23, 0.23, 0.23, 0.23, 0, 0.11];
  for (const [i, m] of missing.entries()) {
    g.turn = 13 + i;
    get(g, 'chile').jobs.unskilled.military = Math.round(50000 * (1 - m));
    const now = newEmergencies(g, player);
    if (now.length > 0) { assert.deepEqual(now.map((e) => e.what), ['soldiers']); shown.push(i); }
  }
  assert.deepEqual(shown, [1, 3, 8, 10]);
  assert.deepEqual(newEmergencies(g, { id: null, orders: {}, refused: [] }), []);
});
