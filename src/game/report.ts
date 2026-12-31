// Yearly report (Phase 2 step 6; section 41 item 9, section 42 rule 5): for one country and one year (turn), every
// value at the start and end of the year, and for each significant change the calculations that caused it. Built
// only from the move record (ledger.ts) and the calculation log (calclog.ts), working back from the values as they
// are now, so it also works for past turns. It only reads: the game state is never changed.
import { civilHelpReason, imagesReason } from './sharing.ts';
import { userPenalty } from './bomb-terms.ts';
import { satelliteKinds, type SatelliteKind } from './satellite-terms.ts';
import type { GameState, War } from './state.ts';
import { capitalKeys, departmentKeys, foodRecordKeys, forceKeys, goodKeys, militarySubBranches, researchKeys, resourceKeys, subBranchKeys, type SubBranchKey } from './world-turn1.ts';
import { countries140 } from '../data/countries140.ts';
import { economicSectorKeys, skillKeys, placeKeys, balance } from './ledger.ts';
import { pairKey } from './diplomacy.ts';
import { spyingUses } from './spying.ts';
import { upkeepRule } from './force-terms.ts';
import { type MoraleParts, offerIn, planOf, wavesLost, type PeaceOffer, type WarPlan } from './war-terms.ts';
import { conquestPenalty, conquestRule, heirOf, regionsOf } from './conquest-terms.ts';
import { tributeRule } from './peace-terms.ts';
import { feeRule } from './vassal-terms.ts';
import { allianceBetween } from './alliance-terms.ts';
import { attemptIn, theftIn, unrestIn, type SpyReport } from './knowledge.ts';
import { plainValueKeys, peopleKeys, valueAt } from './calclog.ts';

/** One calculation's part in a change. */
export interface ReportReason {
  /** The calculation (calclog.ts); null only for a move made outside any calculation, which checkCalcLog refuses. */
  calcId: number | null;
  rule: string;
  section: string;
  inputs: Record<string, number>;
  result: Record<string, number>;
  /** How much this calculation added (more than 0) or took away (less than 0). */
  amount: number;
}

/** One value of the country that changed significantly during the year. */
export interface ReportLine {
  /** Value address or account address, for example "ALB.money" or "ALB.people.children". */
  address: string;
  start: number;
  end: number;
  /** end − start. */
  change: number;
  /** change ÷ start; null when the start is 0. */
  share: number | null;
  /** The calculations behind the change, by calculation number. Their amounts add up to the change. */
  reasons: ReportReason[];
}

export interface YearlyReport {
  turn: number;
  countryId: string;
  /** settings.significantChange used for this report. */
  threshold: number;
  /** Significant changes, in the fixed order of the country's values. */
  significant: ReportLine[];
  /** How many other values changed by less than the threshold. */
  smallerChanges: number;
  /** Spying of the year (section 49): its reports and those of its vassals' spies (`by`; step 11), who caught its spies and whose spies it caught. A victim is not told of a success.
   *  stolen and stirred: what its own agents did. unrest: happiness points it lost to foreign agents, without their names. */
  spying: { reports: SpyReport[]; caughtBy: string[]; caught: string[]; stolen: { from: string; subBranch: SubBranchKey; level: number }[]; stirred: { target: string; points: number }[]; unrest: number };
  /** The army of the year (forces.ts, section 48): power at its end; what was built and disbanded; the upkeep due and paid; money paid for new
   *  power and what budget efficiency took of it; soldiers at the end and those the power needs; materials used, and for next year bought and
   *  missing, with their cost; what new power was short of; the levels above 0 of the military sciences. */
  army: { levels: Record<string, number>; power: Record<string, number>; built: Record<string, number>; disbanded: Record<string, number>; upkeepDue: number; upkeepPaid: number; paid: number; lost: number;
    soldiers: number; soldiersNeeded: number; used: Record<string, number>; bought: Record<string, number>; missing: Record<string, number>; materialsCost: number; shortOf: string };
  /** The wars of the year (wars.ts, section 48), with those declared in it; plan and missiles are in warOrder. */
  wars: WarReport[];
  /** Wars that this country had declared and that it lost this year, and the years with less morale still to come (war-results.ts, step 9b). */
  defeat: { against: string[]; years: number };
  /** What it learned from attackers that lost: the new levels. */
  lessons: { from: string; levels: Record<string, number> }[];
  /** The peaces of the year after a war (peace.ts, section 48), with those that ended in it. */
  peaces: PeaceReport[];
  /** Its protector ('' = none) and its vassals at the end of the year with the fee each paid; the fee it paid or could not pay itself, and what ended (vassals.ts, section 26);
   *  surplus: what a protector bought from us, and we from our vassals, at less than the world price (trade.ts): the money paid and what it was worth. */
  vassalage: { protector: string; fee: { to: string; due: number; paid: number } | null; vassals: { id: string; paid: number }[]; ended: string[]; surplus: { with: string; sold: boolean; paid: number; worth: number }[] };
  /** The conquests of the year (conquest.ts, section 29): what came with each country. */
  conquests: { country: string; people: number; gdp: number; money: number; landKm2: number;
    /** By war, or after missed instalments; its debts and what others owed it, now ours; and what the two owed each other, which is gone (section 35.3). */
    byWar: boolean; debts: number; credits: number; debtsGone: number }[];
  /** The loans running at the end of the year (section 35.4): owes = we are the borrower; missed = instalments missed in a row; from = the conquered
   *  country that made it, empty = we did; paid = this year, with interest and early repayments. */
  loans: { with: string; owes: boolean; amount: number; owed: number; missed: number; from: string; paid: number }[];
  /** What happened in its regions this year (step 12): the uprising starts, fights on, is over (we keep the region) or won (free). held = share of the old country in the
   *  hands of the fighters; army = share of our ground forces sent there; dead = our soldiers. */
  uprisings: { region: string; state: 'starts' | 'fights' | 'over' | 'free'; held: number; fighters: number; fightersLost: number; units: number; unitsLost: number; dead: number }[];
  /** All regions at the end of the year with their share of the people, the happiness points they cost together, and the conquest penalty of next year. */
  regions: { list: { id: string; conqueror: string; turn: number; share: number }[]; points: number; penalty: { points: number; permanent: number; left: number } };
  /** The own plan ordered for the year, null at peace, why the order was refused, and what was paid for missiles. */
  warOrder: { plan: WarPlan | null; refused: string; bombersWithMissiles: number; missilesCost: number };
  /** The own years of war weariness at the end of the year, and the happiness points they cost. */
  weariness: { years: number; points: number };
  /** Quality of life in the year (quality.ts, section 8): what it does to output per worker, and its happiness points. */
  quality: { factor: number; points: number };
  /** People who came and went (section 8): share = arrivals ÷ the people at the start of the year, points = happiness this cost, noPlace = those
   *  who wanted to leave but found no country with room and open doors, closed = the own doors are closed; refused = why an order for them was. */
  migration: { arrived: number; share: number; points: number; left: number; noPlace: number; closed: boolean; refused: string };
  /** Military satellites (Phase 12 step 5e) at the end of the year and the number ordered; built, and lost because their upkeep was not paid; paid =
   *  their price and what efficiency took; for how many the materials are bought; shortOf; in the war: used up, lost to the enemy, destroyed. */
  satellites: { now: number; goal: number; built: number; unpaid: number; upkeep: number; paid: number; forNextYear: number; shortOf: string; used: number; lost: number; destroyed: number;
    /** Step 5e-2: who gets what our satellites see and from whom we get it, at the end of the year (open = only offered); money from sales and for them; what ended or was refused, and why. */
    shares: { with: string; gives: boolean; price: number; open: boolean }[]; sold: number; bought: number; ended: { with: string; gives: boolean; why: string }[] };
  /** Atomic bombs (Phase 12 step 8): as for satellites, and the standing order for retaliation; own strikes of the year; what the enemy's bombs did
   *  here; what the user still pays, in the relation target and in happiness; harvest = what bombs in the world left of this year's food, 1 = all. */
  atomicBombs: Pick<YearlyReport['satellites'], 'now' | 'goal' | 'built' | 'unpaid' | 'upkeep' | 'paid' | 'forNextYear' | 'shortOf'> & { retaliation: number; strikes: { on: string; sent: number; arrived: number; answer: boolean; survival: boolean; bombersLost: number }[];
    hits: { by: string; bombs: number; dead: number; workersKilled: number; destroyed: number; economyShare: number }[]; penalty: ReturnType<typeof userPenalty>; harvest: number; /** Turns left after this year. */ embargo: number; uraniumBan: boolean };
  /** The same for civil satellites (step 5e-3); helped = how many helped this year, own and received ones. */
  civilSatellites: Pick<YearlyReport['satellites'], 'now' | 'goal' | 'built' | 'unpaid' | 'upkeep' | 'paid' | 'forNextYear' | 'shortOf' | 'shares' | 'sold' | 'bought' | 'ended'> & { helped: number };
  /** The supplies of this year's attack, null without one, and the oil bought for next year's (supplies.ts). */
  supplies: { soldiers: number; food: number; oil: number; oilShare: number; foodShare: number } | null;
  oilForAttack: { bought: number; missing: number };
}

/** One war in a country's yearly report. The enemy's forces and losses are not in it: only spies see them. */
export interface WarReport {
  enemy: string;
  /** The country beside which we fight, attacked (step 9) or attacking (step 9c, then it also declared the war), or ''. Then the front is that of its land, and only it makes peace. */
  helps: string;
  /** Who helps the attacked country, or did when the help ended this year; ''. */
  helper: string;
  /** The ally that fights beside the attacker (step 9c), or did when the war ended this year; ''. */
  supporter: string;
  /** The troops of our partner beside ours in this year's battle; null = no partner or no battle. */
  partner: { fought: Record<string, number>; lost: Record<string, number>; dead: number } | null;
  declaredBy: string;
  sinceTurn: number;
  /** Both armies stayed at home this year. */
  quiet: boolean;
  /** null when no battle was fought this year. */
  battle: { ownPlan: WarPlan; enemyPlan: WarPlan; fought: Record<string, number>; lost: Record<string, number>; dead: number; won: boolean | null;
    /** Whether we attacked, and what our morale was made of (moraleParts in war-terms.ts). */
    attacked: boolean; morale: number; parts: MoraleParts;
    /** Who crossed the sea to the enemy; null on land and at home. */
    crossed: { ground: number; planes: number } | null } | null;
  /** The share of the own and of the enemy's country that is lost at the end of the year, and the waves (0 to 4). */
  ownLost: number;
  enemyLost: number;
  ownWaves: number;
  enemyWaves: number;
  /** The share of the machines, mines and infrastructure that bombing campaigns destroyed this year, and what it was worth. */
  bombed: { own: number; ownWorth: number; enemy: number; enemyWorth: number };
  /** The offer of peace that waits for an answer next year. */
  offer: PeaceOffer | null;
  /** How the war ended this year; empty when it goes on. After a peace all waves go back; the numbers above are those before it. */
  end: string;
}

/** The country whose troops fought beside ours, or ''. */
export const partnerOf = (w: Pick<WarReport, 'helps' | 'helper' | 'supporter' | 'declaredBy' | 'enemy'>): string => (w.helps !== '' ? w.helps : w.declaredBy === w.enemy ? w.helper : w.supporter);

/** One peace after a war: tribute due and paid this year, how many turns are left, how many tributes in a row were missed. */
export interface PeaceReport {
  with: string;
  tribute: 'we pay' | 'they pay' | null;
  left: number;
  missed: number;
  due: number;
  paid: number;
  /** It ended because too many tributes were missed. */
  broken: boolean;
}

/** Every value and account address of one country, in a fixed order: accounts first, then the other values. */
export function countryAddresses(id: string): string[] {
  const a = [`${id}.money`, `${id}.debt`];
  for (const r of goodKeys) a.push(`${id}.stocks.${r}`);
  for (const k of skillKeys) for (const pl of placeKeys) a.push(`${id}.workers.${k}.${pl}`);
  for (const k of plainValueKeys) a.push(`${id}.${k}`);
  a.push(`${id}.system`);
  for (const k of peopleKeys) a.push(`${id}.people.${k}`);
  for (const k of economicSectorKeys) a.push(`${id}.output.${k}`);
  for (const k of capitalKeys) a.push(`${id}.capital.${k}`);
  for (const k of foodRecordKeys) a.push(`${id}.food.${k}`);
  for (const k of departmentKeys) a.push(`${id}.departmentShares.${k}`, `${id}.budget.${k}`);
  for (const o of countries140) if (o.id !== id) a.push(`${id}.diplomacyShares.${o.id}`, `${id}.spyingShares.${o.id}`, `${id}.thefts.${o.id}`, `world.relations.${pairKey(id, o.id)}`, `world.agreements.${pairKey(id, o.id)}`);
  for (const k of spyingUses) a.push(`${id}.spyingShares.${k}`);
  for (const what of researchKeys) for (const k of subBranchKeys) a.push(`${id}.research.${what}.${k}`);
  for (const k of forceKeys) a.push(`${id}.forces.${k}`, `${id}.forceShares.${k}`);
  for (const r of resourceKeys) a.push(`${id}.extractionCapacity.${r}`);
  return a;
}

/** Every sanction, lifted ones too, by this country or against it. */
function sanctionAddresses(state: GameState, id: string): string[] {
  const keys = new Set(Object.keys(state.sanctions));
  for (const e of state.calcLog.entries) {
    if (e.rule === 'sanction' || e.rule === conquestRule) for (const ch of e.changes) if (ch.address.startsWith('world.sanctions.')) keys.add(ch.address.slice('world.sanctions.'.length));
  }
  return [...keys].filter((k) => k.split('|').includes(id)).sort().map((k) => `world.sanctions.${k}`);
}

/** Every vassalage and proposal of this country, those that are over too. */
function vassalAddresses(state: GameState, id: string): string[] {
  const keys = new Set(Object.keys(state.vassals));
  for (const e of state.calcLog.entries) if (e.rule.startsWith('vassal') || e.rule === conquestRule) for (const ch of e.changes) if (ch.address.startsWith('world.vassals.')) keys.add(ch.address.split('.')[2]);
  return [...keys].filter((k) => k.split('|').includes(id)).sort().map((k) => `world.vassals.${k}`);
}

/** Every alliance and proposal of this country, those that are over too. */
function allianceAddresses(state: GameState, id: string): string[] {
  const keys = new Set(Object.keys(state.alliances));
  for (const e of state.calcLog.entries) if (e.rule.startsWith('alliance') || e.rule === conquestRule) for (const ch of e.changes) if (ch.address.startsWith('world.alliances.')) keys.add(ch.address.split('.')[2]);
  return [...keys].filter((k) => k.split('|').includes(id)).sort().flatMap((k) => [`world.alliances.${k}`, `world.alliances.${k}.ends`, `world.alliances.${k}.renewal`]);
}

/** How the rules of the two kinds of sharing begin (sharing.ts). */
const sharingRules = { satelliteShares: 'sharing', civilShares: 'civilSharing' } as const;

/** The price of every offer and agreement about satellites that concerns this country, those that are over too, by "<giver>|<receiver>". */
function satelliteShares(state: GameState, id: string, store: 'satelliteShares' | 'civilShares' = 'satelliteShares'): Map<string, number> {
  const out = new Map(Object.entries(state[store]).map(([k, x]): [string, number] => [k, x.price]));
  for (const e of state.calcLog.entries) if (e.rule.startsWith(sharingRules[store])) for (const ch of e.changes) if (ch.address.startsWith(`world.${store}.`)) out.set(ch.address.split('.')[2], e.inputs.price);
  return new Map([...out].filter(([k]) => k.split('|').includes(id)).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Every loan and offer that concerns this country as lender or borrower, those that are over too. */
function loanAddresses(state: GameState, id: string): string[] {
  const keys = new Set(Object.keys(state.loans));
  for (const e of state.calcLog.entries) if (e.rule.startsWith('loan') || e.rule === conquestRule) for (const ch of e.changes) if (ch.address.startsWith('world.loans.')) keys.add(ch.address.split('.')[2]);
  return [...keys].filter((k) => (state.loans[k] !== undefined && [state.loans[k].lender, state.loans[k].borrower].includes(id)) || k.split('|').some((x) => x === id || heirOf(state, x) === id)).sort().flatMap((k) => [`world.loans.${k}`, ...['owed', 'interest', 'missed'].map((what) => `world.loans.${k}.${what}`)]);
}

interface PastWar { attacker: string; defender: string; helper: string; supporter: string; sinceTurn: number; endTurn: number; front: number; end: string }

/** This country's wars, those of the log that are over too, and those in which it helps: endTurn 0 = it goes on; front = the last one before the peace; end
 *  = the peace, or why the help ended. */
function warsOf(state: GameState, id: string): PastWar[] {
  const out: PastWar[] = [];
  const helped = new Map<string, { helper: string; turn: number }>(); // by war, the last help that ended
  const beside = new Map<string, { helper: string; turn: number }>(); // the same for the ally of the attacker
  for (const e of state.calcLog.entries) {
    if (e.rule === 'helpEnds' || e.rule === 'supportEnds') {
      const helps = e.rule === 'helpEnds';
      const key = (e.changes.find((x) => x.address.endsWith(helps ? '.helping' : '.supporting')) as { address: string }).address.split('.')[2];
      const [attacker, defender] = key.split('|');
      (helps ? helped : beside).set(key, { helper: e.subject, turn: e.turn });
      if (e.subject === id) out.push({ attacker, defender, helper: helps ? id : '', supporter: helps ? '' : id, sinceTurn: e.inputs.sinceTurn, endTurn: e.turn, front: e.inputs.front, end: (e.note as string).split(': ').slice(1).join(': ') });
    }
    if (e.rule !== 'peace' && e.rule !== conquestRule) continue;
    for (const { address } of e.changes) { // a conquest ends all wars of the loser; none if it was absorbed in peace
      if (!/^world\.wars\.[^.]+$/.test(address)) continue;
      const key = address.slice('world.wars.'.length);
      const [attacker, defender] = key.split('|');
      const [help, support] = [helped.get(key), beside.get(key)];
      out.push({ attacker, defender, helper: help?.turn === e.turn ? help.helper : '', supporter: support?.turn === e.turn ? support.helper : '', sinceTurn: e.inputs[`sinceTurn.${key}`] ?? e.inputs.sinceTurn, endTurn: e.turn, front: e.inputs[`front.${key}`] ?? e.inputs.front, end: (e.note as string).split(': ').slice(1).join(': ') });
    }
  }
  for (const w of Object.values(state.wars)) out.push({ attacker: w.attacker, defender: w.defender, helper: w.helper, supporter: w.supporter, sinceTurn: w.sinceTurn, endTurn: 0, front: w.front, end: '' });
  const now = (w: PastWar): War | undefined => state.wars[`${w.attacker}|${w.defender}`];
  return out.filter((w) => w.attacker === id || w.defender === id || (w.helper === id && (w.endTurn > 0 || now(w)?.helping === 1)) || (w.supporter === id && (w.endTurn > 0 || now(w)?.supporting === 1)));
}

/** The values of every war of this country, and of every peace, those that are over too. */
function warAddresses(state: GameState, id: string): string[] {
  const peaces = new Set(Object.keys(state.peaces));
  for (const e of state.calcLog.entries) if (e.rule === 'peace' || e.rule === tributeRule || e.rule === 'truce' || e.rule === conquestRule) for (const ch of e.changes) if (ch.address.startsWith('world.peaces.')) peaces.add(ch.address.split('.')[2]);
  const questions = new Set(Object.keys(state.warQuestions));
  for (const e of state.calcLog.entries) for (const ch of e.changes) if (ch.address.startsWith('world.warQuestions.')) questions.add(ch.address.split('.')[2]);
  return [...[...questions].filter((k) => k.split('|').includes(id)).sort().map((k) => `world.warQuestions.${k}`), ...[...new Set(warsOf(state, id).map((w) => `${w.attacker}|${w.defender}`))].sort().flatMap((k) => [`world.wars.${k}`, `world.wars.${k}.front`, `world.wars.${k}.winner`, `world.wars.${k}.offer`]),
    ...[...peaces].filter((k) => k.split('|').includes(id)).sort().flatMap((k) => [`world.peaces.${k}`, `world.peaces.${k}.missed`])];
}

function isAccount(address: string): boolean {
  const p = address.split('.');
  return p[1] === 'money' || p[1] === 'debt' || p[1] === 'stocks' || p[1] === 'workers';
}

/** Values at the start of a turn: today's values with every move and change of that turn and later undone. */
function valuesAtStartOf(state: GameState, turn: number, addresses: string[]): Record<string, number> {
  const v: Record<string, number> = {};
  for (const a of addresses) v[a] = isAccount(a) ? balance(state, a) : valueAt(state, a);
  const moves = state.ledger.moves;
  for (let i = moves.length - 1; i >= 0 && moves[i].turn >= turn; i--) {
    const m = moves[i];
    if (m.from in v) v[m.from] += m.amount;
    if (m.to in v) v[m.to] -= m.amount;
  }
  const entries = state.calcLog.entries;
  for (let i = entries.length - 1; i >= 0 && entries[i].turn >= turn; i--) {
    const ch = entries[i].changes;
    for (let j = ch.length - 1; j >= 0; j--) if (ch[j].address in v) v[ch[j].address] = ch[j].before;
  }
  return v;
}

/** Builds the yearly report of one country for one turn (1 up to the current turn). */
export function yearlyReport(state: GameState, turn: number, countryId: string): YearlyReport {
  if (!Number.isSafeInteger(turn) || turn < 1 || turn > state.turn) {
    throw new Error(`Turn must be a whole number from 1 to ${state.turn}: ${turn}`);
  }
  let found = false;
  for (const c of state.countries) if (c.data.id === countryId) found = true;
  if (!found) throw new Error(`Unknown country: ${countryId}`);
  const threshold = state.settings.significantChange;
  if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < 0) {
    throw new Error(`settings.significantChange must be a finite number, 0 or more: ${threshold}`);
  }

  const addresses = [...countryAddresses(countryId), ...Object.keys(state.conquered).filter((k) => state.conquered[k].by === countryId).map((k) => `world.conquered.${k}`), ...allianceAddresses(state, countryId), ...vassalAddresses(state, countryId), ...sanctionAddresses(state, countryId), ...loanAddresses(state, countryId), ...[...satelliteShares(state, countryId).keys()].map((k) => `world.satelliteShares.${k}`), ...[...satelliteShares(state, countryId, 'civilShares').keys()].map((k) => `world.civilShares.${k}`), ...warAddresses(state, countryId)];
  const start = valuesAtStartOf(state, turn, addresses);
  const end = valuesAtStartOf(state, turn + 1, addresses);

  // What each calculation of the turn added to each address.
  const byAddress: Record<string, Map<number | null, number>> = {};
  for (const a of addresses) byAddress[a] = new Map();
  const add = (address: string, calcId: number | null, amount: number): void => {
    const m = byAddress[address];
    if (m) m.set(calcId, (m.get(calcId) ?? 0) + amount);
  };
  for (const m of state.ledger.moves) {
    if (m.turn !== turn) continue;
    add(m.from, m.calcId ?? null, -m.amount);
    add(m.to, m.calcId ?? null, m.amount);
  }
  const entryById = new Map<number, (typeof state.calcLog.entries)[number]>();
  for (const e of state.calcLog.entries) {
    if (e.turn !== turn) continue;
    entryById.set(e.id, e);
    for (const ch of e.changes) add(ch.address, e.id, ch.after - ch.before);
  }

  const significant: ReportLine[] = [];
  let smallerChanges = 0;
  for (const a of addresses) {
    const change = end[a] - start[a];
    if (change === 0) continue;
    if (start[a] !== 0 && Math.abs(change) < threshold * Math.abs(start[a])) {
      smallerChanges++;
      continue;
    }
    const reasons: ReportReason[] = [];
    const ids = [...byAddress[a].keys()].sort((x, y) => (x ?? 0) - (y ?? 0));
    for (const id of ids) {
      const amount = byAddress[a].get(id) as number;
      if (amount === 0) continue;
      const e = id === null ? undefined : entryById.get(id);
      reasons.push(e
        ? { calcId: e.id, rule: e.rule, section: e.section, inputs: { ...e.inputs }, result: { ...e.result }, amount }
        : { calcId: id, rule: 'move outside any calculation', section: '', inputs: {}, result: {}, amount });
    }
    significant.push({ address: a, start: start[a], end: end[a], change, share: start[a] === 0 ? null : change / start[a], reasons });
  }
  const spying: YearlyReport['spying'] = { reports: [], caughtBy: [], caught: [], stolen: [], stirred: [], unrest: 0 };
  for (const e of entryById.values()) {
    const theft = theftIn(e);
    if (theft !== null && e.subject === countryId) spying.stolen.push(theft);
    for (const [target, points] of unrestIn(e)) {
      if (e.subject === countryId) spying.stirred.push({ target, points });
      if (target === countryId) spying.unrest += points;
    }
    const attempt = attemptIn(e);
    if (attempt === null) continue;
    if ((attempt.spy === countryId || (end[`world.vassals.${countryId}|${attempt.spy}`] === 2 && allianceBetween(state, countryId, attempt.target)?.type !== 'noSpying')) && attempt.report !== null) spying.reports.push(attempt.report);
    if (attempt.spy === countryId && !attempt.success) spying.caughtBy.push(attempt.target);
    if (attempt.target === countryId && !attempt.success) spying.caught.push(attempt.spy);
  }
  const army: YearlyReport['army'] = { levels: {}, power: {}, built: {}, disbanded: {}, upkeepDue: 0, upkeepPaid: 0, paid: 0, lost: 0, soldiers: 0, soldiersNeeded: 0, used: {}, bought: {}, missing: {}, materialsCost: 0, shortOf: '' };
  for (const k of forceKeys) {
    const n = end[`${countryId}.forces.${k}`];
    if (n > 0) army.power[k] = n;
    army.soldiersNeeded += n * state.settings.forces.kinds[k].soldiers;
  }
  for (const k of militarySubBranches) {
    const n = end[`${countryId}.research.level.${k}`];
    if (n > 0) army.levels[k] = n;
  }
  for (const k of skillKeys) army.soldiers += end[`${countryId}.workers.${k}.military`];
  for (const e of entryById.values()) {
    if (e.subject !== countryId) continue;
    if (e.rule === upkeepRule) {
      army.upkeepDue = e.result.due;
      army.upkeepPaid = e.result.paid;
      for (const k of forceKeys) if (e.result[`${k}Disbanded`] > 0) army.disbanded[k] = e.result[`${k}Disbanded`];
    } else if (e.rule === 'forcesBuilt') {
      for (const k of forceKeys) if (e.result[k] > 0) army.built[k] = e.result[k];
      army.paid = e.result.effective + e.result.lost;
      army.lost = e.result.lost;
      army.shortOf = (e.note ?? '').replace('short of ', '');
    } else if (e.rule === 'resourceUse' && (e.note ?? '').split(':')[0] === 'forces') {
      for (const r of resourceKeys) if (e.result[r] > 0) army.used[r] = e.result[r];
    } else if (e.rule === 'materialPurchase') {
      for (const r of resourceKeys) {
        if (e.result[`${r}Bought`] > 0) army.bought[r] = e.result[`${r}Bought`];
        if (e.inputs[`${r}Asked`] > (e.result[`${r}Bought`] ?? 0)) army.missing[r] = e.inputs[`${r}Asked`] - e.result[`${r}Bought`];
      }
    }
  }
  for (const m of state.ledger.moves) if (m.turn === turn && m.department === 'defence' && m.from === `${countryId}.money` && entryById.get(m.calcId ?? 0)?.rule === 'trade') army.materialsCost += m.amount;
  const wars: WarReport[] = [];
  for (const w of warsOf(state, countryId)) {
    if (w.sinceTurn > turn || (w.endTurn > 0 && w.endTurn < turn)) continue;
    const key = `${w.attacker}|${w.defender}`;
    const over = w.endTurn === turn;
    const last = over ? w.front : end[`world.wars.${key}.front`];
    const attacks = w.attacker === countryId || w.supporter === countryId;
    const helps = w.helper === countryId || w.supporter === countryId;
    const [lead, ally] = attacks ? [w.attacker, w.supporter] : [w.defender, w.helper]; // of our side
    const enemy = attacks ? w.defender : w.attacker;
    const front = attacks ? -last : last; // above 0: own land lost
    const all = [...entryById.values()];
    const public_ = all.find((e) => e.rule === 'battle' && (e.note ?? '').split(':')[0] === `${w.attacker} and ${w.defender}`);
    // Of the two of a side: an attacker's note can name the helper too, and a helper can have a war of its own with the same enemy.
    const losses = (id: string, by: string, helping: boolean) => all.find((e) => e.rule === 'battleLosses' && e.subject === id && `${e.note} and `.startsWith(`against ${by} and `) && (e.inputs.helper === 1) === helping);
    const own = losses(countryId, enemy, helps);
    const help = ally === '' ? undefined : helps ? losses(lead, enemy, false) : losses(ally, enemy, true);
    let battle: WarReport['battle'] = null;
    let partner: WarReport['partner'] = null;
    if (public_ !== undefined && own !== undefined) {
      const plans = [planOf(public_.inputs.attackerPlan), planOf(public_.inputs.defenderPlan)] as WarPlan[];
      battle = { ownPlan: plans[attacks ? 0 : 1], enemyPlan: plans[attacks ? 1 : 0], fought: {}, lost: {}, dead: own.result.dead, won: public_.result.winner === 0 ? null : (public_.result.winner === 1) === attacks, attacked: own.inputs.attacks === 1, morale: own.inputs.morale,
        parts: { science: own.inputs.moraleScience, happiness: own.inputs.moraleHappiness, victory: own.inputs.moraleVictory, weariness: own.inputs.moraleWeariness, supplies: own.inputs.moraleSupplies, defeat: own.inputs.moraleDefeat },
        crossed: public_.inputs.abroad === (attacks ? 1 : 2) ? { ground: own.result.landed, planes: own.result.planes } : null };
      const troops = (e: typeof own, what: 'fought' | 'lost') => Object.fromEntries(forceKeys.map((k): [string, number] => [k, (what === 'fought' ? e.inputs[k] : e.result[`${k}Lost`]) ?? 0]).filter(([, n]) => n > 0));
      battle.fought = troops(own, 'fought');
      battle.lost = troops(own, 'lost');
      if (help !== undefined) partner = { fought: troops(help, 'fought'), lost: troops(help, 'lost'), dead: help.result.dead };
    }
    const raid = (on: string, by: string) => all.find((e) => e.rule === 'bombingDamage' && e.subject === on && e.note === `by ${by}`)?.result;
    const [here, there] = [raid(countryId, enemy), raid(enemy, lead)];
    const quiet = all.some((e) => e.rule === 'quietYear' && (e.note ?? '').split(':')[0] === `${w.attacker} and ${w.defender}`);
    wars.push({ enemy, helps: helps ? lead : '', helper: over || state.wars[key]?.helping === 1 || (help !== undefined && !attacks) ? w.helper : '', supporter: over || state.wars[key]?.supporting === 1 || (help !== undefined && attacks) ? w.supporter : '', partner, quiet, bombed: { own: here?.share ?? 0, ownWorth: here?.destroyed ?? 0, enemy: there?.share ?? 0, enemyWorth: there?.destroyed ?? 0 }, declaredBy: w.attacker, sinceTurn: w.sinceTurn, battle, ownLost: Math.max(0, front), enemyLost: Math.max(0, -front), ownWaves: front > 0 ? wavesLost(front) : 0, enemyWaves: front < 0 ? wavesLost(front) : 0,
      offer: offerIn({ attacker: w.attacker, defender: w.defender, offer: end[`world.wars.${key}.offer`] }), end: over ? w.end : '' });
  }
  const logged = (rule: string) => [...entryById.values()].filter((e) => e.rule === rule && e.subject === countryId);
  const beaten = logged('warDefeat')[0];
  const defeat: YearlyReport['defeat'] = { against: (beaten?.result.lost ?? 0) > 0 ? (beaten.note as string).slice('lost the attack on '.length).split(' and ') : [], years: end[`${countryId}.defeatYears`] };
  const lessons: YearlyReport['lessons'] = logged('warLesson').map((e) => ({ from: (e.note as string).slice('learned from the attack by '.length), levels: { ...e.result } }));
  const peaces: PeaceReport[] = [];
  for (const a of addresses) {
    if (!a.startsWith('world.peaces.') || a.endsWith('.missed')) continue;
    const key = a.slice('world.peaces.'.length);
    const [first, second] = key.split('|');
    const paid = [...entryById.values()].find((e) => e.rule === tributeRule && e.subject === first && e.result[`paid.${second}`] !== undefined);
    if (end[a] === 0 && start[a] === 0) continue;
    const tribute = paid !== undefined || [...entryById.values()].some((e) => e.rule === 'peace' && e.result.tribute === 1 && e.changes.some((x) => x.address === a)) || state.peaces[key]?.tribute === 1;
    peaces.push({ with: first === countryId ? second : first, tribute: !tribute ? null : first === countryId ? 'we pay' : 'they pay', left: end[a], missed: end[`${a}.missed`],
      due: paid?.result.due ?? 0, paid: paid?.result[`paid.${second}`] ?? 0, broken: end[a] === 0 && paid !== undefined && paid.result[`full.${second}`] === 0 });
  }
  const fee = logged(feeRule)[0];
  const vassalage: YearlyReport['vassalage'] = { protector: '', fee: fee === undefined ? null : { to: (fee.note as string).slice('to '.length), due: fee.result.due, paid: fee.result.paid }, vassals: [], ended: [], surplus: [] };
  for (const e of entryById.values()) {
    if (e.inputs.priceShare === undefined) continue;
    const seller = /^bought from (\S+)/.exec(e.note as string)?.[1] as string;
    const sold = seller === countryId;
    if (!sold && e.subject !== countryId) continue;
    const other = sold ? e.subject : seller;
    let x = vassalage.surplus.find((y) => y.with === other && y.sold === sold);
    if (x === undefined) vassalage.surplus.push(x = { with: other, sold, paid: 0, worth: 0 });
    x.paid += e.result.paid;
    x.worth += e.result.worldValue;
  }
  for (const a of vassalAddresses(state, countryId)) {
    const [protector, vassal] = a.slice('world.vassals.'.length).split('|');
    if (end[a] === 2 && vassal === countryId) vassalage.protector = protector;
    if (end[a] === 2 && protector === countryId) vassalage.vassals.push({ id: vassal, paid: [...entryById.values()].find((e) => e.rule === feeRule && e.subject === vassal && e.note === `to ${countryId}`)?.result.paid ?? 0 });
    for (const e of entryById.values()) if (e.rule === 'vassalEnd' && e.changes[0].address === a) vassalage.ended.push(e.note as string);
  }
  const warOrder: YearlyReport['warOrder'] = { plan: null, refused: '', bombersWithMissiles: 0, missilesCost: 0 };
  for (const e of entryById.values()) {
    if (e.subject !== countryId) continue;
    if (e.rule === 'warPlan') warOrder.plan = planOf(e.result.plan ?? 0);
    if (e.rule === 'warPlan' && e.result.refused === 1) warOrder.refused = (e.note ?? '').replace('refused: ', '');
    if (e.rule === 'missiles') {
      warOrder.bombersWithMissiles = e.result.bombersWithMissiles;
      for (const m of state.ledger.moves) if (m.calcId === e.id) warOrder.missilesCost += m.amount;
    }
  }
  const mine = [...entryById.values()].filter((e) => e.subject === countryId);
  const own = (rule: string) => mine.find((e) => e.rule === rule);
  const mood = own('happiness');
  const weariness = { years: end[`${countryId}.warYears`], points: mood?.inputs.warWeariness ?? 0 };
  const quality = { factor: end[`${countryId}.qualityOfLife`], points: mood?.inputs.qualityOfLife ?? 0 };
  const [came, went, doors] = [own('immigration'), own('emigration'), own('borders')];
  const migration = { arrived: came?.result.immigrants ?? 0, share: came === undefined ? 0 : came.result.immigrants / came.inputs.population, points: mood?.inputs.immigration ?? 0,
    left: went?.result.emigrants ?? 0, noPlace: went?.result.stayHome ?? 0, closed: end[`${countryId}.bordersClosed`] === 1, refused: doors?.result.refused === 1 ? doors.note ?? '' : '' };
  const fought = own('spaceBattle');
  const orbitYear = (kind: SatelliteKind) => {
    const { count, goal, builtRule, upkeepRule } = satelliteKinds[kind];
    const [made, kept] = [own(builtRule), own(upkeepRule)];
    const store = kind === 'civil' ? 'civilShares' : 'satelliteShares';
    const satellites: Omit<YearlyReport['satellites'], 'used' | 'lost' | 'destroyed'> = { now: end[`${countryId}.${count}`], goal: end[`${countryId}.${goal}`], built: made?.result.built ?? 0, unpaid: kept?.result.lost ?? 0, upkeep: kept?.result.paid ?? 0,
      paid: made === undefined ? 0 : made.result.effective + made.result.lost, forNextYear: made?.result.forNextYear ?? 0, shortOf: (made?.note ?? '').replace('short of ', ''),
      shares: [], sold: 0, bought: 0, ended: [] };
    if (kind === 'atomic') return satellites; // bombs cannot be shared
    for (const [k, price] of satelliteShares(state, countryId, store)) {
      const status = end[`world.${store}.${k}`];
      const [giver, receiver] = k.split('|');
      if (status > 0) satellites.shares.push({ with: giver === countryId ? receiver : giver, gives: giver === countryId, price, open: status === 1 });
    }
    for (const e of entryById.values()) {
      if (e.rule === conquestRule) for (const ch of e.changes) {
        const [, kept, pair] = ch.address.split('.');
        if (kept !== store || !pair.split('|').includes(countryId)) continue;
        const [giver, receiver] = pair.split('|');
        satellites.ended.push({ with: giver === countryId ? receiver : giver, gives: giver === countryId, why: (e.note as string).split(': ').slice(2).join(': ') });
      }
      if (!e.rule.startsWith(sharingRules[store]) || (e.result.status !== 0 && e.result.ended !== 1)) continue;
      const [giver, receiver] = e.changes[0].address.split('.')[2].split('|');
      if (giver === countryId || receiver === countryId) satellites.ended.push({ with: giver === countryId ? receiver : giver, gives: giver === countryId, why: (e.note as string).split(': ')[0] });
    }
    for (const m of state.ledger.moves) if (m.turn === turn && m.reason === (kind === 'civil' ? civilHelpReason : imagesReason)) {
      if (m.to === `${countryId}.money`) satellites.sold += m.amount;
      if (m.from === `${countryId}.money`) satellites.bought += m.amount;
    }
    return satellites;
  };
  const satellites: YearlyReport['satellites'] = { ...orbitYear('military'), used: fought?.result.used ?? 0, lost: fought?.result.lost ?? 0, destroyed: fought?.result.destroyed ?? 0 };
  const civilSatellites = { ...orbitYear('civil'), helped: end[`${countryId}.civilBenefit`] };
  const bombYear = orbitYear('atomic');
  const atomicBombs: YearlyReport['atomicBombs'] = { now: bombYear.now, goal: bombYear.goal, built: bombYear.built, unpaid: bombYear.unpaid, upkeep: bombYear.upkeep, paid: bombYear.paid, forNextYear: bombYear.forNextYear, shortOf: bombYear.shortOf,
    retaliation: end[`${countryId}.retaliation`], strikes: [], hits: [], penalty: userPenalty(state, countryId, turn), harvest: end[`${countryId}.harvest`],
    embargo: Math.max(0, end[`${countryId}.embargoUntil`] - turn), uraniumBan: end[`${countryId}.uraniumBanSince`] > 0 };
  for (const e of mine) {
    if (e.rule === 'atomicStrike') atomicBombs.strikes.push({ on: (e.note as string).slice('on '.length), sent: e.result.sent, arrived: e.result.arrived, answer: e.result.answer === 1, survival: e.result.survival === 1, bombersLost: e.result.bombersLost });
    if (e.rule === 'atomicDamage') atomicBombs.hits.push({ by: (e.note as string).slice('by '.length), bombs: e.inputs.bombs, dead: e.result.dead, workersKilled: e.result.workersKilled, destroyed: e.result.destroyed, economyShare: e.result.economyShare });
  }
  const conquests: YearlyReport['conquests'] = [];
  for (const e of mine) {
    if (e.rule !== conquestRule) continue;
    const country = (e.changes.find((x) => x.address.startsWith('world.conquered.') && x.before === 0) as { address: string }).address.split('.')[2];
    conquests.push({ country, people: e.result.people, gdp: e.result.gdp, money: e.result.money, landKm2: e.result.landKm2, byWar: e.inputs.missed === undefined, debts: e.result.debts ?? 0, credits: e.result.credits ?? 0, debtsGone: e.result.debtsGone ?? 0 });
  }
  const loans: YearlyReport['loans'] = [];
  for (const [key, l] of Object.entries(state.loans)) {
    if (l.status !== 3 || (l.lender !== countryId && l.borrower !== countryId)) continue;
    const owes = l.borrower === countryId;
    const maker = key.split('|')[owes ? 1 : 0];
    let paid = 0;
    for (const e of entryById.values()) if (e.rule.startsWith('loan') && e.changes.some((x) => x.address === `world.loans.${key}.owed`)) paid += (e.result.interest ?? 0) + (e.result.repaid ?? 0);
    loans.push({ with: owes ? l.lender : l.borrower, owes, amount: l.amount, owed: l.owed, missed: l.missed, from: maker === countryId ? '' : maker, paid });
  }
  const regions: YearlyReport['regions'] = { list: regionsOf(state, countryId).filter((id) => state.conquered[id].turn <= turn).map((id) => ({ id, conqueror: state.conquered[id].conqueror, turn: state.conquered[id].turn, share: end[`world.conquered.${id}`] })),
    points: 0, penalty: conquestPenalty(state, countryId, turn + 1) };
  regions.points = state.settings.war.conquest.regionUnhappiness * regions.list.reduce((n, x) => n + x.share, 0);
  const uprisings: YearlyReport['uprisings'] = [];
  for (const e of mine) {
    if (e.rule === 'uprisingBattle') uprisings.push({ region: (e.note as string).slice('uprising in '.length), state: 'fights', held: e.result.front, fighters: e.inputs.fighters - e.result.fightersLost, fightersLost: e.result.fightersLost, units: e.inputs.units, unitsLost: e.result.unitsLost, dead: e.result.dead });
    const over = /^the uprising in (\S+) is over/.exec(e.note ?? '')?.[1] ?? (e.rule === 'freedom' ? (e.note as string).split(' ')[0] : undefined);
    const fought = uprisings.find((x) => x.region === over);
    if (fought !== undefined) fought.state = e.rule === 'freedom' ? 'free' : 'over';
    if (e.rule === 'uprising' && e.inputs.fightersBefore === 0 && e.result.fighters > 0) uprisings.push({ region: (e.note as string).split(' ')[0], state: 'starts', held: e.result.front, fighters: e.result.fighters, fightersLost: 0, units: 0, unitsLost: 0, dead: 0 });
  }
  const used = mine.find((e) => e.rule === 'warSupplies');
  const oil = mine.find((e) => e.rule === 'supplyPurchase');
  const supplies = used === undefined ? null : { soldiers: used.inputs.soldiers, food: used.inputs.food, oil: used.inputs.oil, oilShare: used.result.oilShare, foodShare: used.result.foodShare };
  const oilForAttack = { bought: oil?.result.oilKbdBought ?? 0, missing: oil === undefined ? 0 : oil.inputs.oilKbdAsked - oil.result.oilKbdBought };
  return { satellites, civilSatellites, atomicBombs, supplies, oilForAttack, weariness, quality, migration, turn, countryId, threshold, significant, smallerChanges, spying, army, wars, defeat, lessons, peaces, vassalage, conquests, loans, regions, uprisings, warOrder };
}

function num(n: number): string {
  const sign = n < 0 ? '−' : '';
  const a = Math.abs(n);
  const [whole, frac] = String(a).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return sign + grouped + (frac === undefined ? '' : `.${frac}`);
}

function signed(n: number): string {
  return n > 0 ? `+${num(n)}` : num(n);
}

function percent(share: number): string {
  const p = Math.round(share * 1000) / 10;
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)}%`;
}

function namedNumbers(rec: Record<string, number>): string {
  const parts: string[] = [];
  for (const k of Object.keys(rec)) parts.push(`${k} ${num(rec[k])}`);
  return parts.length === 0 ? 'none' : parts.join(', ');
}

/**
 * The report as plain-text lines, for example:
 *   money: 1,000 → 1,250 (+250, +25%)
 *     why: production (section 7, calculation 1) +300; inputs: workers 10; result: output 300
 */
export function reportText(r: YearlyReport): string[] {
  const lines = [`Yearly report: ${r.countryId}, turn ${r.turn} (significant change: ${Math.round(r.threshold * 1000) / 10}% or more)`];
  if (r.significant.length === 0) lines.push('No significant changes.');
  const prefix = `${r.countryId}.`;
  for (const l of r.significant) {
    const name = l.address.startsWith(prefix) ? l.address.slice(prefix.length) : l.address;
    const share = l.share === null ? 'from 0' : percent(l.share);
    lines.push(`${name}: ${num(l.start)} → ${num(l.end)} (${signed(l.change)}, ${share})`);
    for (const x of l.reasons) {
      const where = x.calcId === null ? 'no calculation' : `section ${x.section}, calculation ${x.calcId}`;
      lines.push(`  why: ${x.rule} (${where}) ${signed(x.amount)}; inputs: ${namedNumbers(x.inputs)}; result: ${namedNumbers(x.result)}`);
    }
  }
  for (const x of r.spying.reports) {
    const levels = Object.fromEntries(Object.entries(x.levels).filter(([, n]) => n > 0));
    const forces = Object.fromEntries(Object.entries(x.forces).filter(([, n]) => n > 0));
    lines.push(`spy report on ${x.target}, year ${x.turn}: national income ${num(x.nationalIncome)}, money ${num(x.money)}, debt ${num(x.debt)}, happiness ${num(x.happiness)}; department shares: ${namedNumbers(x.departmentShares)}; science levels: ${namedNumbers(levels)}; forces: ${namedNumbers(forces)}; ${x.atomicBombs + x.bombsStarted + x.retaliation > 0 ? `atomic bombs ${x.atomicBombs}, started ${x.bombsStarted}, retaliation with up to ${x.retaliation}; ` : ''}soldiers ${num(x.soldiers)}${x.satellites > 0 ? `; satellites ${num(x.satellites)}` : ''}${x.warPlan === null ? '' : `; war plan: ${x.warPlan}`}`);
  }
  for (const id of r.spying.caughtBy) lines.push(`our spies were caught by ${id}`);
  for (const id of r.spying.caught) lines.push(`we caught spies of ${id}`);
  for (const x of r.spying.stolen) lines.push(`our agents stole ${x.subBranch} level ${x.level} from ${x.from}`);
  for (const x of r.spying.stirred) lines.push(`our agents raised unhappiness in ${x.target}: ${signed(-x.points)} happiness`);
  if (r.spying.unrest > 0) lines.push(`unrest from foreign agents: ${signed(-r.spying.unrest)} happiness`);
  const a = r.army;
  if (a.soldiers + a.soldiersNeeded > 0) lines.push(`army: ${namedNumbers(a.power)}; soldiers ${num(a.soldiers)} of ${num(a.soldiersNeeded)} needed`);
  if (Object.keys(a.levels).length > 0) lines.push(`military science levels: ${namedNumbers(a.levels)}`);
  if (a.upkeepDue > 0) lines.push(`upkeep of the army: ${num(a.upkeepPaid)} paid of ${num(a.upkeepDue)}${Object.keys(a.disbanded).length > 0 ? `; disbanded: ${namedNumbers(a.disbanded)}` : ''}`);
  if (a.paid > 0 || a.shortOf !== '') lines.push(`new power: ${namedNumbers(a.built)}, for ${num(a.paid)} (${num(a.lost)} lost to budget efficiency); materials used: ${namedNumbers(a.used)}${a.shortOf !== '' ? `; short of ${a.shortOf}` : ''}`);
  if (Object.keys(a.bought).length + Object.keys(a.missing).length > 0) lines.push(`materials bought for next year's forces: ${namedNumbers(a.bought)}, for ${num(a.materialsCost)}; not found or not paid: ${namedNumbers(a.missing)}`);
  const o = r.satellites;
  if (o.now + o.goal + o.unpaid + o.used + o.lost > 0) lines.push(`military satellites: ${o.now} of ${o.goal} ordered; built ${o.built}${o.paid > 0 ? ` for ${num(o.paid)}` : ''}${o.forNextYear > 0 ? `; materials bought for ${o.forNextYear} more` : ''}${o.shortOf !== '' ? `; short of ${o.shortOf}` : ''}; upkeep ${num(o.upkeep)}${o.unpaid > 0 ? `, ${o.unpaid} lost because it was not paid` : ''}`);
  for (const x of o.shares) lines.push(`${x.gives ? 'what our satellites see goes to' : 'we see what the satellites see of'} ${x.with}${x.price === 0 ? ', free' : `, ${num(x.price)} a year`}${x.open ? ' (offered)' : ''}`);
  if (o.sold + o.bought > 0) lines.push(`satellite images: sold for ${num(o.sold)}, bought for ${num(o.bought)}`);
  for (const x of o.ended) lines.push(`satellite images ${x.gives ? 'for' : 'from'} ${x.with}: ${x.why}`);
  const n = r.atomicBombs;
  if (n.now + n.goal + n.unpaid + n.retaliation > 0) lines.push(`atomic bombs: ${n.now} of ${n.goal} ordered; built ${n.built}${n.paid > 0 ? ` for ${num(n.paid)}` : ''}${n.forNextYear > 0 ? `; uranium bought for ${n.forNextYear} more` : ''}${n.shortOf !== '' ? `; short of ${n.shortOf}` : ''}; upkeep ${num(n.upkeep)}${n.unpaid > 0 ? `; ${n.unpaid} lost because their upkeep was not paid` : ''}; retaliation with up to ${n.retaliation}`);
  for (const x of n.strikes) lines.push(`atomic bombs on ${x.on}${x.answer ? ' as an answer to theirs' : x.survival ? ' to save our capital, without a penalty' : ''}: ${x.arrived} of ${x.sent} arrived, ${x.bombersLost} bombers lost`);
  for (const x of n.hits) lines.push(`${x.bombs} atomic bombs of ${x.by} fell on us: ${num(x.dead)} dead, ${num(x.workersKilled)} of them workers, and ${Math.round(x.economyShare * 100)}% of our machines, mines and infrastructure destroyed, worth ${num(x.destroyed)}`);
  if (n.penalty.relation + n.penalty.happiness > 0) lines.push(`for our use of atomic bombs: ${signed(-n.penalty.relation)} in the relation target with every country, ${n.penalty.relationLeft} more turns; ${signed(-n.penalty.happiness)} happiness, ${n.penalty.happinessLeft} more turns`);
  if (n.embargo > 0) lines.push(`sanctions of the world for our use of atomic bombs: no trade with anybody, ${n.embargo} more turns`);
  if (n.uraniumBan) lines.push('no foreign uranium for ever, because of our atomic bombs');
  if (n.harvest < 1) lines.push(`harvest: ${percent(n.harvest - 1)}, because of atomic bombs in the world`);
  const v = r.civilSatellites;
  if (v.now + v.goal + v.unpaid + v.helped > 0) lines.push(`civil satellites: ${v.now} of ${v.goal} ordered, ${v.helped} helped this year; built ${v.built}${v.paid > 0 ? ` for ${num(v.paid)}` : ''}${v.forNextYear > 0 ? `; materials bought for ${v.forNextYear} more` : ''}${v.shortOf !== '' ? `; short of ${v.shortOf}` : ''}; upkeep ${num(v.upkeep)}${v.unpaid > 0 ? `, ${v.unpaid} lost because it was not paid` : ''}`);
  for (const x of v.shares) lines.push(`${x.gives ? 'a civil satellite of ours helps' : 'we use a civil satellite of'} ${x.with}${x.price === 0 ? ', free' : `, ${num(x.price)} a year`}${x.open ? ' (offered)' : ''}`);
  if (v.sold + v.bought > 0) lines.push(`help of civil satellites: sold for ${num(v.sold)}, bought for ${num(v.bought)}`);
  for (const x of v.ended) lines.push(`civil satellite ${x.gives ? 'for' : 'of'} ${x.with}: ${x.why}`);
  if (o.used + o.lost + o.destroyed > 0) lines.push(`war in space: ${o.used} used up in the attack, ${o.lost} lost to the enemy, ${o.destroyed} of theirs destroyed`);
  if (r.warOrder.plan !== null) lines.push(`war plan of the year: ${r.warOrder.plan}${r.warOrder.refused !== '' ? ` (order refused: ${r.warOrder.refused})` : ''}`);
  if (r.warOrder.bombersWithMissiles > 0) lines.push(`missiles for ${num(r.warOrder.bombersWithMissiles)} bombers, for ${num(r.warOrder.missilesCost)}`);
  const whole = (share: number): string => `${Math.round(share * 100)}%`;
  if (r.supplies !== null) lines.push(`supplies for ${num(r.supplies.soldiers)} soldiers on the attack: ${num(r.supplies.food)} food (${whole(r.supplies.foodShare)} there), ${num(r.supplies.oil)} oil (${whole(r.supplies.oilShare)} there)`);
  if (r.oilForAttack.bought + r.oilForAttack.missing > 0) lines.push(`oil bought for next year's attack: ${num(r.oilForAttack.bought)}; not found or not paid: ${num(r.oilForAttack.missing)}`);
  for (const w of r.wars) {
    if (w.quiet) lines.push(`war with ${w.enemy}: both armies stayed at home, no battle`);
    if (w.supporter !== '' && w.helps === '') lines.push(w.declaredBy === w.enemy ? `${w.supporter} attacks us together with ${w.enemy}` : `${w.supporter} attacks ${w.enemy} together with us`);
    if (w.helps !== '' && w.helps === w.declaredBy) lines.push(`we attack ${w.enemy} together with ${w.helps}, who declared the war in year ${w.sinceTurn}: ${Math.round(w.enemyLost * 100)}% of its country and ${Math.round(w.ownLost * 100)}% of our ally's is lost`);
    else if (w.helps !== '') lines.push(`we help ${w.helps} against ${w.enemy}, who attacked it in year ${w.sinceTurn}: ${Math.round(w.ownLost * 100)}% of its country and ${Math.round(w.enemyLost * 100)}% of the attacker's is lost`);
    else lines.push(`war with ${w.enemy}${w.helper === '' ? '' : w.declaredBy === w.enemy ? `, ${w.helper} helps us` : `, whom ${w.helper} helps`}, declared by ${w.declaredBy} in year ${w.sinceTurn}: ${w.ownWaves} of our waves and ${w.enemyWaves} of theirs are lost (${Math.round(w.ownLost * 100)}% and ${Math.round(w.enemyLost * 100)}% of the country)`);
    const b = w.battle;
    if (b !== null) lines.push(`  battle ${b.won === null ? 'without a winner' : b.won ? 'won' : 'lost'}: our plan ${b.ownPlan}, theirs ${b.enemyPlan}; fought with ${namedNumbers(b.fought)}${b.crossed === null ? '' : `; across the sea came ${num(b.crossed.ground)} ground forces and ${num(b.crossed.planes)} bombers and drones`}; lost ${namedNumbers(b.lost)} and ${num(b.dead)} soldiers`);
    if (b !== null) lines.push(`  we ${b.attacked ? 'attacked' : 'defended'}; morale ${whole(b.morale)}: ${Object.entries(b.parts).filter(([, n]) => n !== 0).map(([k, n]) => `${k} ${percent(n)}`).join(', ') || 'nothing changes it'}`);
    if (w.partner !== null) lines.push(`  beside us fought ${partnerOf(w)} with ${namedNumbers(w.partner.fought)}; it lost ${namedNumbers(w.partner.lost)} and ${num(w.partner.dead)} soldiers`);
    if (w.bombed.own > 0) lines.push(`  enemy bombers destroyed ${(w.bombed.own * 100).toFixed(1)}% of our machines, mines and infrastructure, worth ${num(w.bombed.ownWorth)}`);
    if (w.bombed.enemy > 0) lines.push(`  our bombers destroyed ${(w.bombed.enemy * 100).toFixed(1)}% of theirs, worth ${num(w.bombed.enemyWorth)}`);
    if (w.offer !== null) lines.push(`  ${w.offer.by} offers peace: ${w.offer.payer === null ? 'nobody pays' : `${w.offer.payer} pays tribute`}`);
    if (w.end !== '' && w.helps !== '') lines.push(`  for us the war is over: ${w.end}`);
    else if (w.end !== '') lines.push(w.ownLost === 1 || w.enemyLost === 1 ? `  the war is over: ${w.end}` : `  peace: ${w.end}; all waves go back`);
    if (w.ownLost === 1) lines.push(w.helps === '' ? '  our capital is lost' : `  the capital of ${w.helps} is lost`);
    if (w.enemyLost === 1) lines.push('  the enemy\'s capital is lost');
  }
  if (r.quality.factor !== 1) lines.push(`quality of life: output per worker ${signed(Math.round((r.quality.factor - 1) * 10_000) / 100)}% outside farms, mines and power plants, ${signed(Math.round(r.quality.points * 100) / 100)} happiness`);
  const m = r.migration;
  if (m.arrived > 0) lines.push(`${num(m.arrived)} people arrived, ${num(Math.round(m.share * 10_000) / 100)}% of the country${m.points > 0 ? `: ${signed(-Math.round(m.points * 100) / 100)} happiness this year` : ''}`);
  if (m.left > 0) lines.push(`${num(m.left)} people left the country`);
  if (m.noPlace > 0) lines.push(`${num(m.noPlace)} people wanted to leave but found no place`);
  if (m.closed) lines.push('the country takes no immigrants');
  if (m.refused !== '') lines.push(`order for the borders ${m.refused}`);
  for (const x of r.defeat.against) lines.push(`we lost the attack on ${x}`);
  if (r.defeat.years > 0) lines.push(`less morale after a lost war: ${r.defeat.years} more years`);
  for (const x of r.lessons) lines.push(`learned from the attack by ${x.from}: ${Object.entries(x.levels).map(([k, n]) => `${k} level ${n}`).join(', ')}`);
  if (r.weariness.years > 0) lines.push(`war weariness: ${r.weariness.years} years, ${signed(-r.weariness.points)} happiness`);
  for (const x of r.conquests) lines.push(`${x.byWar ? 'conquered' : 'absorbed after missed instalments:'} ${x.country}: ${num(x.people)} people, GDP ${num(x.gdp)}, money ${num(x.money)}, land ${num(Math.round(x.landKm2))} km²${x.debts > 0 ? `; its debts, now ours: ${num(x.debts)}` : ''}${x.credits > 0 ? `; what others owed it, now owed to us: ${num(x.credits)}` : ''}${x.debtsGone > 0 ? `; debts between us, gone: ${num(x.debtsGone)}` : ''}`);
  for (const x of r.loans) lines.push(`${x.owes ? `loan from ${x.with}` : `loan to ${x.with}`}: ${num(x.owed)} still owed, ${num(x.paid)} paid this year${x.missed > 0 ? `, warning: ${x.missed} instalments missed in a row` : ''}${x.from === '' ? '' : `, taken over from ${x.from}`}`);
  if (r.regions.list.length > 0) lines.push(`regions: ${r.regions.list.map((x) => `${x.id} (since year ${x.turn}, ${num(Math.round(x.share * 1000) / 10)}% of our people)`).join(', ')}: ${signed(-Math.round(r.regions.points * 100) / 100)} happiness`);
  for (const x of r.uprisings) lines.push(x.state === 'starts' ? `${x.region} rises against us: ${num(x.fighters)} fighters hold ${num(Math.round(x.held * 100))}% of it`
    : `uprising in ${x.region}: ${num(x.units)} ground forces against ${num(x.fighters + x.fightersLost)} fighters, who hold ${num(Math.round(x.held * 100))}%; fallen: ${num(x.fightersLost)} fighters, ${num(x.dead)} soldiers${x.state === 'free' ? '; it is a free country again' : x.state === 'over' ? '; it is over, we keep the region' : ''}`);
  if (r.regions.penalty.points > 0) lines.push(`conquest penalty: ${signed(-r.regions.penalty.points)} in the relation target with every country${r.regions.penalty.permanent > 0 ? `, ${num(r.regions.penalty.permanent)} of it for ever` : ''}${r.regions.penalty.left > 0 ? `, the rest ends first in ${r.regions.penalty.left} turns` : ''}`);
  for (const p of r.peaces) {
    const money = p.tribute === null ? 'no tribute' : `${p.tribute === 'we pay' ? 'we paid' : 'they paid'} ${num(p.paid)} of ${num(p.due)} tribute`;
    lines.push(`peace with ${p.with}: ${money}, ${p.broken ? 'broken: too many tributes were missed' : `${p.left} turns left`}${p.missed > 0 ? `, ${p.missed} missed in a row` : ''}`);
  }
  if (r.vassalage.protector !== '') lines.push(`${r.vassalage.protector} protects us`);
  if (r.vassalage.fee !== null) lines.push(`fee to ${r.vassalage.fee.to}: ${num(r.vassalage.fee.paid)} of ${num(r.vassalage.fee.due)} paid`);
  for (const v of r.vassalage.vassals) lines.push(`we protect ${v.id}: it paid ${num(v.paid)}`);
  for (const x of r.vassalage.surplus) lines.push(x.sold ? `${x.with} bought our surplus: ${num(x.paid)} for goods worth ${num(x.worth)}` : `we bought the surplus of ${x.with}: ${num(x.paid)} for goods worth ${num(x.worth)}`);
  lines.push(...r.vassalage.ended);
  if (r.smallerChanges > 0) lines.push(`Smaller changes: ${r.smallerChanges}`);
  return lines;
}
