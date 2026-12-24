// Peace, tribute and what a war stops (Phase 12 step 4, sections 11, 17, 48 and 49).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { agreementRefusal, agreementStage } from '../src/game/agreements.ts';
import { inflationStage, taxStage } from '../src/game/budget.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { dealStage, offerRefusal } from '../src/game/deals.ts';
import { upkeepStage } from '../src/game/forces.ts';
import { publicData } from '../src/game/knowledge.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { loanPaymentStage } from '../src/game/loans.ts';
import { peaceStage, tributeStage, type PeaceOrder } from '../src/game/peace.ts';
import { relationsStage } from '../src/game/relations.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { blocked } from '../src/game/sanctions.ts';
import { tradeStage } from '../src/game/trade.ts';
import { economyStage } from '../src/game/production.ts';
import { capitalKeys, resourceKeys } from '../src/game/world-turn1.ts';
import { economicSectorKeys } from '../src/game/ledger.ts';
import { happinessStage, securityScore } from '../src/game/happiness.ts';
import { settings } from '../src/game/settings.ts';
import { fight, wearyPoints, type Side } from '../src/game/war-terms.ts';
import { playedGame } from '../src/dev/planned-turn.ts';
import { stages } from '../src/game/turn.ts';
import { battleStage, declareRefusal, declareStage, warOrderStage } from '../src/game/wars.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const only = (o: Record<string, PeaceOrder>) => (id: string): PeaceOrder | null => o[id] ?? null;
const KEY = 'peru|chile';
const last = (g: GameState, rule: string) => g.calcLog.entries.filter((e) => e.rule === rule).at(-1);

/** Peru at war with Chile since turn 11, both with a plan; now turn 13. */
function war(front = 0): GameState {
  const g = newGame(1);
  g.turn = 11;
  assert.equal(declareStage(g, (id) => (id === 'peru' ? 'chile' : null))[0].refusal, '');
  g.turn = 13;
  warOrderStage(g);
  Object.assign(g.wars[KEY], { front, winner: 1 });
  return g;
}
function give(g: GameState, id: string, amount: number): void {
  calculate(g, { rule: 'test', section: '11', subject: id, inputs: {}, result: {}, moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount, reason: 'taxes' }] });
}
const empty = (g: GameState, id: string, keep = 0): void => {
  const c = get(g, id);
  c.budget.economy = c.money;
  if (c.money > keep) calculate(g, { rule: 'test', section: '11', subject: id, inputs: {}, result: {}, moves: [{ from: `${id}.money`, to: 'outside.economy.money', amount: c.money - keep, department: 'economy' }] });
};

test('peace: a country without orders accepts at once, all waves go back, and the plans end', () => {
  for (const [front, by, tribute, payer] of [[0.6, 'peru', true, 'chile'], [0.6, 'peru', false, null], [0.6, 'chile', true, 'chile'], [0.6, 'chile', false, null], [0, 'peru', true, 'peru'], [0, 'chile', true, 'chile'], [-0.5, 'chile', true, 'peru'], [-0.5, 'peru', true, 'peru']] as const) {
    const g = war(front);
    const other = by === 'peru' ? 'chile' : 'peru';
    const before = calcSnapshot(g);
    const r = peaceStage(g, only({ [by]: { offer: [{ to: other, tribute }] } }));
    assert.deepEqual(r.map((x) => [x.countryId, x.what, x.with, x.refusal]), [[by, 'offer', other, ''], [other, 'accept', by, '']]);
    assert.deepEqual(g.wars, {});
    assert.deepEqual([get(g, 'peru').warPlan, get(g, 'chile').warPlan], [0, 0]);
    const [first, second] = payer === 'chile' ? ['chile', 'peru'] : ['peru', 'chile'];
    assert.deepEqual(g.peaces, { [`${first}|${second}`]: { first, second, tribute: payer === null ? 0 : 1, sinceTurn: 13, left: 10, missed: 0 } });
    assert.deepEqual(checkCalcLog(before, g), []);
    battleStage(g);
    assert.equal(last(g, 'battle'), undefined, 'no battle after the peace');
    assert.deepEqual(publicData(g, 'chile').peaces, [{ with: 'peru', payer, left: 10 }]);
  }
});

test('peace: with own orders the other answers this turn or the next, then the offer lapses', () => {
  const offer: PeaceOrder = { offer: [{ to: 'chile', tribute: true }] };
  const open = (): GameState => {
    const g = war(-0.3);
    assert.deepEqual(peaceStage(g, only({ peru: offer, chile: {} })).map((r) => r.what), ['offer']);
    assert.equal(g.wars[KEY].offer, 1);
    assert.match(reportText(yearlyReport(g, 13, 'chile')).join('\n'), /peru offers peace: peru pays tribute/);
    g.turn = 14;
    return g;
  };
  let g = open();
  peaceStage(g, only({ peru: {}, chile: {} }));
  assert.equal(g.wars[KEY].offer, 0); assert.equal(last(g, 'peaceLapse')?.subject, 'peru');
  g = open();
  assert.equal(peaceStage(g, only({ peru: {}, chile: { refuse: ['peru'] } }))[0].refusal, '');
  assert.equal(g.wars[KEY].offer, 0); assert.equal(g.wars[KEY].front, -0.3);
  g = open();
  assert.equal(peaceStage(g, only({ peru: {}, chile: { accept: ['peru'] } }))[0].refusal, '');
  assert.equal(g.peaces[KEY].tribute, 1);
  g = open(); // offered again: stays open for another turn
  peaceStage(g, only({ peru: { offer: [{ to: 'chile', tribute: false }] }, chile: {} }));
  assert.equal(g.wars[KEY].offer, 3);
  g = open(); // the offers differ: nobody pays
  assert.deepEqual(peaceStage(g, only({ peru: {}, chile: { offer: [{ to: 'peru', tribute: false }] } })).map((r) => r.what), ['accept']);
  assert.equal(g.peaces[KEY].tribute, 0);
  g = war(); // in the same turn too
  peaceStage(g, only({ peru: offer, chile: { offer: [{ to: 'peru', tribute: true }] } }));
  assert.equal(g.peaces[KEY].tribute, 0);
});

test('peace: impossible orders are refused with a reason and change nothing', () => {
  const g = war();
  const r = peaceStage(g, only({ peru: { accept: ['chile', 'atlantis', 'brazil'], refuse: ['chile'] }, brazil: { offer: [{ to: 'peru', tribute: false }] }, chile: {} }));
  assert.deepEqual(r.map((x) => x.refusal), ['chile has not offered peace', 'chile has not offered peace', 'unknown country: atlantis', 'there is no war with brazil', 'there is no war with peru']);
  assert.deepEqual([g.wars[KEY].offer, g.peaces], [0, {}]);
  peaceStage(g, only({ peru: { offer: [{ to: 'chile', tribute: true }] }, chile: {} }));
  assert.equal(peaceStage(g, only({ peru: { accept: ['chile'] }, chile: {} }))[0].refusal, 'chile has not offered peace', 'nobody answers its own offer');
});

test('both offer: agreed if each would take the other\'s offer; otherwise the newer stays, in the same turn the one without conditions', () => {
  // Peru stands in Chile; whichever country comes first in the list, the result is the same.
  const offer = (to: string, tribute: boolean): PeaceOrder => ({ offer: [{ to, tribute }] });
  for (const turned of [false, true]) {
    const start = (): GameState => { const g = war(0.6); if (turned) g.countries.reverse(); return g; };
    // Same turn: [Peru asks for tribute, Chile offers it] → who pays, or the offer that stays.
    for (const [asks, gives, result] of [[true, true, 'chile'], [false, true, null], [false, false, null], [true, false, 'open']] as const) {
      const g = start();
      const r = peaceStage(g, only({ peru: offer('chile', asks), chile: offer('peru', gives) }));
      if (result === 'open') {
        assert.equal(g.wars[KEY].offer, 4, `Chile, without conditions; turned ${turned}`);
        const why = r.find((x) => x.countryId === 'peru')?.refusal;
        assert.ok(why === '' || why === 'chile offered peace without conditions in the same year', why);
      } else assert.deepEqual(Object.values(g.peaces).map((p) => (p.tribute === 1 ? p.first : null)), [result], `${asks} ${gives} ${turned}`);
    }
    // One turn after the other: the newer replaces the older.
    let g = start();
    peaceStage(g, only({ peru: offer('chile', true), chile: {} }));
    assert.equal(g.wars[KEY].offer, 5);
    assert.match(reportText(yearlyReport(g, 13, 'chile')).join('\n'), /peru offers peace: chile pays tribute/);
    g.turn = 14;
    peaceStage(g, only({ peru: {}, chile: offer('peru', false) }));
    assert.equal(g.wars[KEY].offer, 4);
    g = start();
    peaceStage(g, only({ peru: {}, chile: offer('peru', false) }));
    g.turn = 14;
    peaceStage(g, only({ peru: offer('chile', true), chile: {} }));
    assert.equal(g.wars[KEY].offer, 5);
  }
});

test('a country without its own orders pays a tribute asked of it only after two lost waves', () => {
  for (const [front, by, agreed] of [[0.49, 'peru', false], [0.5, 'peru', true], [-0.49, 'chile', false], [-0.5, 'chile', true]] as const) {
    const g = war(front);
    const other = by === 'peru' ? 'chile' : 'peru';
    const r = peaceStage(g, only({ [by]: { offer: [{ to: other, tribute: true }] } }));
    assert.deepEqual(r.map((x) => [x.countryId, x.what]), [[by, 'offer'], [other, agreed ? 'accept' : 'refuse']]);
    assert.equal(KEY in g.wars, !agreed);
    if (agreed) assert.equal(Object.values(g.peaces)[0].first, other); else assert.equal(g.wars[KEY].offer, 0);
  }
});

/** The war with no movement of the front, and enough forces to hold it; both have soldiers. */
function still(front: number, frontSpeed = 0): GameState {
  const g = war(front);
  for (const id of ['peru', 'chile']) {
    const c = get(g, id);
    c.forces.ground = c.military = 100_000;
    c.jobs.unskilled.military = 1_000_000;
  }
  const s = structuredClone(g.settings) as { war: { frontSpeed: number } };
  s.war.frontSpeed = frontSpeed;
  g.settings = s as typeof g.settings;
  return g;
}

test('a war has no fixed end; only a fallen capital ends it, and its country pays', () => {
  const g = still(0.99);
  for (let t = 13; t <= 40; t++) { g.turn = t; battleStage(g); assert.ok(g.wars[KEY], `turn ${t}`); }
  for (const [front, payer] of [[1, 'chile'], [-1, 'peru']] as const) {
    const h = still(front);
    battleStage(h);
    assert.deepEqual(h.wars, {});
    assert.deepEqual(Object.values(h.peaces).map((p) => [p.tribute, p.first, p.left]), [[1, payer, 10]]);
    assert.deepEqual([get(h, 'peru').warPlan, get(h, 'chile').warPlan], [0, 0]);
    const text = reportText(yearlyReport(h, 13, 'chile')).join('\n');
    assert.match(text, new RegExp(`peace: the capital of ${payer} has fallen: ${payer} pays tribute`));
    assert.match(text, payer === 'chile' ? /our capital is lost/ : /the enemy's capital is lost/);
  }
});

test('an offer ends when the front crosses the border or tribute no longer fits it', () => {
  // [front before, front after, offer, stays]: 1 and 2 pay themselves, 3 and 4 nobody, 5 and 6 ask the other.
  for (const [before, after, offer, stays] of [[0.3, 0.3, 5, true], [0.3, 0.3, 2, true], [0.3, 0.3, 3, true], [0.3, -0.2, 3, false], [0.3, -0.2, 5, false], [0.3, -0.2, 2, false],
    [0, 0.3, 1, false], [0, 0.3, 2, true], [0, 0.3, 3, true], [0, 0.3, 4, true], [0, -0.3, 1, true], [0, -0.3, 2, false], [-0.3, -0.3, 6, true], [-0.3, 0.2, 4, false]] as const) {
    const g = still(before, 1);
    // One side has everything it needs to move the front exactly so far: the share follows from the forces.
    const share = 0.5 + after - before;
    const [p, c] = [get(g, 'peru'), get(g, 'chile')];
    p.happiness = c.happiness = 0; g.wars[KEY].winner = 0;
    warOrderStage(g, () => ({ plan: 'fastAttack' }));
    const front = { ...g.settings, war: { ...g.settings.war, homeBonus: 1 as 1.2, plans: { ...g.settings.war.plans, fastFront: 1 as 1.25 } } };
    g.settings = front;
    p.forces.ground = p.military = Math.round(100_000 * share); c.forces.ground = c.military = Math.round(100_000 * (1 - share));
    g.wars[KEY].offer = offer;
    battleStage(g);
    assert.ok(Math.abs(g.wars[KEY].front - after) < 0.001, `${g.wars[KEY].front}, expected ${after}`);
    assert.equal(g.wars[KEY].offer, stays ? offer : 0, `${before} → ${after}, offer ${offer}`);
  }
});

test('war weariness: a year for the side on foreign land, at the border for the one that declared the war; it fades only in peace', () => {
  for (const [front, tired] of [[0.4, 'peru'], [0, 'peru'], [-0.4, 'chile']] as const) {
    const g = still(front);
    const other = tired === 'peru' ? 'chile' : 'peru';
    Object.assign(get(g, tired), { warYears: 4.5 }); Object.assign(get(g, other), { warYears: 3 });
    get(g, 'brazil').warYears = 3; get(g, 'bolivia').warYears = 0.5;
    g.wars['france|spain'] = { attacker: 'france', defender: 'spain', sinceTurn: 13, status: 1, front: 0, winner: 0, offer: 0 }; // declared this year
    get(g, 'france').warYears = 2;
    const before = calcSnapshot(g);
    battleStage(g);
    assert.deepEqual(checkCalcLog(before, g), []);
    assert.deepEqual([tired, other, 'brazil', 'bolivia', 'france', 'spain'].map((id) => get(g, id).warYears), [5.5, 3, 2.5, 0, 2, 0]);
  }
  const g = still(1); // the capital falls: the year still counts, and nobody who fought recovers yet
  get(g, 'chile').warYears = 2; get(g, 'peru').warYears = 14.5;
  battleStage(g);
  assert.deepEqual([get(g, 'peru').warYears, get(g, 'chile').warYears], [15, 2]);
  g.turn = 14;
  battleStage(g);
  assert.deepEqual([get(g, 'peru').warYears, get(g, 'chile').warYears], [14.5, 1.5]);
});

test('war weariness costs happiness: slowly for five years, then steeply, by system of government, before the food cap', () => {
  const points = (warYears: number, system: CountryState['system']): number => wearyPoints({ warYears, system }, settings);
  assert.deepEqual([0, 1, 5, 5.5, 6, 8, 10, 15].map((n) => points(n, 'autocracy')), [0, 1, 5, 7, 9, 17, 25, 45]);
  assert.deepEqual((['marketDemocracy', 'socialDemocracy', 'aiTechnocracy', 'singlePartyState', 'militaryRule'] as const).map((k) => points(8, k)), [25.5, 25.5, 17, 12.75, 8.5]);
  const g = newGame(1);
  happinessStage(g);
  const calm = structuredClone(g);
  const peru = get(g, 'peru');
  peru.warYears = 8;
  happinessStage(g);
  assert.ok(Math.abs(get(calm, 'peru').happiness - peru.happiness - 17) < 1e-9);
  const told = newGame(1);
  get(told, 'peru').warYears = 8;
  happinessStage(told);
  assert.match(reportText(yearlyReport(told, told.turn, 'peru')).join('\n'), /war weariness: 8 years, −17 happiness/);
  assert.ok(reportText(yearlyReport(g, g.turn, 'chile')).every((l) => !l.includes('weariness')));
  const before = get(calm, 'peru').happiness;
  peru.food.shortage = 0.02;
  happinessStage(g);
  const drop = (100 * 0.02 * 5 * 20) / 105; // the lower food score; the cap at 0 does not add to it
  assert.ok(Math.abs(peru.happiness - Math.min(0, before - 17 - drop)) < 0.5, `${peru.happiness}`);
});

test('after a peace neither attacks the other until its turns are over; others may', () => {
  const g = war();
  peaceStage(g, only({ peru: { offer: [{ to: 'chile', tribute: false }] } }));
  assert.match(declareRefusal(g, 'chile', 'peru'), /peace between the two: 10 more turns/);
  assert.match(declareRefusal(g, 'peru', 'chile'), /peace/);
  assert.equal(declareRefusal(g, 'bolivia', 'peru'), '');
  for (let t = 14; t <= 22; t++) { g.turn = t; tributeStage(g); assert.notEqual(declareRefusal(g, 'peru', 'chile'), '', `turn ${t}`); }
  g.turn = 23;
  tributeStage(g);
  assert.deepEqual(g.peaces, {});
  assert.equal(declareRefusal(g, 'peru', 'chile'), '');
});

/** Chile pays tribute to Peru; turn 14. */
function defeated(): GameState {
  const g = war(0.6);
  peaceStage(g, only({ chile: { offer: [{ to: 'peru', tribute: true }] } }));
  g.turn = 14;
  for (const id of ['peru', 'chile']) empty(g, id);
  return g;
}

test('tribute: 10% of the national income for 10 full years; the receiver can spend it at once and counts it next year', () => {
  const g = defeated();
  const [chile, peru] = [get(g, 'chile'), get(g, 'peru')];
  const start = [snapshot(g), calcSnapshot(g)] as const;
  for (let n = 1; n <= 10; n++) {
    chile.nationalIncome = start[1].values['chile.nationalIncome'] = 1_000_009;
    give(g, 'chile', 1_000_009);
    const had = [chile.money, peru.money];
    tributeStage(g);
    assert.deepEqual([had[0] - chile.money, peru.money - had[1]], [100_000, 100_000], 'rounded down');
    assert.equal(g.peaces['chile|peru']?.left ?? 0, 10 - n);
    if (n === 1) {
      const [mine, theirs] = ['chile', 'peru'].map((id) => reportText(yearlyReport(g, 14, id)).join('\n'));
      assert.match(mine, /peace with peru: we paid .* of .* tribute, 9 turns left/); assert.match(theirs, /peace with chile: they paid /);
    }
    g.turn++;
  }
  assert.deepEqual(g.peaces, {});
  assert.deepEqual([...checkLedger(start[0], g), ...checkCalcLog(start[1], g)], []);
  // Turn 24: the last tribute was received on turn 23.
  empty(g, 'peru', 100_000);
  const gdp = 5_000_000_000;
  Object.assign(peru, { gdp, resourceSales: 0 });
  inflationStage(g);
  assert.ok(peru.money < 100_000, 'what is left of it is a normal reserve');
  taxStage(g);
  assert.equal(peru.nationalIncome, gdp * 0.2 + 100_000);
  assert.equal(last(g, 'taxes') !== undefined && g.calcLog.entries.some((e) => e.rule === 'taxes' && e.subject === 'peru' && e.inputs.tributeReceived === 100_000), true);
});

test('tribute: too little money pays what there is and does not count; three in a row end the peace', () => {
  const g = defeated();
  const chile = get(g, 'chile');
  const year = (money: number): [number, number] => {
    empty(g, 'chile');
    chile.nationalIncome = 1000;
    if (money > 0) give(g, 'chile', money);
    const had = get(g, 'peru').money;
    tributeStage(g);
    const p = g.peaces['chile|peru'];
    const out: [number, number] = [get(g, 'peru').money - had, p === undefined ? -1 : p.left * 10 + p.missed];
    g.turn++;
    return out;
  };
  assert.deepEqual(year(99), [99, 101]);
  assert.match(last(g, 'tribute')?.note as string, /warning 1 of 3/);
  assert.deepEqual(year(0), [0, 102]);
  assert.deepEqual(year(100), [100, 90], 'one full payment sets the count back');
  assert.deepEqual([year(50), year(50)], [[50, 91], [50, 92]]);
  assert.match(declareRefusal(g, 'peru', 'chile'), /peace/);
  assert.deepEqual(year(50), [50, -1]);
  g.turn--;
  assert.match(reportText(yearlyReport(g, g.turn, 'chile')).join('\n'), /peace with peru: we paid 50 of 100 tribute, broken/);
  assert.equal(declareRefusal(g, 'peru', 'chile'), '', 'the winner may attack again at once');
  const h = defeated(); // no income at all is a missed year too
  get(h, 'chile').nationalIncome = 0;
  give(h, 'chile', 500);
  tributeStage(h);
  assert.deepEqual([h.peaces['chile|peru'].left, h.peaces['chile|peru'].missed, get(h, 'chile').money], [10, 1, 500]);
});

test('tribute: after the loan, before the upkeep; the oldest first; received money does not count for the own tribute', () => {
  const g = defeated();
  const [chile, peru] = [get(g, 'chile'), get(g, 'peru')];
  g.peaces['chile|bolivia'] = { first: 'chile', second: 'bolivia', tribute: 1, sinceTurn: 13, left: 4, missed: 1 };
  g.peaces['peru|bolivia'] = { first: 'peru', second: 'bolivia', tribute: 1, sinceTurn: 13, left: 3, missed: 0 };
  g.loans['argentina|chile'] = { lender: 'argentina', borrower: 'chile', amount: 1000, offeredBy: 'chile', offeredTurn: 5, status: 3, owed: 1000, interest: 0, missed: 0 };
  chile.debt = 1000;
  chile.nationalIncome = peru.nationalIncome = 1000;
  chile.forces.ground = chile.military = 1;
  give(g, 'chile', 143 + 100 + 30);
  loanPaymentStage(g); tributeStage(g); upkeepStage(g);
  assert.equal(g.loans['argentina|chile'].missed, 0);
  assert.deepEqual([g.peaces['chile|peru'].left, g.peaces['chile|bolivia'].left, g.peaces['chile|bolivia'].missed], [9, 4, 2]);
  assert.equal(chile.money, 0); assert.equal(chile.forces.ground, 0, 'nothing is left for the upkeep');
  assert.deepEqual([g.peaces['peru|bolivia'].missed, peru.money, get(g, 'bolivia').money], [1, 100, 30]);
  // In a ring only one has money: whoever comes first in the list, the other two miss theirs.
  for (const rich of ['peru', 'chile', 'bolivia']) {
    const h = newGame(1);
    h.turn = 14;
    for (const [first, second] of [['peru', 'chile'], ['chile', 'bolivia'], ['bolivia', 'peru']]) {
      h.peaces[`${first}|${second}`] = { first, second, tribute: 1, sinceTurn: 13, left: 5, missed: 0 };
      get(h, first).nationalIncome = 1000;
    }
    give(h, rich, 500);
    tributeStage(h);
    assert.deepEqual(Object.values(h.peaces).map((p) => p.missed), Object.values(h.peaces).map((p) => (p.first === rich ? 0 : 1)), rich);
  }
});

test('calculate accepts tribute only with exactly the moves of the terms', () => {
  const g = defeated();
  get(g, 'chile').nationalIncome = 1000;
  give(g, 'chile', 500);
  const pay = (amount: number, more: object = {}, to = 'peru'): void => { calculate(g, { rule: 'tribute', section: '48', subject: 'chile', inputs: { money: 500 }, result: {}, moves: [{ from: 'chile.money', to: `${to}.money`, amount, reason: 'tribute', ...more }] }); };
  assert.throws(() => pay(99), /exactly these moves/);
  assert.throws(() => pay(100, { reason: 'gift' }), /exactly these moves/);
  assert.throws(() => pay(100, { department: 'economy' }), /exactly these moves/);
  assert.throws(() => pay(100, {}, 'bolivia'), /exactly these moves/);
  assert.throws(() => calculate(g, { rule: 'tribute', section: '48', subject: 'chile', inputs: { money: 501 }, result: {}, moves: [] }), /needs the money it had/);
  assert.throws(() => calculate(g, { rule: 'tribute', section: '48', subject: 'peru', inputs: { money: 0 }, result: {}, moves: [] }), /exactly these moves/);
  pay(100);
  assert.equal(g.peaces['chile|peru'].left, 9);
});

test('war stops all trade between the two; the agreement and deals end for good, loans go on', () => {
  const g = newGame(1);
  g.turn = 11;
  g.relations['chile|peru'] = 60;
  g.agreements['chile|peru'] = { proposedBy: 'chile', proposedTurn: 5, status: 2 };
  g.deals['7'] = { id: 7, seller: 'chile', buyer: 'peru', resource: 'copperKt', amount: 1, percent: 100, standing: true, offeredBy: 'chile', offeredTurn: 5, status: 2 };
  g.deals['8'] = { id: 8, seller: 'chile', buyer: 'bolivia', resource: 'copperKt', amount: 1, percent: 100, standing: true, offeredBy: 'chile', offeredTurn: 5, status: 2 };
  g.loans['peru|chile'] = { lender: 'peru', borrower: 'chile', amount: 10, offeredBy: 'chile', offeredTurn: 5, status: 3, owed: 10, interest: 0, missed: 0 };
  const [peru, chile] = [get(g, 'peru'), get(g, 'chile')];
  assert.equal(blocked(g, peru, chile), false);
  declareStage(g, (id) => (id === 'peru' ? 'chile' : null));
  assert.equal(blocked(g, peru, chile), true); assert.equal(blocked(g, chile, peru), true); assert.equal(blocked(g, chile, get(g, 'bolivia')), false);
  agreementStage(g); dealStage(g);
  assert.deepEqual([Object.keys(g.agreements), Object.keys(g.deals), Object.keys(g.loans)], [[], ['8'], ['peru|chile']]);
  assert.match(last(g, 'dealEnd')?.note as string, /^their war stops all trade between the two/);
  assert.equal(agreementRefusal(g, 'peru', 'propose', 'chile'), 'their war stops all trade between the two');
  assert.equal(offerRefusal(g, 'chile', { side: 'sell', with: 'peru', resource: 'copperKt', amount: 1 }), 'their war stops all trade between the two');
  // Only Chile has copper: Peru gets none, Bolivia does. After the peace Peru buys again.
  const buy = (h: GameState): number[] => {
    get(h, 'chile').stocks.copperKt = 100;
    for (const id of ['peru', 'bolivia']) { give(h, id, 1e12); get(h, id).budget.economy = 1e12; }
    return tradeStage(h, ['peru', 'bolivia'].map((countryId) => ({ countryId, resource: 'copperKt', amount: 10 }))).orders.map((o) => o.bought);
  };
  delete g.deals['8'];
  assert.deepEqual(buy(structuredClone(g)), [0, 10]);
  g.turn = 12;
  peaceStage(g, only({ peru: { offer: [{ to: 'chile', tribute: false }] } }));
  assert.deepEqual(buy(g), [10, 10]);
});

test('relations: −50 for a war, once, also beside a sanction, and only while it lasts', () => {
  const run = (atWar: boolean, sanction: boolean): number => {
    const g = newGame(1);
    g.turn = 11;
    if (atWar) declareStage(g, (id) => (id === 'peru' ? 'chile' : null));
    if (sanction) g.sanctions['chile|peru'] = { by: 'chile', target: 'peru', sinceTurn: 11, status: 1 };
    relationsStage(g);
    if (atWar) assert.equal(last(g, 'relation')?.result.war, -50);
    return g.relations['chile|peru'] ?? 0;
  };
  assert.deepEqual([run(false, false), run(true, false), run(true, true), run(false, true)], [0, -10, -10, -10]);
  const g = war();
  peaceStage(g, only({ peru: { offer: [{ to: 'chile', tribute: true }] } }));
  relationsStage(g);
  assert.equal(g.relations['chile|peru'], undefined);
});

test('happiness: security +20 in peace, −50 in a war, 30 less for a tribute, once', () => {
  const g = war();
  assert.deepEqual(['peru', 'chile', 'bolivia'].map((id) => securityScore(g, id)), [-50, -50, 20]);
  g.peaces['chile|bolivia'] = { first: 'chile', second: 'bolivia', tribute: 1, sinceTurn: 13, left: 4, missed: 0 };
  g.peaces['chile|brazil'] = { first: 'chile', second: 'brazil', tribute: 1, sinceTurn: 13, left: 4, missed: 0 };
  g.peaces['ecuador|colombia'] = { first: 'ecuador', second: 'colombia', tribute: 0, sinceTurn: 13, left: 4, missed: 0 };
  assert.deepEqual(['chile', 'bolivia', 'ecuador'].map((id) => securityScore(g, id)), [-80, 20, 20]);
  happinessStage(g);
  const calm = structuredClone(g);
  peaceStage(g, only({ peru: { offer: [{ to: 'chile', tribute: false }] } }));
  assert.equal(securityScore(g, 'chile'), -10);
  happinessStage(g);
  const weights = 20 + 15 + 15 + 10 + 10 + 10 + 10 + 5 + 10; // freedom medium
  const d = get(g, 'chile').happiness - get(calm, 'chile').happiness;
  assert.ok(Math.abs(d - (10 * 70) / weights) < 0.4, `${d}`); // the weight of freedom may be 5 or 15
});

test('every lost wave closes 10% of every sector; nobody is unemployed for it; it comes back with the peace', () => {
  const game = playedGame(12345, true);
  for (let i = 0; i < 6; i++) game.play();
  const base = game.state;
  const run = (front: number, id: string): CountryState => {
    const g = structuredClone(base);
    g.wars['peru|chile'] = { attacker: 'peru', defender: 'chile', sinceTurn: 5, status: 1, front, winner: 0, offer: 0 };
    const c = get(g, id);
    for (const r of resourceKeys) if (r !== 'farmlandHa' && r !== 'waterKm3') c.stocks[r] += 1e8; // short of nothing, so that every sector loses exactly the share
    economyStage(g);
    return c;
  };
  for (const [front, id, share] of [[0.74, 'chile', 0.2], [1, 'chile', 0.4], [-0.25, 'peru', 0.1], [0.74, 'peru', 0], [0.24, 'chile', 0]] as const) {
    const [there, normal] = [run(front, id), run(0, id)];
    assert.ok(Math.abs(there.strike - share) < 1e-12);
    for (const k of economicSectorKeys) {
      assert.ok(Math.abs(there.output[k] - normal.output[k] * (1 - share)) <= 0.001 * normal.output[k], `${front} ${id} ${k}: ${there.output[k]} of ${normal.output[k]}`);
    }
    assert.ok(there.unemploymentRate <= normal.unemploymentRate + 0.002);
  }
});

test('only a bombing campaign hits the economy, with the bombers left after the air defence, from both sides', () => {
  const side = (units: Partial<Side['units']>, plan: Side['plan'], more: Partial<Side> = {}): Side =>
    ({ units: { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0, ...units }, strength: { ground: 1, air: 1, sea: 1 }, plan, missiles: 0, ...more });
  const raid = (a: Side, d: Side): number[] => { const r = fight(a, d, 0, null, { attacker: 1, defender: 1 }, settings); return [r.attacker.raiders, r.defender.raiders]; };
  const shield = side({ airDefence: 100 }, 'strongDefence');
  assert.deepEqual(raid(side({ bombers: 100, drones: 50 }, 'bombing'), side({}, 'fastAttack')), [100, 0], 'drones do not count');
  assert.deepEqual(raid(side({ bombers: 100 }, 'bombing'), shield), [60, 0]);
  assert.deepEqual(raid(side({ bombers: 100 }, 'fastAttack'), shield), [0, 0]);
  assert.deepEqual(raid(side({ bombers: 100 }, 'strongDefence'), shield), [0, 0]);
  assert.deepEqual(raid(side({ bombers: 100 }, 'bombing', { missiles: 0.5, strength: { ground: 1, air: 2, sea: 1 } }), side({ bombers: 10 }, 'bombing')), [250, 10]);
  // In the game: Peru's bombers take the same share of everything Chile has, and the report says so.
  const g = war();
  const [peru, chile] = [get(g, 'peru'), get(g, 'chile')];
  Object.assign(chile, { infrastructure: 3_000_000_000 });
  chile.capital.industry = 1_000_000_000;
  chile.extractionCapacity.copperKt = 0;
  peru.forces.bombers = peru.military = 1000;
  peru.jobs.unskilled.military = 3000;
  warOrderStage(g, (id) => (id === 'peru' ? { plan: 'bombing' } : null));
  const own = capitalKeys.reduce((n, k) => n + chile.capital[k], 0);
  battleStage(g);
  const e = last(g, 'bombingDamage');
  const share = e?.result.share as number;
  const strength = g.calcLog.entries.find((x) => x.rule === 'battleLosses' && x.subject === 'peru')?.inputs.airStrength as number;
  assert.ok(Math.abs(share - (1000 * strength * 100_000) / (own + 3_000_000_000)) < 1e-12, `${share}`);
  assert.equal(chile.infrastructure, 3_000_000_000 - Math.round(3_000_000_000 * share));
  assert.equal(chile.capital.industry, 1_000_000_000 - Math.round(1_000_000_000 * share));
  assert.match(reportText(yearlyReport(g, 13, 'chile')).join('\n'), /enemy bombers destroyed \d.*% of our machines/);
  assert.match(reportText(yearlyReport(g, 13, 'peru')).join('\n'), /our bombers destroyed \d.*% of theirs/);
  assert.deepEqual(Object.keys(e?.inputs ?? {}).sort(), ['capital', 'highest', 'infrastructure', 'mines'], 'the victim is not told how many came');
});

test('the real turn: taxes, then the tribute, then the upkeep', () => {
  const g = defeated();
  const chile = get(g, 'chile');
  Object.assign(chile, { gdp: 1_050_000, resourceSales: 0, military: 21 });
  chile.forces.ground = 21; // its upkeep alone would take the whole tax of 210,000
  stages.taxesAndBudget(g);
  assert.deepEqual([g.peaces['chile|peru'].left, g.peaces['chile|peru'].missed, chile.forces.ground], [9, 0, 18]);
});
