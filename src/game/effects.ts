// What science levels do in the economy (Phase 7 step 4, sections 6 and 47; owner, 22 December 2026). This file turns a
// country's levels into the numbers the other files calculate with:
// - levels on the same output are added (1 + sum ÷ 10); Robotics multiplies that by 1 + level ÷ 10 in mining, industry and
//   manufacturing, and cuts the jobs of industry and manufacturing by the same factor. Mines have no capital number: there
//   Robotics only lowers the miners needed.
// - where land, water, ore, the energy need or a demand limit caps output, a higher level means fewer workers, not more output;
// - Industry and Manufacturing science also lower the materials per output; energy per output and fuel per energy stay;
// - Biotechnology raises the food one hectare can give; the water limit stays;
// - Renewable energy (step 5) opens lithium as fuel at level 1 and each level gives 10% more energy per unit. A country that has
//   it runs its lithium mines first, on their own lithium (mining.ts); research and factories get lithium before power plants;
// - Materials science lowers the wear of capital and mines, not of infrastructure;
// - Transport and Satellites are added and lower the transport cost per km of what the country buys, also of food;
// - Medicine, Public health and Longevity (step 6) act on deaths and ageing in population.ts; Public health also on the services
//   score of happiness and Wellbeing on its total (servicesPoints and wellbeingPoints, used in happiness.ts);
// - Artificial intelligence raises budget efficiency (government.ts) and research points (science.ts).
// A level is reached in stage 4, after production and the wear of the mines: those use it from the next turn; the wear of capital,
// births, deaths and ageing (stage 4), trade (stage 8) and happiness (stage 9) in the same turn. On turn 1 every level is 0.
import type { GameState } from './state.ts';
import type { CountryState, SubBranchKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { allianceTradeBonus } from './alliance-terms.ts';
import type { EconomicSectorKey } from './ledger.ts';
import { scienceBoost, type Boosts } from './formula.ts';
import { productivity } from './systems.ts';

/** A country's level in one sub-branch. Here and not in science.ts, because the start of a game needs this file first. */
export const levelOf = (c: CountryState, k: SubBranchKey): number => c.research.level[k] ?? 0;

/** The sub-branches whose levels are added for the output of each sector. Tourism has none. */
export const outputSciences: Readonly<Record<EconomicSectorKey, readonly SubBranchKey[]>> = {
  agriculture: ['agriculture'],
  mining: ['mining'],
  energy: ['energy'],
  industry: ['industry'],
  manufacturing: ['manufacturing', 'semiconductors'],
  services: ['services', 'computing'],
  tourism: [],
  trade: ['computing'],
  finance: ['computing'],
};
const roboticSectors: readonly EconomicSectorKey[] = ['mining', 'industry', 'manufacturing'];

/** The Robotics level that counts in this sector: 0 where Robotics does not help. */
export const roboticsIn = (c: CountryState, k: EconomicSectorKey): number => (roboticSectors.includes(k) ? levelOf(c, 'robotics') : 0);

/** What the civil satellites of this year add to the output of a sector, and in demand.ts to its limit (Phase 12 step 5e-3, section 48). */
export const satelliteOutput = (c: CountryState, s: Settings, k: EconomicSectorKey): number =>
  (k === 'services' || k === 'trade' || k === 'finance' ? effectSize('civilSatellites.output', s.civilSatellites.output) * c.civilBenefit : 0);

/** Quality of life for this many people (Phase 12 step 5e-4, section 8): above 1 for a small country. Rounded to a ten-thousandth, because
 *  browsers and Node differ in the last digits of a power. */
export function qualityFactor(people: number, s: Settings): number {
  const q: { averagePeople: number; power: number; highest: number } = s.qualityOfLife;
  if (!(q.averagePeople > 0 && q.power >= 0 && q.highest >= 1)) throw new Error('qualityOfLife needs averagePeople above 0, power 0 or more and highest 1 or more');
  return q.power === 0 ? 1 : Math.round(Math.min(q.highest, (q.averagePeople / Math.max(1, people)) ** q.power) * 10_000) / 10_000;
}

/** Where output comes from land, ore and power plants, the number of people changes nothing. */
const withoutQuality: readonly EconomicSectorKey[] = ['agriculture', 'mining', 'energy'];

/** Happiness points for the quality of life; below 0 in a large country. */
export const qualityPoints = (c: CountryState, s: Settings): number => s.qualityOfLife.happiness * (c.qualityOfLife - 1);

/** What raises or lowers the output of one sector of a country: science, Robotics, the system of government and the quality of life. For the trade sector use
 *  sectorBoosts, which also counts a Trade alliance. */
export function boostsOf(c: CountryState, s: Settings, k: EconomicSectorKey): Boosts {
  let scienceLevel = 0;
  for (const b of outputSciences[k]) scienceLevel += levelOf(c, b);
  const satelliteBonus = satelliteOutput(c, s, k);
  return { scienceLevel, roboticsLevel: roboticsIn(c, k), productivity: productivity(c, s), ...(satelliteBonus > 0 ? { satelliteBonus } : {}), ...(c.qualityOfLife !== 1 && !withoutQuality.includes(k) ? { qualityOfLife: c.qualityOfLife } : {}), ...(k === 'agriculture' && c.harvest !== 1 ? { harvest: c.harvest } : {}) };
}

/** boostsOf, and in the trade sector what a Trade alliance adds (Phase 9 step 2, section 22). */
export function sectorBoosts(state: GameState, c: CountryState, k: EconomicSectorKey): Boosts {
  const b = boostsOf(c, state.settings, k);
  return k === 'trade' ? { ...b, allianceBonus: allianceTradeBonus(state, c.data.id) } : b;
}

/** What a factory needs of every material per output, against level 0: 1 ÷ (1 + the sector's own level ÷ 10). Industry products
 *  are a material of manufacturing. More output from science so needs no more materials; Semiconductors do not lower them. */
export const materialsPerOutput = (c: CountryState, k: 'industry' | 'manufacturing', s: Settings): number => 1 / scienceBoost(levelOf(c, k), s);

/** The most food 1 ha of farmland gives a year in this country. */
export const foodPerHectare = (c: CountryState, s: Settings): number => s.food.perHectare * scienceBoost(levelOf(c, 'biotechnology'), s) * (1 + effectSize('civilSatellites.food', s.civilSatellites.food) * c.civilBenefit);

/** Whether lithium counts as energy fuel in this country. */
export const hasRenewables = (c: CountryState): boolean => levelOf(c, 'renewableEnergy') > 0;

/** Units of lithium that give 1 unit of energy fuel in this country. */
export const lithiumPerFuel = (c: CountryState, s: Settings): number => s.fuelAmounts.lithiumT / scienceBoost(levelOf(c, 'renewableEnergy'), s);

const effectSize = (name: string, n: number): number => {
  if (!(Number.isFinite(n) && n >= 0)) throw new Error(`${name} must be a number, 0 or more: ${n}`);
  return n;
};

/** Share of capital or mines lost each turn, after Materials science; `rate` = capitalWear or capacityWear. */
export const wearRate = (c: CountryState, rate: number, s: Settings): number =>
  Math.max(0, rate - effectSize('wearPerMaterialsLevel', s.wearPerMaterialsLevel) * levelOf(c, 'materials'));

/** Transport cost per km, as a share of the price, of what this country buys. */
export function costPerKm(buyer: CountryState, s: Settings): number {
  const t = s.transportCost;
  return t.perKm / (1 + effectSize('transportCost.perTransportLevel', t.perTransportLevel) * levelOf(buyer, 'transport')
    + effectSize('transportCost.perSatellitesLevel', t.perSatellitesLevel) * levelOf(buyer, 'satellites')
    + effectSize('civilSatellites.transport', s.civilSatellites.transport) * buyer.civilBenefit);
}

/** Points that Public health adds to the services score of happiness. */
export const servicesPoints = (c: CountryState, s: Settings): number =>
  effectSize('happiness.publicHealthPoints', s.happiness.publicHealthPoints) * levelOf(c, 'publicHealth');

/** Points that Wellbeing adds to happiness itself. */
export const wellbeingPoints = (c: CountryState, s: Settings): number =>
  effectSize('happiness.wellbeingPoints', s.happiness.wellbeingPoints) * levelOf(c, 'wellbeing');
