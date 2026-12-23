// The money of an alliance (Phase 9 step 2, sections 11, 24 and 25; owner, 22 December 2026).
// Stage 2, after the taxes (contributionStage), then loans are paid and paid out (loans.ts, Phase 10 step 2), then the split, before the
// departments (allianceBudgetStage):
// - every member pays 25% (voluntary) or 50% (forced) of its national income (country.nationalIncome, without its reserve and without
//   contributions that came back). Budget efficiency takes nothing. A country that joins in stage 6 pays from the next turn;
// - the leader may change how the budget is split between diplomacy, science and the reserve; the shares stand until changed. A new
//   alliance starts with settings.allianceShares;
// - the whole budget, an old reserve and repaid loans included, but not this turn's interest, is split: alliance.split says what each part may still spend this turn. Inflation has
//   taken its part of the old reserve before the taxes (budget.ts).
// End of stage 8 (alliancePayoutStage; section 41 has the split of alliance income there):
// - real income of this turn (the reasons in realIncomeReasons in calclog.ts: the interest on its loans) is shared out equally;
// - all that is left except the reserve goes back in proportion to national income. That is no income (budget.ts).
// A member in default on a loan (Phase 10 step 3, section 33; owner, 23 December 2026) gets neither until its debt is paid: its income
// share and then its returned contribution go to its lender, the unpaid interest first (withhold). What is above the debt is paid as usual.
// - The lender is a country: it gets the money, even if it is in another alliance or in none.
// - The lender is this alliance: the other members get the money at once, the interest in equal parts, because it is income, and the
//   rest by national income, because it is not.
// Not in the concept:
// - members in default get nothing of what was withheld from others. If every member is in default, the leader gets it;
// - the same happens when a member is paid out in stage 6 (payOut);
// - both go only to members that paid this turn and are still members. Who leaves loses what it paid this turn; it stays in the budget.
//   Who is expelled gets its part of the whole budget at once (payOut), or a leader could profit from expelling a rich member; so do
//   the members that go free when the leader dissolves the alliance, a forced member that becomes independent, and its leader when it is the only one left;
// - a part = national income ÷ that of all members that paid this turn and are still members. If nobody has any (a world without
//   output), all members get the same, so that nothing is lost.
// The part for science pays members' scientists in stage 4 (alliance-science.ts), the part for diplomacy is spent in stage 6 (diplomacy.ts).
import { alliancePartKeys, type AlliancePartKey, type AllianceParts, type AllianceState, type GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate, contributionReason, contributionRule, incomeNotShared, incomeShareReason, incomeShareRule, incomeWithheldReason, loanRules, returnReason, returnRule, returnWithheldReason } from './calclog.ts';
import { forgetSets } from './independence.ts';
import { allianceParty, debtPaid, duePart, inDefault, openLoanOf, repayMoves } from './loan-terms.ts';
import { roundDown, splitAmount, unitOf } from './ledger.ts';

/** New standing shares, 0 to 1; a part that is not named keeps its share. */
export type AllianceShareOrder = Partial<AllianceParts>;

export interface AllianceShareResult {
  countryId: string;
  order: AllianceShareOrder;
  /** Why it was refused; empty when done. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** Shares may miss 1 by this much, because decimals are not exact. */
const tolerance = 1e-9;
const country = (state: GameState, id: string): CountryState => state.countries.find((c) => c.data.id === id) as CountryState;
const account = (a: AllianceState): string => `alliance.${a.id}.budget`;

/** Why these shares cannot stand, or ''. */
function sharesProblem(shares: Readonly<Record<string, number>>): string {
  let total = 0;
  for (const [k, v] of Object.entries(shares)) {
    if (!(alliancePartKeys as readonly string[]).includes(k)) return `unknown part of the budget: ${k}`;
    if (!(Number.isFinite(v) && v >= 0 && v <= 1)) return `the share of ${k} must be from 0 to 1: ${v}`;
    total += v;
  }
  return total > 1 + tolerance ? `the shares add up to more than 100%: ${Math.round(total * 10000) / 100}%` : '';
}

/** Why an order must be refused, or ''. */
export function allianceShareRefusal(state: GameState, id: string, order: AllianceShareOrder): string {
  const a = state.alliances.find((x) => x.id === country(state, id).allianceId);
  if (a === undefined) return 'it is in no alliance';
  if (a.leaderId !== id) return 'only the leader decides on the budget of the alliance';
  if (Object.keys(order).length === 0) return 'the order names no part of the budget';
  return sharesProblem({ ...a.shares, ...order });
}

/** Changes the standing shares, in full or not at all. One logged "allianceShares" calculation. */
function setAllianceShares(state: GameState, id: string, order: AllianceShareOrder): AllianceShareResult {
  const refusal = allianceShareRefusal(state, id, order);
  const inputs: Record<string, number> = {};
  for (const [k, v] of Object.entries(order)) if (Number.isFinite(v)) inputs[k] = v;
  const what = Object.entries(order).map(([k, v]) => `${k} ${v}`).join(', ');
  const a = state.alliances.find((x) => x.id === country(state, id).allianceId) as AllianceState;
  const e = calculate(state, { rule: 'allianceShares', section: '24', subject: id, inputs, result: { refused: refusal === '' ? 0 : 1 },
    note: refusal === '' ? `done: ${what}` : `refused: ${what}: ${refusal}`,
    sets: refusal !== '' ? [] : alliancePartKeys.filter((k) => order[k] !== undefined && order[k] !== a.shares[k])
      .map((k) => ({ address: `alliance.${a.id}.shares.${k}`, value: order[k] as number })) });
  return { countryId: id, order, refusal, calcId: e.id };
}

/** Every member pays its contribution. One logged "allianceContribution" calculation each. */
function contribute(state: GameState, a: AllianceState): void {
  for (const m of a.members) {
    const c = country(state, m.countryId);
    const share = state.settings.allianceContribution[m.type];
    if (!(share >= 0 && share <= 1)) throw new Error(`allianceContribution.${m.type} must be from 0 to 1: ${share}`);
    const paid = roundDown(c.nationalIncome * share, unitOf(state, 'money'));
    if (paid === 0) continue;
    calculate(state, { rule: contributionRule, section: '11', subject: m.countryId, inputs: { nationalIncome: c.nationalIncome, share }, result: { paid },
      moves: [{ from: `${m.countryId}.money`, to: account(a), amount: paid, reason: contributionReason }] });
  }
}

const splitSets = (a: AllianceState, to: AllianceParts): { address: string; value: number }[] =>
  alliancePartKeys.filter((k) => a.split[k] !== to[k]).map((k) => ({ address: `alliance.${a.id}.split.${k}`, value: to[k] }));

/** Splits the budget, except income that is shared out later, by the standing shares. One logged "allianceBudget" calculation. */
function splitAllianceBudget(state: GameState, a: AllianceState): void {
  const problem = sharesProblem(a.shares);
  if (problem !== '') throw new Error(`alliance ${a.id}: ${problem}`);
  const income = incomeNotShared(state, a.id);
  const available = a.budget - income;
  if (available === 0 && alliancePartKeys.every((k) => a.split[k] === 0)) return;
  const inputs: Record<string, number> = { available };
  if (income > 0) inputs.incomeToShare = income;
  const parts = {} as AllianceParts;
  let toReturn = available;
  for (const k of alliancePartKeys) {
    inputs[`${k}Share`] = a.shares[k];
    parts[k] = Math.min(toReturn, roundDown(available * a.shares[k], unitOf(state, 'money')));
    toReturn -= parts[k];
  }
  calculate(state, { rule: 'allianceBudget', section: '24', subject: `alliance.${a.id}`, inputs, result: { ...parts, toReturn }, sets: splitSets(a, parts) });
}

/** A leader's order for the split, or null; none until players and the AI exist. */
export type AllianceShareOrdersOf = (countryId: string) => AllianceShareOrder | null;

/** Stage 2, right after the taxes: every member of every alliance pays. Nothing is logged without alliances. */
export function contributionStage(state: GameState): void {
  for (const a of state.alliances) contribute(state, a);
}

/** Stage 2, after the loans and before the departments: the leaders' orders and the split. Nothing is logged without alliances or
 *  orders. */
export function allianceBudgetStage(state: GameState, ordersOf: AllianceShareOrdersOf = () => null): AllianceShareResult[] {
  const out: AllianceShareResult[] = [];
  for (const c of state.countries) {
    const order = ordersOf(c.data.id);
    if (order !== null) out.push(setAllianceShares(state, c.data.id, order));
  }
  for (const a of state.alliances) splitAllianceBudget(state, a);
  return out;
}

/** The members of today that paid this alliance this turn, from this turn's log. */
function contributors(state: GameState, a: AllianceState): CountryState[] {
  const moves = state.ledger.moves;
  const paid = new Set<string>();
  for (let i = moves.length - 1; i >= 0 && moves[i].turn === state.turn; i--) {
    if (moves[i].to === account(a) && moves[i].reason === contributionReason) paid.add(moves[i].from);
  }
  return a.members.filter((m) => paid.has(`${m.countryId}.money`)).map((m) => country(state, m.countryId));
}

interface Part { id: string; part: number }

/** Who gets what was withheld from the members in default: the others that paid this turn. */
function othersThan(state: GameState, a: AllianceState): CountryState[] {
  const pays = contributors(state, a).filter((c) => !inDefault(state, c.data.id));
  if (pays.length > 0) return pays;
  const rest = a.members.filter((m) => !inDefault(state, m.countryId)).map((m) => m.countryId);
  return (rest.length > 0 ? rest : [a.leaderId]).map((id) => country(state, id));
}

/** Takes from these parts what the members in default still owe and pays it to their lenders. One logged "loanWithheld" calculation
 *  each. What this alliance gets as the lender goes to the other members at once. Returns the parts that are left to pay. */
function withhold(state: GameState, a: AllianceState, parts: Part[], reason: string): Part[] {
  if (!parts.some((x) => x.part > 0 && inDefault(state, x.id))) return parts;
  const others = othersThan(state, a);
  const kept = { interest: 0, repaid: 0 };
  const out = parts.map(({ id, part }) => {
    const l = openLoanOf(state, id);
    if (part === 0 || l === null || l.status !== 4) return { id, part };
    const amount = Math.min(part, l.owed);
    const due = duePart(l, amount);
    calculate(state, { rule: loanRules.withheld, section: '33', subject: id, inputs: { part, owed: l.owed }, result: { ...due, stillOwed: l.owed - debtPaid(l, due.interest, due.repaid) },
      note: `${reason} by ${a.id}, for ${l.lender}`, moves: [{ from: account(a), to: `${id}.money`, amount, reason }, ...repayMoves(l, due.interest, due.repaid, true)] });
    if (l.lender === allianceParty(a.id)) { kept.interest += due.interest; kept.repaid += due.repaid; }
    return { id, part: part - amount };
  });
  const total = others.reduce((n, c) => n + c.nationalIncome, 0);
  const share = (amount: number, weight: (c: CountryState) => number, rule: string, why: string): void => {
    if (amount === 0) return;
    const each = splitAmount(amount, others.map(weight), unitOf(state, 'money'));
    calculate(state, { rule, section: '33', subject: `alliance.${a.id}`, inputs: { withheld: amount, members: others.length }, result: { returned: amount }, note: 'withheld from members in default',
      moves: others.map((c, i) => ({ from: account(a), to: `${c.data.id}.money`, amount: each[i], reason: why })).filter((m) => m.amount > 0) });
  };
  share(kept.interest, () => 1 / others.length, incomeShareRule, incomeShareReason);
  share(kept.repaid, (c) => (total === 0 ? 1 / others.length : c.nationalIncome / total), returnRule, returnReason);
  return out;
}

/** Shares out this turn's real income that is not shared out yet, equally to the money unit. */
function shareIncome(state: GameState, a: AllianceState): void {
  const income = incomeNotShared(state, a.id);
  const to = contributors(state, a);
  if (income === 0 || to.length === 0) return;
  const parts = splitAmount(income, to.map(() => 1 / to.length), unitOf(state, 'money'));
  const toPay = withhold(state, a, to.map((c, i) => ({ id: c.data.id, part: parts[i] })), incomeWithheldReason);
  calculate(state, { rule: incomeShareRule, section: '24', subject: `alliance.${a.id}`, inputs: { income, members: to.length }, result: { each: parts[parts.length - 1] },
    moves: toPay.map((x) => ({ from: account(a), to: `${x.id}.money`, amount: x.part, reason: incomeShareReason })).filter((m) => m.amount > 0) });
}

/** Each contributor's part of an amount, by national income; the same for every member if nobody has any. */
function partsOf(state: GameState, a: AllianceState, amount: number): Part[] {
  let to = contributors(state, a);
  let total = to.reduce((x, c) => x + c.nationalIncome, 0);
  const alike = total === 0;
  if (alike) {
    to = a.members.map((m) => country(state, m.countryId));
    total = to.length;
  }
  const parts = splitAmount(amount, to.map((c) => (alike ? 1 : c.nationalIncome) / total), unitOf(state, 'money'));
  return to.map((c, i) => ({ id: c.data.id, part: parts[i] }));
}

/** Pays these members their part of the amount. One logged "allianceReturn" calculation, which also sets what the split has left. */
function giveBack(state: GameState, a: AllianceState, amount: number, members: readonly string[], left: (returned: number) => AllianceParts, note: string): void {
  const { budget } = a;
  const due = amount === 0 ? [] : partsOf(state, a, amount).filter((x) => x.part > 0 && members.includes(x.id));
  const sum = (of: Part[]): number => of.reduce((x, p) => x + p.part, 0);
  const sets = splitSets(a, left(sum(due))); // withheld money leaves the budget too
  const paid = withhold(state, a, due, returnWithheldReason).filter((x) => x.part > 0);
  const returned = sum(paid);
  if (returned === 0 && sets.length === 0) return;
  calculate(state, { rule: returnRule, section: '24', subject: `alliance.${a.id}`, inputs: { budget, shared: amount }, result: { returned }, note,
    moves: paid.map((x) => ({ from: account(a), to: `${x.id}.money`, amount: x.part, reason: returnReason })), sets });
}

/** These members get their part of the whole budget now, because they are about to be expelled or go free (alliances.ts). What the
 *  split has left shrinks with the budget. */
export function payOut(state: GameState, a: AllianceState, members: readonly string[]): void {
  shareIncome(state, a);
  const before = a.budget;
  if (before === 0) return;
  giveBack(state, a, before, members, (returned) => {
    const out = {} as AllianceParts;
    for (const k of alliancePartKeys) out[k] = roundDown((a.split[k] * (before - returned)) / before, unitOf(state, 'money'));
    return out;
  }, `paid out at once to ${members.join(', ')}`);
}

/** What makes an alliance's own values 0 before it is gone. */
export function zeroParts(a: AllianceState): { address: string; value: number }[] {
  return [...(['shares', 'split'] as const).flatMap((what) => alliancePartKeys.filter((k: AlliancePartKey) => a[what][k] !== 0).map((k) => ({ address: `alliance.${a.id}.${what}.${k}`, value: 0 }))),
    ...(['diplomacyShares', 'scienceShares', 'topUp'] as const).flatMap((what) => Object.keys(a[what]).map((k) => ({ address: `alliance.${a.id}.${what}.${k}`, value: 0 }))),
    ...forgetSets(a, [])];
}

/** End of stage 8: the income shares, then everything except the reserve goes back. */
export function alliancePayoutStage(state: GameState): void {
  for (const a of state.alliances) {
    shareIncome(state, a);
    const reserve = Math.min(a.budget, a.split.reserve);
    giveBack(state, a, a.budget - reserve, a.members.map((m) => m.countryId), () => ({ diplomacy: 0, science: 0, reserve }), 'what the alliance did not spend');
  }
}
