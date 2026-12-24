// Happiness (Phase 6 step 7, section 13; owner, 22 December 2026). The last part of stage 9, from this turn's values, for use
// in the next turn: births and migration (population.ts) and revolts (revolts.ts). 0 before turn 1, so turn 1 is neutral.
// - Nine inputs, each scored from −100 to +100; happiness = sum of weight × score ÷ sum of weights, from −100 to +100.
// - Income (GDP), services and infrastructure (which stands for housing too) and culture, all per person, are compared with
//   the world average = world total ÷ world population: 100 × (ratio − 1) ÷ (ratio + 1), and 0 when that average is 0.
// - Food, jobs and taxes fall in a straight line (settings.happiness). Security is +20 in peace and −50 in a war, 30 less
//   for a country that pays tribute (Phase 12 step 4; together: −10 and −80). Score and weight of freedom come from the system of government (settings.systems).
// - A food shortage of foodCapFrom or more keeps happiness at 0 or below; it never raises a negative value.
// - Science (Phase 7 step 6): Public health adds 3 points per level to the services score, at most +100; Wellbeing adds 2 per
//   level to the total, at most +100 and before the food cap, so a hungry country stays at 0 or below. Neither is compared
//   with the world, so all countries can rise together.
// - Unrest from foreign agents (Phase 11 step 4, spy-actions.ts) is taken off last, after the food cap, for this one turn, down to
//   −100 at most. The calculation names the points, never the country behind them.
// - War weariness (Phase 12 step 5c, war-terms.ts) is taken off together with Wellbeing, before the food cap.
// - Quality of life (Phase 12 step 5e-4, quality.ts) is added together with Wellbeing, before the food cap: 10 × (factor − 1). The cost of fast
//   immigration is taken off there too: 5 points for each percent of arrivals above 1% of the people, for this year only.
// - A country that used atomic bombs first (Phase 12 step 8, bomb-terms.ts) loses 20 points for 10 turns, before the food cap.
// Later phases add events.
import { userPenalty } from './bomb-terms.ts';
import { regionPoints } from './conquest-terms.ts';
import { qualityPoints, servicesPoints, wellbeingPoints } from './effects.ts';
import { unrestNow } from './knowledge.ts';
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { arrivalPoints, arrivalsNow } from './population.ts';
import { tributesOf } from './peace-terms.ts';
import { systemRules } from './systems.ts';
import { warOf, wearyPoints } from './war-terms.ts';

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

/** The security score now: at peace or at war, less while the country pays tribute, once whatever the number of tributes. */
export function securityScore(state: GameState, id: string): number {
  const h = state.settings.happiness;
  return limited((warOf(state, id) === null ? h.peace : h.war) - (tributesOf(state, id).length > 0 ? h.tribute : 0));
}

/** The nine scores of a country. */
export function happinessScores(c: CountryState, world: WorldAverages, s: Settings, security: number = s.happiness.peace): Scores {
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
    security,
    culture: ratioScore(each(c.culture), world.culture),
    freedom: systemRules(c, s).freedomScore,
  };
}

/** Weighted average of the scores, before Wellbeing, quality of life, immigration, war weariness, conquered regions and the food cap. */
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
 *  the food cap and unrest. The other weights are settings. */
export function happinessStage(state: GameState): void {
  const s = state.settings;
  const world = worldAverages(state);
  const unrest = unrestNow(state);
  const arrivals = arrivalsNow(state);
  for (const c of state.countries) {
    const id = c.data.id;
    const scores = happinessScores(c, world, s, securityScore(state, id));
    const { freedomWeight } = systemRules(c, s);
    const wellbeing = wellbeingPoints(c, s);
    const warWeariness = wearyPoints(c, s);
    const quality = qualityPoints(c, s);
    const immigration = arrivalPoints(arrivals.get(id) ?? 0, s);
    const regions = regionPoints(state, id);
    const bombs = userPenalty(state, id).happiness;
    const uncapped = limited(weighted(scores, freedomWeight, s) + wellbeing - warWeariness - regions - bombs + quality - immigration);
    const capped = c.food.shortage >= s.happiness.foodCapFrom ? Math.min(0, uncapped) : uncapped;
    const foreignAgents = unrest.get(id) ?? 0;
    const happiness = limited(capped - foreignAgents);
    calculate(state, { rule: 'happiness', section: '13', subject: id,
      inputs: { ...scores, ...(wellbeing > 0 ? { wellbeing } : {}), ...(warWeariness > 0 ? { warWeariness } : {}), ...(regions > 0 ? { regions } : {}), ...(bombs > 0 ? { atomicBombs: bombs } : {}), ...(quality !== 0 ? { qualityOfLife: quality } : {}), ...(immigration > 0 ? { immigration } : {}), ...(foreignAgents > 0 ? { foreignAgents } : {}), freedomWeight, foodShortage: c.food.shortage, unemploymentRate: c.unemploymentRate, taxRate: c.taxRate, population: population(c),
        worldIncome: world.income, worldServices: world.services, worldInfrastructure: world.infrastructure, worldCulture: world.culture },
      result: { uncapped, happiness },
      sets: happiness !== c.happiness ? [{ address: `${id}.happiness`, value: happiness }] : [] });
  }
}
