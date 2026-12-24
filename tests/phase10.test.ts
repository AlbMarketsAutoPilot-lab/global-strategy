// Acceptance check of Phase 10 (loans and debt, sections 11 and 30 to 35.4; owner, 23 December 2026). Terms, single refusals and the
// report: loans.test.ts. The games with random loans, with and without lost money: loans-game.ts, whose checks run here too.
// The mixed game follows the test plan and has, beside random loan orders:
// - countries that never have loan orders of their own, and others that stop on turn 9 and must still pay;
// - countries that sanction all their neighbours from turn 4, and lenders that sanction their borrowers;
// - borrowers that take no taxes for some turns, so that they miss instalments by the rules of the game alone;
// - so countries are absorbed after 3 missed instalments (Phase 12 step 7), and their debts go on;
// - impossible orders every turn. A model written here says what must happen to every order, and why it is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loanPlan } from '../src/dev/loan-plan.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';
import { calcSnapshot, checkCalcLog } from '../src/game/calclog.ts';
import { snapshot, totalsByKind } from '../src/game/ledger.ts';
import type { LoanOrder, LoanResult } from '../src/game/loans.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import type { CountryState } from '../src/game/world-turn1.ts';
import { nextTurn, stages, type Stage } from '../src/game/turn.ts';
import { loanStage } from '../src/game/loans.ts';
import { blocked } from '../src/game/sanctions.ts';
import { playChecked, world } from './loans-game.ts';

const country = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (c: CountryState): string[] => [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id);

interface Model { lender: string; borrower: string; amount: number; by: string; turn: number; agreed: boolean }
const line = (id: string, what: string, other: string, refusal = ''): string => `${id} ${what} ${other}: ${refusal}`;

/** What stage 6 must do with these orders (null = none of its own): the loans open after it and a line for every order. */
function modelOf(g: GameState, orders: ReadonlyMap<string, LoanOrder | null>): { open: Model[]; lines: string[] } {
  let open: Model[] = Object.values(g.loans).filter((l) => l.status === 1).map((l) => ({ lender: l.lender, borrower: l.borrower, amount: l.amount, by: l.offeredBy, turn: l.offeredTurn, agreed: false }));
  const lines: string[] = [];
  const find = (a: string, b: string): Model | undefined => open.find((l) => !l.agreed && ((l.lender === a && l.borrower === b) || (l.lender === b && l.borrower === a)));
  const indebted = (id: string): boolean => country(g, id).debt > 0 || open.some((l) => l.agreed && l.borrower === id);
  const promises = (id: string, amount: number): string => {
    const left = Math.max(0, country(g, id).nationalIncome - open.filter((l) => l.lender === id && (l.agreed || l.by === id)).reduce((n, l) => n + l.amount, 0));
    return amount > left ? `more than ${id} can still promise of its national income, ${left}` : '';
  };
  const possible = (lender: string, borrower: string, amount: number): string => {
    if (indebted(borrower)) return `${borrower} already has a loan`;
    if (indebted(lender)) return `${lender} has an open loan and cannot lend`;
    if (!near(country(g, lender)).includes(borrower)) return `${lender} and ${borrower} are not neighbours`;
    if (!(amount > 0 && amount % 1 === 0)) return `the amount must be more than 0 and a whole multiple of 1: ${amount}`;
    const most = Math.floor(country(g, borrower).gdp * 0.3);
    return amount > most ? `more than ${borrower} may borrow, ${most}` : '';
  };
  const own = [...orders].filter((x): x is [string, LoanOrder] => x[1] !== null);
  const drop = (l: Model): void => { open = open.filter((x) => x !== l); };
  for (const [id, o] of own) for (const other of o.withdraw ?? []) {
    const l = find(id, other);
    if (l?.by === id) drop(l);
    lines.push(line(id, 'withdraw', other, l === undefined ? `there is no open offer or request between it and ${other}` : l.by === id ? '' : `${other} made it: refuse it instead`));
  }
  for (const [id, o] of own) for (const other of o.refuse ?? []) {
    const l = find(id, other);
    if (l !== undefined && l.by !== id) drop(l);
    lines.push(line(id, 'refuse', other, l === undefined ? `there is no open offer or request between it and ${other}` : l.by === id ? 'a country cannot answer its own offer' : ''));
  }
  const accepts = own.flatMap(([id, o]) => (o.accept ?? []).map((other) => ({ id, other, turn: find(id, other)?.turn ?? g.turn })));
  for (const { id, other } of [...accepts.filter((a) => a.turn < g.turn), ...accepts.filter((a) => a.turn >= g.turn)]) {
    const l = find(id, other);
    const why = l === undefined ? `there is no open offer or request between it and ${other}` : l.by === id ? 'a country cannot answer its own offer'
      : possible(l.lender, l.borrower, l.amount) || (l.lender === id ? promises(id, l.amount) : '');
    if (l !== undefined && why === '') l.agreed = true;
    lines.push(line(id, 'accept', other, why));
  }
  for (const [id, o] of own) {
    const all = [...(o.offer ?? []).map((x) => ({ what: 'offer', other: x.to, amount: x.amount })), ...(o.ask ?? []).map((x) => ({ what: 'ask', other: x.from, amount: x.amount }))];
    for (const { what, other, amount } of all) {
      const [lender, borrower] = what === 'offer' ? [id, other] : [other, id];
      const between = find(id, other);
      const why = other === id ? 'a country cannot make a loan with itself' : !g.countries.some((c) => c.data.id === other) ? `unknown country: ${other}`
        : between !== undefined ? `there is already an open offer or request between the two, by ${between.by}`
          : possible(lender, borrower, amount) || (what === 'offer' ? promises(id, amount) : '');
      if (why === '') open.push({ lender, borrower, amount, by: id, turn: g.turn, agreed: false });
      lines.push(line(id, what, other, why));
    }
  }
  for (const l of [...open]) {
    if (l.agreed) continue;
    const asked = l.by === l.lender ? l.borrower : l.lender;
    if (orders.get(asked) === null) { drop(l); lines.push(line(asked, 'refuse', l.by)); } else if (l.turn < g.turn) drop(l);
  }
  return { open, lines: lines.sort() };
}

/** Impossible orders, by turns, for a country and one of its neighbours. */
function wrongOrder(g: GameState, id: string, k: number): LoanOrder {
  const c = country(g, id);
  const other = near(c)[0];
  const far = g.countries.find((x) => x.data.id !== id && !near(c).includes(x.data.id)) as CountryState;
  const most = Math.floor(c.gdp * 0.3);
  const offeredToIt = Object.values(g.loans).find((l) => l.status === 1 && l.offeredBy !== id && (l.lender === id || l.borrower === id));
  const itsOwn = Object.values(g.loans).find((l) => l.status === 1 && l.offeredBy === id);
  const all: LoanOrder[] = [
    { offer: [{ to: id, amount: 5 }] }, { ask: [{ from: 'atlantis', amount: 5 }] }, { ask: [{ from: far.data.id, amount: 5 }] },
    { ask: [{ from: other, amount: 0 }] }, { ask: [{ from: other, amount: 1.5 }] }, { ask: [{ from: other, amount: NaN }] },
    { ask: [{ from: other, amount: most + 1 }] }, { accept: [far.data.id], refuse: [far.data.id], withdraw: [far.data.id] },
    { ask: [{ from: other, amount: 5 }, { from: other, amount: 6 }], offer: [{ to: other, amount: 5 }] },
    // More than it has: the largest loan its richest neighbour may take.
    { offer: near(c).map((n) => ({ to: n, amount: Math.max(1, Math.floor(country(g, n).gdp * 0.3)) })) },
    ...(offeredToIt === undefined ? [] : [{ withdraw: [offeredToIt.offeredBy] }]),
    ...(itsOwn === undefined ? [] : [{ accept: [itsOwn.lender === id ? itsOwn.borrower : itsOwn.lender], refuse: [itsOwn.lender === id ? itsOwn.borrower : itsOwn.lender] }]),
  ];
  return all[k % all.length];
}

interface Run { game: GameState; stats: Record<string, number>; reasons: Set<string>; refusals: { r: LoanResult; turn: number }[]; play(): void }

function mixedGame(): Run {
  const stats: Record<string, number> = {};
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const reasons = new Set<string>();
  const refusals: Run['refusals'] = [];
  const plan = loanPlan(testSeed + 7);
  const ids: string[] = [];
  const place = (id: string): number => ids.indexOf(id);
  const silent = (id: string, turn: number): boolean => place(id) % 9 === 0 || (place(id) % 6 === 1 && turn >= 9);
  const wrong = (id: string): boolean => place(id) % 20 === 2;
  const keep = (g: GameState, results: LoanResult[]): void => {
    for (const r of results) if (r.refusal !== '') { refusals.push({ r, turn: g.turn }); reasons.add(`${r.what} ${r.refusal.replace(/[\d.]+|NaN/g, '#').split(' ').filter((w) => !ids.includes(w)).join(' ')}`); }
  };
  let expected: { open: Model[]; lines: string[] };
  let repays: string[] = [];
  const own: TestOrders = {
    // No taxes for 2 to 5 turns, then the normal rate again.
    rules: (g) => (id) => {
      const k = place(id);
      const off = k % 3 === 0 && g.turn >= 6 && (g.turn + k) % 8 < 2 + (k % 4);
      const rate = off ? 0 : 0.2;
      return country(g, id).taxRate === rate ? {} : { taxRate: rate };
    },
    repay: (g) => {
      const random = plan.repay(g);
      repays = [];
      let has: Map<string, number> | null = null;
      return (id) => {
        has ??= new Map(g.countries.map((c) => [c.data.id, c.money])); // right after the instalments
        const mine = Object.values(g.loans).filter((x) => x.borrower === id && x.status >= 2).sort((a, b) => a.offeredTurn - b.offeredTurn);
        const running = mine.filter((x) => x.status === 3);
        const l = running[0] ?? mine[0]; // several only after an absorption
        if (l !== undefined && l.status === 3 && silent(id, g.turn)) count('silentPays');
        if (silent(id, g.turn)) return null;
        const bad = [5, NaN, -1, 0.5, 9e15][(g.turn + place(id)) % 5];
        const amount = wrong(id) || (l !== undefined && (g.turn + place(id)) % 11 === 0) ? bad : random(id);
        if (amount === null) return null;
        const missed = g.calcLog.entries.some((e) => e.turn === g.turn && e.rule === 'loanMissed' && e.subject === id);
        const why = l === undefined ? 'it has no loan' : l.status === 2 ? 'its loan is not paid out yet' : missed ? 'it could not pay the full instalment of this turn'
          : !(amount > 0 && amount % 1 === 0) ? `the amount must be more than 0 and a whole multiple of 1: ${amount}`
            : Math.min(amount, running.reduce((n, x) => n + x.owed, 0)) > (has.get(id) as number) ? `not enough money: it has ${has.get(id)}` : '';
        if (why !== '') repays.push(line(id, 'repay', mine[0]?.lender ?? '', why));
        let left = amount;
        for (const x of why === '' ? running : []) if (left > 0) { repays.push(line(id, 'repay', x.lender)); left -= Math.min(left, x.owed); }
        if (running.length > 1) count(why === '' ? 'repaysSeveral' : 'repaysSeveralRefused');
        return amount;
      };
    },
    afterPayments: (g, results) => {
      assert.deepEqual(results.map((r) => line(r.countryId, r.what, r.with, r.refusal)), repays, `turn ${g.turn}: early repayments`);
      keep(g, results);
      for (const e of g.calcLog.entries) {
        if (e.turn !== g.turn || !/^loan(Payout|Instalment|Missed)$/.test(e.rule)) continue;
        count(e.rule);
        if (e.rule === 'loanMissed') count(`row${Math.min(4, e.result.missed)}`);
        const l = Object.values(g.loans).find((x) => x.borrower === e.subject && x.status === 3);
        if (l !== undefined && blocked(g, country(g, l.lender), country(g, l.borrower))) count(`${e.rule} across a sanction`);
        if (e.rule === 'loanMissed') assert.match(e.note ?? '', e.result.missed < 3 ? new RegExp(`^warning ${e.result.missed} of 3: `) : new RegExp(`^${e.result.missed} missed instalments in a row to .*: ${e.subject} is absorbed at the end of the turn$`));
      }
    },
    sanctions: (g) => (id) => {
      if (g.turn === 4 && place(id) % 12 === 5) return { impose: near(country(g, id)) };
      const lent = Object.values(g.loans).find((l) => l.lender === id && l.status === 3);
      if (g.turn === 8 && lent !== undefined && place(id) % 2 === 0) return { impose: [lent.borrower] };
      return null;
    },
    orders: (g) => {
      const random = plan.orders(g);
      const orders = new Map<string, LoanOrder | null>();
      for (const id of ids) {
        if (!g.countries.some((c) => c.data.id === id)) continue; // absorbed
        const o = random(id) as LoanOrder;
        orders.set(id, silent(id, g.turn) ? null : wrong(id) ? wrongOrder(g, id, g.turn * 3 + place(id)) : o);
      }
      expected = modelOf(g, orders);
      return (id) => orders.get(id) as LoanOrder | null;
    },
    afterLoans: (g, results) => {
      assert.deepEqual(results.map((r) => line(r.countryId, r.what, r.with, r.refusal)).sort(), expected.lines, `turn ${g.turn}: orders`);
      const text = (l: Model): string => `${l.lender} ${l.borrower} ${l.amount} ${l.by} ${l.turn} ${l.agreed}`;
      assert.deepEqual(Object.values(g.loans).filter((l) => l.status < 3).map((l) => text({ ...l, by: l.offeredBy, turn: l.offeredTurn, agreed: l.status === 2 })).sort(), expected.open.map(text).sort(), `turn ${g.turn}: open loans`);
      keep(g, results);
      for (const l of expected.open) if (l.agreed) count(blocked(g, country(g, l.lender), country(g, l.borrower)) ? 'agreed across a sanction' : 'agreed');
      for (const r of results) if (r.refusal === '' && r.what === 'refuse' && silent(r.countryId, g.turn)) count('refusedByRule');
    },
  };
  const played = playedGame(testSeed, true, null, own);
  ids.push(...played.state.countries.map((c) => c.data.id));
  return { game: played.state, stats, reasons, refusals, play: played.play };
}

const mixed = mixedGame();
const again = mixedGame();

test('the mixed game: every order, payment, warning, debt, tax and GDP follows the formulas', (t) => {
  playChecked({ state: mixed.game, play: mixed.play });
  t.diagnostic(`turn 20: GDP and reserve ${world(mixed.game).join(' / ')}; ${JSON.stringify(mixed.stats)}`);
  for (const k of ['loanPayout', 'loanInstalment', 'loanMissed', 'row1', 'row2', 'row3', 'silentPays', 'refusedByRule', 'agreed across a sanction', 'loanPayout across a sanction', 'loanInstalment across a sanction', 'loanMissed across a sanction']) assert.ok(mixed.stats[k] > 0, `${k} happened`);
});

test('20 turns played twice with one seed are identical, both logs included', () => {
  for (let turn = 1; turn <= 20; turn++) again.play();
  const [g, h] = [mixed.game, again.game];
  assert.ok(JSON.stringify({ ...h, ledger: 0, calcLog: 0 }) === JSON.stringify({ ...g, ledger: 0, calcLog: 0 }));
  assert.ok(JSON.stringify(h.ledger) === JSON.stringify(g.ledger));
  assert.equal(h.calcLog.entries.length, g.calcLog.entries.length);
  for (let i = 0; i < g.calcLog.entries.length; i++) if (JSON.stringify(h.calcLog.entries[i]) !== JSON.stringify(g.calcLog.entries[i])) assert.fail(`calculation ${i} differs`);
});

test('impossible orders are refused with a logged reason and change nothing', (t) => {
  const entries = new Map(mixed.game.calcLog.entries.map((e) => [e.id, e]));
  for (const { r, turn } of mixed.refusals) {
    const e = entries.get(r.calcId);
    assert.ok(e !== undefined && e.rule === 'loanOrder' && e.turn === turn && e.subject === r.countryId && e.result.refused === 1, r.refusal);
    assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(r.refusal), r.refusal);
    assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], r.refusal);
  }
  assert.equal(mixed.game.calcLog.entries.filter((e) => e.rule === 'loanOrder').length, mixed.refusals.length);
  t.diagnostic(`${mixed.refusals.length} refused, ${mixed.reasons.size} kinds: ${[...mixed.reasons].sort().join('; ')}`);
  assert.ok(mixed.reasons.size >= 20, `${mixed.reasons.size} kinds`);
});

test('totals balance and every change is logged', () => {
  const h = newGame(testSeed);
  assert.deepEqual(totalsByKind(snapshot(mixed.game)), totalsByKind(snapshot(h)));
  assert.deepEqual(checkCalcLog(calcSnapshot(h), mixed.game), []);
});

test('the same turn with and without a payout: the same taxes, national incomes and GDP', () => {
  const g = newGame(testSeed);
  const amount = 1_000_000_000;
  const orders = (o: Record<string, LoanOrder>): Stage => (s) => { stages.internationalActions(s); loanStage(s, (id) => o[id] ?? null); };
  nextTurn(g);
  nextTurn(g, { stages: { ...stages, internationalActions: orders({ france: { offer: [{ to: 'spain', amount }], accept: ['spain'] }, spain: {} }) } });
  nextTurn(g, { stages: { ...stages, internationalActions: (s) => loanStage(s, (id) => (({ france: {}, spain: { accept: ['france'] } }) as Record<string, LoanOrder>)[id] ?? null) } });
  assert.equal(g.loans['france|spain'].status, 2);
  const none = structuredClone(g);
  none.loans = {};
  nextTurn(g);
  nextTurn(none);
  assert.deepEqual([country(g, 'spain').debt, country(none, 'spain').debt], [amount, 0]);
  const numbers = (h: GameState): unknown => h.countries.map((c) => [c.data.id, c.gdp, c.nationalIncome, c.peopleMoney, c.resourceSales]);
  assert.deepEqual(numbers(g), numbers(none));
});
