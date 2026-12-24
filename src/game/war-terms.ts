// The fixed terms of a war (Phase 12 step 3, section 48; owner, 23 December 2026): plans, morale and the sums of one year's battle.
// Nothing here changes the game (wars.ts does). Its only import with code is force-terms.ts, so that every file can use it.
// The front is the share of a country that is lost: above 0 the defender's (1 = its capital has fallen), below 0 the attacker's.
import { manned, totalPower, type Forces } from './force-terms.ts';
import type { Settings } from './settings.ts';
import type { GameState, War } from './state.ts';
import type { CountryState, ForceKey, ShipKey } from './world-turn1.ts';

/** The plans by number from 1, as in country.warPlan (0 = no war). Each beats the next, and the last beats the first. */
export const warPlans = ['fastAttack', 'bombing', 'strongDefence'] as const;
export type WarPlan = (typeof warPlans)[number];

export const planOf = (n: number): WarPlan | null => warPlans[n - 1] ?? null;
export const planNumber = (p: WarPlan): number => warPlans.indexOf(p) + 1;
export const beats = (a: WarPlan, b: WarPlan): boolean => warPlans[(warPlans.indexOf(a) + 1) % 3] === b;

/** The war a country is in, or null; one at a time until step 9. */
export function warOf(state: GameState, id: string): War | null {
  for (const w of Object.values(state.wars)) if (w.attacker === id || w.defender === id) return w;
  return null;
}

/** Whether these two are at war with each other. */
export const atWar = (state: GameState, a: string, b: string): boolean => state.wars[`${a}|${b}`] !== undefined || state.wars[`${b}|${a}`] !== undefined;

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

/** The waves of this country that are lost now. */
export function ownWavesLost(state: GameState, id: string): number {
  const w = warOf(state, id);
  if (w === null) return 0;
  const front = w.attacker === id ? -w.front : w.front;
  return front > 0 ? wavesLost(front) : 0;
}

/** Whether this country was attacked and has only the wave of its capital left: then it may use atomic bombs without any penalty (step 8). */
export const lastStand = (state: GameState, id: string): boolean => warOf(state, id)?.defender === id && ownWavesLost(state, id) === 3;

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
}

/** Culture counts nothing until it exists. `supply` = the share of its supplies an army on the attack has; 1 for all others. */
export function moraleParts(c: Pick<CountryState, 'research' | 'happiness' | 'warYears' | 'system'>, wonLastYear: boolean, s: Settings, supply = 1): MoraleParts {
  const { perLevel, mostFromLevels, happiness, victory, weary } = s.war.morale;
  const l = c.research.level;
  const levels = (l.land ?? 0) + (l.sea ?? 0) + (l.air ?? 0) + (l.space ?? 0);
  const years = c.warYears;
  const tired = (weary.slowCost * Math.min(years, weary.slowYears) + weary.steepCost * Math.max(0, years - weary.slowYears)) * s.systems[c.system].warWeariness;
  return { science: Math.min(mostFromLevels, perLevel * levels), happiness: (happiness * c.happiness) / 100, victory: wonLastYear ? victory : 0, weariness: tired === 0 ? 0 : -tired, supplies: supply === 1 ? 0 : -s.war.supplies.moraleCost * (1 - supply) };
}

export const moraleOf = (p: MoraleParts, s: Settings): number => Math.max(s.war.morale.lowest, 1 + p.science + p.happiness + p.victory + p.weariness + p.supplies);
export const morale = (c: CountryState, wonLastYear: boolean, s: Settings, supply = 1): number => moraleOf(moraleParts(c, wonLastYear, s, supply), s);

/** The will to fight on: morale without science. An army gives up below settings.war.morale.givesUpBelow. */
export const willOf = (p: MoraleParts): number => 1 + p.happiness + p.victory + p.weariness + p.supplies;

/** The share of each force that goes on the attack, by this turn's order (the "warPlan" entry of wars.ts); 1 if the order does not say. */
export function attackShares(state: GameState, id: string): Forces {
  const out: Forces = { ground: 1, bombers: 1, drones: 1, airDefence: 1, destroyers: 1, battleships: 1, carriers: 1 };
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule !== 'warPlan' || e.subject !== id) continue;
    for (const k of Object.keys(out) as ForceKey[]) out[k] = e.result[`attack.${k}`] ?? 1;
    break;
  }
  return out;
}

/** Whether the two sides of a war have no land border, so that it is fought across the sea. */
export const bySea = (c: CountryState, enemy: string): boolean => !c.landNeighbours.some((n) => n.id === enemy);

/** The units that go on the attack: whole units of those that can fight. Ships stay home in a war on land. */
export function sentUnits(units: Forces, shares: Forces, sea: boolean): Forces {
  const out = { ...units };
  for (const k of Object.keys(out) as ForceKey[]) out[k] = !sea && (k === 'destroyers' || k === 'battleships' || k === 'carriers') ? 0 : Math.floor(units[k] * shares[k]);
  return out;
}

/** What a country orders on the attack this year: always what stands on foreign land, at the border or the coast only with another plan than
 *  a strong defence. Null = everybody is at home: at peace, on own land that is partly lost, or because the order says so. `units` = its
 *  forces that can fight this year. */
export function attackers(state: GameState, c: CountryState, units: Forces): Forces | null {
  const id = c.data.id;
  const w = warOf(state, id);
  if (w === null) return null;
  const holder = landHolder(w);
  if (holder === null ? planOf(c.warPlan) === null || planOf(c.warPlan) === 'strongDefence' : holder !== id) return null;
  const sent = sentUnits(units, attackShares(state, id), bySea(c, w.attacker === id ? w.defender : w.attacker));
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

/** One side of a battle: the units that fight, what one unit is worth, its plan, and the share of its bombers with missiles. */
export interface Side {
  units: Forces;
  strength: { ground: number; air: number; sea: number };
  plan: WarPlan;
  missiles: number;
  /** Of the ground forces, those that may stand on foreign land after the battle; missing = all. */
  mayCross?: number;
  /** Ground forces that stayed at home and do not fight this year; missing = none. */
  atHome?: number;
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

/** One year of war: ships (only across the sea), air defence, bombers and drones, ground forces, front. Losses are whole units.
 *  `sea`: null on land. `needed`: ground forces that hold the whole defender and the whole attacker. */
export function fight(a: Side, d: Side, front: number, sea: Crossing | null, needed: { attacker: number; defender: number }, s: Settings): BattleResult {
  const w = s.war;
  const left = [{ ...a.units }, { ...d.units }];
  const sides = [a, d];
  const foreign = sea === null ? -1 : sea.abroad === 'attacker' ? 0 : 1; // on land everybody can fight
  // Ground forces that can be abroad, those that take part this year, bombers and drones that fly, and battleships that bombard.
  const landing = sides.map((x) => x.mayCross ?? Infinity);
  const ground = left.map((x) => x.ground);
  const fly = left.map((x) => ({ bombers: x.bombers, drones: x.drones }));
  const guns = [0, 0];
  if (sea !== null) {
    // The fleets fight; a carrier without a destroyer beside it loses more.
    const power = sides.map((x, i) => fleetOf(left[i], s) * x.strength.sea);
    for (const i of [0, 1]) {
      const sunk = w.navalLoss * part(power[1 - i], power[i]);
      const alone = left[i].carriers > 0 ? Math.max(0, left[i].carriers - left[i].destroyers) / left[i].carriers : 0;
      left[i].carriers -= loss(left[i].carriers, Math.min(1, sunk * (1 + (w.ships.loneCarrier - 1) * alone)));
      for (const k of ['destroyers', 'battleships'] as const) left[i][k] -= loss(left[i][k], sunk);
    }
    // Only the stronger fleet crosses: the greater its lead, the more of its carriers and battleships get through.
    const now = sides.map((x, i) => fleetOf(left[i], s) * x.strength.sea);
    const lead = now[foreign] > now[1 - foreign] ? (now[foreign] - now[1 - foreign]) / now[foreign] : 0;
    const places = Math.floor(w.ships.perCarrier * left[foreign].carriers * lead);
    const planes = fly[foreign].bombers + fly[foreign].drones;
    landing[foreign] = Math.min(landing[foreign], places);
    if (sea.km > w.ships.planeRangeKm && planes > 0) {
      // Too far for planes from land: they share the places with the ground forces.
      const share = Math.min(1, places / (ground[foreign] + planes));
      landing[foreign] = Math.min(landing[foreign], Math.floor(ground[foreign] * share));
      fly[foreign] = { bombers: Math.floor(fly[foreign].bombers * share), drones: Math.floor(fly[foreign].drones * share) };
    }
    ground[foreign] = Math.min(ground[foreign], landing[foreign]);
    if (wavesLost(front) === 0) guns[foreign] = left[foreign].battleships * lead;
  }
  const took = [0, 1].map((i) => ({ landed: ground[i], planes: fly[i].bombers + fly[i].drones, guns: guns[i] }));
  const down = (i: number, k: 'bombers' | 'drones', n: number): void => { left[i][k] -= n; fly[i][k] -= n; };
  // Air defence shoots down drones much more easily than bombers, and bombers with missiles least of all.
  for (const i of [0, 1]) {
    const e = sides[1 - i];
    const planes = (fly[i].bombers + fly[i].drones) * sides[i].strength.air;
    if (planes === 0) continue;
    const met = part(left[1 - i].airDefence * e.strength.air, planes);
    const { drones, bombers, missiles } = w.airDefenceLoss;
    const { missiles: carried } = sides[i];
    down(i, 'bombers', loss(fly[i].bombers, met * (bombers * (1 - carried) + missiles * carried)));
    down(i, 'drones', loss(fly[i].drones, met * drones));
  }
  // The survivors and the battleships hit the ground forces that take part.
  const ownLoss = sides.map((x) => (x.plan === 'fastAttack' ? w.plans.fastLoss : x.plan === 'strongDefence' ? w.plans.defenceLoss : 1));
  const hits = [0, 1].map((i) => {
    const [o, e] = [fly[1 - i], sides[1 - i]];
    const shells = guns[1 - i] * w.ships.guns * e.strength.sea;
    const power = (o.bombers + o.drones) * e.strength.air + shells;
    if (power === 0 || ground[i] === 0) return 0;
    const bombs = (o.bombers * (1 + w.missiles.damage * e.missiles) + o.drones) * e.strength.air * (e.plan === 'bombing' ? w.plans.bombingDamage : 1);
    return loss(ground[i], Math.min(1, w.bombingLoss * part(power, ground[i] * sides[i].strength.ground) * ((bombs + shells) / power) * ownLoss[i]));
  });
  const raiders = sides.map((x, i) => (x.plan === 'bombing' ? fly[i].bombers * (1 + w.missiles.damage * x.missiles) * x.strength.air : 0));
  for (const i of [0, 1]) if (ground[1 - i] > 0) down(i, 'drones', loss(fly[i].drones, w.dronesUsed));
  for (const i of [0, 1]) { ground[i] -= hits[i]; left[i].ground -= hits[i]; }
  // The ground forces push the front.
  const power = sides.map((x, i) => ground[i] * x.strength.ground);
  const share = power[0] + power[1] > 0 ? power[0] / (power[0] + power[1]) : 0.5;
  const winner = share > 0.5 ? 1 : share < 0.5 ? 2 : 0;
  for (const i of [0, 1]) left[i].ground -= loss(ground[i], Math.min(1, w.groundLoss * part(power[1 - i], power[i]) * ownLoss[i]));
  let to = front;
  if (winner !== 0) {
    const plan = sides[winner - 1].plan;
    to += w.frontSpeed * (share - 0.5) * (plan === 'fastAttack' ? w.plans.fastFront : plan === 'bombing' ? w.plans.bombingFront : 1);
    // A strong defence wins back lost ground but never takes more of the enemy's.
    if (plan === 'strongDefence') to = winner === 1 ? Math.min(to, Math.max(front, 0)) : Math.max(to, Math.min(front, 0));
  }
  // An army that is pushed back stops at the border for this year: those who stayed at home have not fought yet. The same when they stayed
  // there while the others attacked from the border. Across the sea the front always stops at the coast.
  if (front > 0 || (front === 0 && (sides[0].atHome ?? 0) > 0)) to = Math.max(to, 0);
  if (front < 0 || (front === 0 && (sides[1].atHome ?? 0) > 0)) to = Math.min(to, 0);
  if (foreign === 0) to = Math.max(to, 0);
  if (foreign === 1) to = Math.min(to, 0);
  // Never further than the ground forces abroad can hold.
  const holds = (i: number, need: number): number => Math.min(1, need > 0 ? Math.min(left[i].ground, landing[i]) / need : 1);
  if (to > 0) to = Math.min(to, holds(0, needed.defender));
  if (to < 0) to = -Math.min(-to, holds(1, needed.attacker));
  const lost = (i: number): Forces => ({ ground: sides[i].units.ground - left[i].ground, bombers: sides[i].units.bombers - left[i].bombers, drones: sides[i].units.drones - left[i].drones,
    airDefence: 0, destroyers: sides[i].units.destroyers - left[i].destroyers, battleships: sides[i].units.battleships - left[i].battleships, carriers: sides[i].units.carriers - left[i].carriers });
  return { attacker: { lost: lost(0), ...took[0], raiders: raiders[0] }, defender: { lost: lost(1), ...took[1], raiders: raiders[1] }, share, winner, front: to === 0 ? 0 : to };
}
