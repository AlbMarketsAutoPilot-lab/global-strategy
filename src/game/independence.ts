// Independence of forced members (Phase 9 step 5, sections 25, 28 and 50; owner, 22 December 2026). Last in stage 9: every forced
// member is compared with the country that leads its alliance in the 8 values of section 28, each per person, per worker or as a share.
// It needs 10 points more happiness, 1 percentage point more growth and 10% more of the other six. 5 or more of the 8 add 1 to its
// counter, otherwise the counter goes back to 0. At 10 it may leave (the order "leave" in alliances.ts, or when the leader dissolves
// the alliance), unless it has an open loan; one bad turn takes that away again.
// Revenue is the national income: before the contribution, and without contributions that came back (budget.ts). The shares of the
// alliance's income are subtracted here.
// Not in the concept:
// - the counting starts in the turn the country becomes a forced member, and the counter stops at 10;
// - 0 on both sides is no win; above 0 against 0 is one;
// - people with a job = the workforce without students and unemployed; education counts skilled and expert workers;
// - the alliance keeps, for its forced members and its leader, GDP ÷ last year's GDP of the last 10 years (never below 0, which a
//   growth could be). The average growth uses the years that both have. A year after a GDP of 0 does not count;
// - who is no longer a forced member loses its counter and its years; without forced members the leader's years go too.
// Without forced members nothing happens here. No order makes one: a default on a loan does (defaults.ts) and in Phase 12
// a capture will; tests also do (src/dev/forced-members.ts).
import type { AllianceState, GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate, incomeShareReason } from './calclog.ts';

export const indicatorKeys = ['happiness', 'gdpPerPerson', 'productivity', 'revenuePerPerson', 'scientistsPer1000', 'infrastructurePerPerson', 'education', 'growth'] as const;
export type IndicatorKey = (typeof indicatorKeys)[number];
export type Indicators = Record<IndicatorKey, number>;
type Sets = { address: string; value: number }[];

/** Numbers may miss a limit by this much, because decimals are not exact. */
const tolerance = 1e-9;
const country = (state: GameState, id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState;
const over = (a: number, b: number): number => (b > 0 ? a / b : 0);

function checkIndependenceSettings(s: Settings): void {
  const { turns, wins, share, happinessPoints, growthPoints, growthYears } = s.independence;
  for (const [k, v] of [['turns', turns], ['growthYears', growthYears]] as const) if (!(Number.isSafeInteger(v) && v >= 1)) throw new Error(`independence.${k} must be a whole number, 1 or more: ${v}`);
  if (!(Number.isSafeInteger(wins) && wins >= 1 && wins <= indicatorKeys.length)) throw new Error(`independence.wins must be a whole number from 1 to ${indicatorKeys.length}: ${wins}`);
  for (const [k, v] of [['share', share], ['happinessPoints', happinessPoints], ['growthPoints', growthPoints]] as const) if (!(Number.isFinite(v) && v > 0)) throw new Error(`independence.${k} must be above 0: ${v}`);
}

/** Whether these values are enough better than the leader's. */
export function winsOf(own: Indicators, leader: Indicators, s: Settings): Record<IndicatorKey, boolean> {
  const { share, happinessPoints, growthPoints } = s.independence;
  const out = {} as Record<IndicatorKey, boolean>;
  for (const k of indicatorKeys) {
    if (k === 'happiness') out[k] = own[k] - leader[k] >= happinessPoints - tolerance;
    else if (k === 'growth') out[k] = own[k] - leader[k] >= growthPoints - tolerance;
    else out[k] = own[k] > 0 && own[k] >= leader[k] * (1 + share) * (1 - tolerance);
  }
  return out;
}

/** The values of a country at the end of this turn; the average growth is given. */
export function indicatorsOf(c: CountryState, incomeShare: number, growth: number): Indicators {
  const people = c.people.children + c.people.workingAge + c.people.elderly;
  const at = (place: 'students' | 'research'): number => c.jobs.unskilled[place] + c.jobs.skilled[place] + c.jobs.expert[place];
  return {
    happiness: c.happiness,
    gdpPerPerson: over(c.gdp, people),
    productivity: over(c.gdp, (c.workforce - at('students')) * (1 - c.unemploymentRate)),
    revenuePerPerson: over(c.nationalIncome - incomeShare, people),
    scientistsPer1000: over(at('research') * 1000, people),
    infrastructurePerPerson: over(c.infrastructure, people),
    education: over(c.workers.skilled + c.workers.expert, c.workforce),
    growth,
  };
}

/** Why this forced member cannot become independent now, or ''. */
export function independenceProblem(state: GameState, a: AllianceState, id: string): string {
  const has = a.independence[id] ?? 0;
  const { turns } = state.settings.independence;
  if (has < turns) return `a forced member cannot leave before it was better than the leader for ${turns} turns in a row: ${has} so far`;
  return country(state, id).debt > 0 ? 'a forced member with an open loan cannot leave' : '';
}

const forcedIds = (a: AllianceState): string[] => a.members.filter((m) => m.type === 'forced').map((m) => m.countryId);

/** What removes the counters and years that are of no use when only these countries are forced members. */
export function forgetSets(a: AllianceState, forced: readonly string[]): Sets {
  const keepYears = forced.length === 0 ? [] : [a.leaderId, ...forced];
  return [
    ...Object.keys(a.independence).filter((id) => !forced.includes(id)).map((id) => ({ address: `alliance.${a.id}.independence.${id}`, value: 0 })),
    ...Object.keys(a.growth).filter((id) => !keepYears.includes(id)).flatMap((id) => Object.keys(a.growth[id]).map((t) => ({ address: `alliance.${a.id}.growth.${id}.${t}`, value: 0 }))),
  ];
}
/** The same when these members are about to go. */
export const forgetWithout = (a: AllianceState, going: readonly string[]): Sets => forgetSets(a, forcedIds(a).filter((id) => !going.includes(id)));

/** The GDP of every country before this turn's was counted, for those where it changed. */
function lastGdps(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    for (const ch of entries[i].changes) if (ch.address.endsWith('.gdp')) out.set(ch.address.slice(0, -'.gdp'.length), ch.before);
  }
  return out;
}

/** What each country got last turn as its share of an alliance's income: this turn's national income holds it. */
function incomeShares(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  const moves = state.ledger.moves;
  for (let i = moves.length - 1; i >= 0 && moves[i].turn >= state.turn - 1; i--) {
    if (moves[i].turn !== state.turn - 1 || moves[i].reason !== incomeShareReason) continue;
    const id = moves[i].to.split('.')[0];
    out.set(id, (out.get(id) ?? 0) + moves[i].amount);
  }
  return out;
}

/** Average yearly growth of both over the years that both have; 0 without any. */
export function averageGrowth(own: Readonly<Record<string, number>>, leader: Readonly<Record<string, number>>): { own: number; leader: number; years: number } {
  const years = Object.keys(own).filter((t) => leader[t] !== undefined);
  const mean = (of: Readonly<Record<string, number>>): number => (years.length === 0 ? 0 : years.reduce((x, t) => x + of[t] - 1, 0) / years.length);
  return { own: mean(own), leader: mean(leader), years: years.length };
}

/** Records this year's growth of the leader and the forced members and drops what is too old or no longer needed. One logged
 *  "allianceGrowth" calculation per alliance. */
function recordGrowth(state: GameState, a: AllianceState, forced: readonly string[], last: Map<string, number>): void {
  const sets = forgetSets(a, forced);
  const result: Record<string, number> = {};
  for (const id of forced.length === 0 ? [] : [a.leaderId, ...forced]) {
    for (const t of Object.keys(a.growth[id] ?? {})) if (Number(t) <= state.turn - state.settings.independence.growthYears) sets.push({ address: `alliance.${a.id}.growth.${id}.${t}`, value: 0 });
    const { gdp } = country(state, id);
    const before = last.get(id) ?? gdp;
    if (before === 0 || gdp === 0) continue;
    result[id] = gdp / before;
    sets.push({ address: `alliance.${a.id}.growth.${id}.${state.turn}`, value: gdp / before });
  }
  if (sets.length > 0) calculate(state, { rule: 'allianceGrowth', section: '28', subject: `alliance.${a.id}`, inputs: {}, result, note: 'GDP divided by last year\'s GDP', sets });
}

/** Stage 9, last: compares every forced member with its leader. One logged "independence" calculation each. */
export function independenceStage(state: GameState): void {
  const affected = state.alliances.filter((a) => forcedIds(a).length > 0 || Object.keys(a.independence).length > 0 || Object.keys(a.growth).length > 0);
  if (affected.length === 0) return;
  const s = state.settings;
  checkIndependenceSettings(s);
  const [last, shares] = [lastGdps(state), incomeShares(state)];
  for (const a of affected) {
    const forced = forcedIds(a);
    recordGrowth(state, a, forced, last);
    for (const id of forced) {
      const g = averageGrowth(a.growth[id] ?? {}, a.growth[a.leaderId] ?? {});
      const own = indicatorsOf(country(state, id), shares.get(id) ?? 0, g.own);
      const leader = indicatorsOf(country(state, a.leaderId), shares.get(a.leaderId) ?? 0, g.leader);
      const won = winsOf(own, leader, s);
      const wins = indicatorKeys.filter((k) => won[k]).length;
      const before = a.independence[id] ?? 0;
      const turnsInRow = wins >= s.independence.wins ? Math.min(s.independence.turns, before + 1) : 0;
      const inputs: Record<string, number> = { growthYears: g.years };
      const result: Record<string, number> = { wins, turnsInRow };
      for (const k of indicatorKeys) {
        inputs[`own.${k}`] = own[k];
        inputs[`leader.${k}`] = leader[k];
        result[`won.${k}`] = won[k] ? 1 : 0;
      }
      calculate(state, { rule: 'independence', section: '28', subject: id, inputs, result, note: `compared with ${a.leaderId}, which leads ${a.id}`,
        sets: turnsInRow === before ? [] : [{ address: `alliance.${a.id}.independence.${id}`, value: turnsInRow }] });
    }
  }
}
