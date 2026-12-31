// The fixed terms of a war (Phase 12 step 3, section 48; owner, 23 December 2026): plans, morale and the sums of one year's battle.
// Nothing here changes the game (wars.ts does). Its only imports with code are force-terms.ts and distances, so that every file can use it.
// The front is the share of a country that is lost: above 0 the defender's (1 = its capital has fallen), below 0 the attacker's.
import { manned, totalPower, type Forces } from './force-terms.ts';
import type { Settings } from './settings.ts';
import { awayShare } from './uprising-terms.ts';
import { capitalKm } from '../maps/distance.ts';
import type { GameState, War } from './state.ts';
import type { CountryState, ForceKey, ShipKey } from './world-turn1.ts';

/** The plans by number from 1, as in country.warPlan (0 = no war). Each beats the next, and the last beats the first. */
export const warPlans = ['fastAttack', 'bombing', 'strongDefence'] as const;
export type WarPlan = (typeof warPlans)[number];

export const planOf = (n: number): WarPlan | null => warPlans[n - 1] ?? null;
export const planNumber = (p: WarPlan): number => warPlans.indexOf(p) + 1;
export const beats = (a: WarPlan, b: WarPlan): boolean => warPlans[(warPlans.indexOf(a) + 1) % 3] === b;

/** The key of a war in state.wars. */
export const warKey = (w: Pick<War, 'attacker' | 'defender'>): string => `${w.attacker}|${w.defender}`;

/** The country that helps the attacked one in this war now, or '' (step 9: its military ally). */
export const helperOf = (w: Pick<War, 'helper' | 'helping'>): string => (w.helping === 1 ? w.helper : '');

/** The country that fights beside the attacker in this war now, or '' (step 9c: its military ally, which had said yes). */
export const supporterOf = (w: Pick<War, 'supporter' | 'supporting'>): string => (w.supporting === 1 ? w.supporter : '');

/** Both sides of a war now: the attacker with its supporter, and the attacked country with its helper. */
export const sidesOf = (w: War): [string[], string[]] => [[w.attacker, supporterOf(w)].filter((x) => x !== ''), [w.defender, helperOf(w)].filter((x) => x !== '')];

/** The enemies in one war, as pairs: the two of it first. */
export const pairsOf = (w: War): [string, string][] => { const [a, d] = sidesOf(w); return a.flatMap((x) => d.map((y): [string, string] => [x, y])); };

/** One war as a country fights in it (step 9): it declared the war (0), was attacked (1), helps the attacked country (2), or fights beside the attacker (3).
 *  In orders and in the log a front is named by `key`: the enemy, or for the last two the key of the war ("<attacker>|<defender>"). */
export interface Front {
  key: string;
  war: War;
  side: 0 | 1 | 2 | 3;
}

/** All fronts of a country, the oldest war first. */
export function frontsOf(state: GameState, id: string): Front[] {
  const out: Front[] = [];
  for (const war of Object.values(state.wars)) {
    if (war.attacker === id) out.push({ key: war.defender, war, side: 0 });
    else if (war.defender === id) out.push({ key: war.attacker, war, side: 1 });
    else if (war.helping === 1 && war.helper === id) out.push({ key: warKey(war), war, side: 2 });
    else if (supporterOf(war) === id) out.push({ key: warKey(war), war, side: 3 });
  }
  return out;
}

/** Whether a country is in any war, also only beside an ally. */
export const inWar = (state: GameState, id: string): boolean => Object.values(state.wars).some((w) => w.attacker === id || w.defender === id || helperOf(w) === id || supporterOf(w) === id);

/** The war that one of the two declared on the other, or null. */
export const warBetween = (state: GameState, a: string, b: string): War | null => state.wars[`${a}|${b}`] ?? state.wars[`${b}|${a}`] ?? null;

/** Whether these two are enemies now: on the two sides of one war. */
export function atWar(state: GameState, a: string, b: string): boolean {
  if (warBetween(state, a, b) !== null) return true;
  for (const w of Object.values(state.wars)) if ((w.helping === 1 || w.supporting === 1) && pairsOf(w).some(([x, y]) => (x === a && y === b) || (x === b && y === a))) return true;
  return false;
}

/** The enemies of a country: those of its own wars, and the others (the allies beside its enemies, or whom it fights beside an ally). The oldest war first. */
export function enemiesOf(state: GameState, id: string): { own: string[]; others: string[] } {
  const [own, others] = [new Set<string>(), new Set<string>()];
  for (const f of frontsOf(state, id)) {
    if (f.side < 2) own.add(f.key);
    for (const x of sidesOf(f.war)[f.side === 0 || f.side === 3 ? 1 : 0]) others.add(x);
  }
  return { own: [...own], others: [...others].filter((x) => !own.has(x)) };
}

/** Who stands on the other's land, or null when the front is at the border. */
export const landHolder = (w: Pick<War, 'attacker' | 'defender' | 'front'>): string | null => (w.front > 0 ? w.attacker : w.front < 0 ? w.defender : null);

/** An open offer of peace: who offers it to whom, and who would pay tribute (null = nobody). */
export interface PeaceOffer {
  by: string;
  to: string;
  payer: string | null;
}

/** The offer a country makes now: with tribute the side on foreign land asks for it, everybody else offers to pay it. */
export const offerOf = (w: Pick<War, 'attacker' | 'defender' | 'front'>, by: string, tribute: boolean): PeaceOffer => {
  const to = by === w.attacker ? w.defender : w.attacker;
  return { by, to, payer: !tribute ? null : landHolder(w) === by ? to : by };
};

/** war.offer as a number: see state.ts. */
export const offerNumber = (o: PeaceOffer, attacker: string): number => (o.by === attacker ? 1 : 2) + (o.payer === null ? 2 : o.payer === o.by ? 0 : 4);
export function offerIn(w: Pick<War, 'attacker' | 'defender' | 'offer'>): PeaceOffer | null {
  if (w.offer === 0) return null;
  const [by, to] = w.offer % 2 === 1 ? [w.attacker, w.defender] : [w.defender, w.attacker];
  return { by, to, payer: w.offer <= 2 ? by : w.offer <= 4 ? null : to };
}

/** Happiness points a country loses for its years of war weariness: few in the first slowYears, many after them, × its system. */
export function wearyPoints(c: Pick<CountryState, 'warYears' | 'system'>, s: Settings): number {
  const { slowYears, slowPoints, steepPoints } = s.war.weariness;
  return (slowPoints * Math.min(c.warYears, slowYears) + steepPoints * Math.max(0, c.warYears - slowYears)) * s.systems[c.system].warWeariness;
}

/** How many of the four waves are lost at this front: the defender's, or the attacker's when it is below 0. */
export const wavesLost = (front: number): number => Math.floor(4 * Math.abs(front) + 1e-9);

/** The share of this country that its enemies hold in this war. */
export const lostIn = (w: War, id: string): number => (w.attacker === id ? Math.max(0, -w.front) : w.defender === id ? Math.max(0, w.front) : 0);

/** The share of this country that all its enemies hold together; from 1 on its capital has fallen. */
export const lostShare = (state: GameState, id: string): number => Object.values(state.wars).reduce((n, w) => n + lostIn(w, id), 0);

/** Whether the capital of this country has fallen. */
export const hasFallen = (state: GameState, id: string): boolean => lostShare(state, id) >= 1 - 1e-9;

/** The waves of this country that are lost now, to all enemies together. */
export const ownWavesLost = (state: GameState, id: string): number => Math.min(4, wavesLost(lostShare(state, id)));

/** The oldest war of a country that it declared or in which it was attacked; of two from the same year the one with the nearer capital. Null = none. Its enemy
 *  gets the whole country when the capital falls, however much land others hold (step 9b; owner, 25 December 2026). A helper never gets anything. */
export function oldestWar(state: GameState, id: string): War | null {
  const km = (w: War): number => capitalKm(w.attacker, w.defender);
  let best: War | null = null;
  for (const w of Object.values(state.wars)) {
    if (w.attacker !== id && w.defender !== id) continue;
    if (best === null || w.sinceTurn < best.sinceTurn || (w.sinceTurn === best.sinceTurn && km(w) < km(best))) best = w;
  }
  return best;
}

/** Whether this country has lost three waves to countries that attacked it, so that only its capital is left: then it may use atomic bombs on them
 *  without any penalty (step 8), also on the ally that attacks with one of them (step 9c). `target` = on this one; missing = on any. Never a country
 *  that only fights beside an ally. */
export function lastStand(state: GameState, id: string, target?: string): boolean {
  const attacks = Object.values(state.wars).filter((w) => w.defender === id);
  return wavesLost(attacks.reduce((n, w) => n + lostIn(w, id), 0)) === 3 && attacks.some((w) => target === undefined || sidesOf(w)[0].includes(target));
}

/** Whether a country may choose this plan: a bombing campaign needs enough bombers and drones. Returns why not, or ''. */
export function planProblem(p: WarPlan, f: Forces, s: Settings): string {
  const total = totalPower(f);
  const { bombingNeeds } = s.war;
  return p !== 'bombing' || (total > 0 && f.bombers + f.drones >= bombingNeeds * total) ? '' : `a bombing campaign needs at least ${bombingNeeds * 100}% of the power in bombers and drones`;
}

/** What morale is made of (sections 48; step 5d), all added to 1: what raises it is above 0, what lowers it below 0. */
export interface MoraleParts {
  science: number;
  happiness: number;
  victory: number;
  weariness: number;
  supplies: number;
  /** After a war that it declared and lost (step 9b). */
  defeat: number;
}

/** Culture counts nothing until it exists. `supply` = the share of its supplies an army on the attack has; 1 for all others. */
export function moraleParts(c: Pick<CountryState, 'research' | 'happiness' | 'warYears' | 'defeatYears' | 'system'>, wonLastYear: boolean, s: Settings, supply = 1): MoraleParts {
  const { perLevel, mostFromLevels, happiness, victory, weary } = s.war.morale;
  const l = c.research.level;
  const levels = (l.land ?? 0) + (l.sea ?? 0) + (l.air ?? 0) + (l.space ?? 0);
  const years = c.warYears;
  const tired = (weary.slowCost * Math.min(years, weary.slowYears) + weary.steepCost * Math.max(0, years - weary.slowYears)) * s.systems[c.system].warWeariness;
  return { science: Math.min(mostFromLevels, perLevel * levels), happiness: (happiness * c.happiness) / 100, victory: wonLastYear ? victory : 0, weariness: tired === 0 ? 0 : -tired, supplies: supply === 1 ? 0 : -s.war.supplies.moraleCost * (1 - supply), defeat: c.defeatYears > 0 ? -s.war.defeat.morale : 0 };
}

export const moraleOf = (p: MoraleParts, s: Settings): number => Math.max(s.war.morale.lowest, 1 + p.science + p.happiness + p.victory + p.weariness + p.supplies + p.defeat);
export const morale = (c: CountryState, wonLastYear: boolean, s: Settings, supply = 1): number => moraleOf(moraleParts(c, wonLastYear, s, supply), s);

/** The will to fight on: morale without science. An army gives up below settings.war.morale.givesUpBelow. */
export const willOf = (p: MoraleParts): number => 1 + p.happiness + p.victory + p.weariness + p.supplies + p.defeat;

/** This turn's order of a country as numbers (the "warPlan" entry of wars.ts), or null. Read by the functions below. */
export function orderNumbers(state: GameState, id: string): Record<string, number> | null {
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) if (entries[i].rule === 'warPlan' && entries[i].subject === id) return entries[i].result;
  return null;
}

/** The share of each force that goes on the attack at a front, by this turn's order; what the order does not say is 1, for a helper 0. Beside an attacker the
 *  order of the attacker counts (step 9c). */
export function attackShares(state: GameState, id: string, front?: Pick<Front, 'key' | 'side'>): Forces {
  if (front?.side === 3) { const [attacker, defender] = front.key.split('|'); return attackShares(state, attacker, { key: defender, side: 0 }); }
  const out: Forces = { ground: 1, bombers: 1, drones: 1, airDefence: 1, destroyers: 1, battleships: 1, carriers: 1 };
  const o = orderNumbers(state, id) ?? {};
  for (const k of Object.keys(out) as ForceKey[]) out[k] = (front === undefined ? undefined : o[`attack.${front.key}.${k}`]) ?? (front?.side === 2 ? 0 : o[`attack.${k}`] ?? 1);
  return out;
}

/** The plan of this year at a front; whoever fights beside an ally does it by the plan of that ally. Null = none yet. */
export function planAt(state: GameState, f: Front): WarPlan | null {
  const attacks = f.side === 0 || f.side === 3;
  const id = attacks ? f.war.attacker : f.war.defender;
  const key = attacks ? f.war.defender : f.war.attacker;
  return planOf(orderNumbers(state, id)?.[`plan.${key}`] ?? state.countries.find((c) => c.data.id === id)?.warPlan ?? 0);
}

/** Rounded to its first digit: 6,240 → 6,000. */
export const firstDigit = (n: number): number => { if (n < 10) return n; const step = Number(`1e${String(Math.floor(n)).length - 1}`); return Math.round(n / step) * step; };

const isShip = (k: ForceKey): boolean => k === 'destroyers' || k === 'battleships' || k === 'carriers';
const countryIn = (state: GameState, id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState;

/** Whether a war is fought across the sea. */
export const seaWar = (state: GameState, w: War): boolean => bySea(countryIn(state, w.attacker), w.defender);

/** The armies of all enemies of a country at its fronts, each rounded to the first digit: 0 at peace. */
export const enemyArmies = (state: GameState, id: string): number => frontsOf(state, id).reduce((n, f) => n + sidesOf(f.war)[f.side === 0 || f.side === 3 ? 1 : 0]
  .reduce((m, x) => m + firstDigit(totalPower(manned(countryIn(state, x), countryIn(state, x).forces, state.settings))), 0), 0);

/** How a country splits its forces over its fronts (step 9), as shares by the key of the front; empty = all at its only front. In proportion to the
 *  armies of the enemies there, each side's numbers rounded to the first digit, so that the split tells no secret. `named` = shares that the
 *  order gives. Whoever has a war of its own uses all its forces; whoever only fights beside an ally sends settings.war.helper.leastShare, or more by order. */
export function armySplit(state: GameState, id: string, named: Readonly<Record<string, number>> = {}): Record<string, number> {
  const fronts = frontsOf(state, id);
  const own = fronts.some((f) => f.side < 2);
  if (fronts.length === 0 || (own && fronts.length === 1)) return {};
  const army = (x: string): number => (x === '' ? 0 : firstDigit(totalPower(manned(countryIn(state, x), countryIn(state, x).forces, state.settings))));
  const size = fronts.map((f) => sidesOf(f.war)[f.side === 0 || f.side === 3 ? 1 : 0].reduce((n, x) => n + army(x), 0));
  const rest = fronts.map((f, i) => (named[f.key] === undefined ? size[i] : 0));
  const sum = (list: readonly number[]): number => list.reduce((n, x) => n + x, 0);
  const free = fronts.filter((f) => named[f.key] === undefined).length;
  const said = sum(fronts.map((f) => named[f.key] ?? 0));
  const all: number = own ? 1 : state.settings.war.helper.leastShare;
  return Object.fromEntries(fronts.map((f, i): [string, number] => {
    const n = named[f.key];
    if (n !== undefined) return [f.key, own && free === 0 ? n / said : n];
    return [f.key, Math.max(0, all - said) * (sum(rest) > 0 ? rest[i] / sum(rest) : 1 / free)];
  }));
}

/** How the forces of a country stand now, at the start of a turn: as last year ordered, or by the armies of now when its fronts have changed since. */
export function lastSplit(state: GameState, id: string): Record<string, number> {
  const fronts = frontsOf(state, id).map((f) => f.key);
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= state.turn - 1; i--) {
    const e = entries[i];
    if (e.rule !== 'warPlan' || e.subject !== id) continue;
    const old = Object.fromEntries(Object.entries(e.result).filter(([k]) => k.startsWith('army.')).map(([k, n]) => [k.slice(5), n]));
    if (Object.keys(old).length === fronts.length && fronts.every((k) => old[k] !== undefined)) return old;
    break;
  }
  return armySplit(state, id);
}

/** Of these units of a country, those at one front: whole units, by the shares of this turn's order, or by `shares`. Ships only go to wars across
 *  the sea, all of them if the other fronts are on land. Ground forces that fight an uprising (step 12) are at no front. */
export function unitsAt(state: GameState, id: string, all: Forces, front: Front, shares?: Readonly<Record<string, number>>): Forces {
  const away = awayShare(state, id);
  const units = away > 0 ? { ...all, ground: Math.floor(all.ground * (1 - away) + 1e-9) } : all;
  const o = shares ?? Object.fromEntries(Object.entries(orderNumbers(state, id) ?? {}).filter(([k]) => k.startsWith('army.')).map(([k, v]) => [k.slice(5), v]));
  if (Object.keys(o).length === 0) return { ...units };
  const fronts = frontsOf(state, id);
  const at = (f: Front): number => o[f.key] ?? 0;
  const whole = fronts.reduce((n, f) => n + at(f), 0);
  const sea = fronts.reduce((n, f) => n + (seaWar(state, f.war) ? at(f) : 0), 0);
  const out = { ...units };
  for (const k of Object.keys(out) as ForceKey[]) out[k] = Math.floor(units[k] * (!isShip(k) ? at(front) : sea > 0 && seaWar(state, front.war) ? (at(front) / sea) * whole : 0) + 1e-9);
  return out;
}

/** Whether the two sides of a war have no land border, so that it is fought across the sea. */
export const bySea = (c: CountryState, enemy: string): boolean => !c.landNeighbours.some((n) => n.id === enemy);

/** The units that go on the attack: whole units of those that can fight. Ships stay home in a war on land. */
export function sentUnits(units: Forces, shares: Forces, sea: boolean): Forces {
  const out = { ...units };
  for (const k of Object.keys(out) as ForceKey[]) out[k] = !sea && isShip(k) ? 0 : Math.floor(units[k] * shares[k]);
  return out;
}

/** What a country orders on the attack at a front this year: always what stands on foreign land, at the border or the coast only with another plan than
 *  a strong defence. Null = everybody is at home: at peace, on own land that is partly lost, or because the order says so. `units` = its
 *  forces at this front that can fight this year. A helper goes only by its own order, and only where the attacked country attacks too. The ally beside the attacker
 *  goes whenever the attacker orders it, with the same shares, also when the attacker has nobody to send. */
export function attackers(state: GameState, id: string, units: Forces, f: Front): Forces | null {
  const w = f.war;
  const holder = landHolder(w);
  const sea = seaWar(state, w);
  if (f.side === 2) {
    const other: Front = { key: w.attacker, war: w, side: 1 };
    if (attackers(state, w.defender, unitsAt(state, w.defender, ready(state, countryIn(state, w.defender)), other), other) === null) return null;
    const sent = sentUnits(units, attackShares(state, id, f), sea);
    return totalPower(sent) === 0 ? null : sent;
  }
  const me = f.side === 3 ? w.attacker : id;
  const plan = planAt(state, f);
  if (holder === null ? plan === null || plan === 'strongDefence' : holder !== me) return null;
  const sent = sentUnits(units, attackShares(state, id, f), sea);
  return holder === null && totalPower(sent) === 0 ? null : sent;
}

/** Who attacks this year, 0 = the one who declared the war: whoever stands on foreign land; at the border whoever ordered it (`sent`, null = stays
 *  at home), the one who declared the war if both did; at the coast the stronger fleet of the two, the defender only with carriers. Null = both stay at home. */
export function whoComes(front: number, sent: readonly (Forces | null)[], sea: boolean, fleet: () => readonly number[]): 0 | 1 | null {
  if (front !== 0) return front > 0 ? 0 : 1;
  const [a, d] = sent;
  if (a === null || d === null || !sea) return a !== null ? 0 : d !== null && (!sea || d.carriers > 0) ? 1 : null;
  if (d.carriers === 0) return 0;
  const power = fleet();
  return power[1] > power[0] ? 1 : 0;
}

/** What one unit is worth on the ground, in the air and at sea; `common` = morale × plan × home × satellites. */
export function strengthsOf(level: (k: 'land' | 'air' | 'sea' | 'semiconductors') => number, common: number, s: Settings): Side['strength'] {
  const { perLevel, perSemiconductorsLevel } = s.war;
  return { ground: (1 + perLevel * level('land')) * common, air: (1 + perLevel * level('air') + perSemiconductorsLevel * level('semiconductors')) * common, sea: (1 + perLevel * level('sea')) * common };
}

/** The units of a country that can fight this year: without what was built this year (`built`, else from the log), and only as many as there
 *  are soldiers for. */
export function ready(state: GameState, c: CountryState, built?: Partial<Forces>): Forces {
  const out = { ...c.forces };
  const { entries } = state.calcLog;
  let now = built;
  for (let i = entries.length - 1; now === undefined && i >= 0 && entries[i].turn === state.turn; i--) if (entries[i].rule === 'forcesBuilt' && entries[i].subject === c.data.id) now = entries[i].result as Partial<Forces>;
  if (now !== undefined) for (const k of Object.keys(out) as ForceKey[]) out[k] = Math.max(0, out[k] - (now[k] ?? 0));
  return manned(c, out, state.settings);
}

/** The troops of one country in a battle: the units that fight, what one unit is worth, and the share of its bombers with missiles. */
export interface Troops {
  units: Forces;
  strength: { ground: number; air: number; sea: number };
  missiles: number;
  /** Of the ground forces, those that may stand on foreign land after the battle; missing = all. */
  mayCross?: number;
  /** Ground forces that stayed at home and do not fight this year; missing = none. */
  atHome?: number;
}

/** One side of a battle: a country, its plan, and the troops of the ally beside it (steps 9 and 9c). */
export interface Side extends Troops {
  plan: WarPlan;
  helper?: Troops;
}

/** What a year's battle did to one side: `landed` and `planes` = ground forces, and bombers and drones, that took part; `guns` =
 *  battleships that bombarded the coast. */
export interface SideResult {
  lost: Forces;
  landed: number;
  planes: number;
  guns: number;
  /** What hits the enemy's economy: in a bombing campaign the surviving bombers × their air strength, more with missiles; else 0. */
  raiders: number;
}

export interface BattleResult {
  attacker: SideResult;
  defender: SideResult;
  /** The troops that helped the defender; null = nobody. */
  helper: SideResult | null;
  /** The troops beside the attacker; null = nobody. */
  supporter: SideResult | null;
  /** The attacker's part of the strength of the ground forces that met, 0 to 1; 0.5 if nobody had any. */
  share: number;
  /** 1 = the attacker, 2 = the defender, 0 = nobody. */
  winner: number;
  front: number;
}

/** What both sides' strength is multiplied by for their plans. */
export function planEffects(a: WarPlan, d: WarPlan, s: Settings): [attacker: number, defender: number] {
  const { better, worse } = s.war.plans;
  return beats(a, d) ? [1 + better, 1 - worse] : beats(d, a) ? [1 - worse, 1 + better] : [1, 1];
}

const ships: readonly ShipKey[] = ['destroyers', 'battleships', 'carriers'];

/** What a fleet is worth in a sea battle, before the strength of one unit. */
export const fleetOf = (f: Forces, s: Settings): number => ships.reduce((n, k) => n + f[k] * s.war.ships.strength[k], 0);

/** Who crosses the sea, and how far it is from coast to coast. */
export interface Crossing {
  abroad: 'attacker' | 'defender';
  km: number;
}

const part = (own: number, other: number): number => (own > 0 ? own / (own + other) : 0);
const loss = (units: number, share: number): number => Math.min(units, Math.round(units * share));

const add = (list: readonly number[]): number => list.reduce((n, x) => n + x, 0);

/** One year of war: ships (only across the sea), air defence, bombers and drones, ground forces, front. Losses are whole units.
 *  `sea`: null on land. `needed`: ground forces that hold the whole defender and the whole attacker.
 *  The troops of an ally stand beside those of its country: their strengths are added, each with its own science and morale, and every loss is the same share
 *  of both. */
export function fight(a: Side, d: Side, front: number, sea: Crossing | null, needed: { attacker: number; defender: number }, s: Settings): BattleResult {
  const w = s.war;
  const sides = [a, d];
  const troops: Troops[][] = sides.map((x) => (x.helper === undefined ? [x] : [x, x.helper]));
  const left = troops.map((side) => side.map((x) => ({ ...x.units })));
  /** The sum over the troops of one side. */
  const sum = (i: number, of: (x: Troops, t: number) => number): number => add(troops[i].map(of));
  const foreign = sea === null ? -1 : sea.abroad === 'attacker' ? 0 : 1; // on land everybody can fight
  // Ground forces that can be abroad, those that take part this year, bombers and drones that fly, and battleships that bombard.
  const landing = troops.map((side) => side.map((x) => x.mayCross ?? Infinity));
  const ground = left.map((side) => side.map((x) => x.ground));
  const fly = left.map((side) => side.map((x) => ({ bombers: x.bombers, drones: x.drones })));
  const guns = troops.map((side) => side.map(() => 0));
  if (sea !== null) {
    // The fleets fight; a carrier without a destroyer beside it loses more.
    const fleet = (i: number): number => sum(i, (x, t) => fleetOf(left[i][t], s) * x.strength.sea);
    const power = [fleet(0), fleet(1)];
    for (const i of [0, 1]) {
      const sunk = w.navalLoss * part(power[1 - i], power[i]);
      const [carriers, destroyers] = [sum(i, (_, t) => left[i][t].carriers), sum(i, (_, t) => left[i][t].destroyers)];
      const alone = carriers > 0 ? Math.max(0, carriers - destroyers) / carriers : 0;
      for (const x of left[i]) {
        x.carriers -= loss(x.carriers, Math.min(1, sunk * (1 + (w.ships.loneCarrier - 1) * alone)));
        for (const k of ['destroyers', 'battleships'] as const) x[k] -= loss(x[k], sunk);
      }
    }
    // Only the stronger fleet crosses: the greater its lead, the more of its carriers and battleships get through.
    const now = [fleet(0), fleet(1)];
    const lead = now[foreign] > now[1 - foreign] ? (now[foreign] - now[1 - foreign]) / now[foreign] : 0;
    const places = Math.floor(w.ships.perCarrier * sum(foreign, (_, t) => left[foreign][t].carriers) * lead);
    const planes = add(fly[foreign].map((x) => x.bombers + x.drones));
    const men = add(ground[foreign]);
    // Too far for planes from land: they share the places with the ground forces.
    const share = sea.km > w.ships.planeRangeKm && planes > 0 ? Math.min(1, places / (men + planes)) : null;
    for (const [t] of troops[foreign].entries()) {
      landing[foreign][t] = Math.min(landing[foreign][t], men > 0 ? Math.floor((places * ground[foreign][t]) / men) : places);
      if (share !== null) {
        landing[foreign][t] = Math.min(landing[foreign][t], Math.floor(ground[foreign][t] * share));
        fly[foreign][t] = { bombers: Math.floor(fly[foreign][t].bombers * share), drones: Math.floor(fly[foreign][t].drones * share) };
      }
      ground[foreign][t] = Math.min(ground[foreign][t], landing[foreign][t]);
      if (wavesLost(front) === 0) guns[foreign][t] = left[foreign][t].battleships * lead;
    }
  }
  const took = troops.map((side, i) => side.map((_, t) => ({ landed: ground[i][t], planes: fly[i][t].bombers + fly[i][t].drones, guns: guns[i][t] })));
  const down = (i: number, t: number, k: 'bombers' | 'drones', n: number): void => { left[i][t][k] -= n; fly[i][t][k] -= n; };
  // Air defence shoots down drones much more easily than bombers, and bombers with missiles least of all.
  for (const i of [0, 1]) {
    const planes = sum(i, (x, t) => (fly[i][t].bombers + fly[i][t].drones) * x.strength.air);
    if (planes === 0) continue;
    const met = part(sum(1 - i, (x, t) => left[1 - i][t].airDefence * x.strength.air), planes);
    const { drones, bombers, missiles } = w.airDefenceLoss;
    for (const [t, { missiles: carried }] of troops[i].entries()) {
      down(i, t, 'bombers', loss(fly[i][t].bombers, met * (bombers * (1 - carried) + missiles * carried)));
      down(i, t, 'drones', loss(fly[i][t].drones, met * drones));
    }
  }
  // The survivors and the battleships hit the ground forces that take part.
  const ownLoss = sides.map((x) => (x.plan === 'fastAttack' ? w.plans.fastLoss : x.plan === 'strongDefence' ? w.plans.defenceLoss : 1));
  const force = (i: number): number => sum(i, (x, t) => ground[i][t] * x.strength.ground);
  const hits = [0, 1].map((i) => {
    const e = 1 - i;
    const shells = sum(e, (x, t) => guns[e][t] * w.ships.guns * x.strength.sea);
    const power = sum(e, (x, t) => (fly[e][t].bombers + fly[e][t].drones) * x.strength.air) + shells;
    if (power === 0 || add(ground[i]) === 0) return ground[i].map(() => 0);
    const bombs = sum(e, (x, t) => (fly[e][t].bombers * (1 + w.missiles.damage * x.missiles) + fly[e][t].drones) * x.strength.air * (sides[e].plan === 'bombing' ? w.plans.bombingDamage : 1));
    const share = Math.min(1, w.bombingLoss * part(power, force(i)) * ((bombs + shells) / power) * ownLoss[i]);
    return ground[i].map((n) => loss(n, share));
  });
  const raiders = sides.map((x, i) => troops[i].map((y, t) => (x.plan === 'bombing' ? fly[i][t].bombers * (1 + w.missiles.damage * y.missiles) * y.strength.air : 0)));
  for (const i of [0, 1]) if (add(ground[1 - i]) > 0) for (const [t] of troops[i].entries()) down(i, t, 'drones', loss(fly[i][t].drones, w.dronesUsed));
  for (const i of [0, 1]) for (const [t, n] of hits[i].entries()) { ground[i][t] -= n; left[i][t].ground -= n; }
  // The ground forces push the front.
  const power = [force(0), force(1)];
  const share = power[0] + power[1] > 0 ? power[0] / (power[0] + power[1]) : 0.5;
  const winner = share > 0.5 ? 1 : share < 0.5 ? 2 : 0;
  for (const i of [0, 1]) for (const [t, x] of left[i].entries()) x.ground -= loss(ground[i][t], Math.min(1, w.groundLoss * part(power[1 - i], power[i]) * ownLoss[i]));
  let to = front;
  if (winner !== 0) {
    const plan = sides[winner - 1].plan;
    to += w.frontSpeed * (share - 0.5) * (plan === 'fastAttack' ? w.plans.fastFront : plan === 'bombing' ? w.plans.bombingFront : 1);
    // A strong defence wins back lost ground but never takes more of the enemy's.
    if (plan === 'strongDefence') to = winner === 1 ? Math.min(to, Math.max(front, 0)) : Math.max(to, Math.min(front, 0));
  }
  // An army that is pushed back stops at the border for this year: those who stayed at home have not fought yet. The same when they stayed
  // there while the others attacked from the border. Across the sea the front always stops at the coast.
  const atHome = [0, 1].map((i) => sum(i, (x) => x.atHome ?? 0));
  if (front > 0 || (front === 0 && atHome[0] > 0)) to = Math.max(to, 0);
  if (front < 0 || (front === 0 && atHome[1] > 0)) to = Math.min(to, 0);
  if (foreign === 0) to = Math.max(to, 0);
  if (foreign === 1) to = Math.min(to, 0);
  // Never further than the ground forces abroad can hold.
  const holds = (i: number, need: number): number => Math.min(1, need > 0 ? sum(i, (_, t) => Math.min(left[i][t].ground, landing[i][t])) / need : 1);
  if (to > 0) to = Math.min(to, holds(0, needed.defender));
  if (to < 0) to = -Math.min(-to, holds(1, needed.attacker));
  const done = (i: number, t: number): SideResult => {
    const [before, after] = [troops[i][t].units, left[i][t]];
    return { lost: { ground: before.ground - after.ground, bombers: before.bombers - after.bombers, drones: before.drones - after.drones, airDefence: 0, destroyers: before.destroyers - after.destroyers,
      battleships: before.battleships - after.battleships, carriers: before.carriers - after.carriers }, ...took[i][t], raiders: raiders[i][t] };
  };
  return { attacker: done(0, 0), defender: done(1, 0), helper: d.helper === undefined ? null : done(1, 1), supporter: a.helper === undefined ? null : done(0, 1), share, winner, front: to === 0 ? 0 : to };
}
