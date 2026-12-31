// Wars (Phase 12 step 3, sections 46 and 48; owner, 23 December 2026). In a turn:
// - stage 2, after the split of the defence money: every country at war gets its plan for the year (warOrderStage), and missiles are
//   paid from the defence budget before anything is built;
// - stage 6: wars are declared right after the sanctions (declareStage), the battles are fought after the spies (battleStage), so
//   that a spy sees this year's plan before the battle.
// The sums of a battle are in war-terms.ts. Not in the concept:
// - the order for a plan counts for one year; without one, or with a refused one, the plan is strong defence;
// - the order also says which share of each force attacks (step 5d; owner, 24 December 2026), all without it. At the border and the coast a
//   strong defence stays at home. The attackers fight alone and need supplies (supplies.ts); on own land everything fights. If both stay at
//   home there is no battle, but the one that declared the war still gets a year of weariness;
// - across the sea the front stops at the coast for that year. At the coast the side with the stronger fleet lands next, if it has carriers and did not choose
//   a strong defence;
// - several enemies (step 9; owner, 25 December 2026): a country may lead settings.war.ownWars wars that it declared, but be attacked by any number of
//   others and help its ally at the same time. Every war has its own front; the forces are split over them (armySplit in war-terms.ts), and the lost
//   shares of all fronts are added for the lost waves and the fall of the capital;
// - the military ally of an attacked country must join (callAlly). It has no front of its own: its troops stand beside those of the attacked country, by
//   the plan of that country, with their own science and morale but without the bonus at home. They need no carriers to get there. Without its
//   order they never cross into the attacker's land;
// - the protector of a vassal joins in the same way and place (step 10; owner, 25 December 2026), and a vassal that said yes fights beside its protector's attack;
// - the military ally of a country that wants to attack must be asked first (step 9c; war-questions.ts). If it said yes it fights beside the attacker (joinAttack): by
//   the attacker's plan and shares, with its own science, morale and supplies, at the attacker's front. It never goes home before the war is over, gets no land, and
//   gives up only with the attacker. Its years of weariness grow when its troops attack;
// - only settings.war.attackersAtOnce countries can attack the same one at a time (step 9b; owner, 25 December 2026). If two declare war on it in the same year, the
//   one with the nearer capital is first and the other is refused. All declarations of a year are taken in this order, the shortest way first;
// - a war that brings its declarer neither the land nor a tribute is a defeat (war-results.ts, step 9b);
// - no alliance between countries at war; an ally cannot be attacked;
// - only power with soldiers fights, all forces cut alike; what was built this year does not fight;
// - only a bombing campaign hits the economy: every bomber that survives the air defence destroys settings.war.economy.perBomber (its own
//   price) × its air strength of machines, mines and infrastructure, at most `highest` of the enemy's a year;
// - missiles cost settings.war.missiles.price per bomber and year ÷ budget efficiency; too little money = fewer bombers with missiles.
// A war has no fixed end (step 5c; owner, 24 December 2026): it ends by an offer of peace (peace.ts), when a capital falls, or
// when an army gives up (giveUp, step 5d); until conquest exists (step 6) the side that lost its capital then pays tribute.
// War weariness (settings.war.weariness, wearinessStage): after a battle the side on foreign land, at the border the one that declared the
// war, gets one year more, at most highestYears; the other keeps its years. A country at peace that fought no battle this year loses
// `fade` years. What it costs in happiness: wearyPoints in war-terms.ts.
// Countries without their own orders never declare war, so real games have none until players and the AI exist.
// What a country may not see of the other is never in the "battle" entry, only in the other's own "battleLosses".
import { coastBetween } from './conquest-terms.ts';
import type { GameState, War } from './state.ts';
import { capitalKeys, forceKeys, shipKeys, type CountryState, type ForceKey } from './world-turn1.ts';
import { allianceBetween, allianceTypes, allyOf } from './alliance-terms.ts';
import { end as endAlliance } from './alliances.ts';
import { calculate } from './calclog.ts';
import { bombsFall, type BombSide } from './bombs.ts';
import { levelOf } from './effects.ts';
import { capacityUnitCost, minedKeys } from './extraction.ts';
import { satelliteBoost, spaceFight } from './satellite-terms.ts';
import { pairKey } from './diplomacy.ts';
import { noForces, soldiersFor, soldiersOf, totalPower, type Forces } from './force-terms.ts';
import { roundDown, skillKeys, splitAmount, unitOf } from './ledger.ts';
import { endHelp, makePeace } from './peace.ts';
import { peaceBetween } from './peace-terms.ts';
import { allyToAsk, hasYes, sideBySide, vassalWithYes, waitsForAlly } from './question-terms.ts';
import { protectorOf, restsAfter, vassalageBetween } from './vassal-terms.ts';
import { basePrices } from './prices.ts';
import { systemRules } from './systems.ts';
import { areNeighbours, countryOf } from './trade.ts';
import { roundUp } from './use.ts';
import { capitalKm } from '../maps/distance.ts';
import { armySplit, attackers, atWar, bySea, enemiesOf, fight, fleetOf, frontsOf, hasFallen, helperOf, inWar, landHolder, lostIn, lostShare, moraleOf, moraleParts, pairsOf, planAt, planEffects, planNumber, planProblem, ready, sidesOf, strengthsOf, supporterOf, unitsAt, warBetween, warKey, warPlans, whoComes, willOf, type Front, type MoraleParts, type SideResult, type Troops, type WarPlan } from './war-terms.ts';

/** Why a country cannot declare war on another now, or ''. */
export const declareRefusal = (state: GameState, id: string, target: string): string => warRefusal(state, id, target) || waitsForAlly(state, id, target);

/** The same without the question to its military ally or a vassal. */
export function warRefusal(state: GameState, id: string, target: string): string {
  if (target === id) return 'a country cannot declare war on itself';
  const [me, other] = [countryOf(state, id) as CountryState, countryOf(state, target)];
  if (other === null) return `unknown country: ${String(target)}`;
  const { firstTurn, ownWars, attackersAtOnce } = state.settings.war;
  if (state.turn < firstTurn) return `no war can be declared before turn ${firstTurn}`;
  if (!areNeighbours(me, other)) return 'only a neighbour can be attacked';
  if (allianceBetween(state, id, target) !== null) return 'they are allies: the alliance must end first';
  if (vassalageBetween(state, id, target) !== null) return 'one of them protects the other: that must end first';
  if (protectorOf(state, id) !== null) return 'a vassal cannot declare war';
  if (restsAfter(state, id, target)) return 'one full turn must pass after the end of the protection between the two';
  if (systemRules(me, state.settings).warNeedsHappiness && !(me.happiness > 0)) return `a democracy needs happiness above 0 to declare war: ${me.happiness}`;
  if (willOf(moraleParts(me, false, state.settings)) < state.settings.war.morale.givesUpBelow) return 'the army is exhausted by war';
  if (warBetween(state, id, target) !== null) return `it is already at war with ${target}`;
  if (sideBySide(state, id, target)) return 'they fight side by side in a war'; // also when their alliance is over
  const others = Object.values(state.wars).filter((w) => w.defender === target).map((w) => w.attacker);
  if (others.length >= attackersAtOnce) return `${target} is already attacked by ${others.join(' and ')}`;
  if (Object.values(state.wars).filter((w) => w.attacker === id).length >= ownWars) return `a country can lead only ${ownWars} war${ownWars === 1 ? '' : 's'} of its own at a time`;
  const peace = peaceBetween(state, id, target);
  if (peace !== null) return `there is peace between the two: ${peace.left} more turns${peace.tribute === 1 ? ' of tribute' : ''}`;
  return '';
}

export interface DeclareResult {
  countryId: string;
  target: string;
  /** Why it was refused; empty when the war started. */
  refusal: string;
  calcId: number;
}

/** The country to declare war on, or null; null for all until players and the AI exist. */
export type DeclareOrdersOf = (countryId: string) => string | null;

/** A country has been attacked (steps 9 and 10; sections 22, 23 and 26): its protector or military ally joins, whether it wants or not; a peace or tribute and any alliance
 *  between that country and the attacker are over; and every ally of the attacked country, of any type, is no longer an ally of the attacker. */
function callAlly(state: GameState, war: War): void {
  const { attacker, defender, helper } = war;
  for (const type of allianceTypes) {
    const ally = allyOf(state, defender, type);
    // Its Military alliance stays: that ally is a friend of both and simply does not fight (step 9c).
    if (ally !== null && (allianceBetween(state, attacker, ally)?.type ?? 'military') !== 'military') endAlliance(state, pairKey(attacker, ally), `${attacker} has attacked ${defender}, an ally of ${ally}`);
  }
  if (helper === '') return;
  if (allianceBetween(state, attacker, helper) !== null) endAlliance(state, pairKey(attacker, helper), `${attacker} has attacked ${defender}, which ${helper} protects`); // only a protector can have one, also a Military alliance
  const peace = peaceBetween(state, attacker, helper);
  const old = peace === null ? '' : `world.peaces.${peace.first}|${peace.second}`;
  calculate(state, { rule: 'warJoined', section: '23', subject: helper, inputs: { oldPeace: peace?.left ?? 0 }, result: { joined: 1 }, note: `${helper} must defend ${defender} against ${attacker}`,
    sets: [{ address: `world.wars.${warKey(war)}.helping`, value: 1 }, ...(peace === null ? [] : [...(peace.missed > 0 ? [{ address: `${old}.missed`, value: 0 }] : []), { address: old, value: 0 }])] });
}

/** The military ally that said yes to this attack fights in it (step 9c; section 48). As the attacker it loses every alliance with an ally of the attacked country, and its
 *  peace with the country that helps the other side is over. */
function joinAttack(state: GameState, war: War): void {
  const { attacker, defender, supporter } = war;
  if (supporter === '') return;
  for (const type of allianceTypes) {
    const ally = allyOf(state, defender, type);
    if (ally !== null && allianceBetween(state, supporter, ally) !== null) endAlliance(state, pairKey(supporter, ally), `${supporter} has attacked ${defender}, an ally of ${ally}`);
  }
  const helper = helperOf(war);
  if (helper !== '' && allianceBetween(state, supporter, helper) !== null) endAlliance(state, pairKey(supporter, helper), `${supporter} has attacked ${defender}, which ${helper} protects`);
  const peace = helper === '' ? null : peaceBetween(state, supporter, helper);
  const old = peace === null ? '' : `world.peaces.${peace.first}|${peace.second}`;
  calculate(state, { rule: 'warSupported', section: '48', subject: supporter, inputs: { oldPeace: peace?.left ?? 0 }, result: { joined: 1 }, note: `${supporter} attacks ${defender} together with ${attacker}`,
    sets: [{ address: `world.wars.${warKey(war)}.supporting`, value: 1 }, { address: `world.warQuestions.${attacker}|${supporter}`, value: 0 }, ...(peace === null ? [] : [...(peace.missed > 0 ? [{ address: `${old}.missed`, value: 0 }] : []), { address: old, value: 0 }])] });
}

/** Stage 6, right after the sanctions: new wars, the one with the shortest way between the capitals first (step 9b). One logged "warDeclared" calculation each, one "warJoined" for
 *  the military ally of the attacked country, and one "warSupported" for the ally that attacks with the other. */
export function declareStage(state: GameState, ordersOf: DeclareOrdersOf = () => null): DeclareResult[] {
  const out: DeclareResult[] = [];
  const wanted = state.countries.map((c) => ({ c, target: ordersOf(c.data.id) })).filter((x): x is { c: CountryState; target: string } => x.target !== null)
    .map((x) => ({ ...x, km: countryOf(state, x.target) === null ? Infinity : capitalKm(x.c.data.id, x.target) }));
  wanted.sort((x, y) => (x.km === y.km ? 0 : x.km - y.km));
  for (const { c, target } of wanted) {
    const id = c.data.id;
    const refusal = declareRefusal(state, id, target);
    const inputs = { happiness: c.happiness };
    if (refusal !== '') {
      const e = calculate(state, { rule: 'warDeclared', section: '48', subject: id, inputs, result: { refused: 1 }, note: `refused: war on ${String(target)}: ${refusal}` });
      out.push({ countryId: id, target, refusal, calcId: e.id });
      continue;
    }
    const key = `${id}|${target}`;
    const ally = allyToAsk(state, id, target);
    const war: War = { attacker: id, defender: target, sinceTurn: state.turn, status: 0, front: 0, winner: 0, offer: 0, helper: protectorOf(state, target) ?? allyOf(state, target, 'military') ?? '', helping: 0, supporter: ally !== null ? (hasYes(state, id, ally, target) ? ally : '') : vassalWithYes(state, id, target) ?? '', supporting: 0, attacked: 0 }; // 0 until the calculation starts it
    state.wars[key] = war;
    const e = calculate(state, { rule: 'warDeclared', section: '48', subject: id, inputs, result: { firstBattle: state.turn + 1, refused: 0 },
      note: `${id} declared war on ${target}`, sets: [{ address: `world.wars.${key}`, value: 1 }] });
    out.push({ countryId: id, target, refusal, calcId: e.id });
    callAlly(state, war);
    joinAttack(state, war);
  }
  return out;
}

/** What an order says about one front (step 9), by the key of the front (Front in war-terms.ts); what is missing is as in the rest of the order. */
export interface FrontOrder {
  /** Another plan here. A helper has none: the attacked country chooses. */
  plan?: WarPlan;
  /** As WarOrder.attack, only here. For a helper of an attacked country: the share of its troops there that crosses into the attacker's land; without it none does. */
  attack?: Partial<Record<ForceKey, number>>;
  /** The share of all forces that goes to this front, 0 to 1; missing = by the enemies' armies (armySplit in war-terms.ts). */
  army?: number;
}

/** One country's order for the year. */
export interface WarOrder {
  plan: WarPlan;
  /** Pay missiles for the bombers (Space level 3). */
  missiles?: boolean;
  /** The share of a force that goes on the attack, 0 to 1; the rest stays at home. A force that is not named attacks in full. */
  attack?: Partial<Record<ForceKey, number>>;
  fronts?: Readonly<Record<string, FrontOrder>>;
  /** Satellites that attack those of an enemy this year; missing = none. A number alone is for the only enemy. */
  spaceAttack?: number | Readonly<Record<string, number>>;
  /** Atomic bombs to use this year (bombs.ts, step 8); missing = none. A number alone is for the only enemy. */
  bombs?: number | Readonly<Record<string, number>>;
}

export interface WarOrderResult {
  countryId: string;
  order: WarOrder | null;
  /** Why it was refused; empty when done or without an order. */
  refusal: string;
  calcId: number;
}

/** The enemy that a number without a name is for: the only one of its own wars, or if it only fights beside allies their only enemy; '' = not clear. */
function onlyEnemy(state: GameState, id: string): string {
  const { own, others } = enemiesOf(state, id);
  const list = own.length > 0 ? own : others;
  return list.length === 1 ? list[0] : '';
}

/** What an order sends by target; the key '' stands for a number without a clear target. */
function byTarget(state: GameState, id: string, what: WarOrder['bombs']): Record<string, number> {
  if (what === undefined || what === 0) return {};
  return typeof what === 'number' ? { [onlyEnemy(state, id)]: what } : { ...what };
}

/** Why the shares of an attack must be refused, or ''. */
function attackProblem(attack: WarOrder['attack']): string {
  for (const [k, v] of Object.entries(attack ?? {})) {
    if (!(forceKeys as readonly string[]).includes(k)) return `unknown force: ${k}`;
    if (!(Number.isFinite(v) && v >= 0 && v <= 1)) return `the share of ${k} that attacks must be from 0 to 1: ${v}`;
  }
  return '';
}

/** Why what an order says about single fronts must be refused, or ''. */
function frontsProblem(state: GameState, c: CountryState, order: WarOrder): string {
  const fronts = frontsOf(state, c.data.id);
  const said = order.fronts ?? {};
  for (const [key, o] of Object.entries(said)) {
    const f = fronts.find((x) => x.key === key);
    if (f === undefined) return `there is no front ${key}`;
    if (o.plan !== undefined) {
      if (f.side >= 2) return `${f.side === 2 ? f.war.defender : f.war.attacker} chooses the plan of its war`;
      if (!(warPlans as readonly string[]).includes(o.plan)) return `unknown war plan: ${String(o.plan)}`;
      const problem = planProblem(o.plan, c.forces, state.settings);
      if (problem !== '') return problem;
    }
    if (o.attack !== undefined && f.side === 3) return `${f.war.attacker} decides what attacks in its war`;
    const problem = attackProblem(o.attack);
    if (problem !== '') return problem;
    if (o.army !== undefined && !(Number.isFinite(o.army) && o.army >= 0 && o.army <= 1)) return `the share of the army at a front must be from 0 to 1: ${o.army}`;
  }
  const named = fronts.filter((f) => said[f.key]?.army !== undefined);
  const sum = named.reduce((n, f) => n + (said[f.key].army as number), 0);
  if (sum > 1 + 1e-9) return 'the shares of the army at all fronts are more than 1 together';
  const own = fronts.some((f) => f.side < 2);
  if (own && named.length === fronts.length && sum === 0) return 'the army must fight somewhere';
  const { leastShare } = state.settings.war.helper;
  if (!own && named.length === fronts.length && sum < leastShare - 1e-9) return `whoever fights beside an ally must send at least ${leastShare * 100}% of its forces`;
  return '';
}

/** Why an order must be refused, or ''. */
export function warOrderRefusal(state: GameState, c: CountryState, order: WarOrder): string {
  const id = c.data.id;
  if (!inWar(state, id)) return 'the country is not at war';
  if (!(warPlans as readonly string[]).includes(order.plan)) return `unknown war plan: ${String(order.plan)}`;
  const attack = attackProblem(order.attack);
  if (attack !== '') return attack;
  const { own, others } = enemiesOf(state, id);
  const sum = (list: Record<string, number>): number => Object.values(list).reduce((n, x) => n + x, 0);
  const wrong = (list: Record<string, number>): string => {
    const x = Object.keys(list).find((k) => !own.includes(k) && !others.includes(k));
    return x === undefined ? '' : x === '' ? 'the order must say which enemy' : `${x} is no enemy`;
  };
  const sky = byTarget(state, id, order.spaceAttack);
  for (const n of Object.values(sky)) if (!(Number.isSafeInteger(n) && n >= 0)) return `the number of satellites that attack must be a whole number, 0 or more: ${n}`;
  if (sum(sky) > c.milSatellites) return `only ${c.milSatellites} satellites are there to attack`;
  const bombs = byTarget(state, id, order.bombs);
  for (const n of Object.values(bombs)) if (!(Number.isSafeInteger(n) && n >= 0)) return `the number of atomic bombs must be a whole number, 0 or more: ${n}`;
  if (sum(bombs) > c.atomicBombs) return `only ${c.atomicBombs} atomic bombs are there`;
  if (sum(bombs) > c.forces.bombers) return `only ${c.forces.bombers} bombers are there to carry the atomic bombs`;
  if (wrong(sky) !== '' || wrong(bombs) !== '') return wrong(sky) || wrong(bombs);
  if (order.missiles === true) {
    const { spaceLevel } = state.settings.war.missiles;
    if (levelOf(c, 'space') < spaceLevel) return `missiles need Space level ${spaceLevel}`;
    if (c.forces.bombers === 0) return 'missiles need bombers';
  }
  const fronts = frontsProblem(state, c, order);
  return fronts !== '' ? fronts : planProblem(order.plan, c.forces, state.settings);
}

/** Pays missiles for as many bombers as the defence budget covers. One logged "missiles" calculation. */
function payMissiles(state: GameState, c: CountryState): void {
  const { price } = state.settings.war.missiles;
  const unit = unitOf(state, 'money');
  const effective = (n: number): number => roundUp(n * price, unit);
  const paid = (n: number): number => roundUp(effective(n) / c.budgetEfficiency, unit);
  let n = Math.min(c.forces.bombers, roundDown((c.budget.defence * c.budgetEfficiency) / price, 1));
  while (n > 0 && paid(n) > c.budget.defence) n--;
  const lost = paid(n) - effective(n);
  const from = { from: `${c.data.id}.money`, to: 'outside.economy.money', department: 'defence' as const };
  calculate(state, { rule: 'missiles', section: '48', subject: c.data.id, inputs: { bombers: c.forces.bombers, defenceBudget: c.budget.defence, efficiency: c.budgetEfficiency }, result: { bombersWithMissiles: n, lost },
    moves: [...(n > 0 ? [{ ...from, amount: effective(n), reason: 'missiles' }] : []), ...(lost > 0 ? [{ ...from, amount: lost, reason: 'lost to budget efficiency' }] : [])] });
}

/** An order per country, or null. */
export type WarOrdersOf = (countryId: string) => WarOrder | null;

/** Stage 2, last: the plan of every country at war, its missiles, and how its forces are split over its fronts. One logged "warPlan" calculation
 *  each; an order of a country at peace is refused. */
export function warOrderStage(state: GameState, ordersOf: WarOrdersOf = () => null): WarOrderResult[] {
  const { helper: { leastShare }, ownWars, attackersAtOnce } = state.settings.war;
  if (!(leastShare >= 0 && leastShare <= 1)) throw new Error(`war.helper.leastShare must be from 0 to 1: ${leastShare}`);
  for (const [k, n] of Object.entries({ ownWars, attackersAtOnce })) if (!(Number.isSafeInteger(n) && n >= 1)) throw new Error(`war.${k} must be a whole number, 1 or more: ${n}`);
  const out: WarOrderResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const fighting = inWar(state, id);
    const order = ordersOf(id);
    if (!fighting && order === null) continue;
    const refusal = order === null ? '' : warOrderRefusal(state, c, order);
    const done = order !== null && refusal === '';
    const plan: WarPlan = done ? order.plan : 'strongDefence';
    const said: Record<string, number> = {}; // read by the functions of war-terms.ts
    if (done) {
      for (const k of forceKeys) if ((order.attack?.[k] ?? 1) < 1) said[`attack.${k}`] = order.attack?.[k] as number;
      for (const f of frontsOf(state, id)) {
        const o = order.fronts?.[f.key];
        if (o?.plan !== undefined) said[`plan.${f.key}`] = planNumber(o.plan);
        if (o?.attack !== undefined) for (const k of forceKeys) said[`attack.${f.key}.${k}`] = o.attack[k] ?? 1;
      }
      const list = (what: 'spaceAttack' | 'bombs'): void => {
        const { own } = enemiesOf(state, id);
        for (const [x, n] of Object.entries(byTarget(state, id, order[what]))) if (n > 0) said[own.length === 1 && own[0] === x ? what : `${what}.${x}`] = n;
      };
      list('spaceAttack');
      list('bombs');
    }
    const named = done ? Object.fromEntries(Object.entries(order.fronts ?? {}).filter(([, o]) => o.army !== undefined).map(([k, o]) => [k, o.army as number])) : {};
    if (fighting) for (const [k, n] of Object.entries(armySplit(state, id, named))) said[`army.${k}`] = n;
    const e = calculate(state, { rule: 'warPlan', section: '48', subject: id, inputs: { before: c.warPlan }, result: { ...(fighting ? { plan: planNumber(plan) } : {}), ...said, refused: refusal === '' ? 0 : 1 },
      note: refusal !== '' ? `refused: ${refusal}` : order === null ? `no order: ${plan}` : plan,
      sets: !fighting || c.warPlan === planNumber(plan) ? [] : [{ address: `${id}.warPlan`, value: planNumber(plan) }] });
    out.push({ countryId: id, order, refusal, calcId: e.id });
    if (done && order.missiles === true) payMissiles(state, c);
  }
  return out;
}

/** This turn's log entries that a battle needs, by country. */
interface TurnLog {
  built: Map<string, Forces>;
  missiles: Map<string, number>;
  /** The share of its supplies an attacking army has (supplies.ts). */
  supply: Map<string, number>;
  /** Satellites built this year, which do not work yet, and those ordered to attack, by target. */
  newSatellites: Map<string, number>;
  spaceAttack: Map<string, Record<string, number>>;
  /** Atomic bombs built this year, which cannot start yet, and those ordered to start, by target. */
  newBombs: Map<string, number>;
  bombs: Map<string, Record<string, number>>;
}

function readTurn(state: GameState): TurnLog {
  const out: TurnLog = { built: new Map(), missiles: new Map(), supply: new Map(), newSatellites: new Map(), spaceAttack: new Map(), newBombs: new Map(), bombs: new Map() };
  const { entries } = state.calcLog;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn === state.turn; i--) {
    const e = entries[i];
    if (e.rule === 'forcesBuilt') out.built.set(e.subject, Object.fromEntries(forceKeys.map((k) => [k, e.result[k] ?? 0])) as Forces);
    else if (e.rule === 'missiles') out.missiles.set(e.subject, e.result.bombersWithMissiles);
    else if (e.rule === 'satellitesBuilt') out.newSatellites.set(e.subject, e.result.built);
    else if (e.rule === 'atomicBombsBuilt') out.newBombs.set(e.subject, e.result.built);
    else if (e.rule === 'warPlan') {
      for (const what of ['spaceAttack', 'bombs'] as const) {
        const list = Object.fromEntries(Object.entries(e.result).filter(([k]) => k.startsWith(`${what}.`)).map(([k, n]) => [k.slice(what.length + 1), n]));
        if (e.result[what] !== undefined) list[enemiesOf(state, e.subject).own[0] ?? ''] = e.result[what]; // its only own enemy; '' = that war is over
        out[what].set(e.subject, list);
      }
    }
    else if (e.rule === 'warSupplies') out.supply.set(e.subject, e.result.supply);
  }
  return out;
}

const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

/** One side's losses: units, their soldiers and the people. One logged "battleLosses" calculation. */
function lose(state: GameState, c: CountryState, against: string, inputs: Record<string, number>, done: SideResult): void {
  const id = c.data.id;
  const { lost, landed, planes, guns } = done;
  const units = totalPower(lost);
  const there = skillKeys.map((k) => c.jobs[k].military);
  const all = there.reduce((n, x) => n + x, 0);
  const dead = Math.min(all, soldiersFor(lost, state.settings));
  const byLevel = dead > 0 ? splitAmount(dead, there.map((n) => n / all), 1) : [0, 0, 0];
  const result: Record<string, number> = { landed, planes, guns, dead };
  if (done.raiders > 0) result.raiders = done.raiders;
  for (const k of forceKeys) if (lost[k] > 0) result[`${k}Lost`] = lost[k];
  calculate(state, { rule: 'battleLosses', section: '48', subject: id, inputs, result, note: `against ${against}`,
    moves: skillKeys.map((k, i) => ({ from: `${id}.workers.${k}.military`, to: 'outside.population.workers', amount: byLevel[i], reason: 'soldiers killed in war' })).filter((m) => m.amount > 0),
    sets: [...forceKeys.filter((k) => lost[k] > 0).map((k) => ({ address: `${id}.forces.${k}`, value: c.forces[k] - lost[k] })),
      ...(units > 0 ? [{ address: `${id}.military`, value: c.military - units }] : []), ...(dead > 0 ? [{ address: `${id}.people.workingAge`, value: c.people.workingAge - dead }] : [])] });
}

/** What the enemy's bombing campaign destroys of a country: the same share of all machines, mines and infrastructure, never more than
 *  settings.war.economy.highest a year from all enemies together (`before` = by country, what others have destroyed this year). One logged
 *  "bombingDamage" calculation, none without raiders. */
function bombEconomy(state: GameState, c: CountryState, enemy: string, raiders: number, before: Map<string, number>): void {
  if (raiders === 0) return;
  const { perBomber, highest } = state.settings.war.economy;
  if (!(perBomber >= 0 && highest >= 0 && highest <= 1)) throw new Error('war.economy.perBomber must be 0 or more and war.economy.highest from 0 to 1');
  const id = c.data.id;
  const base = basePrices(state);
  const mines = minedKeys(state.settings).filter((r) => c.extractionCapacity[r] > 0);
  const worth = { capital: capitalKeys.reduce((n, k) => n + c.capital[k], 0), mines: mines.reduce((n, r) => n + c.extractionCapacity[r] * capacityUnitCost(state.settings, r, base), 0), infrastructure: c.infrastructure };
  const total = worth.capital + worth.mines + worth.infrastructure;
  if (total === 0) return;
  const share = Math.min(highest - (before.get(id) ?? 0), (raiders * perBomber) / total);
  if (share <= 0) return;
  before.set(id, (before.get(id) ?? 0) + share);
  const hit = [...capitalKeys.map((k) => [`${id}.capital.${k}`, c.capital[k]] as const), ...mines.map((r) => [`${id}.extractionCapacity.${r}`, c.extractionCapacity[r]] as const), [`${id}.infrastructure`, c.infrastructure] as const];
  const sets = hit.map(([address, now]) => ({ address, value: now - Math.round(now * share), now })).filter((x) => x.value !== x.now);
  calculate(state, { rule: 'bombingDamage', section: '48', subject: id, inputs: { ...worth, highest }, result: { share, destroyed: share * total }, note: `by ${enemy}`, sets: sets.map(({ address, value }) => ({ address, value })) });
}

/** The satellites of a country that work this year. */
const working = (c: CountryState, log: TurnLog): number => Math.max(0, c.milSatellites - (log.newSatellites.get(c.data.id) ?? 0));

/** Before the battles, also when all armies stay at home: the satellites that were ordered to attack, in every war, the oldest first. One logged
 *  "spaceBattle" calculation per side, with only its own numbers and what it destroyed; none when nothing is lost. */
function spaceBattle(state: GameState, war: War, log: TurnLog): void {
  for (const pair of pairsOf(war)) {
    const both = pair.map((id) => countryOf(state, id) as CountryState);
    const sides = both.map((c, i) => ({ satellites: working(c, log), attack: log.spaceAttack.get(c.data.id)?.[pair[1 - i]] ?? 0, level: levelOf(c, 'space') }));
    const done = spaceFight(sides[0], sides[1]);
    for (const [i, c] of both.entries()) {
      const { used, lost, destroyed } = done[i];
      if (used + lost + destroyed === 0) continue;
      calculate(state, { rule: 'spaceBattle', section: '48', subject: c.data.id, inputs: { ...sides[i] }, result: { used, lost, destroyed }, note: `against ${both[1 - i].data.id}`,
        sets: used + lost > 0 ? [{ address: `${c.data.id}.milSatellites`, value: c.milSatellites - used - lost }] : [] });
    }
  }
}

/** After the battles in space, also when all armies stay at home: the atomic bombs of all wars, at the same time (bombs.ts). */
function dropBombs(state: GameState, wars: readonly War[], log: TurnLog): void {
  const sides = new Map<string, BombSide>();
  const enemies: [string, string][] = [];
  for (const w of wars) {
    enemies.push(...pairsOf(w));
    for (const id of pairsOf(w).flat()) if (!sides.has(id)) {
      const c = countryOf(state, id) as CountryState;
      sides.set(id, { c, units: ready(state, c, log.built.get(id) ?? {}), orders: log.bombs.get(id) ?? {}, built: log.newBombs.get(id) ?? 0, satellites: working(c, log) });
    }
  }
  bombsFall(state, sides, enemies, wars.flatMap((w) => sidesOf(w).flatMap((side, i, both) => (side.length < 2 ? [] : both[1 - i].map((enemy): [string, string, string] => [side[0], side[1], enemy])))));
}

/** The parts of a country's morale now; `abroad` = it is on the attack, so missing supplies count. An ally beside one of the two has won when that country has. */
const spiritOf = (state: GameState, c: CountryState, war: War, abroad: boolean, log: TurnLog): MoraleParts =>
  moraleParts(c, war.winner === (sidesOf(war)[0].includes(c.data.id) ? 1 : 2), state.settings, abroad ? log.supply.get(c.data.id) ?? 1 : 1);

/** The troops of one country at one front this year. */
interface Contingent { c: CountryState; front: Front; units: Forces; sent: Forces | null }

/** Who attacks this year (whoComes in war-terms.ts). */
const whoAttacks = (state: GameState, war: War, sides: Contingent[][], sea: boolean, effect: readonly number[], log: TurnLog): 0 | 1 | null => {
  const s = state.settings;
  // A country and the ally beside it go together; without the attacked country itself its helper does not go (attackers in war-terms.ts).
  const sent = sides.map((side): Forces | null => side.map((x) => x.sent).reduce((all, x) => (x === null ? all : all === null ? x : Object.fromEntries(forceKeys.map((k) => [k, all[k] + x[k]])) as Forces), null));
  return whoComes(war.front, sent, sea, () => sides.map((side, i) => side.reduce((n, { c, sent: units }) => (units === null ? n : n + fleetOf(units, s) * (1 + s.war.perLevel * levelOf(c, 'sea')) * moraleOf(spiritOf(state, c, war, true, log), s) * effect[i] * satelliteBoost(working(c, log), s)), 0)));
};

/** What a year's battles did, for what follows them. */
interface Year {
  /** The countries that attacked, by war; missing = all stayed at home. */
  attacked: Map<War, string[]>;
  /** The share of the economy of each country that bombers have destroyed. */
  bombed: Map<string, number>;
}

/** The battle of one war. One "battleLosses" calculation per country with its own numbers, and one public "battle"; or one "quietYear". */
function battle(state: GameState, war: War, units: ReadonlyMap<string, Forces>, log: TurnLog, year: Year): void {
  const s = state.settings;
  const [a, d] = [countryOf(state, war.attacker) as CountryState, countryOf(state, war.defender) as CountryState];
  const [help, beside] = [helperOf(war), supporterOf(war)];
  const km = coastBetween(state, war.attacker, war.defender);
  const sea = bySea(a, war.defender);
  const sides = sidesOf(war).map((ids) => ids.map((id): Contingent => {
    const front = frontsOf(state, id).find((f) => f.war === war) as Front;
    const there = unitsAt(state, id, units.get(id) as Forces, front);
    return { c: countryOf(state, id) as CountryState, front, units: there, sent: attackers(state, id, there, front) };
  }));
  const plans = [planAt(state, sides[0][0].front) ?? 'strongDefence', planAt(state, sides[1][0].front) ?? 'strongDefence'] as const;
  const effect = planEffects(plans[0], plans[1], s);
  const abroad = whoAttacks(state, war, sides, sea, effect, log);
  if (abroad === null) {
    calculate(state, { rule: 'quietYear', section: '48', subject: 'world', inputs: {}, result: { winner: 0 }, note: `${war.attacker} and ${war.defender}: both armies stayed at home`,
      sets: war.winner === 0 ? [] : [{ address: `world.wars.${war.attacker}|${war.defender}.winner`, value: 0 }] });
    return;
  }
  const armies = sides.map((side, i) => side.map(({ c, front, units: all, sent }): { side: Troops; inputs: Record<string, number> } => {
    const attacks = i === abroad;
    // Of an ally only those that cross fight abroad, perhaps none.
    const there = attacks ? sent ?? noForces() : all;
    const goes = attacks && sent !== null;
    const parts = spiritOf(state, c, war, goes, log);
    const spirit = moraleOf(parts, s);
    const home: number = attacks || front.side >= 2 ? 1 : s.war.homeBonus;
    const boost = satelliteBoost(working(c, log), s);
    const common = spirit * effect[i] * home * boost;
    const strength = strengthsOf((k) => levelOf(c, k), common, s);
    // The missiles are shared over the fronts like the bombers.
    const missiles = there.bombers > 0 ? Math.min(1, ((log.missiles.get(c.data.id) ?? 0) * (all.bombers / (units.get(c.data.id) as Forces).bombers)) / there.bombers) : 0;
    const inputs: Record<string, number> = { attacks: attacks ? 1 : 0, morale: spirit, moraleScience: parts.science, moraleHappiness: parts.happiness, moraleVictory: parts.victory, moraleWeariness: parts.weariness, moraleSupplies: parts.supplies, moraleDefeat: parts.defeat,
      planEffect: effect[i], homeBonus: home, groundStrength: strength.ground, airStrength: strength.air, seaStrength: strength.sea, soldiers: soldiersOf(c), missiles, ...(boost > 1 ? { satelliteBoost: boost } : {}), ...(front.side >= 2 ? { helper: 1 } : {}) };
    for (const k of forceKeys) if (there[k] > 0 && (sea || !(shipKeys as readonly string[]).includes(k))) inputs[k] = there[k]; // ships do nothing in a war on land
    // The home side crosses the border after a victory only with those it ordered to attack.
    return { side: { units: there, strength, missiles, mayCross: sent?.ground ?? 0, atHome: all.ground - there.ground }, inputs };
  }));
  const per: number = s.war.peoplePerGround;
  const done = fight({ ...armies[0][0].side, plan: plans[0], ...(beside === '' ? {} : { helper: armies[0][1].side }) }, { ...armies[1][0].side, plan: plans[1], ...(help === '' ? {} : { helper: armies[1][1].side }) }, war.front, !sea ? null : { abroad: abroad === 0 ? 'attacker' : 'defender', km }, { attacker: people(a) / per, defender: people(d) / per }, s);
  const before = { front: war.front, people: [people(a), people(d)] };
  const [us, them] = sides.map((side) => side.map((x) => x.c.data.id).join(' and '));
  lose(state, a, them, armies[0][0].inputs, done.attacker);
  lose(state, d, us, armies[1][0].inputs, done.defender);
  if (done.helper !== null) lose(state, sides[1][1].c, us, armies[1][1].inputs, done.helper);
  if (done.supporter !== null) lose(state, sides[0][1].c, them, armies[0][1].inputs, done.supporter);
  bombEconomy(state, d, war.attacker, done.attacker.raiders + (done.supporter?.raiders ?? 0), year.bombed);
  bombEconomy(state, a, war.defender, done.defender.raiders + (done.helper?.raiders ?? 0), year.bombed);
  const address = `world.wars.${war.attacker}|${war.defender}`;
  const loser = done.front > 0 ? war.defender : war.attacker;
  const capital = done.front !== 0 && lostShare(state, loser) - lostIn(war, loser) + Math.abs(done.front) >= 1 - 1e-9;
  calculate(state, { rule: 'battle', section: '48', subject: 'world', inputs: { frontBefore: before.front, bySea: sea ? 1 : 0, ...(sea ? { coastKm: km, abroad: abroad + 1 } : {}), attackerPlan: planNumber(plans[0]), defenderPlan: planNumber(plans[1]), attackerPeople: before.people[0], defenderPeople: before.people[1] },
    result: { attackerShare: done.share, winner: done.winner, front: done.front, capitalLost: capital ? 1 : 0 },
    note: `${war.attacker} and ${war.defender}${capital ? `: the capital of ${loser} is lost` : ''}`,
    sets: [...(done.front !== war.front ? [{ address: `${address}.front`, value: done.front }] : []), ...(done.winner !== war.winner ? [{ address: `${address}.winner`, value: done.winner }] : []),
      ...(abroad === 0 && war.attacked === 0 ? [{ address: `${address}.attacked`, value: 1 }] : [])] });
  year.attacked.set(war, sides[abroad].filter((x) => x.sent !== null).map((x) => x.c.data.id));
}

/** The years of war weariness after this year's battles. `fought` and `tired`: who was in a battle, and who of them stood on foreign land.
 *  One logged "warWeariness" calculation per country whose years change. */
function wearinessStage(state: GameState, fought: ReadonlySet<string>, tired: ReadonlySet<string>): void {
  const { slowYears, slowPoints, steepPoints, highestYears, fade } = state.settings.war.weariness;
  for (const [k, v] of Object.entries({ slowYears, slowPoints, steepPoints, highestYears, fade })) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`war.weariness.${k} must be 0 or more: ${v}`);
  for (const c of state.countries) {
    const id = c.data.id;
    const years = tired.has(id) ? Math.min(highestYears, c.warYears + 1) : fought.has(id) || inWar(state, id) ? c.warYears : Math.max(0, c.warYears - fade);
    if (years === c.warYears) continue;
    calculate(state, { rule: 'warWeariness', section: '48', subject: id, inputs: { before: c.warYears }, result: { years }, note: years > c.warYears ? 'a year of war on foreign land' : 'a year of peace',
      sets: [{ address: `${id}.warYears`, value: years }] });
  }
}

/** Ends a war when an army gives up: its morale without science is below settings.war.morale.givesUpBelow after the battle. If both would,
 *  the one with the lower will does, the attacking one if they are equal. On foreign land it goes home and nobody pays; else its country
 *  pays tribute. The army of a helper goes home alone, and the war goes on without it (step 9). The ally beside
 *  the attacker fights on as long as the attacker (step 9c). One logged "armyGivesUp" calculation. */
function giveUp(state: GameState, w: War, attacked: readonly string[], log: TurnLog): void {
  const holder = landHolder(w);
  const limit: number = state.settings.war.morale.givesUpBelow;
  const willIn = (id: string): { id: string; parts: MoraleParts } => ({ id, parts: spiritOf(state, countryOf(state, id) as CountryState, w, attacked.includes(id), log) });
  const say = ({ id, parts: { science: _, ...parts } }: { id: string; parts: MoraleParts }): void => {
    calculate(state, { rule: 'armyGivesUp', section: '48', subject: id, inputs: { ...parts, limit }, result: { will: willOf({ science: 0, ...parts }) }, note: `the army of ${id} gives up` });
  };
  const will = [w.attacker, w.defender].map(willIn);
  if (holder === w.defender) will.reverse();
  const [first, second] = will;
  const who = willOf(second.parts) < willOf(first.parts) ? second : first;
  if (willOf(who.parts) < limit) {
    say(who);
    makePeace(state, w, holder === who.id ? null : who.id, 'world', `the army of ${who.id} has given up`);
    return;
  }
  const help = helperOf(w);
  if (help === '') return;
  const its = willIn(help);
  if (willOf(its.parts) >= limit) return;
  say(its);
  endHelp(state, w, `the army of ${help} has given up`);
}

/** Stage 6, after the spies: the battles in space, the atomic bombs, and one battle in every war that was declared before this turn. What fights was
 *  there before the first of them, so their order changes nothing. When a capital has fallen, the country is conquered at the end of the turn
 *  (conquest.ts) and none of its armies gives up. Then the war weariness of every country: at most one year, however many wars. */
export function battleStage(state: GameState): void {
  const wars = Object.values(state.wars).filter((w) => w.sinceTurn < state.turn && !hasFallen(state, w.attacker) && !hasFallen(state, w.defender));
  const year: Year = { attacked: new Map(), bombed: new Map() };
  const [fought, tired] = [new Set<string>(), new Set<string>()];
  const log = wars.length > 0 ? readTurn(state) : null;
  if (log !== null) {
    for (const w of wars) spaceBattle(state, w, log);
    dropBombs(state, wars, log);
    const units = new Map([...new Set(wars.flatMap((w) => pairsOf(w).flat()))].map((id): [string, Forces] => [id, ready(state, countryOf(state, id) as CountryState, log.built.get(id) ?? {})]));
    for (const w of wars) battle(state, w, units, log, year);
  }
  for (const w of wars) {
    for (const id of pairsOf(w).flat()) fought.add(id);
    const holder = landHolder(w);
    tired.add(holder ?? w.attacker);
    for (const id of year.attacked.get(w) ?? []) if (id === (holder === w.defender ? helperOf(w) : supporterOf(w))) tired.add(id);
  }
  wearinessStage(state, fought, tired);
  if (log !== null) for (const w of wars) if (!hasFallen(state, w.attacker) && !hasFallen(state, w.defender)) giveUp(state, w, year.attacked.get(w) ?? [], log);
}
