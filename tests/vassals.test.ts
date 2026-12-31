// Vassals (Phase 12 step 10, sections 20, 23, 25, 26 and 48): start, end, fee, protection, relation and what a vassal cannot do. Hungary is the vassal, Austria the
// protector unless a test says something else; Germany is the attacker. A game with a separate model is in vassals-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allianceBetween, allyOf, type AllianceType } from '../src/game/alliance-terms.ts';
import { allianceRefusal, allianceStage } from '../src/game/alliances.ts';
import { calcSnapshot, calculate, checkCalcLog } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { defenceEmergencies } from '../src/game/generals.ts';
import { publicData } from '../src/game/knowledge.ts';
import { checkLedger, snapshot } from '../src/game/ledger.ts';
import { makePeace } from '../src/game/peace.ts';
import { peaceBetween } from '../src/game/peace-terms.ts';
import { relationsStage } from '../src/game/relations.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { sanctionStage } from '../src/game/sanctions.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { nextTurn } from '../src/game/turn.ts';
import { protectorOf, vassalsOf } from '../src/game/vassal-terms.ts';
import { feeStage, startRefusal, vassalStage, type VassalOrder } from '../src/game/vassals.ts';
import { questionStage, type QuestionOrder } from '../src/game/war-questions.ts';
import { helperOf, supporterOf } from '../src/game/war-terms.ts';
import { battleStage, declareRefusal, declareStage, warOrderStage } from '../src/game/wars.ts';
import type { CountryState, ForceKey } from '../src/game/world-turn1.ts';
import { playerView } from '../src/page/view.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const none = { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 };
/** Ground forces with all their soldiers, or with only `men` of them. */
function arm(g: GameState, id: string, ground: number, men = ground * 10, more: Partial<Record<ForceKey, number>> = {}): void {
  const c = get(g, id);
  Object.assign(c.forces, none, { ground }, more);
  c.military = Object.values(c.forces).reduce((n, x) => n + x, 0);
  c.jobs.unskilled.services += c.jobs.unskilled.military - men;
  c.jobs.unskilled.military = men;
}
const relate = (g: GameState, a: string, b: string, r: number): void => { g.relations[[a, b].sort().join('|')] = r; };
function ally(g: GameState, a: string, b: string, type: AllianceType = 'military'): void {
  g.alliances[[a, b].sort().join('|')] = { type, status: 2, proposedBy: a, proposedTurn: g.turn, ends: 99, renewal: 0 };
  relate(g, a, b, 60);
}
const world = (turn = 20): GameState => {
  const g = newGame(1);
  g.turn = turn;
  arm(g, 'austria', 2000); arm(g, 'hungary', 1000); arm(g, 'germany', 5000);
  relate(g, 'austria', 'hungary', 50);
  for (const c of g.countries) c.stocks.oilKbd = 1e9;
  return g;
};
const say = (g: GameState, orders: Record<string, VassalOrder>): string[] => vassalStage(g, (id) => orders[id] ?? null).map((r) => `${r.countryId} ${r.what} ${r.with}${r.refusal === '' ? '' : `: ${r.refusal}`}`);
const status = (g: GameState): Record<string, number> => Object.fromEntries(Object.entries(g.vassals).map(([k, v]) => [k, v.status]));
const offer = (to = 'hungary') => ({ propose: [{ with: to, as: 'protector' as const }] });
const wish = (to = 'austria') => ({ propose: [{ with: to, as: 'vassal' as const }] });
/** Austria has protected Hungary since last year. */
function bound(): GameState {
  const g = world();
  assert.deepEqual(say(g, { austria: offer(), hungary: wish() }), ['austria propose hungary', 'hungary accept austria']);
  g.turn++;
  return g;
}
const declare = (g: GameState, from: string, to: string): string => declareStage(g, (id) => (id === from ? to : null))[0].refusal;
const ask = (g: GameState, orders: Record<string, QuestionOrder>): string[] => questionStage(g, (id) => orders[id] ?? null).map((r) => `${r.countryId} ${r.what} ${r.target}${r.refusal === '' ? '' : `: ${r.refusal}`}`);

test('start: either side proposes and the other answers, this year or the next; no answer is a no', () => {
  const g = world();
  assert.deepEqual(say(g, { hungary: wish(), austria: {} }), ['hungary propose austria']);
  assert.deepEqual(status(g), { 'austria|hungary': 1 });
  assert.equal(protectorOf(g, 'hungary'), null);
  g.turn++;
  assert.deepEqual(say(g, { austria: { accept: ['hungary'] } }), ['austria accept hungary']);
  assert.equal(protectorOf(g, 'hungary'), 'austria');
  assert.deepEqual(vassalsOf(g, 'austria'), ['hungary']);
  assert.equal(g.vassals['austria|hungary'].sinceTurn, 21);
  const h = world();
  say(h, { austria: offer(), hungary: {} });
  assert.deepEqual(say(h, { hungary: { accept: ['austria'] }, austria: {} }), ['hungary accept austria'], 'the answer can come in the same turn');
  const lapse = world();
  say(lapse, { austria: offer(), hungary: {} });
  lapse.turn++;
  assert.deepEqual(say(lapse, { austria: {}, hungary: {} }), []);
  assert.deepEqual(lapse.vassals, {});
  const no = world();
  say(no, { austria: offer(), hungary: {} });
  assert.deepEqual(say(no, { hungary: { refuse: ['austria'] }, austria: {} }), ['hungary refuse austria']);
  assert.deepEqual(no.vassals, {});
  const back = world();
  say(back, { austria: offer(), hungary: {} });
  assert.deepEqual(say(back, { austria: { cancel: ['hungary'] }, hungary: {} }), ['austria cancel hungary']);
  assert.deepEqual(back.vassals, {});
  // The opposite wishes of the two are no agreement.
  const both = world();
  assert.match(say(both, { austria: offer(), hungary: offer('austria') })[1], /army of hungary is not stronger/);
});

test('start: every condition, also at the moment of the answer', () => {
  const why = (change: (g: GameState) => void, p = 'austria', v = 'hungary'): string => { const g = world(); change(g); return startRefusal(g, p, v); };
  assert.equal(why(() => {}), '');
  assert.match(why((g) => relate(g, 'austria', 'hungary', 49.9)), /49\.9, below 50/);
  assert.match(why((g) => arm(g, 'austria', 1000)), /not stronger/);
  assert.equal(why((g) => arm(g, 'austria', 1001)), '');
  assert.match(why((g) => arm(g, 'austria', 5000, 9000)), /not stronger/, 'only units with soldiers count');
  assert.match(why((g) => { arm(g, 'austria', 0); arm(g, 'hungary', 0); }), /not stronger/, 'without an army nobody can protect');
  assert.match(why((g) => relate(g, 'portugal', 'hungary', 90), 'portugal'), /only a neighbour/);
  assert.match(why(() => {}, 'austria', 'austria'), /itself/);
  assert.match(why(() => {}, 'atlantis'), /unknown country: atlantis/);
  assert.match(why((g) => { g.sanctions['austria|hungary'] = { by: 'austria', target: 'hungary', since: 1 } as never; }), /sanction/);
  for (const [a, d] of [['germany', 'austria'], ['romania', 'hungary']]) assert.match(why((g) => assert.equal(declare(g, a, d), '')), new RegExp(`${d} is at war`));
  // One protector; a vassal protects nobody, and a protector must let its vassals go first.
  const g = bound();
  arm(g, 'romania', 9000);
  relate(g, 'romania', 'hungary', 80); relate(g, 'austria', 'germany', 80);
  arm(g, 'slovakia', 10); relate(g, 'slovakia', 'hungary', 80); relate(g, 'austria', 'slovakia', 80);
  assert.match(startRefusal(g, 'romania', 'hungary'), /already has a protector: austria/);
  assert.match(startRefusal(g, 'hungary', 'slovakia'), /hungary is a vassal itself/);
  assert.match(startRefusal(g, 'germany', 'austria'), /austria protects hungary and must end that first/);
  assert.equal(startRefusal(g, 'austria', 'slovakia'), '', 'a second vassal is possible');
  // The relation falls between proposal and answer.
  const h = world();
  say(h, { austria: offer(), hungary: {} });
  relate(h, 'austria', 'hungary', 40);
  assert.match(say(h, { austria: {}, hungary: { accept: ['austria'] } })[0], /below 50/);
  assert.equal(protectorOf(h, 'hungary'), null);
});

test('start: the vassal gives up its Military alliance and every other proposal about it; other alliances stay', () => {
  const g = world();
  ally(g, 'hungary', 'romania'); ally(g, 'hungary', 'slovakia', 'trade'); ally(g, 'austria', 'italy');
  arm(g, 'slovakia', 3000); relate(g, 'slovakia', 'hungary', 60);
  say(g, { slovakia: offer(), hungary: {} });
  assert.deepEqual(status(g), { 'slovakia|hungary': 1 });
  say(g, { austria: offer(), hungary: { accept: ['austria'] }, slovakia: {} });
  say(g, { austria: {}, hungary: { accept: ['austria'] }, slovakia: {} });
  assert.deepEqual(status(g), { 'austria|hungary': 2 });
  assert.equal(allyOf(g, 'hungary', 'military'), null);
  assert.equal(allyOf(g, 'hungary', 'trade'), 'slovakia');
  assert.equal(allyOf(g, 'austria', 'military'), 'italy', 'the protector keeps its own');
  relate(g, 'hungary', 'romania', 80); relate(g, 'hungary', 'austria', 80);
  assert.match(allianceRefusal(g, 'hungary', 'propose', 'romania', 'military'), /hungary is a vassal/);
  assert.match(allianceRefusal(g, 'romania', 'propose', 'hungary', 'military'), /hungary is a vassal/);
  assert.equal(allianceRefusal(g, 'hungary', 'propose', 'romania', 'research'), '');
  assert.equal(allianceStage(g).length, 0);
});

test('proposals: only the own ones can be taken back, one between two countries at a time, and those that can no longer hold fall away', () => {
  const g = world();
  assert.deepEqual(say(g, { austria: offer(), hungary: {} }), ['austria propose hungary']);
  assert.match(say(g, { hungary: { cancel: ['austria'] }, austria: {} })[0], /no vassalage or own proposal/);
  assert.match(say(g, { austria: offer(), hungary: {} })[0], /still open/);
  // Hungary is the stronger one now and wants to be the protector: that is another proposal, no yes.
  arm(g, 'hungary', 3000);
  assert.deepEqual(say(g, { hungary: offer('austria'), austria: {} }), ['hungary propose austria']);
  assert.deepEqual(status(g), { 'austria|hungary': 1, 'hungary|austria': 1 });
  // Germany would protect Austria, Hungary would protect Slovakia: both are impossible once Austria protects Hungary.
  const h = world();
  arm(h, 'slovakia', 10); relate(h, 'austria', 'germany', 60); relate(h, 'hungary', 'slovakia', 60);
  say(h, { germany: offer('austria'), hungary: { propose: [{ with: 'slovakia', as: 'protector' }, { with: 'austria', as: 'vassal' }] }, austria: {}, slovakia: {} });
  assert.equal(Object.keys(h.vassals).length, 3);
  say(h, { austria: { accept: ['hungary'] }, germany: {}, hungary: {}, slovakia: {} });
  assert.deepEqual(status(h), { 'austria|hungary': 2 });
});

test('without own orders: yes as the protector; as the vassal only if another neighbour has twice its GDP; the best relation first', () => {
  const g = world();
  for (const c of g.countries) c.gdp = 100;
  assert.deepEqual(say(g, { hungary: wish() }), ['hungary propose austria', 'austria accept hungary']);
  for (const [gdp, answer] of [[199, 'refuse'], [200, 'accept']] as const) {
    const h = world();
    for (const c of h.countries) c.gdp = 100;
    get(h, 'austria').gdp = 900; // the one that proposes is no threat
    get(h, 'romania').gdp = gdp;
    assert.deepEqual(say(h, { austria: offer() }), ['austria propose hungary', `hungary ${answer} austria`]);
  }
  const two = world();
  get(two, 'germany').gdp = 1e12; get(two, 'austria').gdp = 1; get(two, 'romania').gdp = 1e12;
  arm(two, 'slovakia', 3000);
  relate(two, 'slovakia', 'hungary', 61);
  say(two, { austria: offer(), slovakia: offer() });
  assert.equal(protectorOf(two, 'hungary'), 'slovakia');
  assert.deepEqual(status(two), { 'slovakia|hungary': 2 });
  const quiet = world();
  assert.deepEqual(say(quiet, {}), []);
  assert.equal(quiet.calcLog.entries.length, 0);
});

test('end: either side in any year; neither can attack the other in that year and the next', () => {
  for (const who of ['austria', 'hungary']) {
    const g = bound();
    arm(g, 'hungary', 9000);
    get(g, 'romania'); // still the vassal although its army is larger now
    assert.deepEqual(say(g, { [who]: {} }), []);
    assert.equal(protectorOf(g, 'hungary'), 'austria');
    const other = who === 'austria' ? 'hungary' : 'austria';
    assert.deepEqual(say(g, { [who]: { cancel: [other] } }), [`${who} cancel ${other}`]);
    assert.equal(protectorOf(g, 'hungary'), null);
    for (const [a, d] of [['austria', 'hungary'], ['hungary', 'austria']]) {
      g.turn = 21;
      assert.match(declareRefusal(g, a, d), /one full turn/);
      g.turn = 22;
      assert.match(declareRefusal(g, a, d), /one full turn/);
      g.turn = 23;
      assert.equal(declareRefusal(g, a, d), '');
    }
    assert.deepEqual(say(g, {}), []);
    assert.deepEqual(g.vassals, {}, 'nothing is left of it');
  }
  // A proposal in the year of rest does not shorten it, and a new vassalage is possible at once.
  const g = bound();
  say(g, { austria: { cancel: ['hungary'] }, hungary: {} });
  say(g, { austria: offer(), hungary: {} });
  say(g, { austria: {}, hungary: { refuse: ['austria'] } });
  assert.deepEqual(status(g), { 'austria|hungary': 3 });
  assert.match(declareRefusal(g, 'austria', 'hungary'), /one full turn/);
  say(g, { austria: offer(), hungary: wish() });
  assert.deepEqual(status(g), { 'austria|hungary': 2 });
});

test('the fee: a quarter of the national income of the year, all of it or nothing', () => {
  const g = bound();
  const [a, h] = [get(g, 'austria'), get(g, 'hungary')];
  const set = (id: string, to: number): void => { const c = get(g, id); const by = to - c.money; if (by !== 0) calculate(g, { rule: 'test', section: '1', subject: id, inputs: {}, result: {}, moves: [by > 0 ? { from: 'outside.economy.money', to: `${id}.money`, amount: by, reason: 'test' } : { from: `${id}.money`, to: 'outside.economy.money', amount: -by, reason: 'test' }] }); };
  const empty = snapshot(g);
  h.nationalIncome = 1003; set('hungary', 250); set('austria', 5);
  const before = calcSnapshot(g);
  g.calcLog.entries.length = 0;
  feeStage(g);
  assert.deepEqual([h.money, a.money], [0, 255], 'rounded down');
  assert.deepEqual(g.calcLog.entries[0].result, { due: 250, paid: 250 });
  assert.equal(protectorOf(g, 'hungary'), 'austria');
  assert.deepEqual(checkCalcLog(before, g), []);
  assert.deepEqual(checkLedger(empty, g), []);
  set('hungary', 249);
  feeStage(g);
  assert.deepEqual([h.money, a.money], [249, 255], 'it keeps its money');
  assert.equal(protectorOf(g, 'hungary'), null);
  assert.match(g.calcLog.entries.at(-1)?.note ?? '', /cannot pay the whole fee/);
  assert.match(declareRefusal(g, 'austria', 'hungary'), /one full turn/);
  // Only the exact fee is allowed.
  assert.throws(() => calculate(g, { rule: 'vassalFee', section: '26', subject: 'hungary', inputs: {}, result: {}, moves: [] }), /no vassal/);
  const x = bound();
  get(x, 'hungary').nationalIncome = 100;
  assert.throws(() => calculate(x, { rule: 'vassalFee', section: '26', subject: 'hungary', inputs: {}, result: {}, moves: [{ from: 'austria.money', to: 'hungary.money', amount: 1, reason: 'vassal fee' }] }), /exactly these moves/);
});

test('in a real turn: the fee is paid after the tribute and before the army, and counts in the next national income of the protector', () => {
  const g = newGame(1);
  for (let i = 0; i < 3; i++) nextTurn(g);
  arm(g, 'austria', 200); arm(g, 'hungary', 100);
  relate(g, 'austria', 'hungary', 50);
  say(g, { austria: offer(), hungary: wish() });
  g.peaces['hungary|romania'] = { first: 'hungary', second: 'romania', left: 5, tribute: 1, missed: 0 } as never;
  const empty = snapshot(g);
  const calcs = calcSnapshot(g);
  nextTurn(g);
  const paid = g.ledger.moves.filter((m) => m.turn === 4 && m.reason === 'vassal fee');
  assert.equal(paid.length, 1);
  assert.equal(paid[0].amount, Math.floor(get(g, 'hungary').nationalIncome / 4));
  assert.deepEqual([paid[0].from, paid[0].to], ['hungary.money', 'austria.money']);
  const order = g.calcLog.entries.filter((e) => e.turn === 4 && e.subject === 'hungary').map((e) => e.rule);
  assert.ok(order.indexOf('tribute') >= 0 && order.indexOf('tribute') < order.indexOf('vassalFee') && order.indexOf('vassalFee') < order.indexOf('forcesUpkeep'), order.slice(0, 12).join());
  assert.deepEqual(checkLedger(empty, g), []);
  assert.deepEqual(checkCalcLog(calcs, g), []);
  nextTurn(g);
  const tax = g.calcLog.entries.find((e) => e.turn === 5 && e.subject === 'austria' && e.inputs.feesReceived !== undefined);
  assert.equal(tax?.inputs.feesReceived, paid[0].amount);
  const inTax = (id: string): number => g.ledger.moves.filter((m) => m.turn === 5 && m.to === `${id}.money` && /tax/.test(m.reason)).reduce((n, m) => n + m.amount, 0);
  assert.ok(get(g, 'austria').nationalIncome >= inTax('austria') + paid[0].amount);
  const lines = reportText(yearlyReport(g, 4, 'hungary')).join('\n');
  assert.match(lines, /austria protects us/);
  assert.match(lines, /fee to austria: .* paid/);
  assert.match(reportText(yearlyReport(g, 4, 'austria')).join('\n'), /we protect hungary: it paid/);
  assert.equal(get(g, 'austria').gdp > 0 && !JSON.stringify(g.calcLog.entries.filter((e) => e.rule === 'gdp' && e.subject === 'austria')).includes('fee'), true);
});

test('the relation of the two never falls below 50 while it lasts, whatever happens; afterwards it moves freely again', () => {
  const g = bound();
  relate(g, 'austria', 'germany', 50);
  relationsStage(g);
  assert.equal(g.relations['austria|hungary'], 50);
  assert.equal(g.relations['austria|germany'], 40);
  const e = g.calcLog.entries.find((x) => x.rule === 'relation' && x.note === 'austria and hungary');
  assert.equal(e?.result.vassalage, 50);
  relate(g, 'austria', 'hungary', 70);
  g.turn++;
  relationsStage(g);
  assert.equal(g.relations['austria|hungary'], 56);
  assert.equal(g.calcLog.entries.filter((x) => x.rule === 'relation' && x.note === 'austria and hungary').at(-1)?.result.vassalage, undefined);
  say(g, { austria: { cancel: ['hungary'] } });
  g.turn++;
  relationsStage(g);
  assert.ok(g.relations['austria|hungary'] < 50);
});

test('no war and no sanction between the two, and a vassal declares war on nobody', () => {
  const g = bound();
  assert.match(declare(g, 'austria', 'hungary'), /protects the other/);
  assert.match(declare(g, 'hungary', 'austria'), /protects the other/);
  assert.match(declare(g, 'hungary', 'romania'), /a vassal cannot declare war/);
  assert.equal(declareRefusal(g, 'austria', 'germany'), '');
  for (const [a, d] of [['austria', 'hungary'], ['hungary', 'austria']]) assert.match(sanctionStage(g, (id) => (id === a ? { impose: [d] } : null))[0].refusal, /protects the other/);
  assert.equal(sanctionStage(g, (id) => (id === 'hungary' ? { impose: ['romania'] } : null))[0].refusal, '', 'its other sanctions are its own');
});

test('protection: the protector joins at once, its alliance with the attacker ends, and an ending of the same year does not free it', () => {
  const g = bound();
  ally(g, 'austria', 'germany');
  ally(g, 'romania', 'hungary', 'trade');
  g.peaces['austria|romania'] = { first: 'austria', second: 'romania', left: 5, tribute: 0, missed: 0 } as never;
  assert.equal(declare(g, 'romania', 'hungary').includes('allies'), true);
  delete g.alliances['hungary|romania'];
  ally(g, 'austria', 'romania'); // the protector's own military ally attacks its vassal
  delete g.alliances['austria|germany'];
  arm(g, 'romania', 4000);
  // Romania must not ask Austria: it is a friend of Hungary.
  assert.equal(declare(g, 'romania', 'hungary'), '');
  const w = g.wars['romania|hungary'];
  assert.equal(helperOf(w), 'austria');
  assert.equal(allianceBetween(g, 'austria', 'romania'), null);
  assert.equal(peaceBetween(g, 'austria', 'romania'), null);
  say(g, { austria: { cancel: ['hungary'] } });
  assert.equal(protectorOf(g, 'hungary'), null);
  assert.equal(helperOf(w), 'austria', 'it still has to help in this war');
  assert.deepEqual(publicData(g, 'romania').wars[0].helper, 'austria');
  g.turn++;
  warOrderStage(g, (id) => (id === 'romania' ? { plan: 'fastAttack' } : null));
  battleStage(g);
  assert.ok(g.calcLog.entries.some((e) => e.rule === 'battleLosses' && e.subject === 'austria' && e.inputs.helper === 1));
  // The ally that attacks beside the attacker loses its alliance with the protector too.
  const two = bound();
  ally(two, 'romania', 'slovakia'); ally(two, 'slovakia', 'austria', 'trade');
  ask(two, { romania: { ask: 'hungary' } });
  two.turn++;
  ask(two, {});
  assert.equal(declare(two, 'romania', 'hungary'), '');
  assert.equal(supporterOf(two.wars['romania|hungary']), 'slovakia');
  assert.equal(allianceBetween(two, 'slovakia', 'austria'), null);
  const other = bound();
  assert.equal(declare(other, 'germany', 'austria'), '');
  assert.equal(helperOf(other.wars['germany|austria']), '', 'a vassal need not help its protector');
  // The page says what the war would mean, and the minister of the protector what has happened.
  const page = bound();
  const view = (id: string) => playerView(page, { id, orders: {}, refused: [], borders: null, emergencies: {} } as never);
  assert.match(view('romania')?.declareWarning.hungary ?? '', /protects it and must fight/);
  declare(page, 'romania', 'hungary');
  page.turn++;
  assert.ok(defenceEmergencies(page, 'austria').some((e) => e.what === 'allyAttacked' && e.ally === 'hungary'));
});

test('a protector can ask a vassal to attack with it: a no costs nothing, a yes means the common war, and it can also attack alone', () => {
  const g = bound();
  assert.equal(declareRefusal(g, 'austria', 'germany'), '', 'it need not ask');
  assert.match(ask(g, { austria: { ask: 'germany', vassal: 'romania' } })[0], /romania is not its vassal/);
  assert.match(ask(g, { hungary: { ask: 'romania', vassal: 'austria' } })[0], /a vassal cannot declare war/);
  assert.deepEqual(ask(g, { austria: { ask: 'germany', vassal: 'hungary' }, hungary: {} }), ['austria ask germany']);
  assert.match(declareRefusal(g, 'austria', 'germany'), /wait for the answer of its vassal hungary/);
  assert.equal(declareRefusal(g, 'austria', 'italy'), '', 'only this attack waits');
  g.turn++;
  const no = structuredClone(g);
  assert.deepEqual(ask(no, { hungary: { answer: false } }), ['hungary no germany']);
  assert.equal(protectorOf(no, 'hungary'), 'austria');
  assert.equal(declare(no, 'austria', 'germany'), '');
  assert.equal(supporterOf(no.wars['austria|germany']), '');
  assert.deepEqual(ask(g, { hungary: { answer: true } }), ['hungary yes germany']);
  assert.match(declareRefusal(g, 'austria', 'germany'), /came only this year/);
  g.turn++;
  const free = structuredClone(g);
  ally(free, 'austria', 'italy');
  assert.match(declareRefusal(free, 'austria', 'germany'), /must first ask its military ally italy/, 'a military ally comes first');
  assert.match(ask(free, { austria: { ask: 'germany', vassal: 'hungary' } })[0], /military ally italy must be asked/);
  const gone = structuredClone(g);
  say(gone, { hungary: { cancel: ['austria'] } });
  assert.equal(declare(gone, 'austria', 'germany'), '');
  assert.equal(supporterOf(gone.wars['austria|germany']), '', 'without the vassalage the yes counts for nothing');
  assert.equal(declare(g, 'austria', 'germany'), '');
  assert.equal(supporterOf(g.wars['austria|germany']), 'hungary');
  // It is not asked about a friend of its own.
  const h = bound();
  ally(h, 'hungary', 'slovakia', 'trade');
  assert.match(ask(h, { austria: { ask: 'slovakia', vassal: 'hungary' } })[0], /friend of slovakia/);
  assert.match(ask(h, { austria: { ask: 'hungary', vassal: 'hungary' } })[0], /./);
});

test('a new question to another vassal replaces the old one', () => {
  const g = bound();
  arm(g, 'slovakia', 10); relate(g, 'austria', 'slovakia', 80);
  say(g, { austria: offer('slovakia'), slovakia: wish() });
  ask(g, { austria: { ask: 'germany', vassal: 'hungary' }, hungary: {}, slovakia: {} });
  ask(g, { austria: { ask: 'italy', vassal: 'slovakia' }, hungary: {}, slovakia: {} });
  assert.deepEqual(Object.values(g.warQuestions).map((q) => [q.ally, q.target]), [['slovakia', 'italy']]);
});

test('the first use of atomic bombs ends its vassalages, on both sides; an answer to a strike does not', () => {
  for (const user of ['austria', 'hungary']) for (const first of [true, false]) {
    const g = bound();
    arm(g, 'romania', 4000); arm(g, user, 100, 2000, { bombers: 100 });
    assert.equal(declare(g, 'romania', 'hungary'), '');
    get(g, user).atomicBombs = 1;
    if (!first) { get(g, 'romania').atomicBombs = 1; arm(g, 'romania', 4000, 40300, { bombers: 100 }); get(g, user).retaliation = 1; }
    g.turn++;
    const refused = warOrderStage(g, (id) => (id === (first ? user : 'romania') ? { plan: 'strongDefence', bombs: { [first ? 'romania' : 'hungary']: 1 } } : null)).filter((r) => r.refusal !== '');
    assert.deepEqual(refused, []);
    battleStage(g);
    if (!first) assert.ok(Object.values(g.bombings).some((b) => b.by === user && b.answer));
    assert.equal(protectorOf(g, 'hungary'), first ? null : 'austria', `${user} ${first ? 'strikes first' : 'answers'}`);
  }
});

test('conquest: a conquered protector leaves its vassals free, a conquered vassal frees its protector', () => {
  for (const [loser, front] of [['austria', 'germany'], ['hungary', 'romania']]) {
    const g = bound();
    arm(g, 'slovakia', 10); relate(g, 'austria', 'slovakia', 80);
    say(g, { austria: offer('slovakia'), slovakia: wish() });
    assert.equal(declare(g, front, loser), '');
    g.wars[`${front}|${loser}`].front = 1;
    const calcs = calcSnapshot(g);
    g.calcLog.entries.length = 0;
    conquestStage(g);
    assert.equal(g.countries.some((c) => c.data.id === loser), false);
    assert.deepEqual(status(g), loser === 'austria' ? {} : { 'austria|slovakia': 2 });
    assert.deepEqual(checkCalcLog(calcs, g), []);
  }
});

test('peace of the protected country ends the war for the protector too', () => {
  const g = bound();
  declare(g, 'romania', 'hungary');
  makePeace(g, g.wars['romania|hungary'], null, 'world', 'test');
  assert.equal(Object.keys(g.wars).length, 0);
  assert.notEqual(peaceBetween(g, 'austria', 'romania'), null);
  assert.equal(protectorOf(g, 'hungary'), 'austria');
});

test('everybody knows who protects whom', () => {
  const g = bound();
  assert.deepEqual([publicData(g, 'hungary').protector, publicData(g, 'hungary').vassals], ['austria', []]);
  assert.deepEqual([publicData(g, 'austria').protector, publicData(g, 'austria').vassals], ['', ['hungary']]);
});
