// What a country knows about another (Phase 11 step 2, sections 41 and 49; owner, 23 December 2026). It only reads, nothing here is a
// rule that changes the game; hiding the rest from the player and the AI comes with Phases 13 and 15.
// - Public for everyone: population, GDP, system of government, tax rate, relations, alliances, protectors and vassals, sanctions and trade agreements in force, wars with their front, peace after them with its tribute, every use of atomic bombs (step 8); not an offer of peace.
// - Only with a spy report: the power of the five forces and the soldiers (Phase 12 step 2), this year's war plan (step 3) and which forces attack (step 5d), atomic bombs, those just started and the order for retaliation (step 8), science
//   levels, happiness and the budget. A report is exact, shows the moment of stage 6 in which it was
//   made (so this year's discoveries and new forces, but last year's happiness) and is valid in that turn and settings.spying.reportTurns more.
// Not in the concept: the soldiers, because power without soldiers does not fight; "budget" = this turn's national income, the money in the treasury, the debt and the department shares; a newer
// report replaces the old one, a caught attempt does not end it; open proposals, loans and deals are not public.
// - Only with own military satellites (step 5e): the forces, satellites and atomic bombs (step 8; not whether new ones are started) of now, exact or rounded (satelliteView); nothing else. The same through the
//   satellites of a country that shares or sells what they see (step 5e-2, sharing.ts), but not that country itself; it is not public who shares.
// - A protector (Phase 12 step 11, section 26) always knows its vassals as they are now, without spying, and has every report of their spies as long as they have it
//   themselves, also one on itself; not on a country with which it has a No spying alliance. The vassal gets nothing back, what its satellites see is not passed
//   on, and all of it ends with the vassalage. Nothing is stored or logged for it.
// A report is kept only in the log, in the "spyingAttempt" calculation that made it (spying.ts): the log always keeps two turns.
import { risingIn } from './uprising-terms.ts';
import { protectorOf, vassalsOf } from './vassal-terms.ts';
import { allianceBetween, type AllianceType } from './alliance-terms.ts';
import type { CalcEntry } from './calclog.ts';
import { soldiersOf } from './force-terms.ts';
import type { GameState, War } from './state.ts';
import { attackShares, firstDigit, frontsOf, helperOf, lastSplit, orderNumbers, planOf, ready, sidesOf, supporterOf, unitsAt, type WarPlan } from './war-terms.ts';
import { departmentKeys, forceKeys, subBranchKeys, type CountryState, type DepartmentKey, type ForceKey, type SubBranchKey, type SystemKey } from './world-turn1.ts';

export interface PublicData {
  population: number;
  gdp: number;
  system: SystemKey;
  taxRate: number;
  /** It takes no immigrants. */
  bordersClosed: boolean;
  /** By the other country; missing = 0. */
  relations: Record<string, number>;
  alliances: { with: string; type: AllianceType }[];
  /** Who protects it ('' = nobody), and whom it protects (step 10). */
  protector: string;
  vassals: string[];
  /** Countries it sanctions, and countries that sanction it. */
  sanctions: string[];
  sanctionedBy: string[];
  tradeAgreements: string[];
  /** Its wars: the share of itself and of the enemy that is lost now (1 = the capital), who helps the attacked country and who fights beside the attacker ('' = nobody). */
  wars: { with: string; declaredBy: string; sinceTurn: number; ownLost: number; enemyLost: number; helper: string; supporter: string }[];
  /** The allies beside which it fights, and against whom: attacked ones (step 9), or with `attacks` one that attacks (step 9c). */
  helps: { country: string; against: string; sinceTurn: number; attacks: boolean }[];
  /** Every use of atomic bombs, for ever: on whom, when, how many started and arrived, and whether it only answered a strike of the same year or
   *  was the last stand of an attacked country with only its capital left. */
  /** Turns left, this one included, of the world's sanctions after atomic bombs. */
  embargo: number;
  /** No foreign uranium for ever, because of atomic bombs. */
  uraniumBan: boolean;
  bombings: { on: string; turn: number; sent: number; arrived: number; answer: boolean; survival: boolean }[];
  /** Peace after its wars: who pays tribute, null = nobody, and the turns left. */
  peaces: { with: string; payer: string | null; left: number }[];
  /** Its regions in which people fight for their freedom now (step 12); the numbers are only in its own report. */
  uprisings: string[];
  /** Years to come with less morale, because it lost a war that it had declared (step 9b); 0 = none. */
  defeatYears: number;
}

/** What only a spy report shows. */
export interface SecretData {
  nationalIncome: number;
  money: number;
  debt: number;
  happiness: number;
  departmentShares: Record<DepartmentKey, number>;
  levels: Record<SubBranchKey, number>;
  /** Units of power of each force, and the people in the military. */
  forces: Record<ForceKey, number>;
  soldiers: number;
  /** Military satellites. */
  satellites: number;
  /** Atomic bombs, those started this year (paid for and ready next year; satellites do not see this), and how many would answer a strike (a hidden
   *  threat deters nobody). */
  atomicBombs: number;
  bombsStarted: number;
  retaliation: number;
  /** The plan ordered for the year of the report; null = not at war. */
  warPlan: WarPlan | null;
  /** The share of each force ordered to attack, only those below 1. */
  attack: Partial<Record<ForceKey, number>>;
  /** With several fronts, or as a helper (step 9): by the key of the front (war-terms.ts) the share of the army there, and what the order says otherwise there. */
  fronts: Record<string, { army?: number; plan?: WarPlan; attack?: Partial<Record<ForceKey, number>> }>;
  /** What one of the two asked the other about a common attack on the country of the spies (step 9c), and the answer so far; target = that country. */
  questions: { asker: string; ally: string; target: string; answer: 'open' | 'yes' | 'no' }[];
}

export interface SpyReport extends SecretData {
  target: string;
  /** Whose spies made it: the country itself, or its vassal. Its protector (or the country itself) when no spies were needed. */
  by: string;
  /** The turn (year) in which it was made. */
  turn: number;
}

/** Atomic bombs that a country prepares this year and builds next year: its uranium is bought or in store and the money set aside. */
export function bombsStarted(state: GameState, id: string): number {
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) if (entries[i].rule === 'atomicBombsBuilt' && entries[i].subject === id) return entries[i].result.forNextYear;
  return 0;
}

/** The secret data as named numbers for the log; levels, forces and soldiers of 0 are left out. `spy` = who sees it: it learns only of questions about an attack
 *  on itself. */
export function secretNumbers(state: GameState, c: CountryState, spy = ''): Record<string, number> {
  const out: Record<string, number> = { nationalIncome: c.nationalIncome, money: c.money, debt: c.debt, happiness: c.happiness };
  for (const k of departmentKeys) out[`share.${k}`] = c.departmentShares[k];
  for (const k of subBranchKeys) if ((c.research.level[k] ?? 0) > 0) out[`level.${k}`] = c.research.level[k] as number;
  for (const k of forceKeys) if (c.forces[k] > 0) out[`force.${k}`] = c.forces[k];
  if (soldiersOf(c) > 0) out.soldiers = soldiersOf(c);
  if (c.milSatellites > 0) out.satellites = c.milSatellites;
  if (c.atomicBombs > 0) out.atomicBombs = c.atomicBombs;
  if (bombsStarted(state, c.data.id) > 0) out.bombsStarted = bombsStarted(state, c.data.id);
  if (c.retaliation > 0) out.retaliation = c.retaliation;
  for (const [k, q] of Object.entries(state.warQuestions)) if (q.target === spy && (q.asker === c.data.id || q.ally === c.data.id)) out[`question.${k}`] = q.status;
  if (c.warPlan > 0) {
    out.warPlan = c.warPlan;
    const shares = attackShares(state, c.data.id);
    for (const k of forceKeys) if (shares[k] < 1) out[`attack.${k}`] = shares[k];
    for (const [k, n] of Object.entries(orderNumbers(state, c.data.id) ?? {})) if (k.startsWith('army.') || k.startsWith('plan.') || /^attack\..+\./.test(k)) out[`front.${k}`] = n;
  }
  return out;
}

function secretData(n: Record<string, number>, spy: string): SecretData {
  const departmentShares = {} as Record<DepartmentKey, number>;
  const levels = {} as Record<SubBranchKey, number>;
  const forces = {} as Record<ForceKey, number>;
  for (const k of departmentKeys) departmentShares[k] = n[`share.${k}`];
  for (const k of subBranchKeys) levels[k] = n[`level.${k}`] ?? 0;
  for (const k of forceKeys) forces[k] = n[`force.${k}`] ?? 0;
  const attack: SecretData['attack'] = {};
  for (const k of forceKeys) if (n[`attack.${k}`] !== undefined) attack[k] = n[`attack.${k}`];
  const fronts: SecretData['fronts'] = {};
  for (const [k, v] of Object.entries(n)) {
    const [, what, key, force] = /^front\.(army|plan|attack)\.([^.]+)(?:\.(.+))?$/.exec(k) ?? [];
    if (what === undefined) continue;
    const f = (fronts[key] ??= {});
    if (what === 'army') f.army = v;
    else if (what === 'plan') f.plan = planOf(v) as WarPlan;
    else (f.attack ??= {})[force as ForceKey] = v;
  }
  const questions = Object.entries(n).filter(([k]) => k.startsWith('question.')).map(([k, v]): SecretData['questions'][number] => { const [asker, ally] = k.slice('question.'.length).split('|'); return { asker, ally, target: spy, answer: (['open', 'yes', 'no'] as const)[v - 1] }; });
  return { fronts, questions, nationalIncome: n.nationalIncome, money: n.money, debt: n.debt, happiness: n.happiness, departmentShares, levels, forces, soldiers: n.soldiers ?? 0, satellites: n.satellites ?? 0, atomicBombs: n.atomicBombs ?? 0, bombsStarted: n.bombsStarted ?? 0, retaliation: n.retaliation ?? 0, warPlan: planOf(n.warPlan ?? 0), attack };
}

/** One attempt to spy, from its log entry; null for any other entry. */
export function attemptIn(e: CalcEntry): { spy: string; target: string; success: boolean; report: SpyReport | null } | null {
  if (e.rule !== 'spyingAttempt') return null;
  const key = Object.keys(e.result).find((k) => k.startsWith('success.')) as string;
  const target = key.slice('success.'.length);
  const success = e.result[key] === 1;
  return { spy: e.subject, target, success, report: success ? { target, by: e.subject, turn: e.turn, ...secretData(e.result, e.subject) } : null };
}

/** A theft that was done, from its log entry; null for any other entry. */
export function theftIn(e: CalcEntry): { from: string; subBranch: SubBranchKey; level: number } | null {
  if (e.rule !== 'spyTheft' || e.result.refused === 1) return null;
  const last = (what: string): string => (e.changes.find((x) => x.address.startsWith(`${e.subject}.${what}.`)) as { address: string }).address.split('.').at(-1) as string;
  return { from: last('thefts'), subBranch: last('research.level') as SubBranchKey, level: e.result.level };
}

/** The happiness points that one country's agents took, by target, from its log entry; empty for any other entry. */
export function unrestIn(e: CalcEntry): [target: string, points: number][] {
  if (e.rule !== 'spyUnrest') return [];
  return Object.entries(e.result).filter(([k, v]) => k.startsWith('points.') && v > 0).map(([k, v]) => [k.slice('points.'.length), v]);
}

/** The happiness points every country loses to foreign agents this turn, from all of them together; the others are missing. */
export function unrestNow(state: GameState): Map<string, number> {
  const out = new Map<string, number>();
  const { entries } = state.calcLog;
  let i = entries.length;
  while (i > 0 && entries[i - 1].turn === state.turn) i--;
  for (; i < entries.length; i++) for (const [target, points] of unrestIn(entries[i])) out.set(target, (out.get(target) ?? 0) + points);
  return out;
}

/** What a country is now, without spies: for itself and for its protector. */
const fullReport = (state: GameState, viewer: string, c: CountryState): SpyReport => ({ target: c.data.id, by: viewer, turn: state.turn, ...secretData(secretNumbers(state, c, viewer), viewer) });

/** All reports that a country has now, by target: those of its own spies and of its vassals', and its vassals themselves. Only the newest on each, its own
 *  first; what a vassal's spies found in the same year about a common attack is added. None on a conquered country. */
export function reportsOf(state: GameState, spy: string): Map<string, SpyReport> {
  const out = new Map<string, SpyReport>();
  const { entries } = state.calcLog;
  const oldest = state.turn - state.settings.spying.reportTurns;
  const vassals = vassalsOf(state, spy);
  for (const v of vassals) out.set(v, fullReport(state, spy, countryWith(state, v)));
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= oldest; i--) {
    const by = entries[i].subject;
    if (entries[i].rule !== 'spyingAttempt' || (by !== spy && !vassals.includes(by))) continue;
    const report = attemptIn(entries[i])?.report;
    if (!report || vassals.includes(report.target) || state.conquered[report.target] !== undefined) continue;
    if (by !== spy && allianceBetween(state, spy, report.target)?.type === 'noSpying') continue;
    const has = out.get(report.target);
    if (has === undefined) out.set(report.target, report);
    else if (has.turn === report.turn) {
      const [one, two] = by === spy && has.by !== spy ? [report, has] : [has, report];
      out.set(report.target, { ...one, questions: [...one.questions, ...two.questions] });
    }
  }
  return out;
}

/** The valid report of one country on another, or null. */
export const reportOn = (state: GameState, spy: string, target: string): SpyReport | null => reportsOf(state, spy).get(target) ?? null;

function countryWith(state: GameState, id: string): CountryState {
  const c = state.countries.find((x) => x.data.id === id);
  if (c === undefined) throw new Error(`Unknown country: ${id}`);
  return c;
}

/** The other country of every pair with this one, with what belongs to the pair. */
function partners<T>(pairs: Record<string, T>, id: string): [string, T][] {
  const out: [string, T][] = [];
  for (const [pair, what] of Object.entries(pairs)) {
    const [a, b] = pair.split('|');
    if (a === id || b === id) out.push([a === id ? b : a, what]);
  }
  return out;
}

/** What everyone knows about a country. */
export function publicData(state: GameState, id: string): PublicData {
  const c = countryWith(state, id);
  const sanctions = Object.values(state.sanctions);
  return {
    population: c.people.children + c.people.workingAge + c.people.elderly, gdp: c.gdp, system: c.system, taxRate: c.taxRate, bordersClosed: c.bordersClosed === 1,
    relations: Object.fromEntries(partners(state.relations, id)),
    alliances: partners(state.alliances, id).filter(([, a]) => a.status === 2).map(([other, a]) => ({ with: other, type: a.type })),
    protector: protectorOf(state, id) ?? '', vassals: vassalsOf(state, id),
    sanctions: sanctions.filter((x) => x.by === id).map((x) => x.target),
    sanctionedBy: sanctions.filter((x) => x.target === id).map((x) => x.by),
    tradeAgreements: partners(state.agreements, id).filter(([, a]) => a.status === 2).map(([other]) => other),
    wars: Object.values(state.wars).filter((w) => w.attacker === id || w.defender === id).map((w) => ({ with: w.attacker === id ? w.defender : w.attacker, declaredBy: w.attacker, sinceTurn: w.sinceTurn,
      ownLost: Math.max(0, w.attacker === id ? -w.front : w.front), enemyLost: Math.max(0, w.attacker === id ? w.front : -w.front), helper: helperOf(w), supporter: supporterOf(w) })),
    helps: Object.values(state.wars).filter((w) => helperOf(w) === id || supporterOf(w) === id).map((w) => (helperOf(w) === id ? { country: w.defender, against: w.attacker, sinceTurn: w.sinceTurn, attacks: false } : { country: w.attacker, against: w.defender, sinceTurn: w.sinceTurn, attacks: true })),
    embargo: Math.max(0, c.embargoUntil - state.turn + 1), uraniumBan: c.uraniumBanSince > 0,
    bombings: Object.values(state.bombings).filter((x) => x.by === id).map((x) => ({ on: x.target, turn: x.turn, sent: x.launched, arrived: x.arrived, answer: x.answer, survival: x.survival })),
    peaces: partners(state.peaces, id).map(([other, p]) => ({ with: other, payer: p.tribute === 1 ? p.first : null, left: p.left })), defeatYears: c.defeatYears,
    uprisings: risingIn(state, id).map((x) => x.region),
  };
}

/** What a country sees of another one by satellite, now: its forces, satellites and atomic bombs, exact or rounded, and whose satellites see it. */
export interface SatelliteView { by: string; exact: boolean; forces: Record<ForceKey, number>; satellites: number; atomicBombs: number }

/** What this many satellites see of a country: null = nothing. */
export function sightOf(n: number, neighbour: boolean, s: GameState['settings']): 'rounded' | 'exact' | null {
  const { neighbours, neighboursExact, world, worldExact } = s.satellites.sees;
  const [rounded, exact] = neighbour ? [Math.min(neighbours, world), Math.min(neighboursExact, worldExact)] : [world, worldExact];
  return n >= exact ? 'exact' : n >= rounded ? 'rounded' : null;
}

/** What `viewer` sees of `target` now by its own satellites (Phase 12 step 5e) or by those of a country that shares with it (step 5e-2), or
 *  null: the best single view, its own first; views do not add up and nobody passes on what it gets. It is not kept anywhere: it follows the state. Soldiers,
 *  plan, science, budget and happiness are never in it. */
export function satelliteView(state: GameState, viewer: string, target: string): SatelliteView | null {
  const [me, other] = [countryWith(state, viewer), countryWith(state, target)];
  if (me === other) return null;
  const givers = Object.values(state.satelliteShares).filter((x) => x.receiver === viewer && x.status === 2 && x.giver !== target).map((x) => x.giver).sort();
  let [sight, by]: [ReturnType<typeof sightOf>, string] = [null, ''];
  for (const c of [me, ...givers.map((id) => countryWith(state, id))]) {
    const its = sightOf(c.milSatellites, [...c.landNeighbours, ...c.seaNeighbours].some((n) => n.id === target), state.settings);
    if (its !== null && (sight === null || (sight === 'rounded' && its === 'exact'))) [sight, by] = [its, c.data.id];
  }
  if (sight === null) return null;
  const show = (n: number): number => (sight === 'exact' ? n : firstDigit(n));
  return { by, exact: sight === 'exact', forces: Object.fromEntries(forceKeys.map((k) => [k, show(other.forces[k])])) as Record<ForceKey, number>, satellites: show(other.milSatellites), atomicBombs: show(other.atomicBombs) };
}

/** What the own troops saw of the enemy in last year's battle (Phase 12 step 5f): the forces that fought them, rounded to the first digit. An enemy
 *  that defended itself fought with everything, so what is missing was not there; of an attacker nobody knows what stayed at home (missing).
 *  Null = no battle last year. Nothing else of the enemy's own numbers is in it. */
export function troopsSaw(state: GameState, viewer: string, enemy: string): Partial<Record<ForceKey, number>> | null {
  const out: Partial<Record<ForceKey, number>> = {};
  let met = false;
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= state.turn - 1; i--) {
    const e = entries[i];
    // Usually one battle; two when the enemy fights us in its own war and as a helper, or the other way round.
    if (e.turn !== state.turn - 1 || e.rule !== 'battleLosses' || e.subject !== enemy || !(e.note as string).replace('against ', '').split(' and ').includes(viewer)) continue;
    met = true;
    for (const k of forceKeys) if (e.inputs[k] !== undefined || e.inputs.attacks === 0) out[k] = (out[k] ?? 0) + (e.inputs[k] ?? 0);
  }
  for (const k of forceKeys) if (out[k] !== undefined) out[k] = firstDigit(out[k]);
  return met ? out : null;
}

/** A country and the ally that fights beside it in a war see each other's troops at their common front (step 9; owner, 25 December 2026), exactly and now;
 *  nothing else is shared. Null = `viewer` has no partner in this war. */
export function partnerTroops(state: GameState, viewer: string, war: War): { id: string; forces: Record<ForceKey, number> } | null {
  const side = sidesOf(war).find((x) => x.length > 1 && x.includes(viewer));
  if (side === undefined) return null;
  const id = side.find((x) => x !== viewer) as string;
  const front = frontsOf(state, id).find((f) => f.war === war);
  if (front === undefined) return null;
  return { id, forces: unitsAt(state, id, ready(state, countryWith(state, id)), front, lastSplit(state, id)) };
}

/** All that `viewer` knows about `target` now: the public data, its valid report and what its satellites see, or null. A country knows itself in full. */
export function knownAbout(state: GameState, viewer: string, target: string): { public: PublicData; report: SpyReport | null; satellites: SatelliteView | null } {
  const [me, other] = [countryWith(state, viewer), countryWith(state, target)];
  return { public: publicData(state, target), satellites: satelliteView(state, viewer, target),
    report: me === other ? fullReport(state, viewer, me) : reportOn(state, viewer, target) };
}
