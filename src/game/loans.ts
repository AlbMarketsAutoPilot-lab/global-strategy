// Loans between two countries (Phase 10, sections 11, 30, 31, 35 and 35.4; owner, 23 December 2026). Terms in loan-terms.ts.
// Stage 6, last (loanStage): one country offers a loan or asks for one, the other accepts or refuses. Only the amount is chosen: at
// most settings.loans.highestShare of the borrower's latest GDP. One open loan per country.
// Stage 2, after the taxes and before the departments (loanPaymentStage): instalments, early repayments, then the loans
// agreed last turn are paid out. So the first instalment comes one turn after the payout. Budget efficiency takes nothing.
// A loan comes before everything else in the budget. A borrower that cannot pay the full instalment pays everything it has, the rest stays
// owed and the interest goes on (section 31). That is a missed instalment: a clear warning in the log and the yearly report. After
// settings.loans.absorbAfter of them in a row the lender absorbs the borrower at the end of the turn (absorbStage in conquest.ts).
// A conqueror takes over the debts of the conquered country (Phase 12 step 7, section 35.3; owner, 24 December 2026) and can so have several:
// - each is paid by its own terms, the oldest first; what is left of the money pays the next one. The same for early repayments;
// - until all are repaid it can neither borrow nor lend.
// Relations, sanctions and wars do not matter (section 35.1).
// Not in the concept:
// - lender and borrower are land or sea neighbours;
// - a country with an open loan cannot lend. One that has lent can still borrow;
// - a lender can promise at most its national income of this turn, open offers included. If it does not have the full amount when the
//   loan is paid out, the loan lapses;
// - in stage 6 in this order: offers taken back, refusals, acceptances (the oldest offer first), new offers and requests, answers of
//   the countries without their own orders, which refuse everything, and offers that nobody answered in settings.loans.offerTurns turns;
// - one open offer between two countries;
// - an early repayment has no penalty. The instalment stays the same and the loan ends sooner;
// - money that arrives in one of the three parts of stage 2 does not count for the payments of the same part, so the order of the
//   countries does not matter;
// - one full instalment sets the count of missed ones back to 0; the instalments missed before are not asked for at once, the loan
//   runs longer.
import type { GameState, Loan } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { calculate, loanRules } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { heirOf } from './conquest-terms.ts';
import { earlyPayment, instalmentOf, keyOf, loanAddress, loanKey, loansOf, openLoanOf, paymentOf, payoutMoves, repayMoves } from './loan-terms.ts';
import { countryOf } from './trade.ts';

/** One country's orders of a turn; other countries by id. */
export interface LoanOrder {
  /** Takes back its own offers or requests to these countries. */
  withdraw?: readonly string[];
  refuse?: readonly string[];
  accept?: readonly string[];
  offer?: readonly { to: string; amount: number }[];
  ask?: readonly { from: string; amount: number }[];
}
type Answer = 'withdraw' | 'refuse' | 'accept';

/** What happened to one part of an order, or the answer of a country without orders. */
export interface LoanResult {
  countryId: string;
  what: Answer | 'offer' | 'ask' | 'repay';
  /** The other country; empty when a refused repayment has no loan. */
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function checkLoanSettings(s: Settings): void {
  const { rate, turns, highestShare, offerTurns, absorbAfter } = s.loans;
  if (!(Number.isFinite(rate) && rate > 0)) throw new Error(`loans.rate must be a number above 0: ${rate}`);
  if (!(Number.isSafeInteger(turns) && turns >= 1)) throw new Error(`loans.turns must be a whole number, 1 or more: ${turns}`);
  if (!(Number.isFinite(highestShare) && highestShare >= 0)) throw new Error(`loans.highestShare must be a number, 0 or more: ${highestShare}`);
  if (!(Number.isSafeInteger(offerTurns) && offerTurns >= 0)) throw new Error(`loans.offerTurns must be a whole number, 0 or more: ${offerTurns}`);
  if (!(Number.isSafeInteger(absorbAfter) && absorbAfter >= 1)) throw new Error(`loans.absorbAfter must be a whole number, 1 or more: ${absorbAfter}`);
}

const all = (state: GameState): Loan[] => Object.values(state.loans);
const country = (state: GameState, id: string): CountryState => countryOf(state, id) as CountryState;

/** The open offer or request between these two, whoever made it, or null. */
const openOffer = (state: GameState, a: string, b: string): Loan | null =>
  [state.loans[loanKey(a, b)], state.loans[loanKey(b, a)]].find((l) => l?.status === 1) ?? null;

/** The largest loan this country may take now. */
export const highestLoan = (state: GameState, c: CountryState): number => roundDown(c.gdp * state.settings.loans.highestShare, unitOf(state, 'money'));

/** What a lender can still promise: its national income less what it has agreed to and offered. */
export function lendingLeft(state: GameState, c: CountryState): number {
  let n = c.nationalIncome;
  for (const l of all(state)) if (l.lender === c.data.id && (l.status === 2 || (l.status === 1 && l.offeredBy === c.data.id))) n -= l.amount;
  return Math.max(0, n);
}

/** Why these two cannot agree on this loan now, or ''. */
function loanProblem(state: GameState, lenderId: string, borrowerId: string, amount: number): string {
  const [lender, borrower] = [country(state, lenderId), country(state, borrowerId)];
  if (openLoanOf(state, borrowerId) !== null) return `${borrowerId} already has a loan`;
  if (openLoanOf(state, lenderId) !== null) return `${lenderId} has an open loan and cannot lend`;
  if (![...lender.landNeighbours, ...lender.seaNeighbours].some((n) => n.id === borrowerId)) return `${lenderId} and ${borrowerId} are not neighbours`;
  const unit = unitOf(state, 'money');
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount % unit !== 0) return `the amount must be more than 0 and a whole multiple of ${unit}: ${String(amount)}`;
  const highest = highestLoan(state, borrower);
  return amount > highest ? `more than ${borrowerId} may borrow, ${highest}` : '';
}

/** Why the lender cannot promise this amount, or ''. */
function promiseProblem(state: GameState, lenderId: string, amount: number): string {
  const left = lendingLeft(state, country(state, lenderId));
  return amount > left ? `more than ${lenderId} can still promise of its national income, ${left}` : '';
}

/** Why an offer or a request must be refused, or ''. */
export function offerRefusal(state: GameState, id: string, what: 'offer' | 'ask', other: string, amount: number): string {
  if (other === id) return 'a country cannot make a loan with itself';
  if (countryOf(state, other) === null) return `unknown country: ${String(other)}`;
  const open = openOffer(state, id, other);
  if (open !== null) return `there is already an open offer or request between the two, by ${open.offeredBy}`;
  const [lender, borrower] = what === 'offer' ? [id, other] : [other, id];
  return loanProblem(state, lender, borrower, amount) || (what === 'offer' ? promiseProblem(state, id, amount) : '');
}

/** Why a country cannot take back, refuse or accept what is open with this other country, or ''. */
export function answerRefusal(state: GameState, id: string, what: Answer, other: string): string {
  const l = openOffer(state, id, other);
  if (l === null) return `there is no open offer or request between it and ${String(other)}`;
  if (what === 'withdraw') return l.offeredBy === id ? '' : `${other} made it: refuse it instead`;
  if (l.offeredBy === id) return 'a country cannot answer its own offer';
  if (what === 'refuse') return '';
  return loanProblem(state, l.lender, l.borrower, l.amount) || (l.lender === id ? promiseProblem(state, id, l.amount) : '');
}

/** The loan in words, for the log. */
const terms = (l: Loan): string => `${l.lender} lends ${l.amount} to ${l.borrower}`;

/** An order that is refused. One logged "loanOrder" calculation. */
function refused(state: GameState, id: string, what: LoanResult['what'], other: string, order: string, refusal: string): LoanResult {
  const e = calculate(state, { rule: 'loanOrder', section: '30', subject: id, inputs: {}, result: { refused: 1 }, note: `refused: ${what} ${order}: ${refusal}` });
  return { countryId: id, what, with: other, refusal, calcId: e.id };
}

/** Makes one offer or request, or refuses it. One logged "loanOffer" calculation. */
function propose(state: GameState, id: string, what: 'offer' | 'ask', other: string, amount: number): LoanResult {
  const refusal = offerRefusal(state, id, what, other, amount);
  if (refusal !== '') return refused(state, id, what, other, `${String(amount)}, ${String(other)}`, refusal);
  const [lender, borrower] = what === 'offer' ? [id, other] : [other, id];
  const l: Loan = { lender, borrower, amount, offeredBy: id, offeredTurn: state.turn, status: 0, owed: 0, interest: 0, missed: 0 }; // 0 until the calculation opens it
  state.loans[loanKey(lender, borrower)] = l;
  const e = calculate(state, { rule: 'loanOffer', section: '30', subject: id, inputs: { amount, borrowerGdp: country(state, borrower).gdp },
    result: { highest: highestLoan(state, country(state, borrower)), instalment: instalmentOf(amount, state.settings) },
    note: `${what === 'offer' ? 'offered' : 'asked for'}: ${terms(l)}`, sets: [{ address: loanAddress(state, l), value: 1 }] });
  return { countryId: id, what, with: other, refusal: '', calcId: e.id };
}

const answerWords = { withdraw: 'taken back', refuse: 'not accepted', accept: 'agreed' } as const;

/** One answer: one logged "loanAnswer" calculation. `why` = the reason of a country without its own orders. */
function answer(state: GameState, id: string, what: Answer, other: string, why = ''): LoanResult {
  const refusal = answerRefusal(state, id, what, other);
  if (refusal !== '') return refused(state, id, what, other, String(other), refusal);
  const l = openOffer(state, id, other) as Loan;
  const e = calculate(state, { rule: 'loanAnswer', section: '30', subject: id, inputs: { amount: l.amount, offeredTurn: l.offeredTurn }, result: { agreed: what === 'accept' ? 1 : 0 },
    note: `${answerWords[what]}: ${terms(l)}${why === '' ? '' : `: ${why}`}`, sets: [{ address: loanAddress(state, l), value: what === 'accept' ? 2 : 0 }] });
  return { countryId: id, what, with: other, refusal: '', calcId: e.id };
}

/** A country's orders, an empty order included, or null = it has none and refuses everything; null for all until players and the AI
 *  exist. */
export type LoanOrdersOf = (countryId: string) => LoanOrder | null;

/** Stage 6, last: offers, requests and answers. Nothing is logged without orders. */
export function loanStage(state: GameState, ordersOf: LoanOrdersOf = () => null): LoanResult[] {
  checkLoanSettings(state.settings);
  const out: LoanResult[] = [];
  const own = new Map<string, LoanOrder>();
  for (const c of state.countries) {
    const o = ordersOf(c.data.id);
    if (o !== null) own.set(c.data.id, o);
  }
  for (const what of ['withdraw', 'refuse'] as const) for (const [id, o] of own) for (const w of o[what] ?? []) out.push(answer(state, id, what, w));
  const accepts: { id: string; w: string; turn: number }[] = [];
  for (const [id, o] of own) for (const w of o.accept ?? []) accepts.push({ id, w, turn: openOffer(state, id, w)?.offeredTurn ?? state.turn });
  accepts.sort((a, b) => a.turn - b.turn); // equal ones stay in the countries' order
  for (const { id, w } of accepts) out.push(answer(state, id, 'accept', w));
  for (const [id, o] of own) {
    for (const x of o.offer ?? []) out.push(propose(state, id, 'offer', x.to, x.amount));
    for (const x of o.ask ?? []) out.push(propose(state, id, 'ask', x.from, x.amount));
  }
  for (const l of all(state)) {
    if (l.status !== 1) continue;
    const by = l.offeredBy === l.lender ? l.borrower : l.lender;
    if (!own.has(by)) out.push(answer(state, by, 'refuse', l.offeredBy, 'it neither lends nor borrows without its own orders'));
    else if (state.turn >= l.offeredTurn + state.settings.loans.offerTurns) {
      calculate(state, { rule: 'loanLapse', section: '30', subject: l.offeredBy, inputs: { amount: l.amount, offeredTurn: l.offeredTurn }, result: { lapsed: 1 },
        note: `nobody answered: ${terms(l)}`, sets: [{ address: loanAddress(state, l), value: 0 }] });
    }
  }
  return out;
}

/** Every country's money now; what arrives later in the same part of the stage does not count. */
const moneyNow = (state: GameState): Map<string, number> => new Map(state.countries.map((c) => [c.data.id, c.money]));

/** The instalments of this turn. Returns the countries that missed theirs. */
function instalments(state: GameState): Set<string> {
  const missed = new Set<string>();
  const has = moneyNow(state);
  for (const l of all(state).sort((a, b) => a.offeredTurn - b.offeredTurn)) {
    if (l.status !== 3) continue;
    const money = has.get(l.borrower) as number;
    const p = paymentOf(l, state.settings, money);
    has.set(l.borrower, money - p.interest - p.repaid);
    const loan = keyOf(state, l);
    const short = p.interest + p.repaid < p.due;
    const inputs = { owed: l.owed, rate: state.settings.loans.rate, instalment: instalmentOf(l.amount, state.settings), money, ...(l.interest > 0 ? { unpaidInterest: l.interest } : {}) };
    const result = { interest: p.interest, repaid: p.repaid, stillOwed: l.owed + p.accrued - p.interest - p.repaid };
    if (short) {
      missed.add(l.borrower);
      const n = l.missed + 1;
      const last = state.settings.loans.absorbAfter;
      const warning = n < last ? `warning ${n} of ${last}: after ${last} missed instalments in a row ${l.lender} absorbs ${l.borrower}`
        : `${n} missed instalments in a row to ${l.lender}: ${l.borrower} is absorbed at the end of the turn`;
      calculate(state, { rule: loanRules.missed, loan, section: '31', subject: l.borrower, inputs, result: { due: p.due, ...result, missed: n, absorbed: n < last ? 0 : 1 }, note: warning, moves: repayMoves(l, p) });
      continue;
    }
    calculate(state, { rule: loanRules.instalment, loan, section: '35.4', subject: l.borrower, inputs, result, note: `to ${l.lender}`, moves: repayMoves(l, p) });
  }
  return missed;
}

/** Why this early repayment must be refused, or ''. */
function repayProblem(state: GameState, id: string, amount: number, money: number, missed: boolean): string {
  const loans = loansOf(state, id);
  const running = loans.filter((l) => l.status === 3);
  if (running.length === 0) return loans.length === 0 ? 'it has no loan' : 'its loan is not paid out yet';
  if (missed) return 'it could not pay the full instalment of this turn';
  const unit = unitOf(state, 'money');
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount % unit !== 0) return `the amount must be more than 0 and a whole multiple of ${unit}: ${String(amount)}`;
  return Math.min(amount, running.reduce((n, l) => n + l.owed, 0)) > money ? `not enough money: it has ${money}` : '';
}

/** How much a country wants to repay early this turn, beside its instalment, or null. More than it owes = everything. */
export type RepayOrdersOf = (countryId: string) => number | null;

/** Stage 2, after the taxes and before the departments: instalments, early repayments, new loans. Nothing is logged without
 *  loans or orders. Returns what happened to the orders for early repayment. */
export function loanPaymentStage(state: GameState, ordersOf: RepayOrdersOf = () => null): LoanResult[] {
  checkLoanSettings(state.settings);
  const missed = instalments(state);
  const out: LoanResult[] = [];
  let has = moneyNow(state);
  for (const c of state.countries) {
    const id = c.data.id;
    const amount = ordersOf(id);
    if (amount === null) continue;
    const refusal = repayProblem(state, id, amount, has.get(id) as number, missed.has(id));
    if (refusal !== '') { out.push(refused(state, id, 'repay', openLoanOf(state, id)?.lender ?? '', String(amount), refusal)); continue; }
    let left = amount;
    for (const l of loansOf(state, id)) {
      if (l.status !== 3 || left === 0) continue;
      const repaid = Math.min(left, l.owed);
      const p = earlyPayment(l, repaid);
      const e = calculate(state, { rule: loanRules.repayment, loan: keyOf(state, l), section: '35.4', subject: id, inputs: { order: left, owed: l.owed }, result: { ...(p.interest > 0 ? { interest: p.interest } : {}), repaid: p.repaid, stillOwed: l.owed - repaid },
        note: `early, to ${l.lender}`, moves: repayMoves(l, p) });
      left -= repaid;
      out.push({ countryId: id, what: 'repay', with: l.lender, refusal: '', calcId: e.id });
    }
  }
  has = moneyNow(state);
  for (const l of all(state)) {
    if (l.status !== 2) continue;
    const money = has.get(l.lender) as number;
    if (money < l.amount) {
      calculate(state, { rule: 'loanLapse', section: '30', subject: l.borrower, inputs: { amount: l.amount, lenderMoney: money }, result: { lapsed: 1 },
        note: `${l.lender} no longer has the money: ${terms(l)}`, sets: [{ address: loanAddress(state, l), value: 0 }] });
      continue;
    }
    has.set(l.lender, money - l.amount);
    calculate(state, { rule: loanRules.payout, loan: keyOf(state, l), section: '35.4', subject: l.borrower, inputs: { amount: l.amount, rate: state.settings.loans.rate, turns: state.settings.loans.turns, lenderMoney: money },
      result: { instalment: instalmentOf(l.amount, state.settings) }, note: terms(l), moves: payoutMoves(l) });
  }
  return out;
}

/** Checks at the end of every turn that each country's debt is exactly what it still owes on its loan, and that nobody has two of
 *  its own making. Returns the problems found. */
export function checkLoans(state: GameState): string[] {
  const problems: string[] = [];
  const owed = new Map<string, number>();
  const borrowed = new Set<string>();
  for (const [key, l] of Object.entries(state.loans)) {
    const [lender, borrower, freed] = key.split('|'); // the two that made it; a conqueror takes the place of either, and keeps it when that country is free again
    if (freed !== undefined ? countryOf(state, l.lender) === null || countryOf(state, l.borrower) === null || l.lender === l.borrower : heirOf(state, lender) !== l.lender || heirOf(state, borrower) !== l.borrower) problems.push(`The loan ${key} is between ${l.lender} and ${l.borrower}`);
    const right = l.status === 3 ? l.owed > 0 && l.interest >= 0 && l.interest <= l.owed && l.owed - l.interest <= l.amount && l.missed >= 0
      : (l.status === 1 || l.status === 2) && l.owed === 0 && l.interest === 0 && l.missed === 0;
    if (!right) problems.push(`The loan ${key} has the status ${l.status}, ${l.owed} of ${l.amount} is owed, ${l.interest} of it interest, and ${l.missed} instalments are missed`);
    if (l.status < 2) continue;
    if (freed === undefined && borrowed.has(borrower)) problems.push(`${borrower} has more than one loan`);
    if (freed === undefined) borrowed.add(borrower);
    owed.set(l.borrower, (owed.get(l.borrower) ?? 0) + l.owed);
  }
  for (const c of state.countries) {
    const want = owed.get(c.data.id) ?? 0;
    if (c.debt !== want) problems.push(`${c.data.id} has a debt of ${c.debt}, but its loans add up to ${want}`);
  }
  return problems;
}
