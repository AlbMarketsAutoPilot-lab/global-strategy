// Random loan orders for the tests (Phase 10 step 1; owner, 23 December 2026). Not a game rule and not the AI: off unless asked for.
// It has its own random numbers. Each turn, for every country:
// 1. everything open that others proposed to it is accepted, refused or left for the next turn; it may take back its own;
// 2. with a small chance it offers a loan to a neighbour or asks one for it, for a random part of the most the borrower may take;
// 3. a country with a loan may repay a random part of it early, or all (stage 2).
// It checks nothing else, so some orders are refused.
// disasters() makes missed instalments: it takes all the money of a few random borrowers just before their instalment; one that has
// missed some is hit again more often, so that longer rows happen too.
import { calculate, inflationReason, inflationRule } from '../game/calclog.ts';
import { highestLoan, type LoanOrder, type LoanOrdersOf, type RepayOrdersOf } from '../game/loans.ts';
import { openLoanOf } from '../game/loan-terms.ts';
import { chance, newRandomState, nextInt } from '../game/random.ts';
import type { GameState } from '../game/state.ts';

/** The plan's own numbers; percentages of the most a country may borrow. */
const plan = { proposes: 0.15, accepts: 0.7, waits: 0.1, withdraws: 0.05, repays: 0.05, repaysAll: 0.5, lowestPercent: 15, loses: 0.1, losesAgain: 0.7 };

export interface LoanPlan {
  /** Stage 2, before the loan payments. Off unless asked for. */
  disasters(state: GameState): void;
  /** Stage 2: early repayments. */
  repay(state: GameState): RepayOrdersOf;
  /** Stage 6: offers, requests and answers. Every country has its own orders, often empty ones. */
  orders(state: GameState): LoanOrdersOf;
}

export function loanPlan(seed: number, numbers: typeof plan = plan): LoanPlan {
  const random = newRandomState(seed + 1); // apart from the game's own streams
  const yes = (p: number): boolean => chance(random, 'aiChoice', p);
  return {
    disasters: (state) => {
      for (const l of Object.values(state.loans)) {
        if (l.status !== 3 || !yes(l.missed > 0 ? numbers.losesAgain : numbers.loses)) continue;
        const amount = (state.countries.find((c) => c.data.id === l.borrower) as GameState['countries'][number]).money;
        // Inflation is the only loss that calculate allows without a department. A hundredth is sometimes left, for a part of the instalment.
        const lost = yes(0.5) ? amount : amount - Math.floor(amount / 100);
        if (lost > 0) calculate(state, { rule: inflationRule, section: 'test', subject: l.borrower, inputs: {}, result: { lost }, note: 'a disaster of the test plan',
          moves: [{ from: `${l.borrower}.money`, to: 'outside.economy.money', amount: lost, reason: inflationReason }] });
      }
    },
    repay: (state) => (id) => {
      const loan = openLoanOf(state, id);
      if (loan === null || loan.owed === 0 || !yes(numbers.repays)) return null;
      return yes(numbers.repaysAll) ? loan.owed : Math.max(1, Math.floor((loan.owed * nextInt(random, 'aiChoice', 1, 100)) / 100));
    },
    orders: (state) => (id) => {
      const c = state.countries.find((x) => x.data.id === id) as GameState['countries'][number];
      const [withdraw, refuse, accept]: string[][] = [[], [], []];
      const out: LoanOrder = {};
      for (const l of Object.values(state.loans)) {
        if (l.status !== 1 || (l.lender !== id && l.borrower !== id)) continue;
        const other = l.lender === id ? l.borrower : l.lender;
        if (l.offeredBy === id) { if (yes(numbers.withdraws)) withdraw.push(other); }
        else if (!yes(numbers.waits)) (yes(numbers.accepts) ? accept : refuse).push(other);
      }
      if (yes(numbers.proposes)) {
        const near = [...c.landNeighbours, ...c.seaNeighbours];
        const other = near[nextInt(random, 'aiChoice', 0, near.length - 1)].id;
        const lends = yes(0.5);
        const most = highestLoan(state, lends ? state.countries.find((x) => x.data.id === other) as typeof c : c);
        const amount = Math.floor((most * nextInt(random, 'aiChoice', numbers.lowestPercent, 100)) / 100);
        if (lends) out.offer = [{ to: other, amount }];
        else out.ask = [{ from: other, amount }];
      }
      return { ...out, withdraw, refuse, accept };
    },
  };
}
