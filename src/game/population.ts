// Births, deaths and ageing (Phase 3 step 1, section 8). Every number is worked out from the start-of-turn values
// and rounded to the nearest whole person (owner, 17 December 2026). Rates are OPEN settings (settings.ts); the
// fixed numbers of the agreed formula (+20 and ÷200 for happiness, ÷10 for health, ×2 for famine) stay here.
import { settings as defaultSettings, type Settings } from './settings.ts';
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';

export interface People {
  children: number;
  workingAge: number;
  elderly: number;
}

/** Inputs that come from later phases. */
export interface PopulationInputs {
  /** Happiness H, −100 to +100 (Phase 6). */
  happiness: number;
  /** Food supply ÷ food needed; the food factor uses at most 1 (Phase 4). */
  foodRatio: number;
  /** Health science level (Phase 7). */
  healthLevel: number;
  /** Share of food needed that is missing, 0 to 1 (Phase 4). */
  foodShortageShare: number;
}

/** NEUTRAL until their phases (CLAUDE.md 6c): H = 0 (Phase 6), enough food (Phase 4), health level 0 (Phase 7). */
export const neutralInputs: PopulationInputs = { happiness: 0, foodRatio: 1, healthLevel: 0, foodShortageShare: 0 };

/** Happiness factor = 1 + (H − 20) ÷ 200 when H is above +20, otherwise 1. */
export function happinessFactor(h: number): number {
  return h > 20 ? 1 + (h - 20) / 200 : 1;
}

/** Food factor = food supply ÷ food needed, at most 1. */
export function foodFactor(foodRatio: number): number {
  return Math.min(foodRatio, 1);
}

/** Health factor = 1 ÷ (1 + health science level ÷ 10). */
export function healthFactor(level: number): number {
  return 1 / (1 + level / 10);
}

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
  for (const k of ['happiness', 'foodRatio', 'healthLevel', 'foodShortageShare'] as const) {
    if (typeof inputs[k] !== 'number' || !Number.isFinite(inputs[k])) throw new Error(`Input ${k} must be a finite number: ${inputs[k]}`);
  }
  const births = Math.round(start.workingAge * s.birthRate * happinessFactor(inputs.happiness) * foodFactor(inputs.foodRatio));
  const death = healthFactor(inputs.healthLevel) * famineFactor(inputs.foodShortageShare);
  const deaths: People = {
    children: Math.round(start.children * s.deathRates.children * death),
    workingAge: Math.round(start.workingAge * s.deathRates.workingAge * death),
    elderly: Math.round(start.elderly * s.deathRates.elderly * death),
  };
  const agedToWorkingAge = Math.round(start.children * s.ageingShares.childrenToWorkingAge);
  const agedToElderly = Math.round(start.workingAge * s.ageingShares.workingAgeToElderly);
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

/**
 * Stage 4 part (section 41): births, deaths and ageing for every country, with the neutral inputs until Phases 4, 6
 * and 7. All counts come from the start-of-turn people; each country gets three logged calculations (births, deaths,
 * ageing) that set its people values. Workforce and workers are not changed here (Phase 3 step 2).
 */
export function populationStage(state: GameState, inputs: PopulationInputs = neutralInputs): void {
  const s = state.settings;
  for (const c of state.countries) {
    const id = c.data.id;
    const start: People = { ...c.people };
    const r = populationChange(start, inputs, s);
    const p = (k: keyof People) => `${id}.people.${k}`;
    calculate(state, {
      rule: 'births', section: '8', subject: id,
      inputs: { workingAge: start.workingAge, birthRate: s.birthRate, happiness: inputs.happiness,
        happinessFactor: happinessFactor(inputs.happiness), foodFactor: foodFactor(inputs.foodRatio) },
      result: { births: r.births },
      sets: [{ address: p('children'), value: c.people.children + r.births }],
    });
    calculate(state, {
      rule: 'deaths', section: '8', subject: id,
      inputs: { children: start.children, workingAge: start.workingAge, elderly: start.elderly,
        rateChildren: s.deathRates.children, rateWorkingAge: s.deathRates.workingAge, rateElderly: s.deathRates.elderly,
        healthFactor: healthFactor(inputs.healthLevel), famineFactor: famineFactor(inputs.foodShortageShare) },
      result: { children: r.deaths.children, workingAge: r.deaths.workingAge, elderly: r.deaths.elderly },
      sets: [
        { address: p('children'), value: c.people.children - r.deaths.children },
        { address: p('workingAge'), value: c.people.workingAge - r.deaths.workingAge },
        { address: p('elderly'), value: c.people.elderly - r.deaths.elderly },
      ],
    });
    calculate(state, {
      rule: 'ageing', section: '8', subject: id,
      inputs: { children: start.children, workingAge: start.workingAge,
        shareToWorkingAge: s.ageingShares.childrenToWorkingAge, shareToElderly: s.ageingShares.workingAgeToElderly },
      result: { toWorkingAge: r.agedToWorkingAge, toElderly: r.agedToElderly },
      sets: [
        { address: p('children'), value: c.people.children - r.agedToWorkingAge },
        { address: p('workingAge'), value: c.people.workingAge + r.agedToWorkingAge - r.agedToElderly },
        { address: p('elderly'), value: c.people.elderly + r.agedToElderly },
      ],
    });
  }
}
