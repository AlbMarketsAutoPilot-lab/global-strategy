// One attacker at a time, who gets the land, and what a war leaves behind (Phase 12 step 9b, sections 23, 45 and 48), rule by rule.
// A whole game against a separate model: wars-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { defenceReports } from '../src/game/generals.ts';
import { publicData } from '../src/game/knowledge.ts';
import { makePeace } from '../src/game/peace.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { settings } from '../src/game/settings.ts';
import { newGame, type GameState, type War } from '../src/game/state.ts';
import { moraleOf, moraleParts, oldestWar, willOf } from '../src/game/war-terms.ts';
import { battleStage, declareStage, warOrderStage } from '../src/game/wars.ts';
import { soldiersFor } from '../src/game/force-terms.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { capitalKm } from '../src/maps/distance.ts';
import { advice } from '../src/page/ministry.ts';
import { playerView } from '../src/page/view.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (x: number, y: number): void => assert.ok(Math.abs(x - y) < 1e-12, `${x}, expected ${y}`);
const world = (turn = 11): GameState => { const g = newGame(1); g.turn = turn; return g; };
const declare = (g: GameState, orders: Record<string, string>): Record<string, string> => Object.fromEntries(declareStage(g, (id) => orders[id] ?? null).map((r) => [r.countryId, r.refusal]));
/** A war that is on, without the declaration, so that a country can have several. */
const war = (g: GameState, attacker: string, defender: string, front = 0, sinceTurn = g.turn - 2, attacked = 1): War =>
  (g.wars[`${attacker}|${defender}`] = { attacker, defender, sinceTurn, status: 1, front, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked });
const levels = (g: GameState, id: string, land: number, air: number, sea = 0, space = 0): void => { Object.assign(get(g, id).research.level, { land, air, sea, space }); get(g, id).science = land + air + sea + space; };
const levelsOf = (g: GameState, id: string): number[] => { const l = get(g, id).research.level; return [l.land ?? 0, l.air ?? 0, l.sea ?? 0, l.space ?? 0]; };
const end = (g: GameState): GameState => { const log = calcSnapshot(g); conquestStage(g); assert.deepEqual(checkCalcLog(log, g), []); return g; };
const sore = (g: GameState, id: string): number => get(g, id).defeatYears;
const view = (g: GameState, id: string) => playerView(g, { id, orders: {} as never, refused: [] }) as NonNullable<ReturnType<typeof playerView>>;

test('only one country can attack another at a time; a country that attacks somebody can be attacked itself', () => {
  const g = world();
  assert.deepEqual(declare(g, { germany: 'austria' }), { germany: '' });
  g.turn = 12;
  assert.deepEqual(declare(g, { italy: 'austria' }), { italy: 'austria is already attacked by germany' });
  assert.deepEqual(Object.keys(g.wars), ['germany|austria']);
  assert.equal(sore(end(g), 'italy'), 0, 'no war, no defeat');
  assert.deepEqual(declare(g, { poland: 'germany' }), { poland: '' }, 'an attacker is not protected');
  assert.deepEqual(declare(g, { austria: 'italy' }), { austria: '' }, 'an attacked country may attack');
  makePeace(g, g.wars['germany|austria'], null, 'austria', 'test');
  assert.deepEqual(declare(g, { hungary: 'austria' }), { hungary: '' }, 'when that war is over');
});

test('two declare war on the same country in one year: the nearest capital is first, whatever the order of the countries', () => {
  assert.ok(capitalKm('germany', 'austria') < capitalKm('italy', 'austria'));
  near(capitalKm('italy', 'austria'), capitalKm('austria', 'italy'));
  for (const turn of [false, true]) {
    const g = world();
    if (turn) g.countries.reverse();
    assert.deepEqual(declare(g, { italy: 'austria', germany: 'austria' }), { germany: '', italy: 'austria is already attacked by germany' });
    assert.deepEqual(Object.keys(g.wars), ['germany|austria']);
  }
  // A nearer one that may not attack does not keep the other away.
  const g = world();
  makePeace(g, war(g, 'germany', 'austria'), null, 'austria', 'test');
  assert.equal(declare(g, { italy: 'austria', germany: 'austria' }).italy, '');
});

test('a fallen country goes to the enemy of its oldest war, whoever holds the land', () => {
  const g = world(15);
  war(g, 'austria', 'italy', 0, 12); war(g, 'germany', 'austria', 1, 13);
  assert.equal(oldestWar(g, 'austria')?.defender, 'italy');
  end(g);
  assert.equal(g.conquered.austria.by, 'italy', 'it had attacked Italy first, which holds nothing');
  assert.deepEqual(['germany', 'austria', 'italy'].map((id) => g.countries.find((c) => c.data.id === id)?.defeatYears), [10, undefined, 0]);
  // When the oldest war is over, the next one counts.
  const h = world(15);
  war(h, 'austria', 'italy', 0, 12); war(h, 'germany', 'austria', 1, 13);
  makePeace(h, h.wars['austria|italy'], null, 'italy', 'test');
  end(h);
  assert.equal(h.conquered.austria.by, 'germany');
  assert.equal(sore(h, 'germany'), 0);
  // Two wars of the same year: the nearer capital, in both orders.
  for (const first of ['italy', 'germany']) {
    const x = world(15);
    for (const id of [first, first === 'italy' ? 'germany' : 'italy']) war(x, id, 'austria', id === 'italy' ? 0.9 : 0.1, 12);
    assert.equal(end(x).conquered.austria.by, 'germany');
  }
});

test('an attacker wins only with the land or a tribute; everything else is a defeat', () => {
  const ending = (how: (g: GameState, w: War) => void, front = 0.5, attacked = 1): GameState => { const g = world(15); const w = war(g, 'germany', 'austria', front, 13, attacked); how(g, w); return end(g); };
  const peace = (payer: string | null) => (g: GameState, w: War): void => { const log = calcSnapshot(g); makePeace(g, w, payer, 'austria', 'test'); assert.deepEqual(checkCalcLog(log, g), []); };
  assert.equal(sore(ending(peace('austria')), 'germany'), 0, 'a tribute');
  assert.equal(sore(ending(() => {}, 1), 'germany'), 0, 'the country');
  assert.equal(sore(ending(() => {}), 'germany'), 0, 'the war goes on');
  assert.equal(sore(ending(peace(null)), 'germany'), 10, 'peace without tribute, also with half of the country');
  assert.equal(sore(ending(peace(null), 0, 0), 'germany'), 10, 'peace before the first battle');
  assert.equal(sore(ending(peace('germany'), -0.5), 'germany'), 10, 'it pays itself');
  for (const payer of [null, 'austria', 'germany']) assert.equal(sore(ending(peace(payer)), 'austria'), 0, 'the attacked country never has less morale');
  // A lender takes the country first: a defeat, unless the attacker is the lender.
  const debt = (lender: string) => ending((g) => {
    g.loans[`${lender}|austria`] = { lender, borrower: 'austria', amount: 100, offeredBy: lender, offeredTurn: 5, status: 3, owed: 100, interest: 0, missed: 3 };
    get(g, 'austria').debt += 100;
    g.ledger.outside['outside.credit.debt'] = (g.ledger.outside['outside.credit.debt'] ?? 0) - 100;
  });
  assert.deepEqual([debt('italy').conquered.austria.by, sore(debt('italy'), 'germany')], ['italy', 10]);
  assert.deepEqual([debt('germany').conquered.austria.by, sore(debt('germany'), 'germany')], ['germany', 0]);
  // An army that gives up.
  const g = world(20);
  war(g, 'germany', 'austria', -0.1, 13);
  get(g, 'germany').warYears = 15;
  battleStage(g);
  assert.equal(g.calcLog.entries.filter((e) => e.rule === 'armyGivesUp').length, 1);
  assert.equal(sore(end(g), 'germany'), 10);
});

test('ten full years with 10 points less morale, everywhere; they start again and never add up, and a conqueror does not take them over', () => {
  const g = world(15);
  makePeace(g, war(g, 'germany', 'austria'), null, 'austria', 'test');
  end(g);
  const all: number[] = [];
  for (let y = 1; y <= 11; y++) { g.turn++; all.push(0 - moraleParts(get(g, 'germany'), false, settings).defeat); end(g); }
  assert.deepEqual(all, [...Array<number>(10).fill(0.1), 0]);
  const c = { research: { level: {}, points: {}, share: {} }, happiness: 20, warYears: 0, system: 'autocracy' as const };
  const [hurt, well] = [1, 0].map((defeatYears) => moraleParts({ ...c, defeatYears }, false, settings));
  near(moraleOf(well, settings) - moraleOf(hurt, settings), 0.1);
  near(willOf(well) - willOf(hurt), 0.1);
  // Again: ten years from now; a won war changes nothing.
  get(g, 'germany').defeatYears = 4;
  makePeace(g, war(g, 'germany', 'poland'), 'poland', 'poland', 'test');
  assert.equal(sore(end(g), 'germany'), 3, 'a tribute from another country does not end them');
  makePeace(g, war(g, 'germany', 'denmark'), null, 'denmark', 'test'); makePeace(g, war(g, 'germany', 'netherlands'), null, 'netherlands', 'test');
  assert.equal(sore(end(g), 'germany'), 10, 'two at once are still ten years');
  war(g, 'france', 'germany', 1);
  assert.equal(sore(end(g), 'france'), 0);
  // In a battle: the attacker at home and abroad, and a helper.
  const h = world(15);
  Object.assign(war(h, 'germany', 'austria'), { helper: 'italy', helping: 1 });
  for (const id of ['germany', 'austria', 'italy']) { const x = get(h, id); x.forces.ground = 3000; x.military = 3000; x.jobs.unskilled.services -= soldiersFor(x.forces, settings); x.jobs.unskilled.military = soldiersFor(x.forces, settings); }
  get(h, 'germany').defeatYears = 1; get(h, 'italy').defeatYears = 9;
  warOrderStage(h, (id) => (id === 'germany' ? { plan: 'fastAttack' } : null));
  battleStage(h);
  assert.deepEqual(Object.fromEntries(h.calcLog.entries.filter((e) => e.rule === 'battleLosses').map((e) => [e.subject, e.inputs.moraleDefeat])), { germany: -0.1, austria: 0, italy: -0.1 });
});

test('the attacked country that was not beaten learns one level, only where the attacker is ahead and only after a real attack', () => {
  const lesson = (a: number[], d: number[], attacker = 'germany', defender = 'austria', how: (g: GameState, w: War) => void = (g, w) => { makePeace(g, w, null, defender, 'test'); }, attacked = 1): GameState => {
    const g = world(15);
    levels(g, attacker, a[0], a[1], a[2], a[3]); levels(g, defender, d[0], d[1], d[2], d[3]);
    Object.assign(get(g, defender).research.points, { land: 7, air: 7, sea: 7 });
    how(g, war(g, attacker, defender, 0, 13, attacked));
    return end(g);
  };
  const g = lesson([5, 3, 9, 9], [2, 3, 1, 1]);
  assert.deepEqual(levelsOf(g, 'austria'), [3, 3, 1, 1], 'Land only: equal in Air, no sea war, never Space');
  assert.deepEqual([get(g, 'austria').science, get(g, 'austria').research.points.land ?? 0, get(g, 'austria').research.points.air], [8, 0, 7]);
  assert.deepEqual(levelsOf(g, 'germany'), [5, 3, 9, 9]);
  assert.deepEqual(levelsOf(lesson([5, 4, 3, 0], [4, 5, 1, 0], 'uk', 'norway'), 'norway'), [5, 5, 2, 0], 'Sea after a war across the sea');
  assert.deepEqual(levelsOf(lesson([5, 5, 0, 0], [1, 1, 0, 0], 'germany', 'austria', undefined, 0), 'austria'), [1, 1, 0, 0], 'the army never attacked');
  assert.deepEqual(levelsOf(lesson([5, 5, 0, 0], [1, 1, 0, 0], 'germany', 'austria', (x, w) => { makePeace(x, w, 'austria', 'austria', 'test'); }), 'austria'), [1, 1, 0, 0], 'it pays a tribute');
  assert.deepEqual(levelsOf(lesson([5, 5, 0, 0], [1, 1, 0, 0], 'germany', 'austria', (_x, w) => { w.front = -1; }), 'austria'), [2, 2, 0, 0], 'the attacker is conquered');
  // Helpers learn nothing.
  const h = lesson([5, 5, 0, 0], [1, 1, 0, 0], 'germany', 'austria', (x, w) => { Object.assign(w, { helper: 'italy', helping: 1 }); makePeace(x, w, null, 'austria', 'test'); });
  assert.deepEqual([levelsOf(h, 'austria'), levelsOf(h, 'italy')], [[2, 2, 0, 0], [0, 0, 0, 0]]);
  // Only a battle in which the attacker attacks counts.
  for (const [plan, front, expected] of [['fastAttack', 0, 1], ['strongDefence', 0, 0], ['fastAttack', -0.3, 0]] as const) {
    const x = world(15);
    war(x, 'germany', 'austria', front, 13, 0);
    for (const id of ['germany', 'austria']) { const c = get(x, id); c.forces.ground = 3000; c.military = 3000; c.jobs.unskilled.services -= 30000; c.jobs.unskilled.military = 30000; }
    warOrderStage(x, (id) => (id === 'germany' ? { plan } : { plan: 'fastAttack' }));
    battleStage(x);
    assert.equal(x.wars['germany|austria'].attacked, expected, `${plan} ${front}`);
  }
});

test('everybody knows who lost a war; the new levels are only in the own report', () => {
  const g = world(15);
  levels(g, 'germany', 5, 5); levels(g, 'austria', 1, 1);
  makePeace(g, war(g, 'germany', 'austria'), null, 'austria', 'test');
  end(g);
  assert.deepEqual([publicData(g, 'germany').defeatYears, publicData(g, 'austria').defeatYears], [10, 0]);
  const [lost, learned] = ['germany', 'austria'].map((id) => yearlyReport(g, 15, id));
  assert.deepEqual([lost.defeat, lost.lessons], [{ against: ['austria'], years: 10 }, []]);
  assert.deepEqual([learned.defeat, learned.lessons], [{ against: [], years: 0 }, [{ from: 'germany', levels: { land: 2, air: 2 } }]]);
  assert.ok(reportText(lost).some((l) => l.includes('we lost the attack on austria')));
  assert.ok(reportText(learned).some((l) => l.includes('learned from the attack by germany: land level 2, air level 2')));
  assert.ok(!JSON.stringify(publicData(g, 'austria')).includes('level'));
});

test('the minister: who would get the land, and what a peace without tribute means', () => {
  const g = world(15);
  war(g, 'austria', 'italy', 0, 12); war(g, 'germany', 'austria', 0.6, 13);
  const v = view(g, 'slovakia');
  assert.equal(v.landGoesTo.austria, 'italy');
  assert.match(v.declareWarning.austria, /Italy is in an older war with it and would get the whole country/);
  assert.equal(view(g, 'france').landGoesTo.netherlands, undefined, 'at peace');
  assert.equal(view(g, 'germany').landGoesTo.austria, undefined, 'we are in this war already');
  assert.equal(v.declare.austria, 'austria is already attacked by germany');
  g.wars['germany|austria'].attacker = 'germany';
  const says = (id: string): string => defenceReports(g, id).flatMap((r) => advice(r, view(g, id), (x) => x)).join('\n');
  g.turn = 16;
  assert.match(says('germany'), /italy is in the older war with austria and would get the whole country. We cannot get its land, only a tribute/);
  assert.match(says('germany'), /We declared this war. If it ends without a tribute for us, it is a defeat: 10% less morale for 10 years/);
  assert.match(says('germany'), /Propose withdrawal for a tribute/, 'instead of waiting for the capital');
  assert.ok(!says('italy').includes('declared this war') && !says('italy').includes('older war'));
  assert.match(says('austria'), /without their country or a tribute/);
  // Close to the capital he waits for it only if the country will be ours; and an enemy that lost a war is known to be weaker.
  const close = (older: boolean, enemyLost = 0, front = 0.95): ReturnType<typeof defenceReports>[number] => {
    const x = world(15);
    if (older) war(x, 'austria', 'italy', 0, 12);
    war(x, 'germany', 'austria', 0.95, 13);
    for (const [id, n] of [['germany', front > 0.9 ? 30000 : 11000], ['austria', 6000]] as const) { const c = get(x, id); c.forces.ground = n; c.military = n; c.jobs.unskilled.services -= 10 * n; c.jobs.unskilled.military = 10 * n; }
    warOrderStage(x, (id) => ({ plan: id === 'germany' ? 'fastAttack' : 'strongDefence' }));
    battleStage(x);
    x.wars['germany|austria'].front = front;
    x.turn = 16;
    get(x, 'austria').defeatYears = enemyLost;
    get(x, 'germany').stocks.oilKbd = 1e9; // the attack of next year has its oil
    return defenceReports(x, 'germany')[0];
  };
  assert.deepEqual([close(false).advice?.peace, close(true).advice?.peace], [null, 'askTribute']);
  const gain = (r: ReturnType<typeof defenceReports>[number]): number => r.outlook.find((o) => o.plan === 'fastAttack')?.gain ?? 0;
  assert.ok(gain(close(false, 5, 0.3)) > gain(close(false, 0, 0.3)) + 0.001, `${gain(close(false, 5, 0.3))} and ${gain(close(false, 0, 0.3))}`);
});
