// 20 turns with random spying actions (Phase 11 step 4): stolen technology and unrest against formulas written here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/game/state.ts';
import { subBranchKeys, type CountryState, type SubBranchKey } from '../src/game/world-turn1.ts';
import type { CalcEntry } from '../src/game/calclog.ts';
import type { SpyingOrder } from '../src/game/spying.ts';
import { position } from '../src/dev/fingerprint.ts';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';

const get = (g: GameState, id: string): CountryState => g.countries.find((c) => c.data.id === id) as CountryState;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, expected ${b}`);

test('20 turns with random spying: every action follows formulas written here, and the first 10 turns played again are identical', () => {
  const pick = (t: number, i: number, k: number): number => ((t * 7919 + i * 104729 + k * 1299709) % 10007) / 10007;
  const seen = { stolen: 0, unrest: 0, cut: 0, short: 0, refused: 0, below: 0 };
  let kept: Record<string, number> = {};
  const thefts = new Map<string, number>();
  const orders: TestOrders = {
    repay: () => () => null, orders: () => () => null,
    spying: (g) => (id) => {
      const i = g.countries.findIndex((c) => c.data.id === id);
      if (i % 3 === 0) return { counterSpying: 1 };
      const order: SpyingOrder = { actions: 6 };
      for (const k of [1, 2, 3]) order[g.countries[Math.floor(pick(g.turn, i, k) * (k === 1 ? 12 : 140))].data.id] = 1;
      delete order[id];
      return order;
    },
    spyActions: (g) => {
      kept = Object.fromEntries(g.countries.map((c) => [c.data.id, c.money]));
      return (id) => {
        const i = g.countries.findIndex((c) => c.data.id === id);
        if (i % 3 === 0) return null;
        const targets = Object.keys(get(g, id).spyingShares).filter((k) => k !== 'actions');
        return { steal: i % 2 === 0 ? targets.flatMap((from) => subBranchKeys.slice(4, 14).map((subBranch) => ({ from, subBranch }))) : [],
          unrest: Object.fromEntries(targets.map((k, n) => [k, 0.2 + 9 * pick(g.turn, i, 9 + n)])) };
      };
    },
    afterSpyActions: (g, results) => {
      const now = g.calcLog.entries.filter((e) => e.turn === g.turn);
      const won = new Set(now.filter((e) => e.rule === 'spyingAttempt' && (e.note as string).startsWith('success')).map((e) => `${e.subject}|${(e.note as string).split(': ')[1]}`));
      const spent: Record<string, number> = {};
      const perVictim: Record<string, number> = {};
      const stolenBy = new Set<string>();
      seen.refused += results.filter((r) => !r.done).length;
      for (const r of results) if (r.done) assert.ok(won.has(`${r.countryId}|${r.target}`), 'only after a success this turn');
      for (const e of now) {
        if ((e.rule !== 'spyTheft' && e.rule !== 'spyUnrest') || e.result.refused === 1) continue;
        const c = get(g, e.subject);
        const paid = g.ledger.moves.filter((m) => m.calcId === e.id).reduce((n, m) => n + m.amount, 0);
        spent[e.subject] = (spent[e.subject] ?? 0) + paid;
        assert.equal(paid, e.result.effective + e.result.lost);
        assert.ok(e.result.lost >= 0 && Math.abs(paid * c.budgetEfficiency - e.result.effective) <= 1);
        if (e.rule === 'spyTheft') {
          seen.stolen++;
          const [, k, , level, , from] = (e.note as string).replaceAll(':', '').split(' ');
          assert.ok(!stolenBy.has(e.subject));
          stolenBy.add(e.subject);
          assert.ok(g.turn - (thefts.get(`${e.subject}|${from}`) ?? -99) >= 5, 'the wait');
          thefts.set(`${e.subject}|${from}`, g.turn);
          assert.equal(c.thefts[from], g.turn);
          assert.equal(c.research.level[k as SubBranchKey], Number(level));
          assert.equal(c.research.points[k as SubBranchKey], undefined);
          assert.ok(e.inputs.targetLevel >= Number(level));
          const people = c.people.children + c.people.workingAge + c.people.elderly;
          const perWorker = c.gdp / (c.workers.unskilled + c.workers.skilled + c.workers.expert);
          if (g.turn > 1) assert.ok(Math.abs(e.result.effective - 0.5 * 500 * 1.3 ** (Number(level) - 1) * people * perWorker / 500_000) < 1.01);
        } else {
          for (const [key, n] of Object.entries(e.result)) {
            if (!key.startsWith('money.')) continue;
            const victim = key.slice(6);
            near(e.result[`points.${victim}`], 1000 * n / get(g, victim).nationalIncome, 'points');
            assert.ok(e.result[`points.${victim}`] <= e.inputs[`wanted.${victim}`] + 1e-9);
            perVictim[victim] = (perVictim[victim] ?? 0) + e.result[`points.${victim}`];
            seen.unrest++;
          }
          if (e.inputs.left < e.inputs.kept || e.result.effective >= e.inputs.left * c.budgetEfficiency - 4) seen.short++;
        }
      }
      for (const [id, n] of Object.entries(spent)) {
        const payment = now.find((e) => e.rule === 'spyingPayment' && e.subject === id) as CalcEntry;
        assert.ok(n <= payment.result.kept, `${id} spent ${n} of ${payment.result.kept}`);
        assert.equal(get(g, id).money, kept[id] - n);
      }
      for (const [id, n] of Object.entries(perVictim)) {
        assert.ok(n <= 10 + 1e-9, `${id} loses ${n}`);
        if (n > 9.99) seen.cut++;
      }
      Object.assign(g, { perVictim });
    },
  };
  const play = (turns: number): string => {
    thefts.clear();
    let ten = '';
    const game = playedGame(testSeed, true, 2, orders);
    const g = game.state as GameState & { perVictim?: Record<string, number> };
    for (let t = 1; t <= turns; t++) {
      game.play();
      const lost = g.perVictim as Record<string, number>;
      delete g.perVictim;
      for (const e of g.calcLog.entries) {
        if (e.turn !== t || e.rule !== 'happiness') continue;
        near(e.inputs.foreignAgents ?? 0, lost[e.subject] ?? 0, `turn ${t}: unrest in ${e.subject}`);
        const capped = e.inputs.foodShortage >= 0.01 ? Math.min(0, e.result.uncapped) : e.result.uncapped;
        near(e.result.happiness, Math.max(-100, capped - (lost[e.subject] ?? 0)), `turn ${t}: happiness of ${e.subject}`);
        if (e.result.happiness < 0) seen.below++;
      }
      for (const c of g.countries) assert.equal(c.science, Object.values(c.research.level).reduce((a, b) => a + b, 0));
      if (t === 10) ten = position(g);
    }
    return ten;
  };
  const first = play(20);
  console.log(JSON.stringify(seen));
  assert.ok(seen.stolen > 100 && seen.unrest > 500 && seen.cut > 20 && seen.short > 100 && seen.refused > 500, JSON.stringify(seen));
  assert.equal(play(10), first);
});
