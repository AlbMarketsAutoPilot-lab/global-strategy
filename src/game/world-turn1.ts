// The turn-1 world state (Phase 1 step 9, sections 2, 7 and 8). Built from the data files and src/game/settings.ts
// when needed, not stored, so changing a setting changes the world. Every country follows the same rules: only
// real population, geography and resources differ; everything else starts at 0 or empty.
import { countries140, type Country140 } from '../data/countries140.ts';
import { map140 } from '../maps/map140.ts';
import { sea140 } from '../maps/sea140.ts';
import { distanceKm } from '../maps/distance.ts';
import { qualityFactor } from './effects.ts';
import { budgetEfficiency, newStaff } from './government.ts';
import { newFarmers, type NewFarmers } from './farming.ts';
import { rateRefusal, systemProblem } from './systems.ts';
import { settings as defaultSettings, type Settings } from './settings.ts';
import type { CourseKey, EconomicSectorKey, Places, SectorKey, SkillKey } from './ledger.ts';

/** The 13 resources; extraction capacity starts at 0 for each (section 7). */
export const resourceKeys = [
  'farmlandHa', 'waterKm3', 'fishT', 'forestKm2', 'oilKbd', 'gasBcm', 'coalKt',
  'ironOreKt', 'copperKt', 'bauxiteKt', 'rareEarthsT', 'lithiumT', 'uraniumTu',
] as const;
export type ResourceKey = (typeof resourceKeys)[number];
/** Everything a country can hold in stock and trade: the 13 resources and food (Phase 5 step 4; owner, 22 December 2026).
 *  Food is made by farming, has no yearly limit of its own and is never stored from one turn to the next. */
export const goodKeys = [...resourceKeys, 'food'] as const;
export type GoodKey = (typeof goodKeys)[number];

/** What a country ate in the last turn played, in food units (food.ts). shortage = 0 to 1; it acts on births and deaths of
 *  the next turn. */
export const foodRecordKeys = ['needed', 'fish', 'farmed', 'imported', 'shortage'] as const;
export type FoodRecordKey = (typeof foodRecordKeys)[number];

/** The sectors that hold capital (section 6). Mining is not one of them: its capital is the extraction capacity
 *  (Phase 5, owner, 22 December 2026), so it is not counted twice. */
export const capitalKeys = ['agriculture', 'industry', 'manufacturing', 'energy', 'services', 'tourism', 'trade', 'finance'] as const satisfies readonly EconomicSectorKey[];
export type CapitalKey = (typeof capitalKeys)[number];

/** The departments that exist so far (section 11; departments.ts lists the closed ones). */
export const departmentKeys = ['economy', 'health', 'infrastructure', 'education', 'science', 'diplomacy', 'spying', 'defence'] as const;
export type DepartmentKey = (typeof departmentKeys)[number];

/** The five forces of section 48 (forces.ts). */
export const forceKeys = ['ground', 'bombers', 'drones', 'airDefence', 'destroyers', 'battleships', 'carriers'] as const;
export type ForceKey = (typeof forceKeys)[number];
/** The three kinds of ships (Phase 12 step 3b; owner, 23 December 2026); they replace the navy. */
export const shipKeys = ['destroyers', 'battleships', 'carriers'] as const;
export type ShipKey = (typeof shipKeys)[number];

/** The 23 sub-branches of science (sections 14 and 47), in the concept's order. `space` is the military domain,
 *  `satellites` is "Space and satellites" (science.ts). */
export const subBranchKeys = [
  'land', 'sea', 'air', 'space',
  'agriculture', 'mining', 'energy', 'industry', 'manufacturing', 'services',
  'robotics', 'semiconductors', 'artificialIntelligence', 'computing', 'materials', 'renewableEnergy', 'satellites', 'transport',
  'medicine', 'publicHealth', 'biotechnology', 'longevity', 'wellbeing',
] as const;
export type SubBranchKey = (typeof subBranchKeys)[number];
/** The sub-branches for war (section 48): points only by order (science.ts). */
export const militarySubBranches = ['land', 'sea', 'air', 'space'] as const satisfies readonly SubBranchKey[];
/** What a country keeps per sub-branch: its level, the points towards the next one, and its share of the points. */
export const researchKeys = ['level', 'points', 'share'] as const;
export type ResearchKey = (typeof researchKeys)[number];

/** The premade systems of government of section 46 (rules in settings.systems, systems.ts). The log holds only numbers, so
 *  it shows a system as its place in this list, from 1: never change the order. */
export const systemKeys = ['marketDemocracy', 'socialDemocracy', 'singlePartyState', 'militaryRule', 'autocracy', 'aiTechnocracy'] as const;
export type SystemKey = (typeof systemKeys)[number];

export interface Neighbour {
  id: string;
  /** great-circle km between the two centres */
  km: number;
}

export interface CountryState {
  /** Real data, copied unchanged from src/data/countries140.ts. */
  data: Country140;
  landNeighbours: Neighbour[];
  seaNeighbours: Neighbour[];
  people: { children: number; workingAge: number; elderly: number };
  workforce: number;
  /** Workers by level: always the sum of the level's places in jobs (kept by the ledger). */
  workers: { unskilled: number; skilled: number; expert: number };
  /** Workers by level and place (unassigned or a sector); the ledger accounts <country>.workers.<level>.<place>. */
  jobs: Record<SkillKey, Places>;
  /** Year groups of each course (Phase 3 step 5, section 8): students still studying by the turn they enrolled, as
   *  text keys ("3" = enrolled on turn 3). Each course's groups add up to its students place; an empty group is
   *  removed. Value addresses <country>.education.<course>.<turn> (calclog.ts). */
  education: Record<CourseKey, Record<string, number>>;
  /** Value added of the 9 sectors in the last turn played, money units (gdp.ts). 0 before turn 1 (section 7). */
  gdp: number;
  /** The part of that GDP that came from selling the country's own resources to others: the budget already has it, so it is
   *  not taxed again (Phase 5 step 5). */
  resourceSales: number;
  /** What the people had left after tax this turn, money units (budget.ts): they buy missing food with it. It is only a
   *  value, not an account; what they spend is in the log. 0 before turn 1 (Phase 5 step 6). */
  peopleMoney: number;
  /** National budget of section 49, money units (budget.ts): this turn's tax + the resource sales and tourist fees received last
   *  turn, without the reserve. Set in stage 2, 0 before turn 1. Only a value, not an account. */
  nationalIncome: number;
  industry: number;
  infrastructure: number;
  /** The sum of all science levels (Phase 7 step 1); the science victory needs 300 (section 54). */
  science: number;
  /** Science per sub-branch (science.ts); a missing value is 0. No shares at all = equal shares for every open sub-branch.
   *  Value addresses <country>.research.<level|points|share>.<sub-branch>. */
  research: Record<ResearchKey, Partial<Record<SubBranchKey, number>>>;
  /** The sum of the five forces, units of power. */
  military: number;
  /** Power of each force, whole units (forces.ts, section 48); 0 at the start. Value addresses <country>.forces.<force>. */
  forces: Record<ForceKey, number>;
  /** Standing shares of the defence money for each force, together 1; empty = equal for all it can use. Value addresses
   *  <country>.forceShares.<force>; a missing value is 0. */
  forceShares: Partial<Record<ForceKey, number>>;
  /** This year's secret war plan as its number in warPlans (war-terms.ts), from 1; 0 = not at war (Phase 12 step 3). */
  warPlan: number;
  /** Years of war weariness (war-terms.ts, section 48): grows on foreign land, fades in peace; may end in a half (Phase 12 step 5c). */
  warYears: number;
  /** Years to come in which its army has less morale, because it lost a war that it had declared (war-results.ts, Phase 12 step 9b); 0 = none. */
  defeatYears: number;
  /** Military satellites, and how many the country has ordered to have (satellites.ts, Phase 12 step 5e). */
  milSatellites: number;
  milSatelliteGoal: number;
  /** Civil satellites, how many are ordered, and how many help this year, own and received ones (civil-satellites.ts, Phase 12 step 5e-3). */
  civilSatellites: number;
  civilSatelliteGoal: number;
  civilBenefit: number;
  /** Atomic bombs, how many the country has ordered to have, and how many answer a strike in the same year (bombs.ts, Phase 12 step 8). */
  atomicBombs: number;
  atomicBombGoal: number;
  retaliation: number;
  /** Last turn of the world's automatic sanctions after a first use of atomic bombs; 0 = never used (sanctions.ts). */
  embargoUntil: number;
  /** The turn since which it gets no foreign uranium, for ever: it used atomic bombs first, or spies found it preparing its first one; 0 = no ban. */
  uraniumBanSince: number;
  /** What atomic bombs anywhere in the world leave of this year's harvest, 1 = all (bombs.ts, Phase 12 step 8). */
  harvest: number;
  /** What a small or large population does to output per worker and happiness this year, 1 = nothing (quality.ts, Phase 12 step 5e-4). */
  qualityOfLife: number;
  /** 1 = the country takes no immigrants, 0 = open doors (borders.ts, Phase 12 step 5e-4). */
  bordersClosed: number;
  culture: number;
  diplomaticInfluence: number;
  /** People without a job in the last turn played, and their share of the workforce without students, 0 to 1
   *  (jobs.ts). 0 before turn 1. */
  unemployed: number;
  unemploymentRate: number;
  /** Share of the money spent that has effect, 0.8 to 1 (government.ts), set after the start placement and in stage 3. */
  budgetEfficiency: number;
  /** Services each person got in the last turn played, money units (services.ts, section 11). 0 before turn 1. */
  servicesPerPerson: number;
  /** System of government (section 46). Value address <country>.system, as its number in systemKeys. */
  system: SystemKey;
  /** −100 to +100 (happiness.ts, section 13), calculated at the end of a turn for the next one. 0 before turn 1. */
  happiness: number;
  /** Turns in which the country may still change its system, once: after a revolt (revolts.ts); 0 = it may not. */
  systemChangeOpen: number;
  /** Turns in a row that happiness ended below the system's revolt threshold (revolts.ts, section 13). */
  unhappyTurns: number;
  /** 0 = no revolt, 1 = revolt, 2 = its extra turn (revolts.ts), set at the end of a turn for the next one. */
  revolt: number;
  /** Share of every economic sector that stood still in the last turn played, by a strike or in the hands of an enemy, 0 to 1: it belongs to `output`. */
  strike: number;
  /** Share of last turn's GDP taken as tax, 0 to 1 (section 12). It stands until an order changes it. */
  taxRate: number;
  /** Standing share of the available money for each department, 0 to 1 (departments.ts). Value addresses
   *  <country>.departmentShares.<department>. */
  departmentShares: Record<DepartmentKey, number>;
  /** Standing weights of the countries the diplomacy money goes to, together 1 (diplomacy.ts); empty = the default. Value
   *  addresses <country>.diplomacyShares.<other country>; a missing value is 0. */
  diplomacyShares: Record<string, number>;
  /** Standing weights of what the spying money goes to, together 1 (spying.ts): counterSpying, actions and target countries;
   *  empty = all to counter-spying. Value addresses <country>.spyingShares.<counterSpying|actions|other country>; a missing
   *  value is 0. */
  spyingShares: Record<string, number>;
  /** The turn of the last theft of technology from each country (spy-actions.ts). Empty at the start. Value addresses
   *  <country>.thefts.<other country>; a missing value is 0. */
  thefts: Record<string, number>;
  /** What each department may still spend this turn, money units: a limit, not an account; the money is in `money`. Set in
   *  stage 2, 0 before turn 1. Value addresses <country>.budget.<department>. */
  budget: Record<DepartmentKey, number>;
  /** Output of each economic sector in the last turn played, money units (production.ts). 0 before turn 1. Value
   *  addresses <country>.output.<sector>. */
  output: Record<EconomicSectorKey, number>;
  /** Capital of each sector, money units (section 6). 0 at the start. Value addresses <country>.capital.<sector>. */
  capital: Record<CapitalKey, number>;
  /** Game units per year (settings.resourceUnits). 0 at the start (section 7). */
  extractionCapacity: Record<ResourceKey, number>;
  /** Capacity ordered but not working yet (Phase 4 step 2), by the turn it is ready, as text keys ("3" = ready on
   *  turn 3); an empty entry is removed. Value addresses <country>.capacityBuilds.<resource>.<turn> (calclog.ts). */
  capacityBuilds: Record<ResourceKey, Record<string, number>>;
  /** Yearly timber, m³ = forest km² × settings.timberM3PerKm2, rounded to whole m³ (section 4.2). */
  timberM3: number;
  /** National money (budget account), money units. 0 at the start (sections 2, 7). */
  money: number;
  /** Money owed on its loan (state.loans), money units. 0 at the start (Part VIII). */
  debt: number;
  /** Stored resources, one per resource key (forestKm2 = stored timber), in whole game units
   *  (settings.resourceUnits), and food in food units. 0 at the start. */
  stocks: Record<GoodKey, number>;
  /** The food eaten and missing in the last turn played. All 0 before turn 1, so turn 1 has normal births and deaths.
   *  Value addresses <country>.food.<key>. */
  food: Record<FoodRecordKey, number>;
}

export interface WorldState {
  turn: number;
  settings: Settings;
  countries: CountryState[];
}

/**
 * Splits a whole number by shares into whole numbers that add up exactly to it: each part is rounded down,
 * then the people left over go one each to the parts with the largest remainders (ties: earlier part first).
 */
export function splitWhole(total: number, shares: readonly number[]): number[] {
  const raw = shares.map((s) => total * s);
  const parts = raw.map((r) => Math.floor(r));
  let left = total - parts.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; left > 0; k++, left--) parts[order[k % order.length].i]++;
  return parts;
}

/** Workers by skill from a workforce (section 8 example: 4,565,906 → 4,063,656 / 456,591 / 45,659). */
export function splitWorkers(workforce: number, s: Settings = defaultSettings) {
  const [unskilled, skilled, expert] = splitWhole(workforce, [s.skillSplit.unskilled, s.skillSplit.skilled, s.skillSplit.expert]);
  return { unskilled, skilled, expert };
}

/** One level's places with everyone unassigned. */
function unassigned(n: number): Places {
  return {
    unassigned: n, agriculture: 0, industry: 0, manufacturing: 0, energy: 0, mining: 0, services: 0, tourism: 0, trade: 0, finance: 0,
    military: 0, administration: 0, research: 0, teaching: 0, health: 0, students: 0,
  };
}

/** A country without anything: its data and neighbours, and every value 0 (a system of government of no name). The start of a game and a freed country
 *  (uprisings.ts) fill it in. */
export function newCountry(c: Country140, neighbours: readonly [Neighbour[], Neighbour[]] | []): CountryState {
  const zeros = () => Object.fromEntries(resourceKeys.map((k) => [k, 0])) as Record<ResourceKey, number>;
  return {
    data: c,
    landNeighbours: neighbours[0] ?? [],
    seaNeighbours: neighbours[1] ?? [],
    people: { children: 0, workingAge: 0, elderly: 0 },
    workforce: 0,
    workers: { unskilled: 0, skilled: 0, expert: 0 },
    jobs: { unskilled: unassigned(0), skilled: unassigned(0), expert: unassigned(0) },
    education: { skilled: {}, expert: {} },
    gdp: 0, resourceSales: 0, peopleMoney: 0, nationalIncome: 0, industry: 0, infrastructure: 0, science: 0, research: { level: {}, points: {}, share: {} }, military: 0, forces: { ground: 0, bombers: 0, drones: 0, airDefence: 0, destroyers: 0, battleships: 0, carriers: 0 }, forceShares: {}, warPlan: 0, warYears: 0, defeatYears: 0, milSatellites: 0, milSatelliteGoal: 0, civilSatellites: 0, civilSatelliteGoal: 0, civilBenefit: 0, atomicBombs: 0, atomicBombGoal: 0, retaliation: 0, embargoUntil: 0, uraniumBanSince: 0, harvest: 0, qualityOfLife: 0, bordersClosed: 0, culture: 0, diplomaticInfluence: 0,
    unemployed: 0, unemploymentRate: 0, budgetEfficiency: 0, servicesPerPerson: 0,
    system: '' as SystemKey, systemChangeOpen: 0, unhappyTurns: 0, revolt: 0, strike: 0, taxRate: 0, happiness: 0,
    departmentShares: { economy: 0, health: 0, infrastructure: 0, education: 0, science: 0, diplomacy: 0, spying: 0, defence: 0 }, budget: { economy: 0, health: 0, infrastructure: 0, education: 0, science: 0, diplomacy: 0, spying: 0, defence: 0 }, diplomacyShares: {}, spyingShares: {}, thefts: {},
    output: { agriculture: 0, industry: 0, manufacturing: 0, energy: 0, mining: 0, services: 0, tourism: 0, trade: 0, finance: 0 },
    capital: Object.fromEntries(capitalKeys.map((k) => [k, 0])) as Record<CapitalKey, number>,
    extractionCapacity: zeros(),
    capacityBuilds: Object.fromEntries(resourceKeys.map((k) => [k, {}])) as Record<ResourceKey, Record<string, number>>,
    timberM3: 0,
    money: 0, debt: 0, stocks: { ...zeros(), food: 0 }, food: { needed: 0, fish: 0, farmed: 0, imported: 0, shortage: 0 },
  };
}

/** Puts a new country's workers in their turn-1 places (settings.startAllocation, Phase 5 step 1). */
function placeAtStart(c: CountryState, farmers: number, s: Settings): void {
  for (const [place, n] of Object.entries(newStaff(c, c.jobs.skilled.unassigned, s))) {
    c.jobs.skilled[place as SectorKey] = n;
    c.jobs.skilled.unassigned -= n;
  }
  c.jobs.unskilled.agriculture = farmers;
  c.jobs.unskilled.unassigned -= farmers;
  for (const p of [c.jobs.unskilled, c.jobs.skilled, c.jobs.expert]) {
    p.services = p.unassigned;
    p.unassigned = 0;
  }
}

/** Systems of government chosen at the start, by country id; the others get settings.startSystem. */
export type StartSystems = Readonly<Record<string, SystemKey>>;

/** Builds the turn-1 world from the data files and the given settings. The systems are chosen here and not by a turn-1
 *  order, because the farmers placed at the start depend on their productivity. */
export function buildTurn1World(s: Settings = defaultSettings, systems: StartSystems = {}): WorldState {
  for (const id of Object.keys(systems)) if (!countries140.some((c) => c.id === id)) throw new Error(`Unknown country in the start systems: ${id}`);
  const land = new Map(map140.map((m) => [m.id, m.landNeighbours]));
  const sea = new Map(sea140.map((x) => [x.id, x.seaNeighbours]));
  const withKm = (id: string, list: readonly string[]): Neighbour[] => list.map((n) => ({ id: n, km: distanceKm(id, n) }));

  const countries = countries140.map((c): CountryState => {
    const [children, workingAge, elderly] = splitWhole(c.population, [s.ageSplit.children, s.ageSplit.workingAge, s.ageSplit.elderly]);
    const workforce = Math.round(workingAge * s.workforceShare); // nearest whole person (owner, 17 December 2026)
    const workers = splitWorkers(workforce, s);
    const country = newCountry(c, [withKm(c.id, land.get(c.id) ?? []), withKm(c.id, sea.get(c.id) ?? [])]);
    return Object.assign(country, {
      people: { children, workingAge, elderly },
      workforce,
      workers,
      jobs: { unskilled: unassigned(workers.unskilled), skilled: unassigned(workers.skilled), expert: unassigned(workers.expert) },
      harvest: 1, qualityOfLife: qualityFactor(c.population, s), system: systems[c.id] ?? s.startSystem, taxRate: s.taxRate, departmentShares: { ...s.departmentShares }, timberM3: Math.round(c.forestKm2 * s.timberM3PerKm2),
    });
  });
  for (const c of countries) {
    const wrong = systemProblem(c.system, s) || rateRefusal(c, c.taxRate, s);
    if (wrong !== '') throw new Error(`${c.data.id} cannot start with this system and taxRate: ${wrong}`);
  }
  if (s.startAllocation === 'feedThenServices') {
    const farmers = newFarmers(countries, s);
    for (const c of countries) {
      const f = farmers.get(c.data.id) as NewFarmers;
      placeAtStart(c, f.own + f.forExport, s);
    }
  } else if (s.startAllocation !== 'allUnassigned') throw new Error(`Unknown startAllocation: ${String(s.startAllocation)}`);
  for (const c of countries) c.budgetEfficiency = budgetEfficiency(c, s).efficiency;
  return { turn: 1, settings: s, countries };
}
