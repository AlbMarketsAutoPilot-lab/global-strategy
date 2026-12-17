// Births, deaths and ageing (Phase 3 step 1, section 8). Every number is worked out from the start-of-turn values
// and rounded to the nearest whole person (owner, 17 December 2026). Rates are OPEN settings (settings.ts); the
// fixed numbers of the agreed formula (+20 and ÷200 for happiness, ÷10 for health, ×2 for famine) stay here.
import { settings as defaultSettings, type Settings } from './settings.ts';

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
