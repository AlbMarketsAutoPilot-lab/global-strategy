// The fixed terms of a war (Phase 12 step 3, section 48; owner, 23 December 2026): plans, morale and the sums of one year's battle.
// Nothing here changes the game (wars.ts does). Only type imports, so that every file can use it.
// The front is the share of a country that is lost: above 0 the defender's (1 = its capital has fallen), below 0 the attacker's.
import type { Forces } from './force-terms.ts';
import type { Settings } from './settings.ts';
import type { GameState, War } from './state.ts';
import type { CountryState } from './world-turn1.ts';

/** The plans by number from 1, as in country.warPlan (0 = no war). Each beats the next, and the last beats the first. */
export const warPlans = ['fastAttack', 'bombing', 'strongDefence'] as const;
export type WarPlan = (typeof warPlans)[number];

export const planOf = (n: number): WarPlan | null => warPlans[n - 1] ?? null;
export const planNumber = (p: WarPlan): number => warPlans.indexOf(p) + 1;
export const beats = (a: WarPlan, b: WarPlan): boolean => warPlans[(warPlans.indexOf(a) + 1) % 3] === b;
/** The plan that beats this one. */
export const answerTo = (p: WarPlan): WarPlan => warPlans[(warPlans.indexOf(p) + 2) % 3];

/** The war a country is in, or null; one at a time until step 9. */
export function warOf(state: GameState, id: string): War | null {
  for (const w of Object.values(state.wars)) if (w.attacker === id || w.defender === id) return w;
  return null;
}

/** Whether these two are at war with each other. */
export const atWar = (state: GameState, a: string, b: string): boolean => state.wars[`${a}|${b}`] !== undefined || state.wars[`${b}|${a}`] !== undefined;

/** How many of the four waves are lost at this front: the defender's, or the attacker's when it is below 0. */
export const wavesLost = (front: number): number => Math.floor(4 * Math.abs(front) + 1e-9);

/** Whether a country may choose this plan: a bombing campaign needs enough bombers and drones. Returns why not, or ''. */
export function planProblem(p: WarPlan, f: Forces, s: Settings): string {
  const total = f.ground + f.bombers + f.drones + f.airDefence + f.navy;
  const { bombingNeeds } = s.war;
  return p !== 'bombing' || (total > 0 && f.bombers + f.drones >= bombingNeeds * total) ? '' : `a bombing campaign needs at least ${bombingNeeds * 100}% of the power in bombers and drones`;
}

/** Morale (section 48). Culture counts nothing until it exists. */
export function morale(c: CountryState, wonLastYear: boolean, s: Settings): number {
  const { perLevel, mostFromLevels, happiness, victory } = s.war.morale;
  const l = c.research.level;
  const levels = (l.land ?? 0) + (l.sea ?? 0) + (l.air ?? 0) + (l.space ?? 0);
  return 1 + Math.min(mostFromLevels, perLevel * levels) + (happiness * c.happiness) / 100 + (wonLastYear ? victory : 0);
}

/** One side of a battle: the units that fight, what one unit is worth, its plan, and the share of its bombers with missiles. */
export interface Side {
  units: Forces;
  strength: { ground: number; air: number; navy: number };
  plan: WarPlan;
  missiles: number;
}

/** What a year's battle did to one side: `landed` = ground forces that could fight on the other side of the sea. */
export interface SideResult {
  lost: Forces;
  landed: number;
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

const part = (own: number, other: number): number => (own > 0 ? own / (own + other) : 0);
const loss = (units: number, share: number): number => Math.min(units, Math.round(units * share));

/** One year of war: navies (only across the sea), air defence, bombers and drones, ground forces, front. Losses are whole units.
 *  `sea`: null on land, else whose ground forces cross it. `needed`: ground forces that hold the whole defender and the whole attacker. */
export function fight(a: Side, d: Side, front: number, sea: 'attacker' | 'defender' | null, needed: { attacker: number; defender: number }, s: Settings): BattleResult {
  const w = s.war;
  const left = [{ ...a.units }, { ...d.units }];
  const sides = [a, d];
  const foreign = sea === null ? -1 : sea === 'attacker' ? 0 : 1; // on land everybody can fight
  // Navies fight only when the sea lies between the two.
  const landing = [Infinity, Infinity];
  if (sea !== null) {
    const power = sides.map((x, i) => left[i].navy * x.strength.navy);
    for (const i of [0, 1]) left[i].navy -= loss(left[i].navy, w.navalLoss * part(power[1 - i], power[i]));
    const now = sides.map((x, i) => left[i].navy * x.strength.navy);
    for (const i of [0, 1]) landing[i] = Math.max(0, Math.floor(w.landingPerNavy * (now[i] - now[1 - i])));
  }
  // Air defence hits the bombers and drones, both alike.
  for (const i of [0, 1]) {
    const e = sides[1 - i];
    const planes = (left[i].bombers + left[i].drones) * sides[i].strength.air;
    if (planes === 0) continue;
    const shot = w.airDefenceLoss * part(left[1 - i].airDefence * e.strength.air, planes);
    left[i].bombers -= loss(left[i].bombers, shot);
    left[i].drones -= loss(left[i].drones, shot);
  }
  // The survivors hit the ground forces that take part.
  const ground = [0, 1].map((i) => (i === foreign ? Math.min(left[i].ground, landing[i]) : left[i].ground));
  const landed = [...ground];
  const ownLoss = sides.map((x) => (x.plan === 'fastAttack' ? w.plans.fastLoss : x.plan === 'strongDefence' ? w.plans.defenceLoss : 1));
  const hits = [0, 1].map((i) => {
    const [o, e] = [left[1 - i], sides[1 - i]];
    const count = o.bombers + o.drones;
    if (count === 0 || ground[i] === 0) return 0;
    const damage = ((o.bombers * (1 + w.missiles.damage * e.missiles) + o.drones) / count) * (e.plan === 'bombing' ? w.plans.bombingDamage : 1);
    return loss(ground[i], Math.min(1, w.bombingLoss * part(count * e.strength.air, ground[i] * sides[i].strength.ground) * damage * ownLoss[i]));
  });
  for (const i of [0, 1]) if (ground[1 - i] > 0) left[i].drones -= loss(left[i].drones, w.dronesUsed);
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
  // Across the sea the front stops at the coast: those who stayed at home have not fought yet.
  if (sea === 'attacker') to = Math.max(to, 0);
  if (sea === 'defender') to = Math.min(to, 0);
  // Never further than the ground forces abroad can hold.
  const holds = (i: number, need: number): number => Math.min(1, need > 0 ? Math.min(left[i].ground, landing[i]) / need : 1);
  if (to > 0) to = Math.min(to, holds(0, needed.defender));
  if (to < 0) to = -Math.min(-to, holds(1, needed.attacker));
  const lost = (i: number): Forces => ({ ground: sides[i].units.ground - left[i].ground, bombers: sides[i].units.bombers - left[i].bombers, drones: sides[i].units.drones - left[i].drones,
    airDefence: 0, navy: sides[i].units.navy - left[i].navy });
  return { attacker: { lost: lost(0), landed: landed[0] }, defender: { lost: lost(1), landed: landed[1] }, share, winner, front: to === 0 ? 0 : to };
}
