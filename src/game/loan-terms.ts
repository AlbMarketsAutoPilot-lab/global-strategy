// What a loan costs and how it moves (Phase 10 steps 1 to 3, sections 33, 35 and 35.4; owner, 23 December 2026). Only calculations: calclog.ts
// uses them to check every loan payment, loans.ts to make it.
// - Every year costs settings.loans.rate of what is still owed, rounded down.
// - The instalment is the same every year: amount × rate × g ÷ (g − 1), with g = (1 + rate) multiplied by itself settings.loans.turns
//   times, rounded up (exactly, unlike roundUp in use.ts, which lets go of small parts of large amounts: that would leave a rest
//   after the last turn). Repeated multiplication and not **, so a browser and Node always agree.
// - A payment is the instalment, or all that is still owed with this year's interest if that is less: so the last one settles the rest.
// - After a default the debt is what was owed and that year's interest, and it does not grow any more. Every payment goes to that
//   interest first (duePart).
import type { AllianceState, GameState, Loan } from './state.ts';
import type { Settings } from './settings.ts';
import { roundDown } from './ledger.ts';

/** The reasons of the money moves. Interest is income of the lender (budget.ts, alliance-budget.ts); a loan and what is repaid are not. */
export const loanReason = 'loan';
export const interestReason = 'loan interest';
export const repaidReason = 'loan repaid';
/** The same when an alliance withheld the money from a borrower in default (alliance-budget.ts). It comes at the end of stage 8 and
 *  not in stage 2, which matters for the lender's inflation (budget.ts). */
export const withheldInterestReason = 'withheld loan interest';
export const withheldRepaidReason = 'withheld loan repaid';
/** The reason of the debt that a default adds: the interest that was not paid. */
export const unpaidInterestReason = 'unpaid loan interest';

const allianceMark = 'alliance:';
/** How an alliance stands in a loan as the lender; a country stands there with its id. */
export const allianceParty = (allianceId: string): string => `${allianceMark}${allianceId}`;
export const isAllianceParty = (party: string): boolean => party.startsWith(allianceMark);
/** The alliance that is this lender, or null if it is a country or an alliance that is gone. */
export function allianceNamed(state: GameState, party: string): AllianceState | null {
  return isAllianceParty(party) ? state.alliances.find((a) => allianceParty(a.id) === party) ?? null : null;
}
/** The ledger account a lender lends from and is repaid into. */
const accountOf = (lender: string): string => (isAllianceParty(lender) ? `alliance.${lender.slice(allianceMark.length)}.budget` : `${lender}.money`);

export const loanKey = (lenderId: string, borrowerId: string): string => `${lenderId}|${borrowerId}`;
/** The value addresses of a loan: its status, and what is still owed. */
export const loanAddress = (l: Loan): string => `world.loans.${loanKey(l.lender, l.borrower)}`;

/** Whether this country is in default: its alliance withholds what it would pay it until the debt is paid (section 33). */
export const inDefault = (state: GameState, countryId: string): boolean => openLoanOf(state, countryId)?.status === 4;

/** The loan this country has to repay, agreed or paid out, or null; there is never more than one (section 30). */
export function openLoanOf(state: GameState, borrowerId: string): Loan | null {
  for (const l of Object.values(state.loans)) if (l.borrower === borrowerId && l.status >= 2) return l;
  return null;
}

/** Whether a loan of this lender is agreed or running. */
export const isOwed = (state: GameState, lender: string): boolean => Object.values(state.loans).some((l) => l.lender === lender && l.status >= 2);

/** One year's interest on what is still owed. */
export const interestOf = (owed: number, s: Settings): number => roundDown(owed * s.loans.rate, s.roundingUnit.money);

/** The yearly instalment of a loan of this amount. */
export function instalmentOf(amount: number, s: Settings): number {
  const { rate, turns } = s.loans;
  let growth = 1;
  for (let i = 0; i < turns; i++) growth *= 1 + rate;
  const exact = (amount * rate * growth) / (growth - 1);
  const down = roundDown(exact, s.roundingUnit.money);
  return exact - down <= 4 * Number.EPSILON * exact ? down : down + s.roundingUnit.money;
}

/** This year's payment on a running loan. */
export function paymentOf(l: Loan, s: Settings): { interest: number; repaid: number } {
  const interest = interestOf(l.owed, s);
  return { interest, repaid: Math.min(instalmentOf(l.amount, s) - interest, l.owed) };
}

/** How much of a payment beside the instalment is interest: in a default the interest comes first, before it there is none. */
export function duePart(l: Loan, amount: number): { interest: number; repaid: number } {
  const interest = Math.min(amount, l.interest);
  return { interest, repaid: amount - interest };
}

export interface LoanMove { from: string; to: string; amount: number; reason: string }

/** The moves that pay out a loan: the money, and the debt it makes. */
export function payoutMoves(l: Loan): LoanMove[] {
  return [{ from: accountOf(l.lender), to: `${l.borrower}.money`, amount: l.amount, reason: loanReason },
    { from: 'outside.credit.debt', to: `${l.borrower}.debt`, amount: l.amount, reason: loanReason }];
}

/** The move that adds the unpaid interest to the debt in a default. */
export function defaultMoves(l: Loan, interest: number): LoanMove[] {
  return [{ from: 'outside.credit.debt', to: `${l.borrower}.debt`, amount: interest, reason: unpaidInterestReason }].filter((m) => m.amount > 0);
}

/** How much of the debt a payment settles. */
export const debtPaid = (l: Loan, interest: number, repaid: number): number => (l.status === 4 ? interest + repaid : repaid);

/** The moves that pay interest and repay a part of a loan. In a default the interest is a part of the debt, so it lowers the debt too. */
export function repayMoves(l: Loan, interest: number, repaid: number, withheld = false): LoanMove[] {
  const [forInterest, forLoan] = withheld ? [withheldInterestReason, withheldRepaidReason] : [interestReason, repaidReason];
  return [{ from: `${l.borrower}.money`, to: accountOf(l.lender), amount: interest, reason: forInterest },
    { from: `${l.borrower}.money`, to: accountOf(l.lender), amount: repaid, reason: forLoan },
    { from: `${l.borrower}.debt`, to: 'outside.credit.debt', amount: debtPaid(l, interest, repaid), reason: forLoan }].filter((m) => m.amount > 0);
}
