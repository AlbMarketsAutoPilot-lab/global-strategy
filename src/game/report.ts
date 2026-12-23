// Yearly report (Phase 2 step 6; section 41 item 9, section 42 rule 5): for one country and one year (turn), every
// value at the start and end of the year, and for each significant change the calculations that caused it. Built
// only from the move record (ledger.ts) and the calculation log (calclog.ts), working back from the values as they
// are now, so it also works for past turns. It only reads: the game state is never changed.
import { alliancePartKeys, type GameState } from './state.ts';
import { capitalKeys, departmentKeys, foodRecordKeys, goodKeys, researchKeys, resourceKeys, subBranchKeys } from './world-turn1.ts';
import { countries140 } from '../data/countries140.ts';
import { economicSectorKeys, skillKeys, placeKeys, balance } from './ledger.ts';
import { pairKey } from './diplomacy.ts';
import { concerns } from './sanctions.ts';
import { plainValueKeys, peopleKeys, valueAt } from './calclog.ts';
import { allianceParty } from './loan-terms.ts';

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
  for (const o of countries140) if (o.id !== id) a.push(`${id}.diplomacyShares.${o.id}`, `world.relations.${pairKey(id, o.id)}`, `world.agreements.${pairKey(id, o.id)}`);
  for (const what of researchKeys) for (const k of subBranchKeys) a.push(`${id}.research.${what}.${k}`);
  for (const r of resourceKeys) a.push(`${id}.extractionCapacity.${r}`);
  return a;
}

/** Every sanction, lifted ones too, that concerns this country as a member of its alliance of today or as the target. */
function sanctionAddresses(state: GameState, id: string): string[] {
  const keys = new Set(Object.keys(state.sanctions));
  for (const e of state.calcLog.entries) {
    if (e.rule === 'sanction' || e.rule === 'sanctionEnd') for (const ch of e.changes) keys.add(ch.address.slice('world.sanctions.'.length));
  }
  const c = state.countries.find((x) => x.data.id === id) as GameState['countries'][number];
  return [...keys].filter((k) => concerns(state, k, c)).sort().map((k) => `world.sanctions.${k}`);
}

/** Every membership in an alliance this country is or was in, the other members' too, the money and split of
 *  those alliances, the independence counters, and its own invitations, requests and waits. */
function allianceAddresses(state: GameState, id: string): string[] {
  const keys = new Set<string>();
  for (const a of state.alliances) for (const m of a.members) keys.add(`${m.countryId}.membership.${a.id}`);
  for (const k of Object.keys(state.invitations)) keys.add(`world.invitations.${k}`);
  for (const k of Object.keys(state.allianceWaits)) keys.add(`world.allianceWaits.${k}`);
  for (const e of state.calcLog.entries) if (e.rule.startsWith('alliance') || e.rule === 'loanDefault') for (const ch of e.changes) keys.add(ch.address);
  const all = [...keys].map((address) => ({ address, p: address.split('.') }));
  const own = new Set(all.filter(({ p }) => p[1] === 'membership' && p[0] === id).map(({ p }) => p[2]));
  const money = [...own].sort().flatMap((a) => [`alliance.${a}.budget`, ...(['shares', 'split'] as const).flatMap((what) => alliancePartKeys.map((k) => `alliance.${a}.${what}.${k}`)),
    ...(['diplomacyShares', 'scienceShares', 'independence'] as const).flatMap((what) => countries140.map((o) => `alliance.${a}.${what}.${o.id}`))]);
  return [...money, ...all.filter(({ p }) => p[0] !== 'alliance' && (p[1] === 'membership' ? own.has(p[2]) : (p[1] === 'invitations' || p[1] === 'allianceWaits') && p[2].split('|').includes(id))).map(({ address }) => address).sort()];
}

/** Every loan and offer that concerns this country or its alliance of today as lender or borrower, those that are over too. */
function loanAddresses(state: GameState, id: string): string[] {
  const keys = new Set(Object.keys(state.loans));
  for (const e of state.calcLog.entries) if (e.rule.startsWith('loan')) for (const ch of e.changes) if (ch.address.startsWith('world.loans.')) keys.add(ch.address.split('.')[2]);
  const own = state.countries.find((c) => c.data.id === id)?.allianceId ?? null;
  return [...keys].filter((k) => k.split('|').some((x) => x === id || (own !== null && x === allianceParty(own)))).sort().flatMap((k) => [`world.loans.${k}`, `world.loans.${k}.owed`, `world.loans.${k}.interest`]);
}

function isAccount(address: string): boolean {
  const p = address.split('.');
  if (p[0] === 'alliance') return p[2] === 'budget';
  return p[1] === 'money' || p[1] === 'debt' || p[1] === 'stocks' || p[1] === 'workers';
}

/** Values at the start of a turn: today's values with every move and change of that turn and later undone. */
function valuesAtStartOf(state: GameState, turn: number, addresses: string[]): Record<string, number> {
  const v: Record<string, number> = {};
  const gone = (a: string): boolean => a.startsWith('alliance.') && !state.alliances.some((x) => a.startsWith(`alliance.${x.id}.`)); // its money was paid out
  for (const a of addresses) v[a] = gone(a) ? 0 : isAccount(a) ? balance(state, a) : valueAt(state, a);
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

  const addresses = [...countryAddresses(countryId), ...sanctionAddresses(state, countryId), ...allianceAddresses(state, countryId), ...loanAddresses(state, countryId)];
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
  return { turn, countryId, threshold, significant, smallerChanges };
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
  if (r.smallerChanges > 0) lines.push(`Smaller changes: ${r.smallerChanges}`);
  return lines;
}
