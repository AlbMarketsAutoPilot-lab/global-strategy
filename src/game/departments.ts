// Departments (Phase 6 step 3, sections 9, 10 and 11; owner, 22 December 2026). Stage 2, right after the taxes:
// - the available money (tax + reserve, the whole national account) is split by the country's standing shares, rounded down;
//   what is not shared out stays in the reserve;
// - the money stays in the one account <country>.money. country.budget.<department> is what that department may still spend
//   this turn. Every payment from a country's money names its department and lowers that number; calclog.ts refuses a
//   payment without a department or above what it has left. So what is not spent is reserve and is split again next turn;
// - resource sales and tourist fees come in after the split, so they are shared out next turn.
// One order per country and turn may change the shares; they stand until changed. Economy pays public investment, mines and
// purchases; education pays student places (education.ts); science pays scientists (science.ts) and
// diplomacy other countries (diplomacy.ts), and what these two do not spend is reserve; what health, infrastructure and education still have at the end of
// the turn is spent in stage 9 (services.ts).
// A member of an alliance funds no diplomacy, its alliance does (Phase 9 step 3, section 50). Its standing shares stay as they are, but
// the split gives diplomacy nothing and raises the others in proportion (not in the concept), so the share works again from the first
// split after it has left. A country that joins in stage 6 still spends that turn's diplomacy money, for its new side (diplomacy.ts).
// Budget efficiency: public investment pays the order's amount and the sector gets amount × efficiency; mines are ordered in
// units, so they cost their price ÷ efficiency. Purchases from other countries are not reduced.
import type { GameState } from './state.ts';
import { departmentKeys, type CountryState, type DepartmentKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';

/** Departments of section 11 that do not exist yet, and what opens them. */
export const closedDepartments: Readonly<Record<string, string>> = {
  defence: 'the military phase', culture: 'the culture phase', spying: 'the spying phase',
};

/** New standing shares, 0 to 1; a department that is not named keeps its share. */
export type ShareOrder = Partial<Record<DepartmentKey, number>>;

/** What happened to one country's order. */
export interface ShareResult {
  countryId: string;
  order: ShareOrder;
  done: boolean;
  /** Why it was refused; empty when done. */
  reason: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Shares may miss 1 by this much, because decimals such as 0.4 + 0.25 + 0.2 + 0.15 are not exact. */
const tolerance = 1e-9;

const isDepartment = (k: string): k is DepartmentKey => (departmentKeys as readonly string[]).includes(k);

/** Why these shares cannot stand, or ''. */
function sharesProblem(shares: Readonly<Record<string, number>>): string {
  let total = 0;
  for (const k of Object.keys(shares)) {
    const v = shares[k];
    if (Object.hasOwn(closedDepartments, k)) return `${k} is not open until ${closedDepartments[k]}`;
    if (!isDepartment(k)) return `unknown department: ${k}`;
    if (!(Number.isFinite(v) && v >= 0 && v <= 1)) return `the share of ${k} must be from 0 to 1: ${v}`;
    total += v;
  }
  return total > 1 + tolerance ? `the shares add up to more than 100%: ${Math.round(total * 10000) / 100}%` : '';
}

/** Why an order must be refused, or '' if it may be carried out. */
export function shareRefusal(c: CountryState, order: ShareOrder): string {
  if (Object.keys(order).length === 0) return 'the order names no department';
  return sharesProblem({ ...c.departmentShares, ...order });
}

/** Changes a country's standing shares, in full or not at all. One logged "departmentShares" calculation. */
export function setShares(state: GameState, c: CountryState, order: ShareOrder): ShareResult {
  const id = c.data.id;
  const reason = shareRefusal(c, order);
  const inputs: Record<string, number> = {};
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) inputs[k] = v;
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const e = calculate(state, { rule: 'departmentShares', section: '9', subject: id, inputs, result: { refused: reason === '' ? 0 : 1 },
    note: reason === '' ? `done: ${what}` : `refused: ${what}: ${reason}`,
    sets: reason !== '' ? [] : departmentKeys.filter((k) => order[k] !== undefined && order[k] !== c.departmentShares[k])
      .map((k) => ({ address: `${id}.departmentShares.${k}`, value: order[k] as number })) });
  return { countryId: id, order, done: reason === '', reason, calcId: e.id };
}

/** The shares the split uses: the standing ones, or without diplomacy for a member of an alliance. */
export function sharesInUse(c: CountryState): Record<DepartmentKey, number> {
  const out = { ...c.departmentShares };
  if (c.allianceId === null || out.diplomacy === 0) return out;
  let total = 0;
  for (const k of departmentKeys) total += out[k];
  const others = total - out.diplomacy;
  for (const k of departmentKeys) if (k !== 'diplomacy' && others > 0) out[k] *= total / others;
  out.diplomacy = 0;
  return out;
}

/** Splits the money a country has now between its departments. One logged "departmentBudget" calculation, whose changes also
 *  show what each department left unspent last turn. */
function splitBudget(state: GameState, c: CountryState): void {
  const id = c.data.id;
  if (c.money === 0 && departmentKeys.every((k) => c.budget[k] === 0)) return;
  const problem = sharesProblem(c.departmentShares);
  if (problem !== '') throw new Error(`${id}: ${problem}`);
  const unit = unitOf(state, 'money');
  const shares = sharesInUse(c);
  const inputs: Record<string, number> = { available: c.money, ...(shares.diplomacy === c.departmentShares.diplomacy ? {} : { diplomacyShareOfAllianceMember: c.departmentShares.diplomacy }) };
  const result: Record<string, number> = {};
  let reserve = c.money;
  for (const k of departmentKeys) {
    const amount = Math.min(reserve, roundDown(c.money * shares[k], unit));
    inputs[`${k}Share`] = shares[k];
    result[k] = amount;
    reserve -= amount;
  }
  result.reserve = reserve;
  calculate(state, { rule: 'departmentBudget', section: '11', subject: id, inputs, result,
    sets: departmentKeys.filter((k) => result[k] !== c.budget[k]).map((k) => ({ address: `${id}.budget.${k}`, value: result[k] })) });
}

/** A new order for the shares per country, or null; none until players and the AI exist. */
export type ShareOrdersOf = (countryId: string) => ShareOrder | null;

/** Stage 2, after the taxes: each country's order for its shares, then the split. */
export function departmentStage(state: GameState, ordersOf: ShareOrdersOf = () => null): ShareResult[] {
  const out: ShareResult[] = [];
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) out.push(setShares(state, c, order));
    splitBudget(state, c);
  }
  return out;
}
