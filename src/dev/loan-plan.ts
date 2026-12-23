// Random loan orders for the tests (Phase 10 steps 1 and 2; owner, 23 December 2026). Not a game rule and not the AI: off unless asked for.
// It has its own random numbers. Each turn, for every country:
// 1. everything open that others proposed to it is accepted, refused or left for the next turn; it may take back its own;
// 2. with a small chance it offers a loan to a neighbour or asks one for it, for a random part of the most the borrower may take.
//    If the neighbour it asks is in an alliance, it asks that alliance. A leader offers a loan of its alliance to a member or to a
//    neighbour of one, a member asks its alliance, both at most what the alliance can still promise;
// 3. a country with a loan may repay a random part of it early, or all (stage 2).
// It checks nothing else, so some orders are refused.
// disasters() makes defaults (step 3): it takes all the money of a few random borrowers just before their instalment.
import { highestLoan, lenderFor, lendingLeft, type LoanOrder, type LoanOrdersOf, type RepayOrdersOf } from '../game/loans.ts';
import { calculate, inflationReason, inflationRule } from '../game/calclog.ts';
import { allianceParty, openLoanOf } from '../game/loan-terms.ts';
import { chance, newRandomState, nextInt } from '../game/random.ts';
import type { GameState } from '../game/state.ts';

/** The plan's own numbers; percentages of the most a country may borrow. */
const plan = { proposes: 0.15, accepts: 0.7, waits: 0.1, withdraws: 0.05, repays: 0.05, repaysAll: 0.5, lowestPercent: 15, loses: 0.12 };

export interface LoanPlan {
  /** Stage 2, just before the loans are paid, only in games with defaults. */
  disasters(state: GameState): void;
  /** Stage 2: early repayments. */
  repay(state: GameState): RepayOrdersOf;
  /** Stage 6: offers, requests and answers. Every country has its own orders, often empty ones. */
  orders(state: GameState): LoanOrdersOf;
}

export function loanPlan(seed: number, numbers: typeof plan = plan): LoanPlan {
  const random = newRandomState(seed + 1); // apart from the game's own streams and from alliance-plan.ts
  const yes = (p: number): boolean => chance(random, 'aiChoice', p);
  return {
    disasters: (state) => {
      for (const l of Object.values(state.loans)) {
        if (l.status !== 3 || !yes(numbers.loses)) continue;
        const amount = (state.countries.find((c) => c.data.id === l.borrower) as GameState['countries'][number]).money;
        // Inflation is the only loss that calculate allows without a department.
        if (amount > 0) calculate(state, { rule: inflationRule, section: 'test', subject: l.borrower, inputs: {}, result: { lost: amount }, note: 'a disaster of the test plan',
          moves: [{ from: `${l.borrower}.money`, to: 'outside.economy.money', amount, reason: inflationReason }] });
      }
    },
    repay: (state) => (id) => {
      const loan = openLoanOf(state, id);
      if (loan === null || loan.owed === 0 || !yes(numbers.repays)) return null;
      return yes(numbers.repaysAll) ? loan.owed : Math.max(1, Math.floor((loan.owed * nextInt(random, 'aiChoice', 1, 100)) / 100));
    },
    orders: (state) => (id) => {
      const country = (k: string) => state.countries.find((x) => x.data.id === k) as GameState['countries'][number];
      const c = country(id);
      const a = state.alliances.find((x) => x.id === c.allianceId) ?? null;
      const party = lenderFor(state, id); // itself, or the alliance it leads
      const near = (k: string): string[] => [...country(k).landNeighbours, ...country(k).seaNeighbours].map((n) => n.id);
      const oneOf = (from: readonly string[]): string => from[nextInt(random, 'aiChoice', 0, from.length - 1)];
      const part = (most: number): number => Math.floor((most * nextInt(random, 'aiChoice', numbers.lowestPercent, 100)) / 100);
      const [withdraw, refuse, accept]: string[][] = [[], [], []];
      const out: LoanOrder = {};
      for (const l of Object.values(state.loans)) {
        if (l.status !== 1 || (l.lender !== party && l.borrower !== id)) continue;
        const other = l.lender === party ? l.borrower : l.lender;
        if (l.offeredBy === party || l.offeredBy === id) { if (yes(numbers.withdraws)) withdraw.push(other); }
        else if (!yes(numbers.waits)) (yes(numbers.accepts) ? accept : refuse).push(other);
      }
      if (yes(numbers.proposes)) {
        if (a === null) {
          const other = oneOf(near(id));
          const lends = yes(0.5);
          const amount = part(highestLoan(state, lends ? country(other) : c));
          const theirs = country(other).allianceId;
          if (lends) out.offer = [{ to: other, amount }];
          else out.ask = [{ from: theirs === null ? other : allianceParty(theirs), amount }];
        } else {
          const members = a.members.map((m) => m.countryId).filter((k) => k !== a.leaderId);
          const other = party === id || members.length === 0 ? id : oneOf(yes(0.5) ? members : near(oneOf(members)));
          const amount = part(Math.min(highestLoan(state, country(other)), lendingLeft(state, allianceParty(a.id))));
          if (party === id) out.ask = [{ from: allianceParty(a.id), amount }];
          else out.offer = [{ to: other, amount }];
        }
      }
      return { ...out, withdraw, refuse, accept };
    },
  };
}
