// Happiness (Phase 6 step 7, section 13; owner, 22 December 2026). The last part of stage 9, from this turn's values, for use
// in the next turn: births and migration (population.ts) and revolts (revolts.ts). 0 before turn 1, so turn 1 is neutral.
// - Nine inputs, each scored from −100 to +100; happiness = sum of weight × score ÷ sum of weights, from −100 to +100.
// - Income (GDP), services and infrastructure (which stands for housing too) and culture, all per person, are compared with
//   the world average = world total ÷ world population: 100 × (ratio − 1) ÷ (ratio + 1), and 0 when that average is 0.
// - Food, jobs and taxes fall in a straight line (settings.happiness). Security is +20 until war and tribute
//   exist, +10 for a voluntary member of an alliance (its leader too) and −30 for a forced one (Phase 9 step 2). Score and weight of freedom come from the system of government (settings.systems).
// - A food shortage of foodCapFrom or more keeps happiness at 0 or below; it never raises a negative value.
// - Science (Phase 7 step 6): Public health adds 3 points per level to the services score, at most +100; Wellbeing adds 2 per
//   level to the total, at most +100 and before the food cap, so a hungry country stays at 0 or below. Neither is compared
//   with the world, so all countries can rise together.
// Later phases add spy actions and events.
import { servicesPoints, wellbeingPoints } from './effects.ts';
import type { GameState, MembershipType } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { systemRules } from './systems.ts';

export const happinessKeys = ['food', 'income', 'jobs', 'taxes', 'services', 'infrastructure', 'security', 'culture', 'freedom'] as const;
export type HappinessKey = (typeof happinessKeys)[number];
export type Scores = Record<HappinessKey, number>;

const limited = (n: number): number => Math.max(-100, Math.min(100, n));

/** Own value against the world average: equal = 0, double = +33, a third = −50, nothing = −100. */
export function ratioScore(own: number, worldAverage: number): number {
  return worldAverage > 0 ? (100 * (own - worldAverage)) / (own + worldAverage) : 0;
}

/** World averages per person. */
export interface WorldAverages {
  income: number;
  services: number;
  infrastructure: number;
  culture: number;
}

const population = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

export function worldAverages(state: GameState): WorldAverages {
  const total: WorldAverages = { income: 0, services: 0, infrastructure: 0, culture: 0 };
  let people = 0;
  for (const c of state.countries) {
    const p = population(c);
    people += p;
    total.income += c.gdp;
    total.services += c.servicesPerPerson * p;
    total.infrastructure += c.infrastructure;
    total.culture += c.culture;
  }
  if (people === 0) return total;
  return { income: total.income / people, services: total.services / people, infrastructure: total.infrastructure / people, culture: total.culture / people };
}

/** The nine scores of a country; member = its place in an alliance, if it is in one. */
export function happinessScores(c: CountryState, world: WorldAverages, s: Settings, member: MembershipType | null = null): Scores {
  const h = s.happiness;
  const people = population(c);
  const each = (total: number): number => (people > 0 ? total / people : 0);
  return {
    food: limited(h.food.fed - h.food.perShare * c.food.shortage),
    income: ratioScore(each(c.gdp), world.income),
    jobs: limited(h.jobs.none - h.jobs.perShare * c.unemploymentRate),
    taxes: limited(h.taxes.none - h.taxes.perShare * c.taxRate),
    services: limited(ratioScore(c.servicesPerPerson, world.services) + servicesPoints(c, s)),
    infrastructure: ratioScore(each(c.infrastructure), world.infrastructure),
    security: limited(h.peace + (member === null ? 0 : h.membership[member])),
    culture: ratioScore(each(c.culture), world.culture),
    freedom: systemRules(c, s).freedomScore,
  };
}

/** Weighted average of the scores, before Wellbeing and the food cap. */
export function weighted(scores: Scores, freedomWeight: number, s: Settings): number {
  let sum = 0;
  let weights = 0;
  for (const k of happinessKeys) {
    const w = k === 'freedom' ? freedomWeight : s.happiness.weights[k];
    if (!(Number.isFinite(w) && w >= 0)) throw new Error(`The happiness weight of ${k} must be 0 or more: ${w}`);
    sum += w * scores[k];
    weights += w;
  }
  if (weights === 0) throw new Error('The happiness weights add up to 0');
  return limited(sum / weights);
}

/** End of stage 9: one logged "happiness" calculation per country, with every score, the freedom weight and the value before
 *  the food cap. The other weights are settings. */
export function happinessStage(state: GameState): void {
  const s = state.settings;
  const world = worldAverages(state);
  const members = new Map(state.alliances.flatMap((a) => a.members.map((m) => [m.countryId, m.type] as const)));
  for (const c of state.countries) {
    const id = c.data.id;
    const scores = happinessScores(c, world, s, members.get(id));
    const { freedomWeight } = systemRules(c, s);
    const wellbeing = wellbeingPoints(c, s);
    const uncapped = limited(weighted(scores, freedomWeight, s) + wellbeing);
    const happiness = c.food.shortage >= s.happiness.foodCapFrom ? Math.min(0, uncapped) : uncapped;
    calculate(state, { rule: 'happiness', section: '13', subject: id,
      inputs: { ...scores, ...(wellbeing > 0 ? { wellbeing } : {}), freedomWeight, foodShortage: c.food.shortage, unemploymentRate: c.unemploymentRate, taxRate: c.taxRate, population: population(c),
        worldIncome: world.income, worldServices: world.services, worldInfrastructure: world.infrastructure, worldCulture: world.culture },
      result: { uncapped, happiness },
      sets: happiness !== c.happiness ? [{ address: `${id}.happiness`, value: happiness }] : [] });
  }
}
