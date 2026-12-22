// What science levels do in the economy (Phase 7 step 4, sections 6 and 47; owner, 22 December 2026). This file turns a
// country's levels into the numbers the other files calculate with:
// - levels on the same output are added (1 + sum ÷ 10); Robotics multiplies that by 1 + level ÷ 10 in mining, industry and
//   manufacturing, and cuts the jobs of industry and manufacturing by the same factor. Mines have no capital number: there
//   Robotics only lowers the miners needed.
// - where land, water, ore, the energy need or a demand limit caps output, a higher level means fewer workers, not more output;
// - Industry and Manufacturing science also lower the materials per output; energy per output and fuel per energy stay;
// - Biotechnology raises the food one hectare can give; the water limit stays;
// - Artificial intelligence raises budget efficiency (government.ts) and research points (science.ts).
// A level reached in stage 4 acts from the next turn. On turn 1 every level is 0.
import type { CountryState, SubBranchKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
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

/** What raises or lowers the output of one sector of a country: science, Robotics and the system of government. */
export function boostsOf(c: CountryState, s: Settings, k: EconomicSectorKey): Boosts {
  let scienceLevel = 0;
  for (const b of outputSciences[k]) scienceLevel += levelOf(c, b);
  return { scienceLevel, roboticsLevel: roboticsIn(c, k), productivity: productivity(c, s) };
}

/** What a factory needs of every material per output, against level 0: 1 ÷ (1 + the sector's own level ÷ 10). Industry products
 *  are a material of manufacturing. More output from science so needs no more materials; Semiconductors do not lower them. */
export const materialsPerOutput = (c: CountryState, k: 'industry' | 'manufacturing', s: Settings): number => 1 / scienceBoost(levelOf(c, k), s);

/** The most food 1 ha of farmland gives a year in this country. */
export const foodPerHectare = (c: CountryState, s: Settings): number => s.food.perHectare * scienceBoost(levelOf(c, 'biotechnology'), s);
