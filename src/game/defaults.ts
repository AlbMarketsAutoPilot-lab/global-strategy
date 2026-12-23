// Default on a loan (Phase 10 step 3, sections 26, 31, 32 and 33; owner, 23 December 2026). Stage 5: whoever missed the instalment of
// stage 2 (loans.ts) is in default. Nobody can pay in between.
// - The debt becomes what is still owed and this year's interest. It does not grow any more and there are no more instalments: what
//   its alliance would pay the borrower pays it down (alliance-budget.ts), and the borrower can pay more itself (loans.ts). Until all is
//   paid it cannot borrow, lend or become independent. After that it stays a forced member until it meets the independence rule.
// - A borrower in no alliance becomes a forced member of the alliance that lent the money, or of the lending country: of the alliance
//   that country is in, as leader or member, or of a new one that it leads. A member becomes forced in the alliance where it is.
// Not in the concept:
// - neighbours, waits and the relation do not matter and stay as they are. Open invitations, offers, trade agreements, deals and sanctions
//   end by their own rules in stage 6 of the same turn;
// - a new alliance has no money this turn, and a country that was free pays its first contribution next turn;
// - if a lender is in default in the same turn, it comes first, so its borrower joins the same alliance. Loans never form a circle,
//   because a country with a loan cannot lend. Otherwise the countries' order applies;
// - a country that first lent and then borrowed can still have a loan when its borrower defaults: it then founds an alliance all the
//   same. This is the only way to lead with a loan;
// - until Phase 12 such a leader goes on leading when it is in default itself; what its alliance would pay it pays the debt.
// Nothing happens here without a missed instalment.
import type { GameState, Loan } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import { allianceOf, foundSets, memberOf } from './alliances.ts';
import { calculate, loanRules, missedThisTurn } from './calclog.ts';
import { allianceNamed, defaultMoves, interestOf, isAllianceParty, openLoanOf } from './loan-terms.ts';
import { countryOf } from './trade.ts';

/** The country under which a borrower in no alliance is forced: the leader of the lender's alliance, or the lender itself. */
function leaderOver(state: GameState, lender: string): string {
  if (isAllianceParty(lender)) {
    const a = allianceNamed(state, lender);
    if (a === null) throw new Error(`The lender ${lender} is gone`);
    return a.leaderId;
  }
  return allianceOf(state, countryOf(state, lender) as CountryState)?.leaderId ?? lender;
}

/** One default: one logged "loanDefault" calculation. */
function setDefault(state: GameState, id: string, l: Loan): void {
  const own = allianceOf(state, countryOf(state, id) as CountryState);
  const interest = interestOf(l.owed, state.settings);
  const sets: { address: string; value: number }[] = [];
  let note = `did not pay ${l.lender}: `;
  if (own === null) {
    const { alliance, sets: founding } = foundSets(state, leaderOver(state, l.lender));
    sets.push(...founding, { address: `${id}.membership.${alliance.id}`, value: 2 });
    note += `forced member of the alliance ${alliance.id}`;
  } else if (own.leaderId === id) note += `leads the alliance ${own.id} and goes on leading it`;
  else if (memberOf(own, id)?.type === 'forced') note += `stays a forced member of the alliance ${own.id}`;
  else {
    sets.push({ address: `${id}.membership.${own.id}`, value: 2 });
    note += `now a forced member of its alliance ${own.id}`;
  }
  calculate(state, { rule: loanRules.default, section: '32', subject: id, inputs: { owed: l.owed, rate: state.settings.loans.rate }, result: { interest, debt: l.owed + interest },
    note, moves: defaultMoves(l, interest), sets });
}

/** Stage 5: every instalment missed this turn is a default. Returns the countries in the order they were handled. */
export function defaultStage(state: GameState): string[] {
  const missed = missedThisTurn(state);
  const seen = new Set<string>();
  const done: string[] = [];
  const handle = (id: string): void => {
    const l = openLoanOf(state, id);
    if (l === null || l.status !== 3 || seen.has(id)) return;
    seen.add(id);
    if (missed.has(l.lender)) handle(l.lender);
    setDefault(state, id, l);
    done.push(id);
  };
  if (missed.size > 0) for (const c of state.countries) if (missed.has(c.data.id)) handle(c.data.id);
  return done;
}
