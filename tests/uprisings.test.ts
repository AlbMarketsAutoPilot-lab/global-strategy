// Uprisings in conquered countries (Phase 12 step 12, sections 28, 29 and 48): each rule with numbers worked out by hand, what a freed country gets
// back, loans, and a game of many conquests against a separate model written here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countries140 } from '../src/data/countries140.ts';
import { map140 } from '../src/maps/map140.ts';
import { calcSnapshot, checkCalcLog, valueAt } from '../src/game/calclog.ts';
import { conquestStage } from '../src/game/conquest.ts';
import { conquestPenalty } from '../src/game/conquest-terms.ts';
import { publicData } from '../src/game/knowledge.ts';
import { checkLedger, courseKeys, placeKeys, skillKeys, snapshot } from '../src/game/ledger.ts';
import { checkLoans, loanPaymentStage, loanStage } from '../src/game/loans.ts';
import { produce } from '../src/game/production.ts';
import { reportText, yearlyReport } from '../src/game/report.ts';
import { yearlyLimit } from '../src/game/resources.ts';
import { settings, type Settings } from '../src/game/settings.ts';
import { newGame, type GameState, type Uprising } from '../src/game/state.ts';
import { nextTurn } from '../src/game/turn.ts';
import { garrisons, uprisingBattleStage, uprisingOrderStage, uprisingStage, type UprisingOrder } from '../src/game/uprisings.ts';
import { ready, unitsAt, frontsOf } from '../src/game/war-terms.ts';
import { declareRefusal } from '../src/game/wars.ts';
import { resourceKeys, type CountryState } from '../src/game/world-turn1.ts';
import { loanPlan } from '../src/dev/loan-plan.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const near = (x: number, y: number, what = '', slack = 1e-9): void => assert.ok(Math.abs(x - y) <= slack * Math.max(1, Math.abs(y)), `${what}: ${x}, expected ${y}`);
const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
const POOL = ['unassigned', 'agriculture', 'industry', 'manufacturing', 'energy', 'mining', 'services', 'tourism', 'trade', 'finance'] as const;
const pool = (c: CountryState): number => skillKeys.reduce((n, k) => n + POOL.reduce((m, p) => m + c.jobs[k][p], 0), 0);
const million = 1_000_000;

/** Runs something on the state and checks both logs over it. */
function checked<T>(g: GameState, run: () => T): T {
  const [a, b] = [snapshot(g), calcSnapshot(g)];
  const out = run();
  assert.deepEqual([...checkLedger(a, g), ...checkCalcLog(b, g), ...checkLoans(g)], []);
  return out;
}
/** `winner` takes `loser` now, as after a lost war. */
function take(g: GameState, winner: string, loser: string): void {
  g.wars[`${winner}|${loser}`] = { attacker: winner, defender: loser, sinceTurn: Math.max(1, g.turn - 1), status: 1, front: 1, winner: 1, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 1 };
  get(g, winner).warPlan = 1;
  get(g, loser).warPlan = 3;
  conquestStage(g);
}
const NONE: Uprising = { angry: 0, fighters: 0, front: 0, years: 0, rest: 0, army: 0 };
const riseAt = (g: GameState, id: string, u: Partial<Uprising>): void => { g.uprisings[id] = { ...NONE, ...u }; };
/** Turn 20 with Spain in the hands of France. */
function occupied(change?: (s: any) => void): GameState {
  const s = structuredClone(settings) as any;
  change?.(s);
  const g = newGame(1, s as Settings);
  g.turn = 20;
  take(g, 'france', 'spain');
  return g;
}
/** Sets France's happiness so that its regions stand at `mood`. */
const setMood = (g: GameState, mood: number): void => { get(g, 'france').happiness = mood + 40 - 40 * Object.values(g.conquered).filter((x) => x.by === 'france').reduce((n, x) => n + x.share, 0); };

test('a region rises after two years in a row below −40, with half of its unhappiness as fighters', () => {
  const g = occupied();
  const w = get(g, 'france').workforce * g.conquered.spain.share;
  setMood(g, -40);
  checked(g, () => uprisingStage(g));
  assert.deepEqual(g.uprisings, {}, 'exactly −40 is not below');
  setMood(g, -40.1);
  checked(g, () => uprisingStage(g));
  assert.deepEqual(g.uprisings.spain, { ...NONE, angry: 1 });
  setMood(g, -35);
  checked(g, () => uprisingStage(g));
  assert.deepEqual(g.uprisings, {}, 'one better year and the count begins again');
  setMood(g, -50);
  uprisingStage(g);
  checked(g, () => uprisingStage(g));
  assert.deepEqual(g.uprisings.spain, { angry: 2, fighters: Math.floor(w * 0.25 + 1e-6), front: 0.5, years: 0, rest: 0, army: 0 });
  // Very unhappy: −100 is the lowest, so at most half of the workforce.
  const h = occupied();
  get(h, 'france').happiness = -100;
  uprisingStage(h); uprisingStage(h);
  const mood = Math.max(-100, -100 + 40 * h.conquered.spain.share - 40);
  assert.equal(mood, -100);
  near(h.uprisings.spain.fighters, w / 2, '', 1e-6);
  assert.deepEqual(publicData(g, 'france').uprisings, ['spain']);
  assert.match(reportText(yearlyReport(g, 20, 'france')).join('\n'), /spain rises against us/);
});

test('one battle by hand: strengths, the front, and the fallen of both sides', () => {
  const g = occupied();
  const c = get(g, 'france');
  c.happiness = -50; // morale 0.9
  c.research.level.land = 2; // × 1.2, and 6% morale
  c.forces.ground = 20_000;
  c.military = 20_000;
  c.jobs.unskilled.military = 400_000; c.jobs.unskilled.services -= 400_000;
  riseAt(g, 'spain', { angry: 2, fighters: 200_000, front: 0.5 }); // 10,000 units × 2 = 20,000
  const before = structuredClone(g);
  checked(g, () => uprisingOrderStage(g));
  assert.equal(g.uprisings.spain.army, 1);
  checked(g, () => uprisingBattleStage(g, garrisons(g)));
  const each = 1.2 * (1 + 0.06 - 0.1);
  const [ours, theirs] = [20_000 * each, 20_000];
  const share = theirs / (ours + theirs);
  near(g.uprisings.spain.front, 0.5 + 4 * (share - 0.5));
  const units = Math.round(20_000 * 0.3 * share);
  const fighters = Math.round(200_000 * 0.3 * (1 - share));
  assert.deepEqual([c.forces.ground, c.military, g.uprisings.spain.fighters, g.uprisings.spain.years], [20_000 - units, 20_000 - units, 200_000 - fighters, 1]);
  assert.equal(before.countries.find((x) => x.data.id === 'france')!.jobs.unskilled.military - c.jobs.unskilled.military, units * 10);
  const old = get(before, 'france');
  assert.equal(people(c), people(old) - fighters - 10 * units);
  assert.equal(c.workforce, old.workforce - fighters - 10 * units);
  near(g.conquered.spain.share * people(c), before.conquered.spain.share * (people(old) - 10 * units) - fighters, 'the fallen fighters came from the region');
  const e = g.calcLog.entries.at(-1)!;
  assert.deepEqual([e.rule, e.subject], ['uprisingBattle', 'france']);
  const r = yearlyReport(g, 20, 'france').uprisings;
  assert.deepEqual(r.map((x) => [x.region, x.state, x.fightersLost, x.unitsLost]), [['spain', 'fights', fighters, units]]);
  assert.equal(c.warYears, old.warYears, 'no war weariness');
});

test('without troops the fighters win in one year, and it is free at the end of it', () => {
  const g = occupied();
  const c = get(g, 'france');
  c.forces.ground = 0;
  riseAt(g, 'spain', { angry: 2, fighters: 1000, front: 0.5 });
  uprisingOrderStage(g);
  uprisingBattleStage(g, garrisons(g));
  assert.equal(g.uprisings.spain.front, 1);
  checked(g, () => uprisingStage(g));
  assert.deepEqual([g.conquered, g.uprisings], [{}, {}]);
  assert.ok(get(g, 'spain'));
});

test('an uprising ends with all land lost, without fighters or after five years, and not before; then ten years of rest', () => {
  for (const [u, over] of [[{ fighters: 5000, front: 0, years: 1 }, true], [{ fighters: 0, front: 0.4, years: 2 }, true], [{ fighters: 5000, front: 0.4, years: 5 }, true], [{ fighters: 5000, front: 0.4, years: 4 }, false], [{ fighters: 5000, front: 0.99, years: 4 }, false]] as const) {
    const g = occupied();
    setMood(g, -60);
    riseAt(g, 'spain', { angry: 2, ...u });
    checked(g, () => uprisingStage(g));
    if (!over) { assert.deepEqual(g.uprisings.spain, { ...NONE, angry: 2, ...u }); continue; }
    assert.deepEqual(g.uprisings.spain, { ...NONE, rest: 10 });
    assert.equal(g.conquered.spain.by, 'france');
    let years = 0;
    while (g.uprisings.spain.fighters === 0 && years < 30) { g.turn++; uprisingStage(g); years++; }
    assert.equal(years, 10, 'the first battle can come in the eleventh year');
  }
});

test('the ground forces are split by the enemies, or by order; what fights at home is at no front', () => {
  const g = occupied();
  take(g, 'france', 'portugal');
  const c = get(g, 'france');
  const de = get(g, 'germany');
  c.forces.ground = 10_000; c.forces.bombers = 500; c.military = 10_500;
  de.forces.ground = 40_100; de.military = 40_100;
  for (const x of [c, de]) { x.jobs.unskilled.military = 5 * million; x.jobs.unskilled.services -= 5 * million; }
  riseAt(g, 'spain', { angry: 2, fighters: 302_000, front: 0.5 }); // 30,200 → 30,000
  riseAt(g, 'portugal', { angry: 2, fighters: 100_000, front: 0.5 }); // 10,000
  g.wars['germany|france'] = { attacker: 'germany', defender: 'france', sinceTurn: 19, status: 1, front: 0, winner: 0, offer: 0, helper: '', helping: 0, supporter: '', supporting: 0, attacked: 0 };
  c.warPlan = 3; de.warPlan = 1;
  const order = (o: UprisingOrder | null): (number | string)[] => { const [r] = uprisingOrderStage(g, (id) => (id === 'france' ? o : null)); return [r?.refusal ?? '', g.uprisings.spain.army, g.uprisings.portugal.army]; };
  assert.deepEqual(order(null), ['', 30 / 80, 10 / 80]);
  assert.deepEqual(order({ spain: 0.6 }), ['', 0.6, (0.4 * 10) / 50]);
  assert.deepEqual(order({ spain: 0, portugal: 0.25 }), ['', 0, 0.25]);
  const troops = garrisons(g);
  assert.deepEqual([troops.get('spain'), troops.get('portugal')], [0, 2500]);
  const front = frontsOf(g, 'france')[0];
  assert.deepEqual([unitsAt(g, 'france', ready(g, c), front).ground, unitsAt(g, 'france', ready(g, c), front).bombers], [7500, 500]);
  for (const [bad, why] of [[{ spain: 0.7, portugal: 0.4 }, /more than 1/], [{ italy: 0.5 }, /no uprising in italy/], [{ spain: -1 }, /from 0 to 1/], [{ spain: NaN }, /from 0 to 1/], [{ spain: 1.1 }, /from 0 to 1/]] as const) {
    const [refusal, a, b] = order(bad as UprisingOrder);
    assert.match(String(refusal), why);
    assert.deepEqual([a, b], [30 / 80, 10 / 80], 'refused: by the enemies');
  }
});

test('the economy loses exactly the work of the fighters', () => {
  const make = (fighters: number): CountryState => {
    const g = occupied();
    const c = get(g, 'france');
    if (fighters > 0) riseAt(g, 'spain', { angry: 2, fighters, front: 0.5 });
    checked(g, () => produce(g, c, g.prices as never));
    return c;
  };
  const [free, risen] = [make(0), make(2 * million)];
  near(risen.output.services / free.output.services, 1 - (2 * million) / pool(free), 'services', 1e-6);
  near(risen.strike, (2 * million) / pool(free));
});

test('when the conqueror is conquered the uprising ends, and the years of unhappiness begin again', () => {
  const g = occupied();
  riseAt(g, 'spain', { angry: 2, fighters: 5000, front: 0.8, years: 2, army: 1 });
  take(g, 'germany', 'france');
  assert.deepEqual(g.uprisings, {});
  assert.equal(g.conquered.spain.by, 'germany');
});

test('old loans of a freed country stay with the conqueror under a new key, also twice, and never meet new ones', () => {
  const g = newGame(1);
  g.turn = 20;
  const loan = (lender: string, borrower: string, owed: number): void => {
    g.loans[`${lender}|${borrower}`] = { lender, borrower, amount: owed, offeredBy: lender, offeredTurn: 5, status: 3, owed, interest: 0, missed: 0 };
    get(g, borrower).debt += owed;
    g.ledger.outside['outside.credit.debt'] = (g.ledger.outside['outside.credit.debt'] ?? 0) - owed;
  };
  const free = (): void => { riseAt(g, 'spain', { angry: 2, fighters: 1000, front: 1, years: 1 }); checked(g, () => uprisingStage(g)); };
  const rich = (id: string): void => { get(g, id).money += 1e12; get(g, id).gdp = 1e12; get(g, id).nationalIncome = 5e11; g.ledger.outside['outside.economy.money'] = (g.ledger.outside['outside.economy.money'] ?? 0) - 1e12; };
  loan('portugal', 'spain', 100 * million);
  loan('morocco', 'spain', 60 * million);
  take(g, 'france', 'spain');
  g.loans['morocco|spain'].missed = 2;
  const total = get(g, 'france').debt;
  free();
  assert.deepEqual(Object.entries(g.loans).map(([k, l]) => [k, l.lender, l.borrower, l.owed, l.missed]).sort(), [['morocco|spain|20', 'morocco', 'france', 60 * million, 2], ['portugal|spain|20', 'portugal', 'france', 100 * million, 0]]);
  assert.deepEqual([get(g, 'france').debt, get(g, 'spain').debt], [total, 0]);
  assert.deepEqual(yearlyReport(g, 20, 'france').loans.map((x) => [x.with, x.from]).sort(), [['morocco', 'spain'], ['portugal', 'spain']]);

  // The same two make a new loan while the old one runs; both are paid.
  g.turn = 21;
  for (const id of ['portugal', 'spain', 'france']) rich(id);
  const [asked] = loanStage(g, (id) => (id === 'spain' ? { ask: [{ from: 'portugal', amount: 10 * million }] } : id === 'portugal' ? {} : null) as never); // an empty order: it answers itself
  assert.equal(asked.refusal, '');
  loanStage(g, (id) => (id === 'portugal' ? { accept: ['spain'] } : null) as never);
  assert.equal(g.loans['portugal|spain'].status, 2);
  g.turn = 22;
  checked(g, () => loanPaymentStage(g));
  assert.equal(g.loans['portugal|spain'].status, 3);
  assert.ok(g.loans['portugal|spain|20'].owed < 100 * million);
  assert.deepEqual([valueAt(g, 'world.loans.portugal|spain.owed'), valueAt(g, 'world.loans.portugal|spain|20.owed')], [10 * million, g.loans['portugal|spain|20'].owed]);
  // Conquered and freed again: the new loan moves too, the first keeps its key.
  take(g, 'france', 'spain');
  assert.deepEqual(checkLoans(g), []);
  free();
  assert.deepEqual(Object.keys(g.loans).sort(), ['morocco|spain|20', 'portugal|spain|20', 'portugal|spain|22']);
  // The lender's side: what others owed the freed country stays with the conqueror too.
  const h = newGame(1);
  h.turn = 20;
  h.loans['spain|portugal'] = { lender: 'spain', borrower: 'portugal', amount: 5, offeredBy: 'spain', offeredTurn: 5, status: 3, owed: 5, interest: 1, missed: 1 };
  get(h, 'portugal').debt = 5;
  h.ledger.outside['outside.credit.debt'] = -5;
  take(h, 'france', 'spain');
  riseAt(h, 'spain', { fighters: 1, front: 1, years: 1 });
  checked(h, () => uprisingStage(h));
  assert.deepEqual(h.loans['spain|portugal|20'], { lender: 'france', borrower: 'portugal', amount: 5, offeredBy: 'spain', offeredTurn: 5, status: 3, owed: 5, interest: 1, missed: 1 });
});

/** What a conqueror and the country it freed have now, against the conqueror before; written without the code of the game. */
function checkFreed(old: GameState, g: GameState, winner: string, id: string): void {
  const what = `${id} free from ${winner} in turn ${g.turn}`;
  const [w0, w, x] = [get(old, winner), get(g, winner), get(g, id)];
  const share = old.conquered[id].share;
  const flat = (o: object, path = ''): [string, number][] => Object.entries(o).flatMap(([k, n]): [string, number][] => (typeof n === 'number' ? [[path + k, n]] : typeof n === 'object' ? flat(n as object, `${path}${k}.`) : []));
  // Everything that is divided: nothing lost, nothing made, the share rounded down.
  for (const k of ['people', 'education', 'gdp', 'resourceSales', 'peopleMoney', 'nationalIncome', 'industry', 'infrastructure', 'unemployed', 'output', 'capital'] as const) {
    const [a, b, c] = [w0, w, x].map((y) => new Map(flat({ v: y[k] })));
    for (const [path, n] of a) { assert.equal(c.get(path) ?? 0, Math.floor(n * share), `${what}: ${k} ${path}`); assert.equal((b.get(path) ?? 0) + (c.get(path) ?? 0), n, `${what}: ${k} ${path}`); }
  }
  for (const k of ['needed', 'fish', 'farmed', 'imported'] as const) assert.deepEqual([x.food[k], w.food[k]], [Math.floor(w0.food[k] * share), w0.food[k] - Math.floor(w0.food[k] * share)]);
  let all = 0;
  for (const k of skillKeys) for (const p of placeKeys) {
    if (p === 'students') continue;
    assert.equal(x.jobs[k][p], p === 'military' ? 0 : Math.floor(w0.jobs[k][p] * share), `${what}: ${k} ${p}`);
    assert.equal(x.jobs[k][p] + w.jobs[k][p], w0.jobs[k][p]);
  }
  for (const k of skillKeys) { all += x.workers[k]; assert.equal(x.workers[k] + w.workers[k], w0.workers[k]); }
  assert.equal(all, x.workforce);
  assert.equal(skillKeys.reduce((n, k) => n + x.jobs[k].students, 0), courseKeys.reduce((n, k) => n + Object.values(x.education[k]).reduce((a, b) => a + b, 0), 0));
  // Its land, the mines, and the same for both.
  assert.deepEqual(x.data, countries140.find((c) => c.id === id));
  for (const r of resourceKeys) {
    near(w.data[r === 'timberKm2' as never ? 'forestKm2' : r] as number, (w0.data[r] as number) - (x.data[r] as number), `${what}: land ${r}`, 1e-6);
    const [a, b] = [yearlyLimit(x, r, g.settings), yearlyLimit(w, r, g.settings)];
    const n = w0.extractionCapacity[r];
    assert.ok(x.extractionCapacity[r] <= a && w.extractionCapacity[r] <= b && x.extractionCapacity[r] + w.extractionCapacity[r] <= n, `${what}: ${r}`);
    if (a + b > 0 && n <= a + b) assert.ok(Math.abs(x.extractionCapacity[r] - (n * a) / (a + b)) <= 1 && n - x.extractionCapacity[r] - w.extractionCapacity[r] <= 1, `${what}: mines ${r}`);
    const [p, q, s] = [w0, w, x].map((y) => Object.values(y.capacityBuilds[r]).reduce((m, k) => m + k, 0));
    assert.equal(q + s, p);
  }
  for (const k of ['unemploymentRate', 'servicesPerPerson', 'strike', 'budgetEfficiency', 'harvest', 'science'] as const) assert.equal(x[k], w0[k], k);
  assert.deepEqual(Object.fromEntries(Object.entries(w0.research.level).filter(([, n]) => (n as number) > 0)), x.research.level);
  assert.equal(x.food.shortage, w0.food.shortage);
  // Nothing of the rest: no money, army, satellites, loans, regions; the start of a country.
  assert.deepEqual([x.money, x.debt, x.military, x.milSatellites, x.civilSatellites, x.atomicBombs, x.happiness, x.warYears, x.defeatYears, x.revolt], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(Object.values(x.stocks).every((n) => n === 0) && Object.values(x.forces).every((n) => n === 0) && Object.values(x.budget).every((n) => n === 0));
  assert.deepEqual([x.system, x.taxRate, x.systemChangeOpen, x.departmentShares], ['autocracy', 0.2, 3, g.settings.departmentShares]);
  near(x.qualityOfLife, Math.min(1.5, (57_800_000 / people(x)) ** 0.1), `${what}: quality of life`, 5e-3);
  assert.deepEqual([w.money, w.debt, w.forces, w.milSatellites], [w0.money, w0.debt, w0.forces, w0.milSatellites]);
  // Relations, peace, the other regions, happiness.
  const pair = [winner, id].sort().join('|');
  assert.equal(g.relations[pair], -50);
  assert.equal(Object.keys(g.relations).filter((k) => k.split('|').includes(id)).length, 1);
  assert.deepEqual([g.peaces[`${winner}|${id}`].tribute, g.peaces[`${winner}|${id}`].left], [0, 10]);
  if ([...w.landNeighbours, ...w.seaNeighbours].some((n) => n.id === id)) assert.match(declareRefusal(g, winner, id), /peace/);
  assert.equal(g.conquered[id], undefined);
  assert.equal(g.uprisings[id], undefined);
  let left = 0;
  for (const [r, c] of Object.entries(old.conquered)) if (r !== id && c.by === winner) { left += c.share / (1 - share); near(g.conquered[r].share, c.share / (1 - share), `${what}: share of ${r}`); }
  const were = Object.values(old.conquered).filter((c) => c.by === winner).reduce((n, c) => n + c.share, 0);
  near(w.happiness, Math.min(100, w0.happiness + 40 * (were - left)), `${what}: happiness`);
}
function checkMap(g: GameState): void {
  const owner = (id: string): string => g.conquered[id]?.by ?? id;
  assert.deepEqual(g.countries.map((c) => c.data.id), countries140.map((c) => c.id).filter((id) => g.conquered[id] === undefined), 'every country once, in the old order');
  for (const c of g.countries) {
    const land = new Set(map140.filter((m) => owner(m.id) === c.data.id).flatMap((m) => m.landNeighbours.map(owner)).filter((x) => x !== c.data.id));
    assert.deepEqual(c.landNeighbours.map((n) => n.id).sort(), [...land].sort(), `borders of ${c.data.id}`);
    for (const n of c.seaNeighbours) assert.ok(get(g, n.id).seaNeighbours.some((y) => y.id === c.data.id), `${c.data.id} and ${n.id}`);
  }
}

test('a turn without any orders runs the split, the battle and the end of an uprising, in this order', () => {
  const g = newGame(1);
  nextTurn(g);
  take(g, 'france', 'spain');
  riseAt(g, 'spain', { angry: 2, fighters: 1000, front: 0.5 });
  nextTurn(g);
  assert.deepEqual(g.calcLog.entries.filter((e) => ['uprisingPlan', 'uprisingBattle', 'freedom'].includes(e.rule)).map((e) => e.rule), ['uprisingPlan', 'uprisingBattle', 'freedom']);
  nextTurn(g);
  assert.equal(g.countries.length, 140);
});

test('a game with many conquests, orders and loans follows a model written here, and every freed country gets its part back', () => {
  const s = structuredClone(settings) as any;
  s.war.uprising.longestYears = 2;
  s.war.uprising.restTurns = 4;
  s.war.uprising.startBelow = -30; // so that many rise, also a second time
  s.war.uprising.fightersPerUnit = 40; // so that both sides win often
  const loans = loanPlan(testSeed);
  const seen = { started: 0, won: 0, lost: 0, tooLong: 0, orders: 0, refused: 0, twice: 0, again: 0, busy: 0 };
  const model = new Map<string, Uprising>();
  let atBattle: GameState;
  let shares: Record<string, number> = {};
  let garrison = new Map<string, number>();
  const rising = (g: GameState, id: string): string[] => Object.keys(g.conquered).filter((r) => g.conquered[r].by === id && (model.get(r)?.fighters ?? 0) > 0);
  const said = new Map<string, UprisingOrder>();
  const light = (g: GameState): GameState => structuredClone({ ...g, ledger: { ...g.ledger, moves: [] }, calcLog: { ...g.calcLog, entries: [] } }) as GameState;
  const own: TestOrders = {
    defence: (g) => (id) => (g.turn === 1 ? 0.02 + 0.2 * pick(1, id.length + id.charCodeAt(1), 1) : null),
    forces: (g) => () => (g.turn === 1 ? { ground: 1 } : null),
    repay: (g) => loans.repay(g),
    orders: (g) => loans.orders(g),
    science: (g) => () => (g.turn === 1 ? { land: 3, services: 1, computing: 1 } : null),
    uprisings: (g) => (id) => {
      const list = rising(g, id);
      const n = pick(g.turn, id.charCodeAt(0) + id.length, 4);
      if (list.length === 0 || n > 0.5) { said.delete(id); return null; }
      const order = { [list[0]]: n < 0.05 ? 1.5 : Math.round(n * 20) / 10 };
      said.set(id, order);
      return order;
    },
    afterUprisings: (g, results) => {
      for (const c of g.countries) {
        const id = c.data.id;
        const list = rising(g, id);
        const order = said.get(id) ?? {};
        const bad = Object.values(order).some((n) => n > 1);
        if (said.has(id)) { seen.orders++; if (bad) seen.refused++; assert.equal(results.find((r) => r.countryId === id)?.refusal !== '', bad); }
        const named = bad ? {} : order as Record<string, number>;
        const big = (n: number): number => (n < 10 ? n : Number(n.toPrecision(1)));
        const size = list.map((r) => (r in named ? 0 : big((model.get(r)!.fighters / 40) * 2)));
        const all = size.reduce((a, b) => a + b, 0);
        const free = 1 - Object.values(named).reduce((a, b) => a + b, 0);
        list.forEach((r, i) => { model.get(r)!.army = named[r] ?? (all > 0 ? (free * size[i]) / all : 0); });
      }
    },
    afterSpyActions: (g) => {
      atBattle = light(g);
      garrison = new Map();
      for (const c of g.countries) for (const r of rising(g, c.data.id)) garrison.set(r, Math.floor(ready(g, c).ground * model.get(r)!.army + 1e-9));
    },
    deals: (g) => {
      for (const c of g.countries) {
        const id = c.data.id;
        const o = get(atBattle, id);
        let [ground, dead, folk, able] = [o.forces.ground, 0, people(o), pool(o)];
        const list = rising(g, id);
        if (list.length > 1) seen.twice++;
        for (const r of list) {
          const u = model.get(r)!;
          const units = Math.min(garrison.get(r)!, ground);
          const levels = ['land', 'sea', 'air', 'space'].reduce((n, k) => n + ((o.research.level as Record<string, number>)[k] ?? 0), 0);
          const y = o.warYears;
          const morale = Math.max(0.1, 1 + Math.min(0.6, 0.03 * levels) + 0.002 * o.happiness - (0.02 * Math.min(4, y) + 0.15 * Math.max(0, y - 4)) * s.systems[o.system].warWeariness - (o.defeatYears > 0 ? 0.1 : 0));
          const ours = units * morale * (1 + 0.1 * (o.research.level.land ?? 0));
          const fighters = Math.min(u.fighters, able);
          const theirs = (fighters / 40) * 2;
          const part = theirs / (ours + theirs);
          const [a, b] = [Math.round(fighters * 0.3 * (1 - part)), Math.round(units * 0.3 * part)];
          Object.assign(u, { fighters: fighters - a, front: Math.max(0, Math.min(1, u.front + 4 * (part - 0.5))), years: u.years + 1 });
          ground -= b;
          able -= a;
          const lost = a + Math.min(b * 10, skillKeys.reduce((n, k) => n + o.jobs[k].military, 0) - dead);
          dead += lost - a;
          for (const x of Object.keys(shares)) if (g.conquered[x].by === id) shares[x] = (shares[x] * (folk - lost + a) - (x === r ? a : 0)) / (folk - lost);
          folk -= lost;
        }
        assert.equal(c.forces.ground, ground, `ground forces of ${id}`);
        assert.equal(people(c), folk, `people of ${id}`);
      }
      for (const [r, u] of model) for (const k of ['fighters', 'front', 'years', 'army'] as const) near(g.uprisings[r]?.[k] ?? 0, u[k], `turn ${g.turn}: ${k} of ${r}`);
      for (const [r, n] of Object.entries(shares)) near(g.conquered[r].share, n, `share of ${r}`);
      return () => null;
    },
  };
  const game = playedGame(testSeed, true, 2, own, { settings: s as Settings });
  const g = game.state;
  const freedOnce = new Set<string>();
  for (let t = 1; t <= 24; t++) {
    shares = Object.fromEntries(Object.entries(g.conquered).map(([k, x]) => [k, x.share]));
    const before = structuredClone(g.conquered);
    game.play();
    const log = g.calcLog.entries.filter((e) => e.turn === t);
    const mood = new Map(log.filter((e) => e.rule === 'happiness').map((e) => [e.subject, e.result.happiness]));
    const freed = log.filter((e) => e.rule === 'freedom').map((e) => (e.note as string).split(' ')[0]);
    const extra = new Map<string, number>();
    for (const x of Object.values(before)) extra.set(x.by, 0);
    for (const [r, x] of Object.entries(before)) extra.set(x.by, (extra.get(x.by) as number) + 40 * shares[r]);
    const expected: string[] = [];
    for (const [r, x] of Object.entries(before)) {
      const h = Math.max(-100, (mood.get(x.by) as number) + (extra.get(x.by) as number) - 40);
      const u = model.get(r) ?? { ...NONE };
      if (u.years > 0 && u.fighters > 0 && u.front > 1 - 1e-9) { expected.push(r); model.delete(r); seen.won++; if (freedOnce.has(r)) seen.again++; freedOnce.add(r); continue; }
      const angry = h < -30 ? Math.min(2, u.angry + 1) : 0;
      const rest = Math.max(0, u.rest - 1);
      if (u.years > 0 && (u.front < 1e-9 || u.fighters === 0 || u.years === 2)) { if (u.front > 1e-9) seen.tooLong++; seen.lost++; model.set(r, { ...NONE, rest: 4 }); }
      else if (u.fighters === 0 && rest === 0 && angry === 2) { seen.started++; model.set(r, { ...u, angry, rest, fighters: -h, front: 0.5 }); } // the number is checked below
      else model.set(r, { ...u, angry, rest });
    }
    assert.deepEqual(freed.sort(), expected.sort(), `freed in turn ${t}`);
    for (const [r, u] of model) {
      if (u.years === 0 && u.fighters > 0) {
        const e = log.find((y) => y.rule === 'uprising' && (y.note as string).startsWith(`${r} rises`))!;
        const [by] = [e.subject];
        // The share after the others of this owner were freed; the workforce is the one at that moment.
        const others = Object.entries(before).filter(([k, y]) => y.by === by && freed.includes(k) && Object.keys(before).indexOf(k) < Object.keys(before).indexOf(r));
        if (others.length === 0 && !freed.some((k) => before[k].by === by)) near(e.result.fighters, Math.floor((u.fighters / 200) * shares[r] * get(g, by).workforce), `fighters of ${r}`, 1e-6);
        u.fighters = e.result.fighters;
      }
      const real = g.uprisings[r] ?? NONE;
      for (const k of ['angry', 'fighters', 'front', 'years', 'rest'] as const) near(real[k], u[k], `end of turn ${t}: ${k} of ${r}`);
    }
    assert.ok(Object.keys(g.uprisings).every((r) => model.has(r)));
    assert.deepEqual(checkLoans(g), []);
    checkMap(g);
    for (const c of g.countries) yearlyReport(g, t, c.data.id);
    // Between two years some countries fall, also conquerors.
    if (t < 4 || t % 2 === 1) continue;
    const busy = new Set<string>();
    for (const [i, id] of g.countries.map((c) => c.data.id).entries()) {
      const near1 = get(g, id)?.landNeighbours;
      if (near1 === undefined || near1.length === 0 || pick(t, i, 8) > 0.2) continue;
      const loser = near1[Math.floor(pick(t, i, 7) * near1.length)].id;
      if (busy.has(id) || busy.has(loser)) continue;
      busy.add(id).add(loser);
      if (rising(g, loser).length > 0) seen.busy++;
      for (const r of Object.keys(g.conquered)) if (g.conquered[r].by === loser) model.delete(r); // the conqueror fell
      g.turn = t; // still the last year
      take(g, id, loser);
      g.turn = t + 1;
    }
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n >= 2, `only ${n} ${k}: ${JSON.stringify(seen)}`);

  // Free every region that is left, one after the other, in a world full of mines, students and loans.
  let n = 0;
  for (const r of Object.keys(g.conquered)) {
    const winner = g.conquered[r].by;
    for (const x of Object.keys(g.uprisings)) delete g.uprisings[x];
    get(g, winner).happiness = 10;
    riseAt(g, r, { fighters: 100, front: 1, years: 2, army: 0.5 });
    const old = light(g);
    checked(g, () => uprisingStage(g));
    checkFreed(old, g, winner, r);
    assert.equal(conquestPenalty(g, winner, g.turn).points <= conquestPenalty(old, winner, g.turn).points, true);
    checkMap(g);
    n++;
  }
  assert.ok(n >= 10, `${n} freed`);
  assert.deepEqual([g.conquered, g.uprisings], [{}, {}]);
  model.clear();
  shares = {};
  for (let i = 0; i < 2; i++) game.play(); // and the world goes on, with checks of every turn
  assert.equal(g.countries.length, 140);
});
