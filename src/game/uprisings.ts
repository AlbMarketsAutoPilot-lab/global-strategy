// Uprisings in conquered countries (Phase 12 step 12, sections 28, 29 and 48; owner, 31 December 2026). The only way back to independence. In a turn:
// - end of stage 2 (uprisingOrderStage): the conqueror's ground forces are split over its wars and uprisings, by the strength of the enemies, or by order;
// - stage 6, right after the battles of the wars (uprisingBattleStage): one battle in every region that rises;
// - end of stage 9, before the conquests of the year (uprisingStage): a region that has won is a country again, a beaten one rests, and a region that was
//   unhappy enough for long enough rises; its first battle is next year.
// The sums are in uprising-terms.ts. The rules:
// - Every conquered country can rise, after a war or a debt, several of one conqueror at the same time. Its happiness is that of its conqueror without the
//   points that all regions cost, less settings.war.conquest.regionUnhappiness. The year of the conquest does not count.
// - The fighters are counted once, at the start; none come later. They leave their work, the fallen leave the population.
// - Only ground forces fight. The conqueror has its morale and Land science; nobody has a bonus at home, a plan, supplies or missiles, and an uprising
//   brings no war weariness. Units on their way to an uprising are at no other front.
// - It is an inner affair: no ally or protector helps, it is no war (security, trade and peace do not change), and nobody can bomb.
// - When the conqueror is conquered itself, its uprisings end (conquest-terms.ts) and the years of unhappiness begin again.
// - The freed country: its share of the people, workers in their jobs, students, machines, infrastructure and output, its own land and its part of the
//   mines; no money, stocks, satellites, army or loans. Countries that it had conquered stay with the conqueror. It has the conqueror's
//   levels of science, starts with settings.startSystem and settings.taxRate as on turn 1, and may change its system for settings.revolt.systemChangeTurns turns.
//   Relation settings.war.uprising.relation with the old conqueror, and no war between the two for settings.war.peace.turns turns. The record of the conquest is gone, so
//   its penalty and its unhappiness are too.
// - Loans stay with the conqueror. A loan whose key names the freed country gets a new key with the turn at the end, so a new loan of the same two can never meet it.
import { countries140, type Country140 } from '../data/countries140.ts';
import { calculate } from './calclog.ts';
import { dataWith, neighboursOf, regionPoints, regionsOf } from './conquest-terms.ts';
import { pairKey } from './diplomacy.ts';
import { levelOf } from './effects.ts';
import { courseKeys, courseStudentLevel, economicSectorKeys, placeKeys, skillKeys, splitAmount } from './ledger.ts';
import { yearlyLimit } from './resources.ts';
import type { GameState } from './state.ts';
import { countryOf } from './trade.ts';
import { fighterPlaces, fighterPool, fighterStrength, risingIn, uprisingBattle, uprisingFields } from './uprising-terms.ts';
import { enemyArmies, firstDigit, morale, ready, strengthsOf } from './war-terms.ts';
import { capitalKeys, newCountry, resourceKeys, subBranchKeys, systemKeys, type CountryState } from './world-turn1.ts';
import { qualityFactor } from './effects.ts';

type Sets = { address: string; value: number }[];
type Moves = { from: string; to: string; amount: number; reason: string }[];
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

function checkSettings(state: GameState): void {
  const u = state.settings.war.uprising;
  if (!(u.startBelow >= -200 && u.startBelow <= 0)) throw new Error(`war.uprising.startBelow must be from -200 to 0: ${u.startBelow}`);
  for (const k of ['startTurns', 'longestYears', 'fightersPerUnit'] as const) if (!(Number.isSafeInteger(u[k]) && u[k] >= 1)) throw new Error(`war.uprising.${k} must be a whole number, 1 or more: ${u[k]}`);
  if (!(Number.isSafeInteger(u.restTurns) && u.restTurns >= 0)) throw new Error(`war.uprising.restTurns must be a whole number, 0 or more: ${u.restTurns}`);
  for (const [k, n] of [['fighterShare', u.fighterShare], ['startFront', u.startFront]] as const) if (!(n > 0 && n < 1)) throw new Error(`war.uprising.${k} must be above 0 and below 1: ${n}`);
  if (!(u.morale > 0)) throw new Error(`war.uprising.morale must be above 0: ${u.morale}`);
  if (!(u.relation >= -100 && u.relation <= 100)) throw new Error(`war.uprising.relation must be from -100 to 100: ${u.relation}`);
}

/** The happiness of the regions of a country, the same in all of them: never below −100. */
export const regionMood = (state: GameState, c: CountryState): number =>
  Math.max(-100, c.happiness + regionPoints(state, c.data.id) - state.settings.war.conquest.regionUnhappiness);

/** The share of its ground forces that a country sends to each uprising, by region; null = by the strength of its enemies. */
export type UprisingOrder = Readonly<Record<string, number>>;
export type UprisingOrdersOf = (countryId: string) => UprisingOrder | null;
export interface UprisingResult { countryId: string; order: UprisingOrder; refusal: string; calcId: number }

/** Why an order must be refused, or ''. */
export function uprisingRefusal(state: GameState, id: string, order: UprisingOrder): string {
  const rising = risingIn(state, id).map((x) => x.region);
  let sum = 0;
  for (const [region, n] of Object.entries(order)) {
    if (!rising.includes(region)) return `there is no uprising in ${region}`;
    if (!(Number.isFinite(n) && n >= 0 && n <= 1)) return `the share of the ground forces must be from 0 to 1: ${n}`;
    sum += n;
  }
  return sum > 1 + 1e-9 ? 'the shares of the ground forces are more than 1 together' : '';
}

/** Stage 2, last: who goes to which uprising. One logged "uprisingPlan" calculation per country with uprisings or an order. */
export function uprisingOrderStage(state: GameState, ordersOf: UprisingOrdersOf = () => null): UprisingResult[] {
  const out: UprisingResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const rising = risingIn(state, id);
    const order = ordersOf(id);
    if (rising.length === 0 && order === null) continue;
    const refusal = order === null ? '' : uprisingRefusal(state, id, order);
    const named = order !== null && refusal === '' ? order : {};
    const size = rising.map(({ region, u }) => (named[region] === undefined ? firstDigit(fighterStrength(u.fighters, state.settings)) : 0));
    const wars = enemyArmies(state, id);
    const all = size.reduce((n, x) => n + x, wars);
    const left = Math.max(0, 1 - Object.values(named).reduce((n, x) => n + x, 0));
    const army = rising.map(({ region }, i) => named[region] ?? (all > 0 ? (left * size[i]) / all : 0));
    const e = calculate(state, { rule: 'uprisingPlan', section: '48', subject: id, inputs: { wars }, result: { ...Object.fromEntries(rising.map(({ region }, i) => [`army.${region}`, army[i]])), refused: refusal === '' ? 0 : 1 },
      ...(refusal === '' ? {} : { note: `refused: ${refusal}` }), sets: rising.map(({ region, u }, i) => ({ address: `world.uprisings.${region}.army`, value: army[i], now: u.army })).filter((x) => x.value !== x.now).map(({ address, value }) => ({ address, value })) });
    if (order !== null) out.push({ countryId: id, order, refusal, calcId: e.id });
  }
  return out;
}

/** The ground forces that this year's split sends to each uprising, whole units that can fight. Taken before the battles of the wars. */
export function garrisons(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of state.countries) {
    const rising = risingIn(state, c.data.id);
    if (rising.length === 0) continue;
    const { ground } = ready(state, c);
    for (const { region, u } of rising) out.set(region, Math.floor(ground * u.army + 1e-9));
  }
  return out;
}

/** Stage 6, after the wars: one battle in every region that rises. One logged "uprisingBattle" calculation each. */
export function uprisingBattleStage(state: GameState, troops: ReadonlyMap<string, number>): void {
  const s = state.settings;
  for (const c of state.countries) for (const { region, u } of risingIn(state, c.data.id)) {
    const id = c.data.id;
    const units = Math.min(troops.get(region) ?? 0, c.forces.ground);
    const fighters = Math.min(u.fighters, fighterPool(c));
    const spirit = morale(c, false, s);
    const each = strengthsOf((k) => levelOf(c, k), spirit, s).ground;
    const done = uprisingBattle(fighters, u.front, units, each, s);
    // The fallen: soldiers by level, fighters by level and place, all in proportion.
    const moves: Moves = [];
    const take = (from: { address: string; n: number }[], amount: number, reason: string): void => {
      const all = from.reduce((n, x) => n + x.n, 0);
      if (amount === 0) return;
      for (const [i, n] of splitAmount(amount, from.map((x) => x.n / all), 1).entries()) if (n > 0) moves.push({ from: from[i].address, to: 'outside.population.workers', amount: n, reason });
    };
    const soldiers = skillKeys.map((k) => ({ address: `${id}.workers.${k}.military`, n: c.jobs[k].military }));
    const dead = Math.min(soldiers.reduce((n, x) => n + x.n, 0), done.unitsLost * s.forces.kinds.ground.soldiers);
    take(soldiers, dead, 'soldiers killed in an uprising');
    take(skillKeys.flatMap((k) => fighterPlaces.map((p) => ({ address: `${id}.workers.${k}.${p}`, n: c.jobs[k][p] }))), done.fightersLost, 'fighters killed in an uprising');
    const lost = dead + done.fightersLost;
    const all = people(c);
    // The fighters were people of this region, so its share falls and that of the others rises a little. The soldiers came from everywhere.
    const shares = lost === 0 ? [] : regionsOf(state, id).map((r) => ({ address: `world.conquered.${r}`, value: Math.max(0, state.conquered[r].share * (all - dead) - (r === region ? done.fightersLost : 0)) / (all - lost) }));
    const field = (k: 'fighters' | 'front', value: number): Sets => (value === u[k] ? [] : [{ address: `world.uprisings.${region}.${k}`, value }]);
    calculate(state, { rule: 'uprisingBattle', section: '48', subject: id, inputs: { fighters, fighterStrength: fighterStrength(fighters, s), units, unitStrength: each, morale: spirit, frontBefore: u.front },
      result: { fightersShare: done.share, front: done.front, fightersLost: done.fightersLost, unitsLost: done.unitsLost, dead }, note: `uprising in ${region}`, moves,
      sets: [...field('front', done.front), ...field('fighters', fighters - done.fightersLost), { address: `world.uprisings.${region}.years`, value: u.years + 1 },
        ...(done.unitsLost > 0 ? [{ address: `${id}.forces.ground`, value: c.forces.ground - done.unitsLost }, { address: `${id}.military`, value: c.military - done.unitsLost }] : []),
        ...(lost > 0 ? [{ address: `${id}.people.workingAge`, value: c.people.workingAge - lost }] : []), ...shares] });
  }
}

/** The changes that end an uprising or a count: every field that is not 0, except `rest`. */
export const quiet = (state: GameState, region: string, rest = 0): Sets => {
  const u = state.uprisings[region];
  return uprisingFields.map((k) => ({ address: `world.uprisings.${region}.${k}`, value: k === 'rest' ? rest : 0, now: u?.[k] ?? 0 })).filter((x) => x.value !== x.now).map(({ address, value }) => ({ address, value }));
};

/** Makes a country of a region again. One logged "freedom" calculation of the old conqueror. */
function setFree(state: GameState, w: CountryState, region: string): void {
  const s = state.settings;
  const winner = w.data.id;
  const { share } = state.conquered[region];
  const own = countries140.find((c) => c.id === region) as Country140;
  const x = newCountry(own, []);
  const order = countries140.map((c) => c.id);
  const at = state.countries.findIndex((c) => order.indexOf(c.data.id) > order.indexOf(region));
  state.countries.splice(at < 0 ? state.countries.length : at, 0, x); // empty until the calculation fills it

  const moves: Moves = [];
  const sets: Sets = [];
  const set = (address: string, value: number, now: number): void => { if (value !== now) sets.push({ address, value }); };
  /** The region's part of an amount leaves the old conqueror. */
  const give = (path: string, has: number, part: number): void => { set(`${region}.${path}`, part, 0); set(`${winner}.${path}`, has - part, has); };
  const whole = (n: number): number => Math.floor(n * share);

  // Workers in their places; the soldiers stay with the army. Students go with their year groups.
  const students = { unskilled: 0, skilled: 0, expert: 0 };
  for (const k of courseKeys) for (const [t, n] of Object.entries(w.education[k])) { give(`education.${k}.${t}`, n, whole(n)); students[courseStudentLevel[k]] += whole(n); }
  for (const k of skillKeys) for (const place of placeKeys) {
    const n = place === 'military' ? 0 : place === 'students' ? students[k] : whole(w.jobs[k][place]);
    if (n > 0) moves.push({ from: `${winner}.workers.${k}.${place}`, to: `${region}.workers.${k}.${place}`, amount: n, reason: 'freed by an uprising' });
  }
  for (const k of ['children', 'workingAge', 'elderly'] as const) give(`people.${k}`, w.people[k], whole(w.people[k]));
  const freed = (['children', 'workingAge', 'elderly'] as const).reduce((n, k) => n + whole(w.people[k]), 0);
  for (const k of ['gdp', 'resourceSales', 'peopleMoney', 'nationalIncome', 'industry', 'infrastructure', 'unemployed'] as const) give(k, w[k], whole(w[k]));
  for (const k of economicSectorKeys) give(`output.${k}`, w.output[k], whole(w.output[k]));
  for (const k of capitalKeys) give(`capital.${k}`, w.capital[k], whole(w.capital[k]));
  for (const k of ['needed', 'fish', 'farmed', 'imported'] as const) give(`food.${k}`, w.food[k], whole(w.food[k]));

  // The land with its limits, and of every mine the part that lies there.
  const rest = dataWith(winner, regionsOf(state, winner).filter((r) => r !== region));
  const timber = (c: Country140): number => Math.round(c.forestKm2 * s.timberM3PerKm2);
  set(`${region}.timberM3`, timber(own), 0);
  set(`${winner}.timberM3`, timber(rest), w.timberM3);
  const [here, there] = [{ ...x, timberM3: timber(own) }, { ...w, data: rest, timberM3: timber(rest) }];
  for (const r of resourceKeys) {
    const [a, b] = [yearlyLimit(here, r, s), yearlyLimit(there, r, s)];
    const part = a + b > 0 ? a / (a + b) : 0;
    const has = w.extractionCapacity[r];
    const gets = Math.min(a, Math.floor(has * part));
    set(`${region}.extractionCapacity.${r}`, gets, 0);
    set(`${winner}.extractionCapacity.${r}`, Math.min(b, has - gets), has);
    for (const [t, n] of Object.entries(w.capacityBuilds[r])) give(`capacityBuilds.${r}.${t}`, n, Math.floor(n * part));
  }

  // What the two have in common now, the science of the conqueror, and the start of a new country.
  for (const k of ['unemploymentRate', 'servicesPerPerson', 'strike', 'budgetEfficiency', 'harvest'] as const) set(`${region}.${k}`, w[k], 0);
  set(`${region}.food.shortage`, w.food.shortage, 0);
  for (const k of subBranchKeys) set(`${region}.research.level.${k}`, w.research.level[k] ?? 0, 0);
  set(`${region}.science`, w.science, 0);
  sets.push({ address: `${region}.system`, value: systemKeys.indexOf(s.startSystem) + 1 }, { address: `${region}.taxRate`, value: s.taxRate }, { address: `${region}.systemChangeOpen`, value: s.revolt.systemChangeTurns }, { address: `${region}.qualityOfLife`, value: qualityFactor(freed, s) });
  for (const [k, n] of Object.entries(s.departmentShares)) set(`${region}.departmentShares.${k}`, n, 0);

  // The old conqueror: no more unhappy region here, the shares of the others grow, −50 between the two and years without war.
  const before = regionPoints(state, winner);
  let left = 0;
  for (const r of regionsOf(state, winner)) if (r !== region) { const n = state.conquered[r].share / (1 - share); left += n; set(`world.conquered.${r}`, n, state.conquered[r].share); }
  const happiness = Math.max(-100, Math.min(100, w.happiness + before - s.war.conquest.regionUnhappiness * left));
  set(`${winner}.happiness`, happiness, w.happiness);
  sets.push({ address: `world.conquered.${region}`, value: 0 }, ...quiet(state, region), { address: `world.relations.${pairKey(winner, region)}`, value: s.war.uprising.relation });
  state.peaces[`${winner}|${region}`] = { first: winner, second: region, tribute: 0, sinceTurn: state.turn, left: 0, missed: 0 }; // 0 until the calculation starts it
  sets.push({ address: `world.peaces.${winner}|${region}`, value: s.war.peace.turns });

  // Old loans under a key of their own.
  for (const [key, l] of Object.entries(state.loans)) {
    const names = key.split('|');
    if (names.length > 2 || !names.includes(region)) continue;
    const next = `${key}|${state.turn}`;
    state.loans[next] = { ...l, status: 0, owed: 0, interest: 0, missed: 0 };
    for (const [a, v] of [['.owed', l.owed], ['.interest', l.interest], ['.missed', l.missed], ['', l.status]] as const) if (v !== 0) sets.push({ address: `world.loans.${key}${a}`, value: 0 }, { address: `world.loans.${next}${a}`, value: v });
  }

  calculate(state, { rule: 'freedom', section: '48', subject: winner, inputs: { share, happinessBefore: w.happiness, years: state.uprisings[region].years, fighters: state.uprisings[region].fighters, since: state.conquered[region].turn },
    result: { people: freed, gdp: whole(w.gdp), landKm2: own.landKm2, happiness }, note: `${region} is a free country again`, moves, sets });
  delete state.conquered[region];
  w.data = dataWith(winner, regionsOf(state, winner));
  for (const c of state.countries) {
    if (c !== w && c !== x && ![...c.landNeighbours, ...c.seaNeighbours].some((n) => n.id === winner)) continue;
    const { land, sea } = neighboursOf(state, c.data.id);
    c.landNeighbours = land;
    c.seaNeighbours = sea;
  }
}

/** End of stage 9, before the conquests of the year: what became of every uprising, and which regions rise next. One logged "uprising" calculation
 *  per region for which something changes, by its owner. */
export function uprisingStage(state: GameState): void {
  checkSettings(state);
  const s = state.settings;
  const u = s.war.uprising;
  const mood = new Map(state.countries.map((c) => [c.data.id, regionMood(state, c)]));
  for (const region of Object.keys(state.conquered)) {
    const record = state.conquered[region];
    const c = countryOf(state, record.by) as CountryState;
    const id = c.data.id;
    const now = state.uprisings[region] ?? { angry: 0, fighters: 0, front: 0, years: 0, rest: 0, army: 0 };
    const happiness = mood.get(id) as number;
    if (now.years > 0 && now.fighters > 0 && now.front >= 1 - 1e-9) { setFree(state, c, region); continue; }
    const angry = happiness < u.startBelow ? Math.min(u.startTurns, now.angry + 1) : 0;
    const next = { ...now, angry, rest: Math.max(0, now.rest - 1) };
    let note = '';
    if (now.years > 0 && (now.fighters === 0 || now.front <= 1e-9 || now.years >= u.longestYears)) {
      Object.assign(next, { angry: 0, fighters: 0, front: 0, years: 0, army: 0, rest: u.restTurns });
      note = `the uprising in ${region} is over: the conqueror keeps it`;
    } else if (now.fighters === 0 && next.rest === 0 && angry >= u.startTurns) {
      const pool = fighterPool(c) - risingIn(state, id).reduce((n, x) => n + x.u.fighters, 0);
      const fighters = Math.floor(Math.min(0.9 * Math.max(0, pool), ((u.fighterShare * -happiness) / 100) * record.share * c.workforce));
      if (fighters > 0) {
        Object.assign(next, { fighters, front: u.startFront });
        note = `${region} rises against ${id}`;
      }
    }
    const sets = uprisingFields.filter((k) => next[k] !== now[k]).map((k) => ({ address: `world.uprisings.${region}.${k}`, value: next[k] }));
    if (sets.length === 0) continue;
    calculate(state, { rule: 'uprising', section: '48', subject: id, inputs: { regionHappiness: happiness, share: record.share, yearsBefore: now.years, frontBefore: now.front, fightersBefore: now.fighters },
      result: { angry: next.angry, fighters: next.fighters, front: next.front, rest: next.rest }, note: note || region, sets });
  }
}
