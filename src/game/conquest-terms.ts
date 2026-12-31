// What a conquest changes (Phase 12 steps 6 and 7, sections 27 to 29, 35.3 and 48; owner, 24 December 2026). Only calculations: conquest.ts makes the
// conquest, calclog.ts checks it, happiness.ts and relations.ts read its costs.
// - Everything of the loser goes to the winner: people, workers in their jobs, money, stocks, machines, mines, infrastructure, satellites, last
//   year's GDP and output. The winner keeps its own system, tax rate, science, orders and centre for distances.
// - Not in the concept: the loser's army is disbanded, its atomic bombs are destroyed (step 8) and its soldiers are unassigned workers; captured money is no income; money
//   others spent on it is shared out again.
// - Loans go on by their terms, only the borrower or the lender is now the winner (section 35.3). Loans between the two are gone; so are offers and
//   loans not paid out yet. Not in the concept: a debt taken over starts with no missed instalments, because the winner has missed none; a
//   borrower whose lender is conquered keeps its count.
// - An absorbed country (after missed instalments) may be in a war with a third one: that war is over, and nobody won it. A war of the lender goes on.
// - Its vassals are free, and so is a protector of its duty (step 10).
// - Only a record stays (state.conquered): who has the region, who conquered it and when, and its share of the winner's people. When the winner
//   is conquered too, its regions go on to the next one.
import { countries140, type Country140 } from '../data/countries140.ts';
import { coastKm } from '../maps/coasts.ts';
import { distanceKm } from '../maps/distance.ts';
import { map140 } from '../maps/map140.ts';
import { sea140 } from '../maps/sea140.ts';
import { goodsSectors } from './demand.ts';
import { courseKeys, economicSectorKeys, placeKeys, skillKeys } from './ledger.ts';
import { loanAddress } from './loan-terms.ts';
import { yearlyLimit } from './resources.ts';
import { uprisingFields } from './uprising-terms.ts';
import { frontsOf } from './war-terms.ts';
import type { GameState, Loan } from './state.ts';
import { capitalKeys, goodKeys, resourceKeys, type CountryState, type Neighbour } from './world-turn1.ts';

export const conquestRule = 'conquest';
export const conquestReason = 'conquest';

const byId = new Map(countries140.map((c) => [c.id, c]));
const landOf = new Map(map140.map((m) => [m.id, m.landNeighbours]));
const seaOf = new Map(sea140.map((x) => [x.id, x.seaNeighbours]));
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;
const countryIn = (state: GameState, id: string): CountryState => {
  const c = state.countries.find((x) => x.data.id === id);
  if (c === undefined) throw new Error(`Unknown country: ${id}`);
  return c;
};

/** The country that has this land now: itself, or the one it is a region of. */
export const heirOf = (state: GameState, id: string): string => state.conquered[id]?.by ?? id;

/** The regions of a country: the countries it has conquered, and those they had conquered. */
export const regionsOf = (state: GameState, id: string): string[] => Object.keys(state.conquered).filter((k) => state.conquered[k].by === id);

/** Happiness points a country loses because its regions are less happy than the rest (section 48). */
export function regionPoints(state: GameState, id: string): number {
  const { regionUnhappiness } = state.settings.war.conquest;
  if (!(regionUnhappiness >= 0 && regionUnhappiness <= 200)) throw new Error(`war.conquest.regionUnhappiness must be from 0 to 200: ${regionUnhappiness}`);
  let share = 0;
  for (const x of Object.values(state.conquered)) if (x.by === id) share += x.share;
  return regionUnhappiness * share;
}

/** The conquest penalty of a country this turn: points off the relation target with every other country. Each of its own conquests by war counts
 *  for penaltyTurns turns, and for ever if another one came within that time. `left` = turns until some of it ends, 0 = it is all permanent or none. */
export function conquestPenalty(state: GameState, id: string, turn = state.turn): { points: number; permanent: number; left: number } {
  const { relationPenalty, penaltyTurns } = state.settings.war.conquest;
  if (!(relationPenalty >= 0 && relationPenalty <= 100)) throw new Error(`war.conquest.relationPenalty must be from 0 to 100: ${relationPenalty}`);
  if (!(Number.isSafeInteger(penaltyTurns) && penaltyTurns >= 0)) throw new Error(`war.conquest.penaltyTurns must be a whole number, 0 or more: ${penaltyTurns}`);
  const turns = Object.values(state.conquered).filter((x) => x.conqueror === id && x.byWar === 1 && x.turn < turn).map((x) => x.turn);
  const forEver = turns.filter((t, i) => turns.some((u, j) => i !== j && Math.abs(t - u) <= penaltyTurns));
  const passing = turns.filter((t) => !forEver.includes(t) && turn - t <= penaltyTurns);
  return { points: relationPenalty * (forEver.length + passing.length), permanent: relationPenalty * forEver.length, left: passing.length === 0 ? 0 : Math.min(...passing.map((t) => t + penaltyTurns + 1 - turn)) };
}

/** Km from coast to coast between two sea neighbours, the nearest of all their parts; 0 for any other pair. */
export function coastBetween(state: GameState, a: string, b: string): number {
  let least = 0;
  for (const x of [a, ...regionsOf(state, a)]) for (const y of [b, ...regionsOf(state, b)]) {
    const km = coastKm(x, y);
    if (km > 0 && (least === 0 || km < least)) least = km;
  }
  return least;
}

/** The real data of a country with all its regions: amounts add up; name, continent and centre stay its own. */
export function dataWith(id: string, regions: readonly string[]): Country140 {
  const all = [id, ...regions].map((k) => byId.get(k) as Country140);
  const sum = (k: 'population' | 'landKm2' | 'farmlandHa' | 'waterKm3' | 'fishT' | 'forestKm2' | 'oilKbd' | 'gasBcm' | 'coalKt' | 'ironOreKt' | 'copperKt' | 'bauxiteKt' | 'rareEarthsT' | 'lithiumT' | 'uraniumTu' | 'coastlineKm'): number => all.reduce((n, c) => n + c[k], 0);
  return { ...all[0], members: all.flatMap((c) => c.members), population: sum('population'), landKm2: sum('landKm2'), farmlandHa: sum('farmlandHa'), waterKm3: sum('waterKm3'), fishT: sum('fishT'), forestKm2: sum('forestKm2'), oilKbd: sum('oilKbd'), gasBcm: sum('gasBcm'),
    coalKt: sum('coalKt'), ironOreKt: sum('ironOreKt'), copperKt: sum('copperKt'), bauxiteKt: sum('bauxiteKt'), rareEarthsT: sum('rareEarthsT'), lithiumT: sum('lithiumT'), uraniumTu: sum('uraniumTu'), coastal: all.some((c) => c.coastal), coastlineKm: sum('coastlineKm') };
}

/** The neighbours of a country with all its regions, by land and, where no part touches, by sea. */
export function neighboursOf(state: GameState, id: string): { land: Neighbour[]; sea: Neighbour[] } {
  const parts = [id, ...regionsOf(state, id)];
  const found = (from: ReadonlyMap<string, readonly string[]>): string[] => [...new Set(parts.flatMap((p) => from.get(p) ?? []).map((n) => heirOf(state, n)))].filter((n) => n !== id);
  const land = found(landOf);
  const km = (n: string): Neighbour => ({ id: n, km: distanceKm(id, n) });
  return { land: land.map(km), sea: found(seaOf).filter((n) => !land.includes(n)).map(km) };
}

type Moves = { from: string; to: string; amount: number; reason: string }[];
type Sets = { address: string; value: number }[];

/** Values that are amounts and add up; a conquest that leaves one of them behind is an error (checkCalcLog in calclog.ts). Everything else
 *  the loser had, its choices and rates, ends with the country. */
const addedKeys = ['gdp', 'resourceSales', 'peopleMoney', 'nationalIncome', 'industry', 'infrastructure', 'milSatellites', 'civilSatellites', 'unemployed'] as const;
const addedGroups = ['people', 'output', 'capital', 'extractionCapacity', 'capacityBuilds', 'education'];
export const isAdded = (address: string): boolean => { const p = address.split('.'); return p.length === 2 ? (addedKeys as readonly string[]).includes(p[1]) || p[1] === 'timberM3' : addedGroups.includes(p[1]); };

/** What becomes of the loans of a conquered country: those that go on, as a debt or a credit of the winner, those between the two, and offers
 *  and loans not paid out yet, which lapse. */
export function loansAfter(state: GameState, winner: string, loser: string): { debts: Loan[]; credits: Loan[]; gone: Loan[]; lapsed: Loan[] } {
  const out: ReturnType<typeof loansAfter> = { debts: [], credits: [], gone: [], lapsed: [] };
  for (const x of Object.values(state.loans)) {
    if (x.lender !== loser && x.borrower !== loser) continue;
    (x.status !== 3 ? out.lapsed : x.lender === winner || x.borrower === winner ? out.gone : x.borrower === loser ? out.debts : out.credits).push(x);
  }
  return out;
}

/** The moves of a conquest: the loser's accounts to the winner, its soldiers without a job, its debts to the winner, and the debts between the two gone. */
export function conquestMoves(state: GameState, winner: string, loser: string): Moves {
  const l = countryIn(state, loser);
  const moves: Moves = [];
  const add = (from: string, to: string, amount: number, reason: string): void => { if (amount > 0) moves.push({ from, to, amount, reason }); };
  add(`${loser}.money`, `${winner}.money`, l.money, conquestReason);
  for (const k of goodKeys) add(`${loser}.stocks.${k}`, `${winner}.stocks.${k}`, l.stocks[k], conquestReason);
  for (const k of skillKeys) for (const place of placeKeys) add(`${loser}.workers.${k}.${place}`, `${winner}.workers.${k}.${place === 'military' ? 'unassigned' : place}`, l.jobs[k][place], conquestReason);
  const { debts, gone } = loansAfter(state, winner, loser);
  for (const x of debts) add(`${loser}.debt`, `${winner}.debt`, x.owed, 'debt taken over after a conquest');
  for (const x of gone) add(`${x.borrower}.debt`, 'outside.credit.debt', x.owed, 'debt between winner and loser is gone');
  return moves;
}

/** All values a conquest changes, and what is worth telling about it. The war of the loser ends with it. */
export function conquestSets(state: GameState, winner: string, loser: string): { sets: Sets; result: Record<string, number> } {
  const s = state.settings;
  const [w, l] = [countryIn(state, winner), countryIn(state, loser)];
  const sets: Sets = [];
  const set = (address: string, value: number, now: number): void => { if (value !== now) sets.push({ address, value }); };
  /** The loser's amount goes to the winner, at most up to `most`. */
  const take = (path: string, has: number, gets: number, most = Infinity): void => {
    set(`${winner}.${path}`, Math.min(most, has + gets), has);
    set(`${loser}.${path}`, 0, gets);
  };
  const [pw, pl] = [people(w), people(l)];
  const part = pw + pl > 0 ? pl / (pw + pl) : 0;
  const mix = (a: number, b: number): number => a * (1 - part) + b * part;
  const study = (c: CountryState): number => skillKeys.reduce((n, k) => n + c.jobs[k].students, 0);

  // Rates and averages, before the amounts they come from.
  const goods = (c: CountryState): number => goodsSectors.reduce((n, k) => n + c.output[k], 0);
  const full = goods(w) / (1 - w.strike) + goods(l) / (1 - l.strike);
  set(`${winner}.strike`, full > 0 ? Math.max(0, 1 - (goods(w) + goods(l)) / full) : w.strike, w.strike);
  const canWork = w.workforce + l.workforce - study(w) - study(l);
  set(`${winner}.unemploymentRate`, canWork > 0 ? Math.min(1, (w.unemployed + l.unemployed) / canWork) : 0, w.unemploymentRate);
  set(`${winner}.servicesPerPerson`, mix(w.servicesPerPerson, l.servicesPerPerson), w.servicesPerPerson);
  set(`${winner}.food.shortage`, mix(w.food.shortage, l.food.shortage), w.food.shortage);
  for (const k of ['needed', 'fish', 'farmed', 'imported'] as const) set(`${winner}.food.${k}`, w.food[k] + l.food[k], w.food[k]);

  // Amounts.
  for (const k of addedKeys) take(k, w[k], l[k]);
  for (const k of ['children', 'workingAge', 'elderly'] as const) take(`people.${k}`, w.people[k], l.people[k]);
  for (const k of economicSectorKeys) take(`output.${k}`, w.output[k], l.output[k]);
  for (const k of capitalKeys) take(`capital.${k}`, w.capital[k], l.capital[k]);
  // The loser's own record exists already, so it is one of the winner's regions.
  const data = dataWith(winner, [...regionsOf(state, winner), ...regionsOf(state, loser)]);
  const timberM3 = Math.round(data.forestKm2 * s.timberM3PerKm2);
  set(`${winner}.timberM3`, timberM3, w.timberM3);
  set(`${loser}.timberM3`, 0, l.timberM3);
  const joined = { ...w, data, timberM3 };
  for (const r of resourceKeys) {
    take(`extractionCapacity.${r}`, w.extractionCapacity[r], l.extractionCapacity[r], Math.max(w.extractionCapacity[r], yearlyLimit(joined, r, s))); // the two limits were rounded apart
    for (const [t, n] of Object.entries(l.capacityBuilds[r])) take(`capacityBuilds.${r}.${t}`, w.capacityBuilds[r][t] ?? 0, n);
  }
  for (const k of courseKeys) for (const [t, n] of Object.entries(l.education[k])) take(`education.${k}.${t}`, w.education[k][t] ?? 0, n);

  // The region and those it brings along: their shares of all people, and what they cost at once.
  const before = regionPoints(state, winner);
  let own = 0; // the share of the loser's people who were regions of it
  let all = 0;
  for (const [id, x] of Object.entries(state.conquered)) {
    if (x.by !== winner && x.by !== loser) continue;
    if (x.by === loser) {
      own += x.share;
      for (const k of uprisingFields) set(`world.uprisings.${id}.${k}`, 0, state.uprisings[id]?.[k] ?? 0); // its uprisings end, and the years of unhappiness begin again
    }
    const share = x.share * (x.by === loser ? part : 1 - part);
    set(`world.conquered.${id}`, share, x.share);
    all += share;
  }
  const share = part * Math.max(0, 1 - own);
  sets.push({ address: `world.conquered.${loser}`, value: share });
  const after = s.war.conquest.regionUnhappiness * (all + share);
  const happiness = Math.max(-100, Math.min(100, w.happiness + before - after));
  set(`${winner}.happiness`, happiness, w.happiness);

  // The war, and everything others had with the loser.
  for (const [key, war] of Object.entries(state.wars)) {
    if (war.attacker !== loser && war.defender !== loser) continue;
    const enemy = war.attacker === loser ? war.defender : war.attacker;
    for (const k of ['front', 'winner', 'offer', 'attacked'] as const) set(`world.wars.${key}.${k}`, 0, war[k]);
    sets.push({ address: `world.wars.${key}`, value: 0 });
    if (frontsOf(state, enemy).every((f) => f.war.attacker === loser || f.war.defender === loser)) set(`${enemy}.warPlan`, 0, countryIn(state, enemy).warPlan);
  }
  const its = (pair: string): boolean => pair.split('|').includes(loser);
  for (const [k, q] of Object.entries(state.warQuestions)) if (its(k) || q.target === loser) sets.push({ address: `world.warQuestions.${k}`, value: 0 });
  for (const [k, r] of Object.entries(state.relations)) if (its(k)) set(`world.relations.${k}`, 0, r);
  for (const [k, d] of Object.entries(state.deals)) if (d.seller === loser || d.buyer === loser) sets.push({ address: `world.deals.${k}`, value: 0 });
  for (const what of ['agreements', 'sanctions', 'vassals', 'satelliteShares', 'civilShares'] as const) for (const k of Object.keys(state[what])) if (its(k)) sets.push({ address: `world.${what}.${k}`, value: 0 });
  for (const [k, a] of Object.entries(state.alliances)) {
    if (!its(k)) continue;
    set(`world.alliances.${k}.ends`, 0, a.ends);
    set(`world.alliances.${k}.renewal`, 0, a.renewal);
    sets.push({ address: `world.alliances.${k}`, value: 0 });
  }
  for (const [k, p] of Object.entries(state.peaces)) {
    if (!its(k)) continue;
    set(`world.peaces.${k}.missed`, 0, p.missed);
    sets.push({ address: `world.peaces.${k}`, value: 0 });
  }
  const loans = loansAfter(state, winner, loser);
  for (const x of loans.debts) set(`${loanAddress(state, x)}.missed`, 0, x.missed);
  for (const x of [...loans.gone, ...loans.lapsed]) {
    for (const k of ['owed', 'interest', 'missed'] as const) set(`${loanAddress(state, x)}.${k}`, 0, x[k]);
    sets.push({ address: loanAddress(state, x), value: 0 });
  }
  const sum = (list: Loan[]): number => list.reduce((n, x) => n + x.owed, 0);
  for (const c of state.countries) {
    if (c === l) continue;
    const id = c.data.id;
    set(`${id}.thefts.${loser}`, 0, c.thefts[loser] ?? 0);
    const spent = c.diplomacyShares[loser] ?? 0;
    if (spent > 0) {
      const others = Object.entries(c.diplomacyShares).filter(([k]) => k !== loser);
      const rest = others.reduce((n, [, v]) => n + v, 0);
      sets.push({ address: `${id}.diplomacyShares.${loser}`, value: 0 });
      for (const [k, v] of others) set(`${id}.diplomacyShares.${k}`, v / rest, v);
    }
    const spies = c.spyingShares[loser] ?? 0;
    if (spies > 0) sets.push({ address: `${id}.spyingShares.${loser}`, value: 0 }, { address: `${id}.spyingShares.actions`, value: (c.spyingShares.actions ?? 0) + spies });
  }
  return { sets, result: { people: pl, workforce: l.workforce, gdp: l.gdp, money: l.money, landKm2: l.data.landKm2, machines: capitalKeys.reduce((n, k) => n + l.capital[k], 0), share: part, happinessBefore: w.happiness, happiness, forcesGone: l.military, ...(l.atomicBombs > 0 ? { bombsGone: l.atomicBombs } : {}), ...(loans.debts.length > 0 ? { debts: sum(loans.debts) } : {}), ...(loans.credits.length > 0 ? { credits: sum(loans.credits) } : {}), ...(loans.gone.length > 0 ? { debtsGone: sum(loans.gone) } : {}) } };
}
