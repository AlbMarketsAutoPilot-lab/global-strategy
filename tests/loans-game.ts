// A 20-turn game with the test plan and random loans (src/dev/loan-plan.ts), played twice and checked with formulas written here
// (Phase 10 steps 1 to 3). Used by three test files, so that the games without and with alliances and with defaults run at the same time.
import assert from 'node:assert/strict';
import { position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, type LoanChoice } from '../src/dev/planned-turn.ts';
import type { GameState } from '../src/game/state.ts';

type Country = GameState['countries'][number];
const countryIn = (g: GameState, id: string): Country => g.countries.find((c) => c.data.id === id) as Country;
/** The account of a lender: a country's money or an alliance's budget. */
const account = (lender: string): string => (lender.startsWith('alliance:') ? `alliance.${lender.slice(9)}.budget` : `${lender}.money`);

interface Known { amount: number; owed: number; payments: number; interest: number; default: boolean }
/** Who is in which alliance, by country. */
type Homes = Map<string, string>;
const homes = (g: GameState): Homes => new Map(g.alliances.flatMap((a) => a.members.map((m): [string, string] => [m.countryId, a.id])));
const used: Record<string, number> = {};
const count = (what: string, n = 1): void => { used[what] = (used[what] ?? 0) + n; };

/** Checks this turn's loan payments against an own record of every loan, kept only from the moves of the ledger. */
function checkTurn(g: GameState, turn: number, loans: Map<string, Known>, interestLastTurn: Map<string, number>, before: Homes): Map<string, number> {
  const moves = g.ledger.moves.filter((m) => m.turn === turn);
  const entries = g.calcLog.entries.filter((e) => e.turn === turn);
  const of = new Map(entries.map((e) => [e.id, e]));
  const interest = new Map<string, number>();
  const sum = (borrower: string, lender: string, reason: string, rule: string): number =>
    moves.reduce((n, m) => n + (m.from === `${borrower}.money` && m.to === account(lender) && m.reason === reason && of.get(m.calcId as number)?.rule === rule ? m.amount : 0), 0);
  const missed = new Set(entries.filter((e) => e.rule === 'loanMissed').map((e) => e.subject));
  checkDefaults(g, turn, loans, missed, before);
  for (const [key, l] of [...loans]) {
    const [lender, borrower] = key.split('|');
    if (l.default) {
      // No instalment any more. Money beside it pays the unpaid interest first, then what the alliance withholds does the same.
      assert.equal(sum(borrower, lender, 'loan interest', 'loanInstalment') + sum(borrower, lender, 'loan repaid', 'loanInstalment'), 0, key);
      for (const [a, b, rule] of [['loan interest', 'loan repaid', 'loanRepayment'], ['withheld loan interest', 'withheld loan repaid', 'loanWithheld']]) {
        const [i, rest] = [sum(borrower, lender, a, rule), sum(borrower, lender, b, rule)];
        assert.equal(i, Math.min(i + rest, l.interest), `${key}, turn ${turn}: interest first`);
        l.interest -= i;
        l.owed -= i + rest;
        interest.set(lender, (interest.get(lender) ?? 0) + i);
        if (i + rest > 0) count(lender.startsWith('alliance:') ? `${rule}ToAlliance` : `${rule}ToCountry`);
      }
      assert.ok(l.owed >= 0, key);
      if (l.owed === 0) { loans.delete(key); count('defaultsPaid'); }
      continue;
    }
    const costs = Math.floor((l.owed * 7) / 100 + 1e-6);
    const due = Math.min(Math.ceil((l.amount * 0.07) / (1 - 1.07 ** -10) - 1e-4), l.owed + costs);
    const paid = sum(borrower, lender, 'loan interest', 'loanInstalment');
    assert.equal(paid, missed.has(borrower) ? 0 : costs, `${key}, turn ${turn}: interest`);
    assert.equal(paid + sum(borrower, lender, 'loan repaid', 'loanInstalment'), missed.has(borrower) ? 0 : due, `${key}, turn ${turn}: instalment`);
    if (!missed.has(borrower)) l.payments += 1;
    l.owed -= sum(borrower, lender, 'loan repaid', 'loanInstalment') + sum(borrower, lender, 'loan repaid', 'loanRepayment');
    assert.ok(l.owed >= 0 && l.payments <= 10, key);
    interest.set(lender, (interest.get(lender) ?? 0) + paid);
    if (missed.has(borrower)) Object.assign(l, { default: true, interest: costs, owed: l.owed + costs });
    if (missed.has(borrower)) {
      // A member already pays its alliance this turn, so what it would get back is withheld at once.
      const [i, rest] = [sum(borrower, lender, 'withheld loan interest', 'loanWithheld'), sum(borrower, lender, 'withheld loan repaid', 'loanWithheld')];
      assert.equal(i, Math.min(i + rest, l.interest), `${key}, turn ${turn}: interest first`);
      l.interest -= i;
      l.owed -= i + rest;
      interest.set(lender, (interest.get(lender) ?? 0) + i);
    }
    if (l.owed === 0) loans.delete(key);
  }
  for (const m of moves) {
    if (m.reason !== 'loan' || m.kind !== 'money') continue;
    const [lender, borrower] = [m.from.startsWith('alliance.') ? `alliance:${m.from.split('.')[1]}` : m.from.split('.')[0], m.to.split('.')[0]];
    assert.ok(![...loans.keys()].some((k) => k.endsWith(`|${borrower}`)), `${borrower} has two loans`);
    loans.set(`${lender}|${borrower}`, { amount: m.amount, owed: m.amount, payments: 0, interest: 0, default: false });
  }
  const running = Object.entries(g.loans).filter(([, l]) => l.status >= 3);
  assert.deepEqual(running.map(([k, l]) => `${k} ${l.status === 4} ${l.owed} ${l.interest}`).sort(), [...loans].map(([k, l]) => `${k} ${l.default} ${l.owed} ${l.interest}`).sort());
  // Every money move of a loan belongs to one of these loans, so nothing is paid beside them; none names a department.
  for (const m of moves) if (/^loan( |$)/.test(m.reason) && m.kind === 'money') assert.ok(m.department === undefined && /^loan(Payout|Instalment|Repayment)$/.test(of.get(m.calcId as number)?.rule ?? ''));
  for (const c of g.countries) {
    const id = c.data.id;
    let owes = 0;
    for (const [k, l] of loans) if (k.endsWith(`|${id}`)) owes += l.owed;
    assert.equal(c.debt, owes, id);
    // Section 11: the national income is the tax, the sales and fees of last turn, an alliance's income share and the interest.
    let late = 0;
    for (const m of g.ledger.moves) {
      if (m.turn === turn - 1 && m.to === `${id}.money` && !['taxes', 'loan', 'loan repaid', 'loan interest', 'alliance contribution returned', 'withheld loan interest', 'withheld loan repaid',
        'alliance income share withheld', 'alliance contribution withheld'].includes(m.reason)) late += m.amount;
    }
    const tax = moves.find((m) => m.to === `${id}.money` && m.reason === 'taxes')?.amount ?? 0;
    assert.equal(c.nationalIncome, tax + late + (interestLastTurn.get(id) ?? 0), `${id}, turn ${turn}: national income`);
  }
  for (const e of entries.filter((x) => x.rule === 'loanAnswer' && x.result.agreed === 1)) {
    const l = Object.values(g.loans).find((x) => x.status === 2 && e.note?.includes(`${x.lender} lends ${x.amount} to ${x.borrower}`));
    assert.ok(l !== undefined, e.note);
    const borrower = countryIn(g, l.borrower);
    assert.ok(![...loans.keys()].some((k) => k.endsWith(`|${l.borrower}`)), 'the borrower has no open loan');
    if (l.lender.startsWith('alliance:')) {
      // Section 30: a member that does not lead, or a country in no alliance that borders a member.
      const a = g.alliances.find((x) => `alliance:${x.id}` === l.lender) as GameState['alliances'][number];
      assert.ok(borrower.allianceId === a.id ? a.leaderId !== l.borrower : borrower.allianceId === null && a.members.some((m) => [...borrower.landNeighbours, ...borrower.seaNeighbours].some((n) => n.id === m.countryId)));
      continue;
    }
    const lender = countryIn(g, l.lender);
    assert.ok([...lender.landNeighbours, ...lender.seaNeighbours].some((n) => n.id === l.borrower));
    assert.ok(![...loans.keys()].some((k) => k.endsWith(`|${l.lender}`)), 'the lender has no open loan');
    assert.deepEqual([lender.allianceId, borrower.allianceId], [null, null]);
  }
  return interest;
}

/** Section 32: where every country that missed its instalment ends up, worked out from who was where before the turn. */
function checkDefaults(g: GameState, turn: number, loans: Map<string, Known>, missed: Set<string>, before: Homes): void {
  const lenderOf = (id: string): string => ([...loans.keys()].find((k) => k.endsWith(`|${id}`)) as string).split('|')[0];
  const home = (id: string): string => {
    const [was, lender] = [before.get(id), lenderOf(id)];
    if (was !== undefined) return was;
    if (lender.startsWith('alliance:')) return lender.slice(9);
    return missed.has(lender) ? home(lender) : before.get(lender) ?? `${lender}-${turn}`;
  };
  const defaults = g.calcLog.entries.filter((e) => e.turn === turn && e.rule === 'loanDefault').map((e) => e.subject);
  assert.deepEqual([...defaults].sort(), [...missed].sort());
  for (const id of missed) {
    const a = g.alliances.find((x) => x.id === home(id)) as GameState['alliances'][number];
    const leads = a.leaderId === id;
    assert.equal(a.members.find((m) => m.countryId === id)?.type, leads ? 'voluntary' : 'forced', `${id}, turn ${turn}`);
    const lender = lenderOf(id);
    count(leads ? 'leaderDefaults' : before.has(id) ? 'memberDefaults' : lender.startsWith('alliance:') ? 'freeOwesAlliance' : before.has(lender) ? 'freeOwesMember' : 'freeOwesFree');
    if (missed.has(lender)) { count('lenderToo'); assert.ok(defaults.indexOf(lender) < defaults.indexOf(id)); }
  }
}

/** Section 33: what every member gets at the end of the turn. Nobody keeps a reserve here, so an alliance pays out all it has. */
function checkPayouts(g: GameState, turn: number, before: Map<string, Known>): void {
  const moves = g.ledger.moves.filter((m) => m.turn === turn && m.kind === 'money');
  for (const a of g.alliances) {
    const own = `alliance.${a.id}.budget`;
    const total = (reason: string, id?: string): number => moves.reduce((n, m) => n + (m.reason === reason && (m.to === own || m.from === own) && (id === undefined || m.to === `${id}.money` || m.from === `${id}.money`) ? m.amount : 0), 0);
    const paid = a.members.filter((m) => total('alliance contribution', m.countryId) > 0).map((m) => countryIn(g, m.countryId));
    const bad = (id: string): boolean => [...before].some(([k, l]) => l.default && k.endsWith(`|${id}`));
    if (!paid.some((c) => bad(c.data.id))) continue;
    assert.equal(a.budget, 0);
    let good = paid.filter((c) => !bad(c.data.id)); // who gets what was withheld; if all are in default, the leader
    if (good.length === 0) { good = [countryIn(g, a.leaderId)]; count('allInDefault'); }
    const [extraInterest, extraRest] = [total('withheld loan interest'), total('withheld loan repaid')];
    const income = total('loan interest');
    assert.equal(total('alliance income share') + total('alliance income share withheld'), income + extraInterest);
    const pool = total('alliance contribution returned') + total('alliance contribution withheld') - extraRest;
    const all = paid.reduce((n, c) => n + c.nationalIncome, 0);
    const goodIncome = good.reduce((n, c) => n + c.nationalIncome, 0);
    for (const c of paid) {
      const id = c.data.id;
      const near = (what: string, x: number): void => { const got = total(what, id); assert.ok(Math.abs(got - x) <= 4, `${id}, turn ${turn}: ${what} ${got}, not ${x}`); };
      const [share, back] = [income / paid.length, (pool * c.nationalIncome) / all];
      const [moreShare, moreBack] = good.includes(c) ? [extraInterest / good.length, (extraRest * c.nationalIncome) / goodIncome] : [0, 0];
      if (!bad(id)) {
        near('alliance income share', share + moreShare);
        near('alliance contribution returned', back + moreBack);
        continue;
      }
      const l = [...before].find(([k]) => k.endsWith(`|${id}`))?.[1] as Known;
      const early = moves.reduce((n, m) => n + (m.from === `${id}.money` && (m.reason === 'loan interest' || m.reason === 'loan repaid') ? m.amount : 0), 0);
      const owed = l.owed - early;
      near('alliance income share withheld', Math.min(share, owed));
      near('alliance contribution withheld', Math.min(back, Math.max(0, owed - share)));
      near('alliance income share', share - Math.min(share, owed) + moreShare);
      near('alliance contribution returned', back - Math.min(back, Math.max(0, owed - share)) + moreBack);
      count('payoutsChecked');
    }
  }
}

/** Checks the budget of every alliance this turn, only from the moves: what was split, the equal shares of the interest, and that no
 *  alliance has promised more than its members would pay. `before` = the budgets at the end of last turn. */
function checkAlliances(g: GameState, turn: number, before: Map<string, number>, defaults: boolean): void {
  const moves = g.ledger.moves.filter((m) => m.turn === turn && m.kind === 'money');
  for (const e of g.calcLog.entries) {
    if (e.turn !== turn || e.rule !== 'allianceBudget') continue;
    const own = `${e.subject}.budget`;
    const total = (reasons: string[], side: 'from' | 'to'): number => moves.reduce((n, m) => n + (m[side] === own && reasons.includes(m.reason) ? m.amount : 0), 0);
    const available = (before.get(own) ?? 0) - total(['inflation on the reserve', 'loan'], 'from') + total(['alliance contribution', 'loan repaid'], 'to');
    assert.equal(e.inputs.available, available, `${own}, turn ${turn}`);
    if (defaults && g.ledger.moves.some((m) => m.turn === turn && m.from === own && /withheld$/.test(m.reason))) continue; // checkPayouts
    assert.equal(e.result.diplomacy, Math.floor(available * 0.12 + 1e-6));
    assert.equal(e.result.diplomacy + e.result.science + e.result.reserve + e.result.toReturn, available);
    const interest = total(['loan interest'], 'to');
    const shares = moves.filter((m) => m.from === own && m.reason === 'alliance income share').map((m) => m.amount);
    if (interest === 0) { assert.equal(shares.length, 0); continue; }
    assert.equal(shares.reduce((n, x) => n + x, 0), interest);
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
    interestShared.n += 1;
  }
  for (const a of g.alliances) {
    let promised = 0;
    for (const l of Object.values(g.loans)) if (l.lender === `alliance:${a.id}` && l.status === 2) promised += l.amount;
    const pays = a.members.reduce((n, m) => n + countryIn(g, m.countryId).nationalIncome * (m.type === 'forced' ? 0.5 : 0.25), 0);
    assert.ok(promised <= pays, a.id);
  }
}
const interestShared = { n: 0 };

/** Plays the game; returns how often each loan rule was used. */
export function loanGame(withAlliances: boolean, kind: Exclude<LoanChoice, false> = true): Record<string, number> {
  const [game, short] = [playedGame(testSeed, true, null, withAlliances, kind), playedGame(testSeed, true, undefined, withAlliances, kind)];
  const loans = new Map<string, Known>();
  let interest = new Map<string, number>();
  for (let turn = 1; turn <= 20; turn++) {
    const gdp = new Map(game.state.countries.map((c) => [c.data.id, c.gdp]));
    const budgets = new Map(game.state.alliances.map((a) => [`alliance.${a.id}.budget`, a.budget]));
    const where = homes(game.state);
    game.play();
    short.play();
    assert.ok(position(game.state) === position(short.state), `turn ${turn} differs`);
    const known = new Map([...loans].map(([k, l]): [string, Known] => {
      const now = game.state.calcLog.entries.some((e) => e.turn === turn && e.rule === 'loanDefault' && k.endsWith(`|${e.subject}`));
      return [k, now ? { ...l, default: true, owed: l.owed + Math.floor((l.owed * 7) / 100 + 1e-6) } : { ...l }];
    }));
    interest = checkTurn(game.state, turn, loans, interest, where);
    checkAlliances(game.state, turn, budgets, kind === 'defaults');
    checkPayouts(game.state, turn, known);
    for (const l of Object.values(game.state.loans)) if (l.status === 2 || l.offeredTurn === turn) assert.ok(l.amount <= (gdp.get(l.borrower) as number) * 0.3, 'at most 30% of the GDP');
  }
  for (const e of game.state.calcLog.entries) if (e.rule.startsWith('loan')) count(e.rule);
  used.fromAlliances = game.state.ledger.moves.filter((m) => m.reason === 'loan' && m.from.startsWith('alliance.')).length;
  used.interestShared = interestShared.n;
  return used;
}
