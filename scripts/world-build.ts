// Writes docs/world-turn1.md (the owner's review page for the turn-1 world, Phase 1 step 9).
// The world itself is not stored: src/game/world-turn1.ts builds it from the data files and src/game/settings.ts.
import { writeFileSync } from 'node:fs';
import { newGame } from '../src/game/state.ts';
import { capitalKeys, resourceKeys } from '../src/game/world-turn1.ts';
import { economicSectorKeys } from '../src/game/ledger.ts';
import { farmersWanted } from '../src/game/farming.ts';
import { economyStage } from '../src/game/production.ts';

const w = newGame(1);
const s = w.settings;
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
const sum = (f: (c: (typeof w.countries)[number]) => number) => w.countries.reduce((a, c) => a + f(c), 0);

const links = sum((c) => c.landNeighbours.length + c.seaNeighbours.length) / 2;
const allKm = w.countries.flatMap((c) => [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.km));
const zerosOk = w.countries.every((c) =>
  [c.gdp, c.resourceSales, c.peopleMoney, c.industry, c.infrastructure, c.science, c.military, c.culture, c.diplomaticInfluence, c.unemployed, c.unemploymentRate].every((v) => v === 0)
  && economicSectorKeys.every((k) => c.output[k] === 0) && capitalKeys.every((k) => c.capital[k] === 0)
  && resourceKeys.every((k) => c.extractionCapacity[k] === 0)
  && c.money === 0 && c.debt === 0 && resourceKeys.every((k) => c.stocks[k] === 0)
  && c.allianceId === null && c.relationships.length + c.loans.length === 0);

const sorted = [...w.countries].sort((a, b) => b.data.population - a.data.population);
// Largest, second largest, middle and smallest by population.
const samples = [sorted[0], sorted[1], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]];

// Start allocation and turn-1 output (Phase 5 step 1).
const want = w.countries.map((c) => ({ c, f: farmersWanted(c, s), farmers: c.jobs.unskilled.agriculture }));
const farmers = sum((c) => c.jobs.unskilled.agriculture);
const fedShare = (x: (typeof want)[number]) => Math.min(1, x.farmers / x.f.toFeed);
const homeFarmers = want.reduce((a, x) => a + Math.min(x.farmers, x.f.toFeed), 0);
const short = want.filter((x) => x.farmers < x.f.toFeed).sort((a, b) => fedShare(a) - fedShare(b));
const byLand = short.filter((x) => x.f.landLimit <= x.f.waterLimit).length;
const allZero = zerosOk; // checked before the output below is calculated
economyStage(w);

const out = `# Turn-1 world state (Phase 1 step 9)

Made by \`scripts/world-build.ts\`. Do not edit by hand. The world is built by \`src/game/world-turn1.ts\` from
\`src/data/countries140.ts\`, \`src/maps/map140.ts\`, \`src/maps/sea140.ts\`, \`src/maps/distance.ts\` and
\`src/game/settings.ts\`; it is not stored, so changing a setting changes the world. Sections 2, 7 and 8.

## Settings

| Setting | Value | Status |
| --- | --- | --- |
| Constant A (money units per effective worker per year, section 7) | ${fmt(s.productionConstantA)} | OPEN — to test |
| Age split: children / working age / elderly (section 8) | ${pct(s.ageSplit.children)} / ${pct(s.ageSplit.workingAge)} / ${pct(s.ageSplit.elderly)} | OPEN — to test |
| Workforce share of working age (section 8) | ${pct(s.workforceShare)} | OPEN — to test |
| Workers: unskilled / skilled / expert (section 8) | ${pct(s.skillSplit.unskilled)} / ${pct(s.skillSplit.skilled)} / ${pct(s.skillSplit.expert)} | Fixed by the owner |
| Start allocation (section 8) | ${s.startAllocation}: farmers to feed the people, up to land, water and labour, and to grow food for export (${s.food.farmForExport ? 'yes' : 'no'}); the rest in services | OPEN — not in the concept |
| Effective workers: unskilled / skilled / expert (section 6) | ${s.skillProductivity.unskilled} / ${s.skillProductivity.skilled} / ${s.skillProductivity.expert} | OPEN — to test |
| Food: per person / output per food unit / most per hectare / per tonne of fish / water units per 1,000 output (sections 6, 53) | ${s.food.perPerson} / ${s.food.outputPerUnit} / ${s.food.perHectare} / ${s.food.perFishTonne} / ${s.sectorNeeds.agriculture.waterKm3} | OPEN — to test |
| Timber factor: m³ of timber per km² of forest per year (section 4.2) | ${fmt(s.timberM3PerKm2)} | Fixed by the owner |
| Tax rate, share of last turn's GDP without resource sales (sections 11, 12) | ${pct(s.taxRate)} | OPEN — to test |
| Private investment: share of the people's after-tax money / margin that counts as full or short / spare energy (section 6) | ${pct(s.privateInvestment.share)} / ${pct(s.privateInvestment.margin)} / ${pct(s.privateInvestment.energyReserve)} | OPEN — to test |
| Demand limits, share of last turn's goods output: trade / finance / tourism / services made by capital (step 8) | ${pct(s.demandLimits.trade)} / ${pct(s.demandLimits.finance)} / ${pct(s.demandLimits.tourism)} / ${pct(s.demandLimits.servicesCapital)} | OPEN — not in the concept |
| Tourism: culture factor lowest / highest; share to budget / infrastructure (section 6) | ${s.cultureFactor.lowest} / ${s.cultureFactor.highest}; ${pct(s.tourism.budgetShare)} / ${pct(s.tourism.infrastructureShare)} | OPEN — to test |
| Wear per turn: sector capital / extraction capacity / infrastructure (sections 6, 11) | ${pct(s.capitalWear)} / ${pct(s.capacityWear)} / ${pct(s.infrastructureWear)} | OPEN — to test |
| Alliance contribution: voluntary / forced member, share of national budget (section 25) | ${pct(s.allianceContribution.voluntary)} / ${pct(s.allianceContribution.forced)} | Fixed by the owner |

Rounding: people are whole numbers. Each group is rounded down and the people left over go to the groups with
the largest remainders, so the groups add up exactly to the population and to the workforce.

## World totals

| Item | Value |
| --- | --- |
| Turn | ${w.turn} |
| Countries | ${w.countries.length} |
| Population | ${fmt(sum((c) => c.data.population))} |
| Children / working age / elderly | ${fmt(sum((c) => c.people.children))} / ${fmt(sum((c) => c.people.workingAge))} / ${fmt(sum((c) => c.people.elderly))} |
| Workforce | ${fmt(sum((c) => c.workforce))} |
| Unskilled / skilled / expert | ${fmt(sum((c) => c.workers.unskilled))} / ${fmt(sum((c) => c.workers.skilled))} / ${fmt(sum((c) => c.workers.expert))} |
| Timber, m³ per year | ${fmt(sum((c) => c.timberM3))} |
| Neighbour links (land + sea) | ${links} |
| Shortest / longest neighbour distance, km | ${fmt(Math.round(Math.min(...allKm)))} / ${fmt(Math.round(Math.max(...allKm)))} |
| GDP, output and capital per sector, industry, infrastructure, science, military, culture, diplomatic influence, unemployed, extraction capacity, money, debt, stocks | ${allZero ? 'all 0' : 'NOT all 0'} |
| Relationships, alliances, loans | ${allZero ? 'none' : 'SOME FOUND'} |

## Start allocation and turn-1 output

| Item | Value |
| --- | --- |
| Farmers (all unskilled) | ${fmt(farmers)} (${pct(farmers / sum((c) => c.workforce))} of the workforce) |
| Workers in services | ${fmt(sum((c) => c.workforce) - farmers)} |
| People fed by home farming | ${pct(homeFarmers / want.reduce((a, x) => a + x.f.toFeed, 0))} of the world (no fish is caught on turn 1) |
| Farmers for export | ${fmt(farmers - homeFarmers)} |
| Countries that feed themselves / short of land / short of water | ${want.length - short.length} / ${byLand} / ${short.length - byLand} |
| Lowest home food | ${short.slice(0, 5).map((x) => `${x.c.data.name} ${pct(fedShare(x))}`).join(', ')} |
| Turn-1 output, all countries, from labour only | ${fmt(sum((c) => c.output.agriculture + c.output.services))} (agriculture ${fmt(sum((c) => c.output.agriculture))}, services ${fmt(sum((c) => c.output.services))}) |

## Sample countries

| Country | Population | Children | Working age | Elderly | Workforce | Unskilled | Skilled | Expert | Land / sea neighbours |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${samples.map((c) => `| ${c.data.name} | ${fmt(c.data.population)} | ${fmt(c.people.children)} | ${fmt(c.people.workingAge)} | ${fmt(c.people.elderly)} | ${fmt(c.workforce)} | ${fmt(c.workers.unskilled)} | ${fmt(c.workers.skilled)} | ${fmt(c.workers.expert)} | ${c.landNeighbours.length} / ${c.seaNeighbours.length} |`).join('\n')}
`;
writeFileSync(new URL('../docs/world-turn1.md', import.meta.url), out);
console.log('docs/world-turn1.md written');
