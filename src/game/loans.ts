// Loans from countries and alliances (Phase 10 steps 1 to 3, sections 11, 24, 30, 35 and 35.4; owner, 23 December 2026). Terms in
// loan-terms.ts. The borrower is always a country; the lender is a country in no alliance, or an alliance, written "alliance:<id>".
// Stage 6, last (loanStage): one side offers a loan or asks for one, the other accepts or refuses. Only the amount is chosen: at
// most settings.loans.highestShare of the borrower's latest GDP. One open loan per country.
// Stage 2, after the contributions and before alliances and departments split their money (loanPaymentStage): instalments, early repayments, then the loans
// agreed last turn are paid out. So the first instalment comes one turn after the payout. Budget efficiency takes nothing.
// Relations, sanctions and wars do not matter (section 35.1).
// An alliance lends to its own members and to countries in no alliance that border a member; its leader decides. Repaid money comes
// back into its budget. The interest does too, but is not lent or split: the members share it equally at the end of stage 8
// (alliance-budget.ts).
// Not in the concept:
// - two countries are land or sea neighbours, and neither is in an alliance when they agree. A country that joins one later keeps the
//   loans it gave; a borrower can join only its lender's alliance (alliances.ts);
// - in the orders the borrower names the alliance, not its leader. What a leader offers or answers as a lender is always for its
//   alliance, and a leader cannot borrow;
// - a country with an open loan cannot lend. One that has lent can still borrow;
// - a country can promise at most its national income of this turn, an alliance what its members of today would contribute from theirs,
//   and the reserve of this turn; open offers included. If a lender does not have the full amount when the
//   loan is paid out, the loan lapses;
// - in stage 6 in this order: offers taken back, refusals, acceptances (the oldest offer first), new offers and requests, answers of
//   the countries without their own orders, which refuse everything, and offers that nobody answered in settings.loans.offerTurns turns; before all this, the offers of alliances that are gone end;
// - one open offer between two countries;
// - an early repayment has no penalty. The instalment stays the same and the loan ends sooner;
// - money that arrives in one of the three parts of stage 2 does not count for the payments of the same part, so the order of the
//   countries does not matter;
// - a missed instalment takes nothing here; it is a default in stage 5 of the same turn (defaults.ts). Then there are no more
//   instalments, but the borrower can pay beside them from the next turn on, the unpaid interest first.
import type { AllianceState, GameState, Loan } from './state.ts';
import type { Settings } from './settings.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceOf, bordersAlliance } from './alliances.ts';
import { calculate, incomeNotShared, loanRules, missedRule, missedThisTurn } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { allianceNamed, allianceParty, debtPaid, duePart, instalmentOf, interestOf, isAllianceParty, loanAddress, loanKey, openLoanOf, paymentOf, payoutMoves, repayMoves } from './loan-terms.ts';
import { countryOf } from './trade.ts';

/** One country's orders of a turn; other countries by id, an alliance that lends as "alliance:<id>". A leader's offers and its answers
 *  to requests are its alliance's. */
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
  /** The other country or alliance; empty when a refused repayment has no loan. */
  with: string;
  /** Why the order was refused; empty when it was carried out. */
  refusal: string;
  /** The calculation-log entry that records it. */
  calcId: number;
}

function checkLoanSettings(s: Settings): void {
  const { rate, turns, highestShare, offerTurns } = s.loans;
  if (!(Number.isFinite(rate) && rate > 0)) throw new Error(`loans.rate must be a number above 0: ${rate}`);
  if (!(Number.isSafeInteger(turns) && turns >= 1)) throw new Error(`loans.turns must be a whole number, 1 or more: ${turns}`);
  if (!(Number.isFinite(highestShare) && highestShare >= 0)) throw new Error(`loans.highestShare must be a number, 0 or more: ${highestShare}`);
  if (!(Number.isSafeInteger(offerTurns) && offerTurns >= 0)) throw new Error(`loans.offerTurns must be a whole number, 0 or more: ${offerTurns}`);
}

const all = (state: GameState): Loan[] => Object.values(state.loans);
const country = (state: GameState, id: string): CountryState => countryOf(state, id) as CountryState;

/** For whom a country lends: its alliance if it leads one, else itself. */
export function lenderFor(state: GameState, id: string): string {
  const a = allianceOf(state, country(state, id));
  return a !== null && a.leaderId === id ? allianceParty(a.id) : id;
}

/** Who gives the orders of this lender or borrower: the leader of an alliance, which must exist. */
const decides = (state: GameState, party: string): string => (isAllianceParty(party) ? (allianceNamed(state, party) as AllianceState).leaderId : party);

/** The open offer or request between a country, or the alliance it leads, and this other country or alliance, whoever made it, or null. */
function openOffer(state: GameState, id: string, other: string): Loan | null {
  const found = [state.loans[loanKey(lenderFor(state, id), other)], state.loans[loanKey(id, other)], state.loans[loanKey(other, id)]];
  return found.find((l) => l?.status === 1) ?? null;
}

/** Whether this country, or the alliance it leads, made the offer or request. */
const isOwn = (state: GameState, id: string, l: Loan): boolean => l.offeredBy === id || l.offeredBy === lenderFor(state, id);

/** The largest loan this country may take now. */
export const highestLoan = (state: GameState, c: CountryState): number => roundDown(c.gdp * state.settings.loans.highestShare, unitOf(state, 'money'));

/** What a lender can count on next turn: a country its national income; an alliance the contributions of today's members, as if they
 *  paid them now, and its reserve of this turn. */
function lendingBase(state: GameState, lender: string): number {
  const a = allianceNamed(state, lender);
  if (a === null) return country(state, lender).nationalIncome;
  let n = a.split.reserve;
  for (const m of a.members) n += roundDown(country(state, m.countryId).nationalIncome * state.settings.allianceContribution[m.type], unitOf(state, 'money'));
  return n;
}

/** What a lender, a country or "alliance:<id>", can still promise: the above less what it has agreed to and offered. */
export function lendingLeft(state: GameState, lender: string): number {
  let n = lendingBase(state, lender);
  for (const l of all(state)) if (l.lender === lender && (l.status === 2 || (l.status === 1 && l.offeredBy === lender))) n -= l.amount;
  return Math.max(0, n);
}

/** Why these two cannot have a loan because of who they are, or ''. */
function partiesProblem(state: GameState, lenderId: string, borrower: CountryState): string {
  const borrowerId = borrower.data.id;
  const own = allianceOf(state, borrower);
  if (own !== null && own.leaderId === borrowerId) return `${borrowerId} leads an alliance and cannot borrow`;
  const alliance = allianceNamed(state, lenderId);
  const lender = country(state, alliance === null ? lenderId : alliance.leaderId);
  if (alliance === null && lender.allianceId !== null) return `${lenderId} is in an alliance and does not lend by itself`;
  if (own !== null && own !== alliance) return `${borrowerId} is in an alliance and can borrow only from it`;
  if (openLoanOf(state, borrowerId) !== null) return `${borrowerId} already has a loan`;
  if (alliance === null && openLoanOf(state, lenderId) !== null) return `${lenderId} has an open loan and cannot lend`;
  if (own !== null || bordersAlliance(state, lender, borrowerId)) return '';
  return alliance === null ? `${lenderId} and ${borrowerId} are not neighbours` : `${borrowerId} borders no member of ${lenderId}`;
}

/** Why these two cannot agree on this loan now, or ''. */
function loanProblem(state: GameState, lenderId: string, borrowerId: string, amount: number): string {
  const borrower = country(state, borrowerId);
  const problem = partiesProblem(state, lenderId, borrower);
  if (problem !== '') return problem;
  const unit = unitOf(state, 'money');
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount % unit !== 0) return `the amount must be more than 0 and a whole multiple of ${unit}: ${String(amount)}`;
  const highest = highestLoan(state, borrower);
  return amount > highest ? `more than ${borrowerId} may borrow, ${highest}` : '';
}

/** Why the lender cannot promise this amount, or ''. */
function promiseProblem(state: GameState, lenderId: string, amount: number): string {
  const left = lendingLeft(state, lenderId);
  return amount > left ? `more than ${lenderId} can still promise of ${isAllianceParty(lenderId) ? 'its contributions and reserve' : 'its national income'}, ${left}` : '';
}

/** Why an offer or a request must be refused, or ''. */
export function offerRefusal(state: GameState, id: string, what: 'offer' | 'ask', other: string, amount: number): string {
  if (other === id) return 'a country cannot make a loan with itself';
  const lendingAlliance = what === 'ask' && isAllianceParty(String(other));
  if (lendingAlliance ? allianceNamed(state, other) === null : countryOf(state, other) === null) return `unknown ${lendingAlliance ? 'alliance' : 'country'}: ${String(other)}`;
  const open = openOffer(state, id, other);
  if (open !== null) return `there is already an open offer or request between the two, by ${open.offeredBy}`;
  const [lender, borrower] = what === 'offer' ? [lenderFor(state, id), other] : [other, id];
  return loanProblem(state, lender, borrower, amount) || (what === 'offer' ? promiseProblem(state, lender, amount) : '');
}

/** Why a country cannot take back, refuse or accept what is open with this other country, or ''. */
export function answerRefusal(state: GameState, id: string, what: Answer, other: string): string {
  const l = openOffer(state, id, other);
  if (l === null) return `there is no open offer or request between it and ${String(other)}`;
  if (what === 'withdraw') return isOwn(state, id, l) ? '' : `${other} made it: refuse it instead`;
  if (isOwn(state, id, l)) return 'a country cannot answer its own offer';
  if (what === 'refuse') return '';
  return loanProblem(state, l.lender, l.borrower, l.amount) || (l.offeredBy === l.borrower ? promiseProblem(state, l.lender, l.amount) : '');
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
  const [lender, borrower] = what === 'offer' ? [lenderFor(state, id), other] : [other, id];
  const l: Loan = { lender, borrower, amount, offeredBy: what === 'offer' ? lender : id, offeredTurn: state.turn, status: 0, owed: 0, interest: 0 }; // 0 until the calculation opens it
  state.loans[loanKey(lender, borrower)] = l;
  const e = calculate(state, { rule: 'loanOffer', section: '30', subject: id, inputs: { amount, borrowerGdp: country(state, borrower).gdp },
    result: { highest: highestLoan(state, country(state, borrower)), instalment: instalmentOf(amount, state.settings) },
    note: `${what === 'offer' ? 'offered' : 'asked for'}: ${terms(l)}`, sets: [{ address: loanAddress(l), value: 1 }] });
  return { countryId: id, what, with: other, refusal: '', calcId: e.id };
}

const answerWords = { withdraw: 'taken back', refuse: 'not accepted', accept: 'agreed' } as const;

/** One answer: one logged "loanAnswer" calculation. `why` = the reason of a country without its own orders. */
function answer(state: GameState, id: string, what: Answer, other: string, why = ''): LoanResult {
  const refusal = answerRefusal(state, id, what, other);
  if (refusal !== '') return refused(state, id, what, other, String(other), refusal);
  const l = openOffer(state, id, other) as Loan;
  const e = calculate(state, { rule: 'loanAnswer', section: '30', subject: id, inputs: { amount: l.amount, offeredTurn: l.offeredTurn }, result: { agreed: what === 'accept' ? 1 : 0 },
    note: `${answerWords[what]}: ${terms(l)}${why === '' ? '' : `: ${why}`}`, sets: [{ address: loanAddress(l), value: what === 'accept' ? 2 : 0 }] });
  return { countryId: id, what, with: other, refusal: '', calcId: e.id };
}

/** A country's orders, an empty order included, or null = it has none and refuses everything; null for all until players and the AI
 *  exist. */
export type LoanOrdersOf = (countryId: string) => LoanOrder | null;

/** Stage 6, last: offers, requests and answers. Nothing is logged without orders. */
export function loanStage(state: GameState, ordersOf: LoanOrdersOf = () => null): LoanResult[] {
  checkLoanSettings(state.settings);
  const out: LoanResult[] = [];
  for (const l of all(state)) {
    if (!isAllianceParty(l.lender) || l.status !== 1 || allianceNamed(state, l.lender) !== null) continue;
    calculate(state, { rule: 'loanLapse', section: '30', subject: l.borrower, inputs: { amount: l.amount, offeredTurn: l.offeredTurn }, result: { lapsed: 1 },
      note: `the alliance is gone: ${terms(l)}`, sets: [{ address: loanAddress(l), value: 0 }] });
  }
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
    const by = decides(state, l.offeredBy === l.lender ? l.borrower : l.lender);
    if (!own.has(by)) out.push(answer(state, by, 'refuse', l.offeredBy, 'it neither lends nor borrows without its own orders'));
    else if (state.turn >= l.offeredTurn + state.settings.loans.offerTurns) {
      calculate(state, { rule: 'loanLapse', section: '30', subject: decides(state, l.offeredBy), inputs: { amount: l.amount, offeredTurn: l.offeredTurn }, result: { lapsed: 1 },
        note: `nobody answered: ${terms(l)}`, sets: [{ address: loanAddress(l), value: 0 }] });
    }
  }
  return out;
}

/** The money of every country and alliance now; what arrives later in the same part of the stage does not count. An alliance's income
 *  of this turn is left out: its members share it at the end of stage 8. */
const moneyNow = (state: GameState): Map<string, number> => new Map([...state.countries.map((c): [string, number] => [c.data.id, c.money]),
  ...state.alliances.map((a): [string, number] => [allianceParty(a.id), a.budget - incomeNotShared(state, a.id)])]);

/** The instalments of this turn. Returns the countries that missed theirs. */
function instalments(state: GameState): Set<string> {
  const missed = new Set<string>();
  const has = moneyNow(state);
  for (const l of all(state)) {
    if (l.status !== 3) continue;
    const { interest, repaid } = paymentOf(l, state.settings);
    const inputs = { owed: l.owed, rate: state.settings.loans.rate, instalment: instalmentOf(l.amount, state.settings), money: has.get(l.borrower) as number };
    if (inputs.money < interest + repaid) {
      missed.add(l.borrower);
      calculate(state, { rule: missedRule, section: '31', subject: l.borrower, inputs, result: { due: interest + repaid, paid: 0 }, note: `not enough money for the instalment to ${l.lender}` });
      continue;
    }
    calculate(state, { rule: loanRules.instalment, section: '35.4', subject: l.borrower, inputs, result: { interest, repaid, stillOwed: l.owed - repaid },
      note: `to ${l.lender}`, moves: repayMoves(l, interest, repaid) });
  }
  return missed;
}

/** Why this early repayment must be refused, or ''. */
function repayProblem(state: GameState, l: Loan | null, amount: number, money: number, missed: boolean): string {
  if (l === null || l.status < 3) return l === null ? 'it has no loan' : 'its loan is not paid out yet';
  if (missed) return 'it missed the instalment of this turn';
  const unit = unitOf(state, 'money');
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount % unit !== 0) return `the amount must be more than 0 and a whole multiple of ${unit}: ${String(amount)}`;
  return Math.min(amount, l.owed) > money ? `not enough money: it has ${money}` : '';
}

/** How much a country wants to repay early this turn, beside its instalment, or null. More than it owes = everything. */
export type RepayOrdersOf = (countryId: string) => number | null;

/** Stage 2, after the contributions and before alliances and departments split their money: instalments, early repayments, new loans. Nothing is logged without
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
    const l = openLoanOf(state, id);
    const refusal = repayProblem(state, l, amount, has.get(id) as number, missed.has(id));
    if (refusal !== '' || l === null) { out.push(refused(state, id, 'repay', l?.lender ?? '', String(amount), refusal)); continue; }
    const { interest, repaid } = duePart(l, Math.min(amount, l.owed));
    const e = calculate(state, { rule: loanRules.repayment, section: l.status === 4 ? '33' : '35.4', subject: id, inputs: { order: amount, owed: l.owed },
      result: { ...(l.status === 4 ? { interest } : {}), repaid, stillOwed: l.owed - debtPaid(l, interest, repaid) }, note: `${l.status === 4 ? 'after the default' : 'early'}, to ${l.lender}`, moves: repayMoves(l, interest, repaid) });
    out.push({ countryId: id, what: 'repay', with: l.lender, refusal: '', calcId: e.id });
  }
  has = moneyNow(state);
  for (const l of all(state)) {
    if (l.status !== 2) continue;
    const money = has.get(l.lender) as number;
    if (money < l.amount) {
      calculate(state, { rule: 'loanLapse', section: '30', subject: l.borrower, inputs: { amount: l.amount, lenderMoney: money }, result: { lapsed: 1 },
        note: `${l.lender} no longer has the money: ${terms(l)}`, sets: [{ address: loanAddress(l), value: 0 }] });
      continue;
    }
    has.set(l.lender, money - l.amount);
    calculate(state, { rule: loanRules.payout, section: '35.4', subject: l.borrower, inputs: { amount: l.amount, rate: state.settings.loans.rate, turns: state.settings.loans.turns, lenderMoney: money },
      result: { instalment: instalmentOf(l.amount, state.settings) }, note: terms(l), moves: payoutMoves(l) });
  }
  return out;
}

/** Checks at the end of every turn that each country's debt is exactly what it still owes on its loan, that nobody has two and that
 *  every lender exists.
 *  Returns the problems found. */
export function checkLoans(state: GameState): string[] {
  const problems: string[] = [];
  const owed = new Map<string, number>();
  for (const [key, l] of Object.entries(state.loans)) {
    if (key !== loanKey(l.lender, l.borrower)) problems.push(`The loan ${key} is between ${l.lender} and ${l.borrower}`);
    const right = l.status === 4 ? l.owed > 0 && l.interest >= 0 && l.interest <= interestOf(l.amount, state.settings) && l.owed - l.interest >= 0 && l.owed - l.interest <= l.amount
      : l.interest === 0 && (l.status === 3 ? l.owed > 0 && l.owed <= l.amount : (l.status === 1 || l.status === 2) && l.owed === 0);
    if (!right) problems.push(`The loan ${key} has the status ${l.status} and ${l.owed} of ${l.amount} is owed, ${l.interest} of it unpaid interest`);
    if (isAllianceParty(l.lender) && allianceNamed(state, l.lender) === null) problems.push(`The lender of the loan ${key} is gone`);
    if (l.status < 2) continue;
    if (owed.has(l.borrower)) problems.push(`${l.borrower} has more than one loan`);
    owed.set(l.borrower, (owed.get(l.borrower) ?? 0) + l.owed);
  }
  for (const c of state.countries) {
    const want = owed.get(c.data.id) ?? 0;
    if (c.debt !== want) problems.push(`${c.data.id} has a debt of ${c.debt}, but its loans add up to ${want}`);
  }
  return problems;
}

/** Checks at the end of a turn that every instalment missed in it became a default. Returns the problems found. */
export function checkDefaults(state: GameState): string[] {
  return [...missedThisTurn(state)].filter((id) => openLoanOf(state, id)?.status === 3).map((id) => `${id} missed an instalment, but its loan is not in default`);
}
