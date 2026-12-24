// The yearly report of the Minister of Defence and his emergencies (Phase 12 step 5f, sections 45 and 48; owner, 24 December 2026).
// It only reads and informs: no rule of the game uses it and nothing is ordered. The AI can use the same calculation (Phase 13).
// - A report comes only after a year of war. In peace the minister speaks only in an emergency.
// - Of the enemy it uses only what the country knows (knowledge.ts) and what everybody knows (front, winner, last plan). For each force the best
//   source counts: exact satellites, spies, rounded satellites, own troops.
// - Next year's battle is worked out with the game's own sums (fight in war-terms.ts), for each own plan against each plan the enemy can choose,
//   all equally likely because its plan is secret. Forces nobody saw count as 0, unknown science as the own level, unknown happiness as 0, unknown atomic bombs as none;
//   its weariness, supplies and missiles are never known and not counted.
// - Emergencies: about the war and about the army, with the same weight; each kind has its own popup. When they are shown again: player.ts.
// It is read at the start of a turn: "last year" is state.turn − 1.
import { strike, usableBombs } from './bomb-terms.ts';
import { coastBetween } from './conquest-terms.ts';
import type { GameState, War } from './state.ts';
import { forceKeys, type CountryState, type ForceKey, type SubBranchKey } from './world-turn1.ts';
import { levelOf } from './effects.ts';
import { capacityThisTurn } from './extraction.ts';
import { noForces, soldiersFor, soldiersOf, totalPower, type Forces } from './force-terms.ts';
import { forceProblem } from './forces.ts';
import { reportOn, reportsOf, satelliteView, troopsSaw, type SatelliteView, type SpyReport } from './knowledge.ts';
import { yearlyReport, type WarReport, type YearlyReport } from './report.ts';
import { satelliteBoost } from './satellite-terms.ts';
import { needOf } from './supplies.ts';
import { lastStand, bySea, fight, fleetOf, landHolder, moraleOf, moraleParts, offerIn, planEffects, planProblem, ready, sentUnits, strengthsOf, warOf, warPlans, wavesLost, whoComes, willOf, type Side, type WarPlan } from './war-terms.ts';

export type Source = 'satellites' | 'spies' | 'troops';
/** How strong a force of the enemy is, who saw it, whether the number is exact, and the turn it is from. */
export interface Sighting { units: number; source: Source; exact: boolean; turn: number }

/** One own plan next year: the average change of the front in our favour (1 = a whole country), the worst and best, and against how many of the
 *  enemy's plans the front moves our way. */
export interface PlanOutlook { plan: WarPlan; gain: number; worst: number; best: number; forward: number; of: number }

export interface Advice {
  /** Strong defence at the border = stay at home. */
  plan: WarPlan;
  why: 'unknownEnemy' | 'supplies' | 'smallGain' | 'bestPlan';
  /** The force in which new money helps most; null = not known. */
  force: ForceKey | null;
  /** What to propose; null = nothing. */
  peace: 'askTribute' | 'noConditions' | 'payTribute' | null;
  /** What to answer to the enemy's proposal; null = there is none. */
  answer: 'yes' | 'no' | null;
  /** Better eyes are needed: neither a report of spies nor exact satellites. */
  look: boolean;
}

/** Atomic bombs of both sides (step 8). `arrive` = how many of our bombs would reach the enemy if all started, by what we know of its air
 *  defence and satellites; `enemy` null = nobody saw it; `started` and `retaliation` only from
 *  spies, null = not known. */
export interface BombReport {
  own: number;
  retaliation: number;
  arrive: number;
  enemy: { bombs: number; exact: boolean; source: 'satellites' | 'spies'; started: number | null; retaliation: number | null; turn: number } | null;
  /** What to do: let all bombs answer a strike; satellites, then air defence, against theirs. Never to strike
   *  first, but 'survival' tells that this year our bombs have no penalty, because only our capital is left. */
  advice: ('survival' | 'retaliation' | 'satellites' | 'airDefence')[];
}

export interface DefenceReport {
  /** Null when neither side is known to have or have used atomic bombs, or the war is over. */
  bombs: BombReport | null;
  turn: number;
  /** Last year's war as in the yearly report. */
  war: WarReport;
  /** The enemy's forces as far as we know them, and the report of our spies. */
  seen: Partial<Record<ForceKey, Sighting>>;
  spies: SpyReport | null;
  /** The share of the food and oil that we have for an attack next year, and our will to fight then (below war.morale.givesUpBelow the army gives up). */
  supply: number;
  will: number;
  /** Empty when nothing is known about the enemy. */
  outlook: PlanOutlook[];
  /** Null when the war is over. */
  advice: Advice | null;
}

export interface Emergency {
  area: 'war' | 'army';
  what: 'declared' | 'capital' | 'upkeep' | 'soldiers' | 'supplies' | 'materials' | 'bombed' | 'atomicBombs' | 'bombsStarted' | 'survival';
  /** How bad, 0 to 1: the share that is missing, or that is lost of the country. */
  size: number;
  /** The enemy, or the material that is missing most. */
  about: string;
}

const countryOf = (state: GameState, id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState;
const people = (c: CountryState): number => c.people.children + c.people.workingAge + c.people.elderly;

function sightings(state: GameState, id: string, enemy: string, spies: SpyReport | null): DefenceReport['seen'] {
  if (state.conquered[enemy] !== undefined) return {}; // the last report of a war after a conquest
  const sky = satelliteView(state, id, enemy);
  const troops = troopsSaw(state, id, enemy);
  const out: DefenceReport['seen'] = {};
  for (const k of forceKeys) {
    if (sky?.exact) out[k] = { units: sky.forces[k], source: 'satellites', exact: true, turn: state.turn };
    else if (spies !== null) out[k] = { units: spies.forces[k], source: 'spies', exact: true, turn: spies.turn };
    else if (sky !== null) out[k] = { units: sky.forces[k], source: 'satellites', exact: false, turn: state.turn };
    else if (troops?.[k] !== undefined) out[k] = { units: troops[k], source: 'troops', exact: false, turn: state.turn - 1 };
  }
  return out;
}

/** One side as it is known, for the sums of a battle. */
interface Known { units: Forces; level: (k: SubBranchKey) => number; morale: (attacks: boolean) => number; satellites: number; people: number }

/** Next year's battle: the change of the front in favour of `mine` (0 = who declared the war) and its part of the ground strength; null = quiet. */
function battleOf(state: GameState, w: War, sides: readonly Known[], plans: readonly WarPlan[], mine: 0 | 1): { gain: number; share: number } | null {
  const s = state.settings;
  const sea = bySea(countryOf(state, w.attacker), w.defender);
  const holder = landHolder(w);
  const effect = planEffects(plans[0], plans[1], s);
  const all = Object.fromEntries(forceKeys.map((k) => [k, 1])) as Forces;
  const sent = sides.map((x, i) => {
    if (holder === null ? plans[i] === 'strongDefence' : holder !== [w.attacker, w.defender][i]) return null;
    const units = sentUnits(x.units, all, sea);
    return holder === null && totalPower(units) === 0 ? null : units;
  });
  const boost = (i: number, attacks: boolean): number => sides[i].morale(attacks) * effect[i] * satelliteBoost(sides[i].satellites, s);
  const comes = whoComes(w.front, sent, sea, () => sides.map((x, i) => fleetOf(sent[i] as Forces, s) * strengthsOf(x.level, boost(i, true), s).sea));
  if (comes === null) return null;
  const [a, d] = sides.map((x, i): Side => {
    const attacks = i === comes;
    const units = attacks ? sent[i] as Forces : x.units;
    return { units, strength: strengthsOf(x.level, boost(i, attacks) * (attacks ? 1 : s.war.homeBonus), s), plan: plans[i], missiles: 0, mayCross: sent[i]?.ground ?? 0, atHome: x.units.ground - units.ground };
  });
  const per: number = s.war.peoplePerGround;
  const r = fight(a, d, w.front, sea ? { abroad: comes === 0 ? 'attacker' : 'defender', km: coastBetween(state, w.attacker, w.defender) } : null, { attacker: sides[0].people / per, defender: sides[1].people / per }, s);
  return mine === 0 ? { gain: r.front - w.front, share: r.share } : { gain: w.front - r.front, share: 1 - r.share };
}

function advise(state: GameState, c: CountryState, w: War, report: Omit<DefenceReport, 'outlook' | 'advice' | 'bombs'>): Pick<DefenceReport, 'outlook' | 'advice'> {
  const s = state.settings;
  const g = s.generals;
  const id = c.data.id;
  const mine = w.attacker === id ? 0 : 1;
  const enemy = countryOf(state, mine === 0 ? w.defender : w.attacker);
  const { seen, spies, supply, will } = report;
  const holder = landHolder(w);
  const known = Object.keys(seen).length > 0;
  const units = noForces();
  for (const k of forceKeys) units[k] = seen[k]?.units ?? 0;
  const need = soldiersFor(units, s);
  if (spies !== null && spies.soldiers < need) for (const k of forceKeys) units[k] = Math.floor((units[k] * spies.soldiers) / need);
  const level = (k: SubBranchKey): number => spies?.levels[k] ?? levelOf(c, k);
  const spirit = moraleOf(moraleParts({ research: { ...c.research, level: Object.fromEntries((['land', 'sea', 'air', 'space'] as const).map((k) => [k, level(k)])) }, happiness: spies?.happiness ?? 0, warYears: 0, system: enemy.system }, w.winner === 2 - mine, s), s);
  const them: Known = { units, level, morale: () => spirit, satellites: satelliteView(state, id, enemy.data.id)?.satellites ?? spies?.satellites ?? 0, people: people(enemy) };
  const us = (own: Forces): Known => ({ units: own, level: (k) => levelOf(c, k), satellites: c.milSatellites, people: people(c), morale: (attacks) => moraleOf(moraleParts(c, w.winner === mine + 1, s, attacks ? supply : 1), s) });
  const army = ready(state, c);
  const enemyPlans = warPlans.filter((p) => planProblem(p, units, s) === '');
  const years = (own: Forces, plan: WarPlan) => enemyPlans.map((p) => battleOf(state, w, mine === 0 ? [us(own), them] : [them, us(own)], mine === 0 ? [plan, p] : [p, plan], mine));
  const outlook: PlanOutlook[] = !known ? [] : warPlans.filter((p) => planProblem(p, c.forces, s) === '').map((plan) => {
    const gains = years(army, plan).map((r) => r?.gain ?? 0);
    return { plan, gain: gains.reduce((n, x) => n + x, 0) / gains.length, worst: Math.min(...gains), best: Math.max(...gains), forward: gains.filter((x) => x > 1e-9).length, of: gains.length };
  });

  // The plan. On own land everybody fights anyway, so the best one counts; else an attack must be worth it and supplied.
  const defence = outlook.find((x) => x.plan === 'strongDefence');
  let best = defence;
  for (const x of outlook) if (best !== undefined && x.gain > best.gain + 1e-9) best = x;
  let why: Advice['why'] = best === undefined ? 'unknownEnemy' : 'bestPlan';
  const onOwnLand = holder !== null && holder !== id;
  if (best !== undefined && best !== defence && !onOwnLand) {
    if (best.gain < g.attackGain) [best, why] = [defence, 'smallGain'];
    else if (supply < g.suppliesNeeded) [best, why] = [defence, 'supplies'];
  } else if (best === defence && best !== undefined && !onOwnLand) why = 'smallGain';
  const plan = best?.plan ?? 'strongDefence';

  // The force that adds most to our part of the ground strength for the same money.
  let force: ForceKey | null = null;
  if (known) {
    const { kinds } = s.forces;
    const money = Math.max(100 * kinds.ground.price, g.moreForces * forceKeys.reduce((n, k) => n + army[k] * kinds[k].price, 0));
    const part = (own: Forces): number => years(own, plan).reduce((n, r) => n + (r?.share ?? 0.5), 0);
    const sea = bySea(c, enemy.data.id);
    let most = part(army) + 1e-9;
    for (const k of forceKeys) {
      if (forceProblem(c, k) !== '' || (!sea && (k === 'destroyers' || k === 'battleships' || k === 'carriers'))) continue;
      const now = part({ ...army, [k]: army[k] + Math.floor(money / kinds[k].price) });
      if (now > most) [most, force] = [now, k];
    }
    if (force === null) force = sea && forceProblem(c, 'destroyers') === '' ? 'destroyers' : 'ground';
  }

  const own = mine === 0 ? w.front : -w.front; // above 0: we hold land
  const [held, lost] = [own > 0 ? wavesLost(own) : 0, own < 0 ? wavesLost(own) : 0];
  const winsSoon = best !== undefined && own + best.gain >= 1 - 1e-9;
  const tired = will < g.lowWill;
  const peace: Advice['peace'] = winsSoon ? null : held >= g.heldWaves ? 'askTribute' : lost >= g.lostWaves ? 'payTribute' : tired ? 'noConditions' : null;
  const offer = offerIn(w);
  const goodForUs = offer?.payer === enemy.data.id ? !winsSoon : offer?.payer === id ? lost >= g.lostWaves || tired : peace === 'noConditions' || peace === 'payTribute' || (held < g.heldWaves && !winsSoon && (best?.gain ?? 0) < g.attackGain);
  const answer = offer?.to !== id ? null : goodForUs ? 'yes' : 'no';
  // After a yes the war is over, so there is nothing more to propose.
  return { outlook, advice: { plan, why, force, peace: answer === 'yes' ? null : peace, answer, look: !Object.values(seen).some((x) => x.exact) } };
}

/** What the minister says about atomic bombs in a war. */
function bombReport(state: GameState, c: CountryState, enemy: string, seen: DefenceReport['seen'], spies: SpyReport | null): BombReport | null {
  const used = Object.values(state.bombings).some((x) => x.by === enemy && x.target === c.data.id);
  const sky = satelliteView(state, c.data.id, enemy);
  const seesNow = sky !== null && (sky.exact || spies === null);
  const theirs: BombReport['enemy'] = !seesNow && spies === null ? null
    : { bombs: seesNow ? (sky as SatelliteView).atomicBombs : (spies as SpyReport).atomicBombs, exact: !seesNow || (sky as SatelliteView).exact, source: seesNow ? 'satellites' : 'spies', started: spies?.bombsStarted ?? null, retaliation: spies?.retaliation ?? null, turn: seesNow ? state.turn : (spies as SpyReport).turn };
  const danger = used || (theirs?.bombs ?? 0) + (theirs?.started ?? 0) > 0;
  if (c.atomicBombs === 0 && !danger) return null;
  const s = state.settings;
  const units = ready(state, c);
  const bombs = usableBombs(c, 0, units.bombers);
  const level = (k: SubBranchKey): number => spies?.levels[k] ?? levelOf(c, k);
  const { arrived } = strike(bombs, units.bombers * strengthsOf((k) => levelOf(c, k), 1, s).air, (seen.airDefence?.units ?? 0) * strengthsOf(level, s.war.homeBonus, s).air,
    sky?.satellites ?? spies?.satellites ?? 0, s);
  const advice: BombReport['advice'] = [];
  if (lastStand(state, c.data.id) && bombs > 0) advice.push('survival');
  if (c.retaliation < c.atomicBombs) advice.push('retaliation');
  if (danger && c.milSatellites < s.atomicBombs.mostSatellites) advice.push('satellites');
  if (danger && units.airDefence < (seen.bombers?.units ?? 1)) advice.push('airDefence');
  return { own: c.atomicBombs, retaliation: c.retaliation, arrive: arrived, enemy: theirs, advice };
}

/** The report after a year of war, also the last one; null in peace. `year` = last year's report of the country, if it is there already. */
export function defenceReport(state: GameState, id: string, year?: YearlyReport): DefenceReport | null {
  const turn = state.turn - 1;
  if (turn < 1) return null;
  const { wars } = year ?? yearlyReport(state, turn, id);
  const w = warOf(state, id);
  const enemy = w === null ? null : w.attacker === id ? w.defender : w.attacker;
  const war = wars.find((x) => (enemy === null ? x.end !== '' : x.enemy === enemy && x.end === ''));
  if (war === undefined) return null;
  const c = countryOf(state, id);
  const spies = reportOn(state, id, war.enemy);
  const need = needOf(state, c, sentUnits(ready(state, c), Object.fromEntries(forceKeys.map((k) => [k, 1])) as Forces, bySea(c, war.enemy)));
  const oil = c.stocks.oilKbd + capacityThisTurn(state, c, 'oilKbd');
  const supply = need.oil > 0 ? Math.min(1, oil / need.oil, 1 - c.food.shortage) : 1;
  const holder = w === null ? null : landHolder(w);
  const tires = w !== null && (holder === id || (holder === null && w.attacker === id));
  const will = willOf(moraleParts({ ...c, warYears: Math.min(state.settings.war.weariness.highestYears, c.warYears + (tires ? 1 : 0)) }, w !== null && w.winner === (w.attacker === id ? 1 : 2), state.settings, tires ? supply : 1));
  const report = { turn, war, seen: sightings(state, id, war.enemy, spies), spies, supply, will };
  return w === null ? { ...report, outlook: [], advice: null, bombs: null } : { ...report, ...advise(state, c, w, report), bombs: bombReport(state, c, war.enemy, report.seen, spies) };
}

/** What is an emergency after last year, about the war first. Missing soldiers, supplies and materials count only while the war goes on. */
export function defenceEmergencies(state: GameState, id: string, year?: YearlyReport): Emergency[] {
  if (state.turn < 2) return [];
  const { wars, army, supplies, oilForAttack, atomicBombs } = year ?? yearlyReport(state, state.turn - 1, id);
  const { armyShort, materialsShort } = state.settings.generals;
  const out: Emergency[] = [];
  // A strike is an emergency also when it ended the war; bombs that a country starts, also in
  // peace, and those the enemy has, only if our spies or satellites saw them.
  for (const x of atomicBombs.hits) out.push({ area: 'war', what: 'bombed', size: x.economyShare, about: x.by });
  for (const r of reportsOf(state, id).values()) if (r.bombsStarted > 0) out.push({ area: 'war', what: 'bombsStarted', size: 1, about: r.target });
  const war = warOf(state, id) === null ? undefined : wars.find((x) => x.end === '');
  if (war !== undefined) {
    if (war.declaredBy !== id && war.sinceTurn === state.turn - 1) out.push({ area: 'war', what: 'declared', size: 1, about: war.enemy });
    if ((reportOn(state, id, war.enemy)?.atomicBombs ?? 0) + (satelliteView(state, id, war.enemy)?.atomicBombs ?? 0) > 0) out.push({ area: 'war', what: 'atomicBombs', size: 1, about: war.enemy });
    if (war.ownWaves === 3) out.push({ area: 'war', what: 'capital', size: war.ownLost, about: war.enemy });
    const own = countryOf(state, id);
    if (lastStand(state, id) && usableBombs(own, 0, ready(state, own).bombers) > 0) out.push({ area: 'war', what: 'survival', size: war.ownLost, about: war.enemy });
  }
  if (army.upkeepPaid < army.upkeepDue) out.push({ area: 'army', what: 'upkeep', size: 1 - army.upkeepPaid / army.upkeepDue, about: '' });
  if (war === undefined) return out;
  const c = countryOf(state, id);
  const missing = 1 - soldiersOf(c) / Math.max(1, soldiersFor(c.forces, state.settings));
  if (totalPower(c.forces) > 0 && missing >= armyShort) out.push({ area: 'army', what: 'soldiers', size: missing, about: '' });
  const short = Math.max(supplies === null ? 0 : 1 - Math.min(supplies.oilShare, supplies.foodShare), oilForAttack.missing > 0 ? oilForAttack.missing / (oilForAttack.bought + oilForAttack.missing) : 0);
  if (short >= armyShort) out.push({ area: 'army', what: 'supplies', size: short, about: '' });
  let worst: [string, number] = ['', 0];
  for (const [k, n] of Object.entries(army.missing)) if (n / (n + (army.bought[k] ?? 0)) > worst[1]) worst = [k, n / (n + (army.bought[k] ?? 0))];
  if (worst[1] >= materialsShort) out.push({ area: 'army', what: 'materials', size: worst[1], about: worst[0] });
  return out;
}
