// Allies support an attack (Phase 12 step 9c, section 48): the question before the war, the answer, the common war to its end, and who can know of it.
// Germany wants to attack Austria, its military ally is Italy; Austria's military ally is Hungary. The battles themselves are checked in wars-game.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allyOf, type AllianceType } from '../src/game/alliance-terms.ts';
import { calcSnapshot, calculate } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { defenceEmergencies, defenceReports } from '../src/game/generals.ts';
import { partnerTroops, publicData, reportOn, secretNumbers } from '../src/game/knowledge.ts';
import { makePeace, peaceStage } from '../src/game/peace.ts';
import { peaceBetween } from '../src/game/peace-terms.ts';
import { questionOf, sideBySide } from '../src/game/question-terms.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { blocked } from '../src/game/sanctions.ts';
import { spyingStage } from '../src/game/spying.ts';
import { newGame, type GameState, type War } from '../src/game/state.ts';
import { atWar, enemiesOf, frontsOf, lastStand } from '../src/game/war-terms.ts';
import { nextTurn } from '../src/game/turn.ts';
import { questionStage, type QuestionOrder } from '../src/game/war-questions.ts';
import { oilNextYear } from '../src/game/supplies.ts';
import { battleStage, declareStage, warOrderStage, type WarOrder } from '../src/game/wars.ts';
import type { CountryState, ForceKey } from '../src/game/world-turn1.ts';
import { playerView, warViews } from '../src/page/view.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const each = { ground: 10, bombers: 3, drones: 3, airDefence: 3, destroyers: 3, battleships: 6, carriers: 6 };
function arm(g: GameState, id: string, forces: Partial<Record<ForceKey, number>>): void {
  const c = get(g, id);
  Object.assign(c.forces, { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, forces);
  c.military = Object.values(c.forces).reduce((n, x) => n + x, 0);
  const need = Object.entries(c.forces).reduce((n, [k, x]) => n + x * each[k as ForceKey], 0);
  c.jobs.unskilled.services -= need - c.jobs.unskilled.military;
  c.jobs.unskilled.military = need;
}
function relate(g: GameState, a: string, b: string, r: number): void { g.relations[[a, b].sort().join('|')] = r; }
function ally(g: GameState, a: string, b: string, type: AllianceType = 'military'): void {
  g.alliances[[a, b].sort().join('|')] = { type, status: 2, proposedBy: a, proposedTurn: g.turn, ends: 99, renewal: 0 };
  relate(g, a, b, 60);
}
const world = (turn = 20): GameState => {
  const g = newGame(1);
  g.turn = turn;
  ally(g, 'germany', 'italy');
  for (const c of g.countries) c.stocks.oilKbd = 1e9;
  return g;
};
const say = (g: GameState, orders: Record<string, QuestionOrder>): string[] => questionStage(g, (id) => orders[id] ?? null).map((r) => `${r.countryId} ${r.what} ${r.target}${r.refusal === '' ? '' : `: ${r.refusal}`}`);
const declare = (g: GameState, from = 'germany', to = 'austria'): string => declareStage(g, (id) => (id === from ? to : null))[0].refusal;
const status = (g: GameState): (number | undefined)[] => Object.values(g.warQuestions).map((q) => q.status);
/** Germany and Italy at war with Austria since last year. */
function together(forces: Record<string, Partial<Record<ForceKey, number>>> = {}, hungary = false): GameState {
  const g = world();
  if (hungary) ally(g, 'austria', 'hungary');
  assert.deepEqual(say(g, { germany: { ask: 'austria' } }), ['germany ask austria', 'italy yes austria']);
  g.turn++;
  assert.deepEqual(say(g, {}), []);
  assert.equal(declare(g), '');
  g.turn++;
  for (const [id, f] of Object.entries(forces)) arm(g, id, f);
  return g;
}
const war = (g: GameState): War => g.wars['germany|austria'];

test('no war before the ally has answered: ask, answer, and the war at the earliest in the year after the answer', () => {
  const g = world();
  assert.equal(declare(g), 'it must first ask its military ally italy');
  // A person answers the next year.
  assert.deepEqual(say(g, { germany: { ask: 'austria' }, italy: {} }), ['germany ask austria']);
  assert.equal(declare(g), 'it must wait for the answer of its military ally italy');
  g.turn++;
  assert.deepEqual(say(g, { italy: { answer: true } }), ['italy yes austria']);
  assert.match(declare(g), /the answer of italy came only this year/);
  g.turn++;
  say(g, {});
  assert.equal(declare(g, 'germany', 'poland'), 'it must first ask its military ally italy', 'the yes is only for Austria');
  assert.equal(declare(g), '');
  assert.deepEqual([war(g).supporter, war(g).supporting, status(g)], ['italy', 1, []], 'the question is over with the war');
  // Whoever has no Military alliance asks nobody.
  const h = newGame(1);
  h.turn = 20;
  ally(h, 'germany', 'italy', 'trade');
  assert.equal(declare(h), '');
  assert.equal(war(h).supporter, '');
});

test('a no, also no answer, ends only the Military alliance and never blocks the attack', () => {
  for (const italy of [{ answer: false }, {}]) {
    const g = world();
    say(g, { germany: { ask: 'austria' }, italy: {} });
    g.turn++;
    assert.deepEqual(say(g, { italy }), ['italy no austria']);
    assert.equal(allyOf(g, 'germany', 'military'), null);
    assert.match(declare(g), /came only this year/);
    g.turn++;
    say(g, {});
    assert.deepEqual(status(g), [], 'the no is forgotten the next year');
    assert.equal(declare(g), '');
    assert.equal(war(g).supporter, '');
    assert.equal(atWar(g, 'italy', 'austria'), false);
  }
});

test('a friend of the target is not asked, the alliance stays, and the country can attack alone', () => {
  const ties: ((g: GameState) => void)[] = [
    (g) => ally(g, 'italy', 'austria', 'trade'),
    (g) => { g.peaces['austria|italy'] = { first: 'austria', second: 'italy', tribute: 0, sinceTurn: 15, left: 5, missed: 0 }; },
  ];
  for (const tie of ties) {
    const g = world();
    tie(g);
    assert.deepEqual(say(g, { germany: { ask: 'austria' } }), ['germany ask austria: italy is a friend of austria: it is not asked']);
    assert.equal(declare(g), '');
    assert.equal(war(g).supporter, '');
    assert.equal(allyOf(g, 'germany', 'military'), 'italy');
    // A yes is worth nothing any more once the ally became a friend of the target.
    const h = world();
    say(h, { germany: { ask: 'austria' } });
    assert.deepEqual(status(h), [2]);
    tie(h);
    h.turn++;
    say(h, {});
    assert.deepEqual(status(h), []);
    assert.equal(declare(h), '');
    assert.equal(war(h).supporter, '');
  }
});

test('a yes has no time limit; it ends with the alliance, or when another war is asked about', () => {
  const g = world();
  say(g, { germany: { ask: 'austria' } });
  for (let i = 0; i < 6; i++) { g.turn++; say(g, {}); }
  assert.deepEqual(status(g), [2]);
  relate(g, 'italy', 'poland', 90);
  assert.deepEqual(say(g, { germany: { ask: 'poland' }, italy: {} }), ['germany ask poland']);
  assert.equal(questionOf(g, 'germany')?.target, 'poland');
  assert.equal(declare(g), 'it must first ask its military ally italy');
  const h = world();
  say(h, { germany: { ask: 'austria' } });
  h.alliances = {};
  h.turn++;
  say(h, {});
  assert.deepEqual(status(h), []);
});

test('countries without their own orders say yes only if they like the asker more than the target; they never ask', () => {
  for (const [liked, answer] of [[59, 'yes'], [60, 'no'], [61, 'no']] as const) {
    const g = world();
    relate(g, 'austria', 'italy', liked);
    assert.deepEqual(say(g, { germany: { ask: 'austria' } }), ['germany ask austria', `italy ${answer} austria`]);
  }
  const g = world();
  assert.deepEqual(say(g, {}), []);
  assert.equal(g.calcLog.entries.length, 0, 'nothing is logged without a question');
});

test('impossible questions and answers are refused with a reason', () => {
  const g = world();
  const ask = (target: string, asker = 'germany'): string => say(g, { [asker]: { ask: target }, italy: {} })[0].replace(/^.*?: /, '');
  assert.equal(ask('china'), 'only a neighbour can be attacked');
  assert.equal(ask('austria', 'spain'), 'only a neighbour can be attacked');
  assert.equal(ask('france', 'spain'), 'it has no military ally');
  const h = world();
  say(h, { germany: { ask: 'austria' } });
  assert.deepEqual(say(h, { germany: { ask: 'austria' }, italy: { answer: true } }), ['germany ask austria: italy has already said yes', 'italy yes : nobody has asked']);
  const early = world(9);
  assert.match(say(early, { germany: { ask: 'austria' } })[0], /: /, 'only a war that could be declared now');
});

test('allies who ask each other: after the no of one of them the other question is over too', () => {
  const g = world();
  say(g, { germany: { ask: 'austria' }, italy: { ask: 'france' } });
  assert.deepEqual(status(g), [1, 1]);
  g.turn++;
  assert.deepEqual(say(g, { germany: { answer: true }, italy: { answer: false } }), ['italy no austria']);
  assert.deepEqual(status(g), [3]);
});

test('from the declaration on the ally is an enemy of the whole other side: no trade, no alliances with its allies; a peace with the helper is over', () => {
  const g = world();
  ally(g, 'austria', 'hungary');
  ally(g, 'austria', 'slovakia', 'trade');
  ally(g, 'italy', 'slovakia', 'research');
  g.peaces['hungary|italy'] = { first: 'hungary', second: 'italy', tribute: 1, sinceTurn: 15, left: 5, missed: 2 };
  say(g, { germany: { ask: 'austria' } });
  g.turn++;
  assert.equal(declare(g), '');
  assert.deepEqual([war(g).helper, war(g).supporter], ['hungary', 'italy']);
  for (const [a, b] of [['germany', 'austria'], ['germany', 'hungary'], ['italy', 'austria'], ['italy', 'hungary']]) assert.ok(atWar(g, a, b) && blocked(g, get(g, a), get(g, b)), `${a} ${b}`);
  assert.equal(atWar(g, 'germany', 'italy'), false);
  assert.equal(peaceBetween(g, 'hungary', 'italy'), null);
  assert.equal(allyOf(g, 'italy', 'research'), null);
  assert.equal(allyOf(g, 'austria', 'trade'), 'slovakia');
  assert.equal(allyOf(g, 'germany', 'military'), 'italy');
  g.alliances = {};
  assert.ok(sideBySide(g, 'italy', 'germany') && sideBySide(g, 'austria', 'hungary') && !sideBySide(g, 'italy', 'hungary'));
  assert.equal(declare(g, 'hungary', 'austria'), 'they fight side by side in a war');
});

test('the attacker leads: its plan and shares count for both, the ally sends at least half of its army and cannot order an attack', () => {
  const g = together({ germany: { ground: 1000 }, italy: { ground: 4000 }, austria: { ground: 1000 } });
  const order = (orders: Record<string, WarOrder>): Record<string, string> => Object.fromEntries(warOrderStage(g, (id) => orders[id] ?? null).map((r) => [r.countryId, r.refusal]));
  const front = (o: object): string => order({ italy: { plan: 'strongDefence', fronts: { 'germany|austria': o } } }).italy;
  assert.equal(front({ plan: 'fastAttack' }), 'germany chooses the plan of its war');
  assert.equal(front({ attack: { ground: 1 } }), 'germany decides what attacks in its war');
  assert.equal(front({ army: 0.4 }), 'whoever fights beside an ally must send at least 50% of its forces');
  assert.equal(front({ army: 0.75 }), '');
  order({ germany: { plan: 'fastAttack', attack: { ground: 0.5 } }, italy: { plan: 'strongDefence' } });
  battleStage(g);
  const sent = (id: string): number | undefined => g.calcLog.entries.find((e) => e.rule === 'battleLosses' && e.subject === id)?.inputs.ground;
  assert.deepEqual(['germany', 'italy'].map(sent), [500, 1000], 'half of the army, and of it the share that the attacker orders');
  assert.deepEqual([get(g, 'germany').warYears, get(g, 'italy').warYears], [1, 1]);
  // With a strong defence nobody goes, and then only the attacker gets tired.
  const h = together({ germany: { ground: 1000 }, italy: { ground: 4000 }, austria: { ground: 1000 } });
  battleStage(h);
  assert.equal(h.calcLog.entries.some((e) => e.rule === 'battleLosses'), false);
  assert.deepEqual([get(h, 'germany').warYears, get(h, 'italy').warYears], [1, 0]);
  // The ally goes also when the attacker has no army.
  const alone = together({ italy: { ground: 4000 }, austria: { ground: 100 } });
  warOrderStage(alone, (id) => (id === 'germany' ? { plan: 'fastAttack' } : null));
  battleStage(alone);
  assert.ok(war(alone).front > 0);
  assert.equal(war(alone).attacked, 1);
});

test('nobody leaves early: a tired ally fights on; both lose together and both have less morale, and nobody of them learns', () => {
  const g = together({ germany: { ground: 3000 }, italy: { ground: 3000 }, austria: { ground: 100 } }, true);
  get(g, 'italy').warYears = 15;
  get(g, 'germany').research.level.land = 3;
  get(g, 'italy').research.level.land = 9;
  warOrderStage(g, (id) => (id === 'germany' ? { plan: 'fastAttack' } : null));
  battleStage(g);
  assert.equal(war(g).supporting, 1);
  assert.equal(peaceStage(g, (id) => (id === 'italy' ? { offer: [{ to: 'austria', tribute: false }] } : null))[0].refusal, 'only the attacker and the attacked country decide on peace, not their allies');
  makePeace(g, war(g), null, 'austria', 'test');
  conquestStage(g);
  assert.deepEqual(['germany', 'italy', 'austria', 'hungary'].map((id) => get(g, id).defeatYears), [10, 10, 0, 0]);
  assert.equal(get(g, 'austria').research.level.land, 1, 'it learns one level from the attacker');
  for (const [a, b] of [['germany', 'austria'], ['germany', 'hungary'], ['italy', 'austria'], ['italy', 'hungary']]) assert.equal(peaceBetween(g, a, b)?.left, 10, `${a} ${b}`);
  assert.equal(get(g, 'italy').warPlan, 0);
  assert.equal(allyOf(g, 'germany', 'military'), 'italy', 'the alliance goes on');
  g.turn++;
  assert.match(reportText(yearlyReport(g, g.turn - 1, 'italy')).join('\n'), /we lost the attack on austria/);
});

test('both win together: with a tribute, or when the capital falls; only the attacker gets the tribute and the land', () => {
  const paid = together();
  war(paid).front = 0.6;
  makePeace(paid, war(paid), 'austria', 'austria', 'test');
  conquestStage(paid);
  assert.deepEqual([peaceBetween(paid, 'germany', 'austria')?.tribute, peaceBetween(paid, 'italy', 'austria')?.tribute], [paid.peaces['austria|germany']?.tribute ?? 0, 0]);
  assert.deepEqual(['germany', 'italy'].map((id) => get(paid, id).defeatYears), [0, 0]);
  const g = together({}, true);
  war(g).front = 1;
  conquestStage(g);
  assert.equal(g.conquered.austria.by, 'germany');
  assert.deepEqual(['germany', 'italy'].map((id) => get(g, id).defeatYears), [0, 0]);
  assert.equal(peaceBetween(g, 'italy', 'hungary')?.left, 10);
  assert.equal(frontsOf(g, 'italy').length, 0);
  // If the ally itself is conquered in another war, the attacker fights on alone; if the attacker is, the war is over for both.
  const x = together();
  x.wars['france|italy'] = { ...war(x), attacker: 'france', defender: 'italy', supporter: '', supporting: 0, front: 1 };
  conquestStage(x);
  assert.deepEqual([x.conquered.italy.by, war(x).supporting], ['france', 0]);
  const y = together();
  war(y).front = -1;
  conquestStage(y);
  assert.equal(y.conquered.germany.by, 'austria');
  assert.deepEqual([frontsOf(y, 'italy').length, get(y, 'italy').defeatYears], [0, 10]);
});

test('the last stand counts against both attackers; a first strike of the attacker does not send its ally home', () => {
  const g = together({ germany: { ground: 100, bombers: 100 }, italy: { ground: 100, bombers: 100 }, austria: { ground: 100, bombers: 100 } });
  war(g).front = 0.8;
  assert.deepEqual([lastStand(g, 'austria', 'germany'), lastStand(g, 'austria', 'italy'), lastStand(g, 'italy'), lastStand(g, 'germany')], [true, true, false, false]);
  for (const id of ['germany', 'italy', 'austria']) Object.assign(get(g, id), { atomicBombs: 3, retaliation: 2 });
  warOrderStage(g, (id) => (id === 'austria' ? { plan: 'strongDefence', bombs: { italy: 1 } } : null));
  battleStage(g);
  assert.deepEqual(Object.values(g.bombings).map((b) => `${b.by} ${b.target} ${b.launched} ${b.answer}`).sort(), ['austria italy 1 false', 'germany austria 2 true', 'italy austria 2 true']);
  assert.ok(Object.values(g.bombings).every((b) => get(g, b.by).embargoUntil === 0), 'no price for the last stand and the answers');
  const h = together({ germany: { ground: 100, bombers: 100 }, italy: { ground: 100, bombers: 100 }, austria: { ground: 100, bombers: 100 } });
  get(h, 'germany').atomicBombs = 1;
  warOrderStage(h, (id) => (id === 'germany' ? { plan: 'strongDefence', bombs: { austria: 1 } } : null));
  battleStage(h);
  assert.equal(war(h).supporting, 1);
  assert.equal(allyOf(h, 'germany', 'military'), null);
});

test('spies: only the target can learn of the question, only with spies stronger than the counter-spying, and its minister warns', () => {
  const warned = (g: GameState, id: string): unknown[] => defenceEmergencies(g, id).filter((e) => e.what === 'attackPlanned').map((e) => [e.about, e.ally]);
  for (const [spied, spy, power, seen] of [['germany', 'austria', 10, true], ['italy', 'austria', 10, true], ['germany', 'austria', 1, false], ['germany', 'poland', 10, false]] as const) {
    const g = world();
    say(g, { germany: { ask: 'austria' }, italy: {} });
    for (const c of g.countries) { c.budget.spying = c.data.id === spy ? power * 1e6 : c.data.id === spied ? 5e6 : 0; c.money = 1e9; c.spyingShares = {}; }
    get(g, spy).spyingShares = { [spied]: 1 };
    spyingStage(g);
    const report = reportOn(g, spy, spied);
    assert.deepEqual(report?.questions ?? [], seen ? [{ asker: 'germany', ally: 'italy', target: spy, answer: 'open' }] : [], `${spy} ${spied} ${power}`);
    assert.equal(report !== null, power === 10);
    g.turn++;
    assert.deepEqual(warned(g, spy), seen ? [['germany', 'italy']] : []);
    assert.deepEqual(warned(g, spy === 'austria' ? 'poland' : 'austria'), []);
    assert.ok(!JSON.stringify(publicData(g, 'germany')).includes('question'));
  }
  const g = world();
  say(g, { germany: { ask: 'austria' } });
  assert.equal(secretNumbers(g, get(g, 'germany'), 'austria')['question.germany|italy'], 2, 'with the answer');
});

test('what everybody knows, what partners see of each other, and the reports', () => {
  const g = together({ germany: { ground: 3000 }, italy: { ground: 4000 }, austria: { ground: 2000 } });
  assert.equal(publicData(g, 'austria').wars[0].supporter, 'italy');
  assert.deepEqual(publicData(g, 'italy').helps, [{ country: 'germany', against: 'austria', sinceTurn: 21, attacks: true }]);
  assert.equal(partnerTroops(g, 'germany', war(g))?.id, 'italy');
  assert.deepEqual(partnerTroops(g, 'italy', war(g)), { id: 'germany', forces: { ...get(g, 'germany').forces } });
  assert.equal(partnerTroops(g, 'austria', war(g)), null);
  warOrderStage(g, (id) => (id === 'germany' ? { plan: 'fastAttack' } : null));
  battleStage(g);
  g.turn++;
  const [us, it, at] = ['germany', 'italy', 'austria'].map((id) => yearlyReport(g, 22, id).wars[0]);
  assert.deepEqual([us.helps, us.supporter, us.partner?.fought.ground], ['', 'italy', 2000]);
  assert.deepEqual([it.helps, it.supporter, it.partner?.fought.ground, it.battle?.won], ['germany', 'italy', 3000, true]);
  assert.deepEqual([at.supporter, at.partner], ['italy', null]);
  assert.match(reportText(yearlyReport(g, 22, 'italy')).join('\n'), /we attack austria together with germany/);
  assert.match(reportText(yearlyReport(g, 22, 'austria')).join('\n'), /italy attacks us together with germany/);
  assert.deepEqual(defenceReports(g, 'italy').map((r) => [r.war.enemy, r.war.helps, r.landGoesTo]), [['austria', 'germany', '']]);
  assert.deepEqual(defenceEmergencies(g, 'italy').filter((e) => e.what === 'allyAttacked' || e.what === 'declared'), []);
  const [side] = [warViews(g, 'germany')[0].armies.supporter, warViews(g, 'austria')[0].armies.supporter];
  assert.notEqual(side, null);
  assert.equal(warViews(g, 'austria')[0].armies.supporter, null);
});

test('the test page: the own question with its answer, and the one that waits for ours', () => {
  const view = (g: GameState, id: string) => (playerView(g, { id, orders: {} as never, refused: [] }) as NonNullable<ReturnType<typeof playerView>>);
  const g = world();
  assert.equal(view(g, 'germany').questions.problems.austria, '');
  assert.equal(view(g, 'germany').declare.austria, 'it must first ask its military ally italy');
  say(g, { germany: { ask: 'austria' }, italy: {} });
  g.turn++;
  assert.deepEqual(view(g, 'germany').questions.own, { ally: 'italy', target: 'austria', answer: 'open' });
  assert.deepEqual(view(g, 'italy').questions.asked, { by: 'germany', target: 'austria' });
  assert.equal(view(g, 'austria').questions.asked, null);
  const h = together();
  assert.deepEqual(view(h, 'italy').wars.map((w) => [w.enemy, w.declared, w.helps, w.offer]), [['austria', true, 'germany', null]]);
  assert.deepEqual(view(h, 'germany').wars.map((w) => [w.enemy, w.declared, w.helps, w.supporter]), [['austria', true, '', 'italy']]);
});

test('the Minister of Defence: his outlook with an ally on either side is what the real battle would do', () => {
  const plans = ['fastAttack', 'bombing', 'strongDefence'] as const;
  for (const front of [0, 0.3, -0.3]) for (const id of ['germany', 'italy', 'austria']) {
    // It is the year after the first battle. Everybody has the same science and mood, because partners know only each other's troops.
    const make = (): GameState => {
      const g = together({ germany: { ground: 3000 }, italy: { ground: 3000 }, austria: { ground: 3000 } });
      warOrderStage(g, (x) => (x === 'germany' ? { plan: 'fastAttack' } : null));
      battleStage(g);
      g.turn++;
      arm(g, 'germany', { ground: 3000, bombers: 500 }); arm(g, 'italy', { ground: 2000, bombers: 600, airDefence: 200 }); arm(g, 'austria', { ground: 4500, bombers: 900, airDefence: 100 });
      Object.assign(war(g), { front, winner: 0 });
      for (const c of g.countries) c.warYears = 0;
      return g;
    };
    const g = make();
    for (const target of id === 'austria' ? ['germany', 'italy'] : ['austria']) calculate(g, { rule: 'spyingAttempt', section: 'test', subject: id, inputs: {}, result: { [`success.${target}`]: 1, ...secretNumbers(g, get(g, target)) } });
    const [r] = defenceReports(g, id);
    assert.equal(r.outlook.length, 3, `${id} ${front}`);
    for (const x of r.outlook) {
      const gains = plans.map((theirs) => {
        const h = make();
        const [a, d] = id === 'austria' ? [theirs, x.plan] : [x.plan, theirs];
        warOrderStage(h, (c) => (c === 'germany' ? { plan: a } : c === 'austria' ? { plan: d } : null));
        battleStage(h);
        const to = (h.calcLog.entries.find((y) => y.turn === h.turn && y.rule === 'battle')?.result.front as number | undefined) ?? front;
        return id === 'austria' ? front - to : to - front;
      });
      assert.ok(Math.abs(x.gain - gains.reduce((n, y) => n + y, 0) / 3) < 1e-9, `${id} ${front} ${x.plan}: ${x.gain}, real ${gains.join()}`);
    }
  }
});

test('the Minister of Defence: supplies and tiredness of an attacking ally, and a warning only until the war has begun', () => {
  const g = together({ germany: { ground: 3000 }, italy: { ground: 3000 }, austria: { ground: 3000 } });
  warOrderStage(g, (id) => (id === 'germany' ? { plan: 'fastAttack' } : null));
  battleStage(g);
  assert.deepEqual(defenceEmergencies(g, 'italy').map((e) => e.what).filter((x) => x === 'allyAttacked'), [], 'it chose this war itself');
  g.turn++;
  get(g, 'italy').warYears = 9;
  get(g, 'italy').stocks.oilKbd = 0;
  const [r] = defenceReports(g, 'italy');
  assert.ok(r.supply < 1, 'its attack needs oil too');
  const later = r.will;
  war(g).front = -0.1;
  assert.ok(defenceReports(g, 'italy')[0].will > later, 'at home it neither tires nor needs supplies');
  // The question that spies have seen is no news any more once the war is there.
  const h = world();
  say(h, { germany: { ask: 'austria' } });
  calculate(h, { rule: 'spyingAttempt', section: 'test', subject: 'austria', inputs: {}, result: { 'success.germany': 1, ...secretNumbers(h, get(h, 'germany'), 'austria') } });
  h.turn++;
  const news = (): string[] => defenceEmergencies(h, 'austria').map((e) => e.what);
  assert.deepEqual(news(), ['attackPlanned']);
  assert.equal(calcSnapshot(h).values['world.warQuestions.germany|italy'], 2);
  assert.equal(declare(h), '');
  assert.ok(!news().includes('attackPlanned'));
  assert.deepEqual(status(h), []);
});

test('who is an enemy of whom, the oil for next year, and what a conquest ends', () => {
  const g = together({ germany: { ground: 3000 }, italy: { ground: 3000 }, austria: { ground: 3000 } });
  assert.ok(atWar(g, 'italy', 'austria') && atWar(g, 'austria', 'italy'), 'also when nobody helps Austria');
  assert.deepEqual([enemiesOf(g, 'italy'), enemiesOf(g, 'germany'), enemiesOf(g, 'austria')], [{ own: [], others: ['austria'] }, { own: ['austria'], others: [] }, { own: ['germany'], others: ['italy'] }]);
  // In the year of the declaration only the attackers buy oil; later the ally does while the attacker can attack.
  const oil = (id: string): boolean => oilNextYear(g, get(g, id)) > 0;
  war(g).sinceTurn = g.turn;
  assert.deepEqual(['germany', 'italy', 'austria'].map(oil), [true, true, false]);
  war(g).sinceTurn = g.turn - 1;
  war(g).front = -0.2;
  assert.deepEqual(['germany', 'italy', 'austria'].map(oil), [false, false, true]);
  war(g).front = 0.2;
  assert.deepEqual(['germany', 'italy', 'austria'].map(oil), [true, true, false]);
  // The ally carries the attack alone when the attacker has no army: the minister counts its troops too.
  const alone = together({ italy: { ground: 3000 }, austria: { ground: 500 } });
  warOrderStage(alone, (id) => (id === 'germany' ? { plan: 'fastAttack' } : null));
  battleStage(alone);
  alone.turn++;
  war(alone).front = 0;
  for (const x of ['germany', 'italy']) calculate(alone, { rule: 'spyingAttempt', section: 'test', subject: 'austria', inputs: {}, result: { [`success.${x}`]: 1, ...secretNumbers(alone, get(alone, x)) } });
  assert.ok((defenceReports(alone, 'austria')[0].outlook.find((x) => x.plan === 'strongDefence')?.worst ?? 0) < 0);
  // A conquest ends every question about or of the conquered country, and leaves no peace with it.
  for (const lost of ['germany', 'italy', 'austria']) {
    const h = together({}, true);
    h.wars['france|spain'] = { ...war(h), attacker: 'france', defender: 'spain', helper: '', helping: 0, supporter: '', supporting: 0 };
    h.warQuestions = { 'poland|czechia': { asker: 'poland', ally: 'czechia', target: lost, askedTurn: 20, answeredTurn: 21, status: 2 }, [`${lost}|czechia`]: { asker: lost, ally: 'czechia', target: 'poland', askedTurn: 20, answeredTurn: 21, status: 2 }, 'belgium|spain': { asker: 'belgium', ally: 'spain', target: 'france', askedTurn: 20, answeredTurn: 21, status: 2 } };
    if (lost === 'italy') h.wars['france|italy'] = { ...war(h), attacker: 'france', defender: 'italy', helper: '', helping: 0, supporter: '', supporting: 0, front: 1 };
    else war(h).front = lost === 'austria' ? 1 : -1;
    conquestStage(h);
    assert.ok(h.conquered[lost] !== undefined);
    assert.deepEqual(Object.keys(h.warQuestions), ['belgium|spain']);
    assert.ok(Object.values(h.peaces).every((p) => p.first !== lost && p.second !== lost), lost);
  }
});

test('a normal turn asks and answers too', () => {
  const g = world();
  g.warQuestions = { 'germany|italy': { asker: 'germany', ally: 'italy', target: 'austria', askedTurn: g.turn, answeredTurn: 0, status: 1 } };
  nextTurn(g);
  assert.deepEqual(status(g), [3]); // no answer is a no, and with it the alliance is over
  assert.equal(allyOf(g, 'italy', 'military'), null);
});
