// Births, deaths and ageing (Phase 3 step 1, section 8). Every number is worked out from the start-of-turn values
// and rounded to the nearest whole person (owner, 17 December 2026). Rates are OPEN settings (settings.ts); the
// fixed numbers of the agreed formula (+20 and ÷200 for happiness, ÷10 for health, ×2 for famine) stay here.
// Science (Phase 7 step 6, section 47; owner, 22 December 2026): Medicine lowers deaths at every age, Public health those of
// children and Longevity those of the elderly; levels on the same deaths are added. Each Longevity level is one more working year.
// Borders (Phase 12 step 5e-4; owner, 24 December 2026): a country with closed doors takes nobody in, the others at most
// settings.immigration.highestShare of their people a year. What does not fit is shared among the other receivers; who finds no place stays
// home. Fast immigration costs happiness in the same year (arrivalPoints, used in happiness.ts).
import { settings as defaultSettings, type Settings } from './settings.ts';
import { levelOf } from './effects.ts';
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { yearGroupSets } from './education.ts';
import { splitAmount, skillKeys, placeKeys, takeFromPlaces, type SkillKey, type Places } from './ledger.ts';

export interface People {
  children: number;
  workingAge: number;
  elderly: number;
}

/** What births, deaths and migration depend on besides the people. */
export interface PopulationInputs {
  /** Happiness H, −100 to +100 at the end of last turn (happiness.ts). */
  happiness: number;
  /** Food supply ÷ food needed last turn; the food factor uses at most 1 (food.ts). */
  foodRatio: number;
  /** Science levels: deaths of all ages, of children, and of the elderly with the years people work. */
  medicine: number;
  publicHealth: number;
  longevity: number;
  /** Share of the food needed that was missing last turn, 0 to 1 (food.ts). */
  foodShortageShare: number;
}

/** NEUTRAL: H = 0, enough food, no science. The game uses lastTurnInputs below. */
export const neutralInputs: PopulationInputs = { happiness: 0, foodRatio: 1, medicine: 0, publicHealth: 0, longevity: 0, foodShortageShare: 0 };

/** Happiness factor = 1 + (H − 20) ÷ 200 when H is above +20, otherwise 1. */
export function happinessFactor(h: number): number {
  return h > 20 ? 1 + (h - 20) / 200 : 1;
}

/** Food factor = food supply ÷ food needed, at most 1. */
export function foodFactor(foodRatio: number): number {
  return Math.min(foodRatio, 1);
}

/** Health factor = 1 ÷ (1 + level ÷ 10); level = the sum of the sciences that lower these deaths. */
export function healthFactor(level: number): number {
  return 1 / (1 + level / 10);
}

/** The health factor of each age group. */
export const healthFactors = (i: PopulationInputs): People => ({
  children: healthFactor(i.medicine + i.publicHealth),
  workingAge: healthFactor(i.medicine),
  elderly: healthFactor(i.medicine + i.longevity),
});

/** Share of the working age who become elderly in a turn: 1 ÷ (45 + Longevity level) with the setting of 1/45. */
export const shareToElderly = (longevity: number, s: Settings): number => s.ageingShares.workingAgeToElderly / (1 + s.ageingShares.workingAgeToElderly * longevity);

/** Famine factor = 1 + 2 × food shortage share. */
export function famineFactor(shortageShare: number): number {
  return 1 + 2 * shortageShare;
}

export interface PopulationChange {
  births: number;
  deaths: People;
  /** Children who become working age. */
  agedToWorkingAge: number;
  /** Working age who become elderly. */
  agedToElderly: number;
  /** People at the end: start + births − deaths ± ageing. */
  end: People;
}

/**
 * Births, deaths and ageing for one country and one turn, all from the start-of-turn people. Each count is rounded
 * to the nearest whole person. Stops with an error if an input is not a finite number, a start value is not a whole
 * number 0 or more, or a group would fall below 0.
 */
export function populationChange(start: People, inputs: PopulationInputs, s: Settings = defaultSettings): PopulationChange {
  for (const k of ['children', 'workingAge', 'elderly'] as const) {
    if (!Number.isSafeInteger(start[k]) || start[k] < 0) throw new Error(`People ${k} must be a whole number, 0 or more: ${start[k]}`);
  }
  for (const k of ['happiness', 'foodRatio', 'medicine', 'publicHealth', 'longevity', 'foodShortageShare'] as const) {
    if (typeof inputs[k] !== 'number' || !Number.isFinite(inputs[k])) throw new Error(`Input ${k} must be a finite number: ${inputs[k]}`);
  }
  const births = Math.round(start.workingAge * s.birthRate * happinessFactor(inputs.happiness) * foodFactor(inputs.foodRatio));
  const health = healthFactors(inputs);
  const famine = famineFactor(inputs.foodShortageShare);
  const deaths: People = {
    children: Math.round(start.children * s.deathRates.children * (health.children * famine)),
    workingAge: Math.round(start.workingAge * s.deathRates.workingAge * (health.workingAge * famine)),
    elderly: Math.round(start.elderly * s.deathRates.elderly * (health.elderly * famine)),
  };
  const agedToWorkingAge = Math.round(start.children * s.ageingShares.childrenToWorkingAge);
  const agedToElderly = Math.round(start.workingAge * shareToElderly(inputs.longevity, s));
  const end: People = {
    children: start.children + births - deaths.children - agedToWorkingAge,
    workingAge: start.workingAge - deaths.workingAge + agedToWorkingAge - agedToElderly,
    elderly: start.elderly - deaths.elderly + agedToElderly,
  };
  for (const k of ['children', 'workingAge', 'elderly'] as const) {
    if (end[k] < 0) throw new Error(`People ${k} would fall below 0 (${end[k]})`);
  }
  return { births, deaths, agedToWorkingAge, agedToElderly, end };
}

/** Inputs of each country this turn; the default gives every country the neutral inputs. */
export type InputsOf = (countryId: string) => PopulationInputs;
const neutralFor: InputsOf = () => neutralInputs;

/** The inputs of the turn being played: happiness and food shortage of last turn, both 0 on turn 1, so turn 1 is neutral; and
 *  the science levels, with those reached earlier in this stage. */
export function lastTurnInputs(state: GameState): InputsOf {
  const by = new Map<string, PopulationInputs>();
  for (const c of state.countries) {
    by.set(c.data.id, { medicine: levelOf(c, 'medicine'), publicHealth: levelOf(c, 'publicHealth'), longevity: levelOf(c, 'longevity'), happiness: c.happiness, foodRatio: 1 - c.food.shortage, foodShortageShare: c.food.shortage });
  }
  return (id) => by.get(id) ?? neutralInputs;
}

/** The outside account that migrating workers pass through; it must end every turn where it started. */
export const migrationAccount = 'outside.migration.workers';

/**
 * Stage 4 part (section 41): population and workforce for every country, with the neutral inputs unless others
 * are given (the game gives last turn's happiness and food shortage: turn.ts). Three rounds, all counts from the start-of-turn people:
 * 1. each country: births, deaths and ageing (three logged calculations that set its people values);
 * 2. the world: migration (Phase 3 step 3): one "emigration" calculation per country that loses people and one
 *    "immigration" calculation per country that takes them in; workers keep their level and move through
 *    outside.migration.workers, which ends the round where it started. When nobody can take emigrants in, each
 *    would-be sender gets an "emigration" calculation that records that nobody left (emigrantsWithNoDestination);
 * 3. each country: workforce (Phase 3 step 2) moves its workers through outside.population.workers so that the
 *    workforce follows working age.
 * Leavers come from every place of their level in proportion, students included; the students' year groups shrink
 * in proportion in the same calculation (Phase 3 step 5, option 1a).
 */
export function populationStage(state: GameState, inputsOf: InputsOf = neutralFor): void {
  const s = state.settings;
  const changes = new Map<string, PopulationChange>();
  const startPopulation = new Map<string, number>();
  const p = (id: string, k: keyof People) => `${id}.people.${k}`;
  for (const c of state.countries) {
    const id = c.data.id;
    const inputs = inputsOf(id);
    const start: People = { ...c.people };
    startPopulation.set(id, start.children + start.workingAge + start.elderly);
    const r = populationChange(start, inputs, s);
    changes.set(id, r);
    calculate(state, {
      rule: 'births', section: '8', subject: id,
      inputs: { workingAge: start.workingAge, birthRate: s.birthRate, happiness: inputs.happiness,
        happinessFactor: happinessFactor(inputs.happiness), foodFactor: foodFactor(inputs.foodRatio) },
      result: { births: r.births },
      sets: [{ address: p(id, 'children'), value: c.people.children + r.births }],
    });
    const health = healthFactors(inputs);
    calculate(state, {
      rule: 'deaths', section: '8', subject: id,
      inputs: { children: start.children, workingAge: start.workingAge, elderly: start.elderly,
        rateChildren: s.deathRates.children, rateWorkingAge: s.deathRates.workingAge, rateElderly: s.deathRates.elderly,
        healthChildren: health.children, healthWorkingAge: health.workingAge, healthElderly: health.elderly, famineFactor: famineFactor(inputs.foodShortageShare) },
      result: { children: r.deaths.children, workingAge: r.deaths.workingAge, elderly: r.deaths.elderly },
      sets: [
        { address: p(id, 'children'), value: c.people.children - r.deaths.children },
        { address: p(id, 'workingAge'), value: c.people.workingAge - r.deaths.workingAge },
        { address: p(id, 'elderly'), value: c.people.elderly - r.deaths.elderly },
      ],
    });
    calculate(state, {
      rule: 'ageing', section: '8', subject: id,
      inputs: { children: start.children, workingAge: start.workingAge,
        shareToWorkingAge: s.ageingShares.childrenToWorkingAge, shareToElderly: shareToElderly(inputs.longevity, s) },
      result: { toWorkingAge: r.agedToWorkingAge, toElderly: r.agedToElderly },
      sets: [
        { address: p(id, 'children'), value: c.people.children - r.agedToWorkingAge },
        { address: p(id, 'workingAge'), value: c.people.workingAge + r.agedToWorkingAge - r.agedToElderly },
        { address: p(id, 'elderly'), value: c.people.elderly + r.agedToElderly },
      ],
    });
  }

  migrationStage(state, inputsOf, startPopulation);

  for (const c of state.countries) {
    const id = c.data.id;
    const r = changes.get(id) as PopulationChange;
    const after: PopulationChange = { ...r, end: { ...c.people } };
    const w = workforceChange({ ...c.workers }, after, s);
    const moves: { from: string; to: string; amount: number; reason: string }[] = [];
    const out = 'outside.population.workers';
    const left = placesCopy(c);
    const leave = (taken: Workers, reason: string) => {
      for (const k of skillKeys) leavePlaces(moves, id, k, left, taken[k], out, reason);
    };
    leave(w.deaths, 'deaths');
    leave(w.retirement, 'retirement');
    leave(w.rounding, 'rounding to working age');
    if (w.newWorkers > 0) moves.push({ from: out, to: `${id}.workers.unskilled.unassigned`, amount: w.newWorkers, reason: 'new workers' });
    calculate(state, {
      rule: 'workforce', section: '8', subject: id,
      inputs: { workingAge: c.people.workingAge, workforceShare: s.workforceShare, workforce: c.workforce,
        workingAgeDeaths: r.deaths.workingAge, agedToElderly: r.agedToElderly },
      result: { target: w.target, newWorkers: w.newWorkers,
        deathsUnskilled: w.deaths.unskilled, deathsSkilled: w.deaths.skilled, deathsExpert: w.deaths.expert,
        retiredUnskilled: w.retirement.unskilled, retiredSkilled: w.retirement.skilled, retiredExpert: w.retirement.expert,
        roundingUnskilled: w.rounding.unskilled, roundingSkilled: w.rounding.skilled, roundingExpert: w.rounding.expert },
      moves,
      sets: yearGroupSets(c, moves),
    });
    if (c.workforce !== w.target) throw new Error(`${id} workforce ${c.workforce} does not match its target ${w.target}`);
  }
}

/** A copy of a country's places by level, to take several groups of leavers from in turn. */
function placesCopy(c: GameState['countries'][number]): Record<SkillKey, Places> {
  return { unskilled: { ...c.jobs.unskilled }, skilled: { ...c.jobs.skilled }, expert: { ...c.jobs.expert } };
}

/** Adds the moves for `count` workers of one level leaving every place in proportion (owner, 17 December 2026),
 *  and takes them off the copy `left` so that a later group is taken from what remains. */
function leavePlaces(moves: { from: string; to: string; amount: number; reason: string }[], id: string, k: SkillKey,
  left: Record<SkillKey, Places>, count: number, to: string, reason: string): void {
  if (count <= 0) return;
  const taken = takeFromPlaces(left[k], count);
  for (const pl of placeKeys) {
    if (taken[pl] <= 0) continue;
    left[k][pl] -= taken[pl];
    moves.push({ from: `${id}.workers.${k}.${pl}`, to, amount: taken[pl], reason });
  }
}

/** Round 2 of stage 4: world migration (section 8), logged and moved as populationStage describes. */
function migrationStage(state: GameState, inputsOf: InputsOf, startPopulation: Map<string, number>): void {
  const s = state.settings;
  const list: MigrationCountry[] = [];
  const happiness = new Map<string, number>();
  for (const c of state.countries) {
    const h = inputsOf(c.data.id).happiness;
    happiness.set(c.data.id, h);
    list.push({ id: c.data.id, population: startPopulation.get(c.data.id) as number, workingAge: c.people.workingAge,
      happiness: h, workers: { ...c.workers }, closed: c.bordersClosed === 1 });
  }
  const plan = migrationPlan(list, s);
  const before = state.ledger.outside[migrationAccount] ?? 0;
  const closedDoors: Record<string, number> = plan.closedDoors > 0 ? { closedDoors: plan.closedDoors } : {};
  if (plan.noDestination) {
    for (const m of list) {
      const would = emigrationCount(m.population, m.happiness, m.workingAge, s);
      if (would <= 0) continue;
      calculate(state, {
        rule: 'emigration', section: '8', subject: m.id,
        inputs: { population: m.population, happiness: m.happiness, emigrationDivisor: s.emigrationDivisor,
          wouldLeave: would, countriesAboveThreshold: plan.closedDoors, ...closedDoors },
        result: { emigrants: 0, noDestinationStayHome: 1, stayHome: would },
      });
    }
    return;
  }
  for (const e of plan.emigration) {
    const c = state.countries.find((x) => x.data.id === e.id) as (typeof state.countries)[number];
    const moves: { from: string; to: string; amount: number; reason: string }[] = [];
    const left = placesCopy(c);
    for (const k of skillKeys) leavePlaces(moves, e.id, k, left, e.workers[k], migrationAccount, 'emigration');
    calculate(state, {
      rule: 'emigration', section: '8', subject: e.id,
      inputs: { population: startPopulation.get(e.id) as number, happiness: happiness.get(e.id) as number,
        emigrationDivisor: s.emigrationDivisor, workingAge: c.people.workingAge, workforceShare: s.workforceShare,
        brainDrainSkilled: brainDrainWeights.skilled, brainDrainExpert: brainDrainWeights.expert, ...closedDoors },
      result: { emigrants: e.people, workersUnskilled: e.workers.unskilled, workersSkilled: e.workers.skilled, workersExpert: e.workers.expert, ...(e.stayHome > 0 ? { stayHome: e.stayHome } : {}) },
      sets: e.people === 0 ? [] : [{ address: `${e.id}.people.workingAge`, value: c.people.workingAge - e.people }, ...yearGroupSets(c, moves)],
      moves,
    });
  }
  for (const i of plan.immigration) {
    const c = state.countries.find((x) => x.data.id === i.id) as (typeof state.countries)[number];
    const moves: { from: string; to: string; amount: number; reason: string }[] = [];
    for (const k of skillKeys) if (i.workers[k] > 0) moves.push({ from: migrationAccount, to: `${i.id}.workers.${k}.unassigned`, amount: i.workers[k], reason: 'immigration' });
    calculate(state, {
      rule: 'immigration', section: '8', subject: i.id,
      inputs: { worldEmigrants: plan.worldEmigrants, population: startPopulation.get(i.id) as number,
        happiness: happiness.get(i.id) as number, threshold: immigrationThreshold, highestShare: s.immigration.highestShare, ...closedDoors },
      result: { immigrants: i.people, workersUnskilled: i.workers.unskilled, workersSkilled: i.workers.skilled, workersExpert: i.workers.expert },
      sets: [{ address: `${i.id}.people.workingAge`, value: c.people.workingAge + i.people }],
      moves,
    });
  }
  const after = state.ledger.outside[migrationAccount] ?? 0;
  if (after !== before) throw new Error(`World migration does not net to 0: ${migrationAccount} changed by ${after - before}`);
}

export type Workers = Record<SkillKey, number>;

export interface WorkforceChange {
  /** Workforce at the end = working age at the end × workforceShare, rounded to the nearest whole person. */
  target: number;
  /** Workers who died, taken from each level in proportion to its workers. */
  deaths: Workers;
  /** Workers who became elderly, taken from each level in proportion to its workers. */
  retirement: Workers;
  /** Extra leavers when rounding leaves the workforce above its target (only in very small countries). */
  rounding: Workers;
  /** New workers; they all join as unskilled. */
  newWorkers: number;
  /** Workers by level at the end. */
  end: Workers;
}

function total(w: Workers): number {
  return w.unskilled + w.skilled + w.expert;
}

/** Takes `count` workers (at most all of them) from the levels in proportion to the workers each has, in whole
 *  people that add up exactly (largest remainder). No level loses more than it has. */
export function takeInProportion(workers: Workers, count: number): Workers {
  const all = total(workers);
  const n = Math.min(count, all);
  if (n <= 0) return { unskilled: 0, skilled: 0, expert: 0 };
  const [unskilled, skilled, expert] = splitAmount(n, skillKeys.map((k) => workers[k] / all), 1);
  return { unskilled, skilled, expert };
}

/**
 * Workforce follows working age (Phase 3 step 2, section 8) for one country and one turn. Working-age deaths and
 * retirement leave the workforce × share, each from every level in proportion; then new workers join as unskilled
 * so that the workforce ends at round(working age at the end × share). If rounding leaves it above that, the extra
 * leave in proportion too.
 */
export function workforceChange(start: Workers, change: PopulationChange, s: Settings = defaultSettings): WorkforceChange {
  for (const k of skillKeys) {
    if (!Number.isSafeInteger(start[k]) || start[k] < 0) throw new Error(`Workers ${k} must be a whole number, 0 or more: ${start[k]}`);
  }
  const target = Math.round(change.end.workingAge * s.workforceShare);
  const w: Workers = { ...start };
  const takeOut = (count: number): Workers => {
    const t = takeInProportion(w, count);
    for (const k of skillKeys) w[k] -= t[k];
    return t;
  };
  const deaths = takeOut(Math.round(change.deaths.workingAge * s.workforceShare));
  const retirement = takeOut(Math.round(change.agedToElderly * s.workforceShare));
  const rounding = takeOut(Math.max(0, total(w) - target));
  const newWorkers = target - total(w);
  w.unskilled += newWorkers;
  return { target, deaths, retirement, rounding, newWorkers, end: w };
}

// Migration and brain drain (Phase 3 step 3, section 8). The fixed numbers of the agreed formula stay here: only
// countries with H above +20 take in emigrants, and skilled and expert workers are twice as likely to leave as their
// share of the workforce (owner, 17 December 2026: experts count like skilled).

/** Countries with H above this take in the world's emigrants (section 8, fixed). */
export const immigrationThreshold = 20;
/** Brain drain: how much more likely each level is to leave than its share of the workforce (section 8, fixed). */
export const brainDrainWeights: Workers = { unskilled: 1, skilled: 2, expert: 2 };

/** Emigrants of one country = round(population × |H| ÷ emigrationDivisor) when H is below 0, otherwise 0; never
 *  more than `maxLeavers` (its working age after births, deaths and ageing: migrants are working age). */
export function emigrationCount(population: number, h: number, maxLeavers: number, s: Settings = defaultSettings): number {
  if (!(h < 0)) return 0;
  return Math.min(Math.round((population * Math.abs(h)) / s.emigrationDivisor), maxLeavers);
}

/**
 * Takes `count` workers (at most all of them) from the levels in proportion to workers × weight, in whole people
 * that add up exactly (largest remainder). A level that would lose more than it has gives all it has, and the rest
 * is shared again among the other levels.
 */
export function takeWeighted(workers: Workers, count: number, weights: Workers): Workers {
  const out: Workers = { unskilled: 0, skilled: 0, expert: 0 };
  let left = Math.min(count, total(workers));
  const open = new Set<SkillKey>(skillKeys);
  while (left > 0) {
    const keys: SkillKey[] = [];
    for (const k of skillKeys) if (open.has(k) && workers[k] - out[k] > 0 && weights[k] > 0) keys.push(k);
    if (keys.length === 0) break;
    let sum = 0;
    for (const k of keys) sum += (workers[k] - out[k]) * weights[k];
    const shares: number[] = [];
    for (const k of keys) shares.push(((workers[k] - out[k]) * weights[k]) / sum);
    const parts = splitAmount(left, shares, 1);
    let capped = false;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const room = workers[k] - out[k];
      if (parts[i] >= room) {
        out[k] += room;
        left -= room;
        open.delete(k);
        capped = true;
      }
    }
    if (!capped) {
      for (let i = 0; i < keys.length; i++) out[keys[i]] += parts[i];
      left = 0;
    }
  }
  return out;
}

export interface MigrationCountry {
  id: string;
  /** Population at the start of the turn (emigration and the immigration shares use it). */
  population: number;
  /** Working age after births, deaths and ageing: the most people who can leave. */
  workingAge: number;
  /** Happiness H. */
  happiness: number;
  /** Workers by level now. */
  workers: Workers;
  /** Takes nobody in (borders.ts); missing = open doors. */
  closed?: boolean;
}

export interface MigrationFlow {
  id: string;
  /** Working-age people who leave (emigration) or arrive (immigration). */
  people: number;
  /** Those of them who are workers, by level; they keep their skills. */
  workers: Workers;
}

export interface MigrationPlan {
  /** stayHome = those who wanted to leave but found no place. */
  emigration: (MigrationFlow & { stayHome: number })[];
  immigration: MigrationFlow[];
  /** World emigrants this turn (after the no-destination rule). */
  worldEmigrants: number;
  /** True when there were would-be emigrants but no country had H above +20. */
  noDestination: boolean;
  /** Would-be emigrants before the no-destination rule and the yearly limits. */
  wouldBeEmigrants: number;
  /** Countries with H above +20 that take nobody in. */
  closedDoors: number;
}

/** Whole people (at most `total`) for receivers with these weights, none above its limit: who does not fit is shared among the others. */
export function shareWithLimits(total: number, weights: readonly number[], limits: readonly number[]): number[] {
  const out = weights.map(() => 0);
  let open: number[] = [];
  for (let i = 0; i < weights.length; i++) if (weights[i] > 0) open.push(i);
  let left = total;
  while (left > 0 && open.length > 0) {
    let sum = 0;
    for (const i of open) sum += weights[i];
    const parts = splitAmount(left, open.map((i) => weights[i] / sum), 1);
    const full = open.filter((i, n) => parts[n] >= limits[i]);
    if (full.length === 0) {
      open.forEach((i, n) => { out[i] = parts[n]; });
      break;
    }
    for (const i of full) {
      out[i] = limits[i];
      left -= limits[i];
    }
    open = open.filter((i) => !full.includes(i));
  }
  return out;
}

/** The arrivals of this turn as a share of the people at its start, by country, from the log; the others are missing. */
export function arrivalsNow(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule === 'immigration') out.set(e.subject, e.result.immigrants / e.inputs.population);
  }
  return out;
}

/** Happiness points that this share of arrivals costs in its year. */
export const arrivalPoints = (share: number, s: Settings): number => s.immigration.pointsPerPercent * 100 * Math.max(0, share - s.immigration.freeShare);

/**
 * World migration for one turn (section 8). Countries with H below 0 lose population × |H| ÷ emigrationDivisor
 * working-age people; round(emigrants × workforceShare) of them are workers, taken by level with the brain-drain
 * weights. All the world's emigrants, and each level's emigrant workers, are split in whole people to the countries
 * with H above +20 and open doors in proportion to (H − 20) × population, none above its yearly limit. When all are full, every sender
 * keeps the same share of its would-be emigrants. Nobody is created or lost. When no country has H above
 * +20 and open doors, settings.emigrantsWithNoDestination decides ("stayHome": nobody leaves).
 */
export function migrationPlan(countries: readonly MigrationCountry[], s: Settings = defaultSettings): MigrationPlan {
  for (const c of countries) {
    for (const k of ['population', 'workingAge'] as const) {
      if (!Number.isSafeInteger(c[k]) || c[k] < 0) throw new Error(`${c.id} ${k} must be a whole number, 0 or more: ${c[k]}`);
    }
    if (typeof c.happiness !== 'number' || !Number.isFinite(c.happiness)) throw new Error(`${c.id} happiness must be a finite number: ${c.happiness}`);
  }
  const { highestShare } = s.immigration;
  if (!(highestShare >= 0)) throw new Error(`immigration.highestShare must be 0 or more: ${highestShare}`);
  const senders: { c: MigrationCountry; would: number }[] = [];
  let wouldBe = 0;
  for (const c of countries) {
    const would = emigrationCount(c.population, c.happiness, c.workingAge, s);
    if (would <= 0) continue;
    senders.push({ c, would });
    wouldBe += would;
  }
  const receivers: MigrationCountry[] = [];
  let closedDoors = 0;
  for (const c of countries) {
    if (!(c.happiness > immigrationThreshold && c.population > 0)) continue;
    if (c.closed === true) closedDoors++; else receivers.push(c);
  }
  if (wouldBe > 0 && receivers.length === 0) {
    if (s.emigrantsWithNoDestination !== 'stayHome') throw new Error(`Unknown emigrantsWithNoDestination: ${s.emigrantsWithNoDestination}`);
    return { emigration: [], immigration: [], worldEmigrants: 0, noDestination: true, wouldBeEmigrants: wouldBe, closedDoors };
  }
  const people = shareWithLimits(wouldBe, receivers.map((c) => (c.happiness - immigrationThreshold) * c.population), receivers.map((c) => Math.floor(c.population * highestShare)));
  let worldEmigrants = 0;
  for (const n of people) worldEmigrants += n;
  const leave = worldEmigrants === wouldBe ? senders.map((x) => x.would) : splitAmount(worldEmigrants, senders.map((x) => x.would / wouldBe), 1);
  const emigration = senders.map(({ c, would }, i) => ({ id: c.id, people: leave[i], stayHome: would - leave[i], workers: takeWeighted(c.workers, Math.round(leave[i] * s.workforceShare), brainDrainWeights) }));
  const immigration: MigrationFlow[] = [];
  if (worldEmigrants > 0) {
    const shares = people.map((n) => n / worldEmigrants);
    const byLevel: Record<SkillKey, number[]> = { unskilled: [], skilled: [], expert: [] };
    for (const k of skillKeys) {
      let pool = 0;
      for (const e of emigration) pool += e.workers[k];
      byLevel[k] = splitAmount(pool, shares, 1);
    }
    for (let i = 0; i < receivers.length; i++) {
      if (people[i] === 0 && byLevel.unskilled[i] + byLevel.skilled[i] + byLevel.expert[i] === 0) continue;
      immigration.push({ id: receivers[i].id, people: people[i],
        workers: { unskilled: byLevel.unskilled[i], skilled: byLevel.skilled[i], expert: byLevel.expert[i] } });
    }
  }
  return { emigration, immigration, worldEmigrants, noDestination: false, wouldBeEmigrants: wouldBe, closedDoors };
}
