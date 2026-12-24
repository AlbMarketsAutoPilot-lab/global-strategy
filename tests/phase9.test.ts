// Acceptance check of Phase 9 (alliances, sections 20 to 24; owner, 23 December 2026). Single rules: alliances.test.ts and trade-alliance.test.ts.
// One game of 25 turns with the test plan, played twice. Beside the plan:
// - nearly every country looks for Research and Trade allies, answers in the same turn, the next or never, renews or not, and sometimes cancels;
//   others have no orders of their own, and some give impossible orders every turn;
// - some countries sanction an ally (refused), cancel, and sanction it a turn later; the sanction lasts 3 turns;
//   some sanction a third country, which their allies do not;
// - some pairs of allies spend their diplomacy money far away, so that their relation falls below 40;
// - some do research in one or two sub-branches only, at the top speed;
// - trade agreements between friends, offers of others for the goods of trade allies, and trade allies that order each other's goods.
// A model written here follows every alliance and says why an order is refused. The formulas for research, transport, the order of buyers and
// the trade sector are written out again, never the game's own functions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playedGame, testSeed, type TestOrders } from '../src/dev/planned-turn.ts';
import { allianceStage, type AllianceOrder, type AllianceResult } from '../src/game/alliances.ts';
import type { AllianceType } from '../src/game/alliance-terms.ts';
import { calcSnapshot, calculate, checkCalcLog, type CalcEntry } from '../src/game/calclog.ts';
import type { DealOrder } from '../src/game/deals.ts';
import type { DiplomacyOrder } from '../src/game/diplomacy.ts';
import { snapshot, totalsByKind } from '../src/game/ledger.ts';
import { sanctionStage, type SanctionOrder } from '../src/game/sanctions.ts';
import { newGame, type GameState } from '../src/game/state.ts';
import { nextTurn, stages } from '../src/game/turn.ts';
import { goodKeys, resourceKeys, type CountryState, type GoodKey, type ResourceKey } from '../src/game/world-turn1.ts';
import { distanceKm } from '../src/maps/distance.ts';
import { world } from './loans-game.ts';

const TURNS = 28; // the first alliances begin on turn 6 or later, last 10 turns and can be renewed
const priced = resourceKeys.filter((r) => r !== 'farmlandHa' && r !== 'waterKm3');
const pairOf = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
const otherOf = (pair: string, id: string): string => pair.split('|').find((x) => x !== id) as string;
const near = (c: CountryState): string[] => [...c.landNeighbours, ...c.seaNeighbours].map((n) => n.id);
const add = (m: Map<string, number>, k: string, n: number): void => { m.set(k, (m.get(k) ?? 0) + n); };

interface Model { type: AllianceType; by: string; turn: number; inForce: boolean; ends: number; renewal: boolean }
type Kind = AllianceResult['what'];
interface Outcome { id: string; what: Kind; other: string; refusal: string }
const text = (o: Outcome): string => `${o.id} ${o.what} ${o.other}: ${o.refusal}`;

/** What a country has before stage 8. */
interface Shop { stocks: Record<GoodKey, number>; missing: number; peopleMoney: number }
interface Run {
  game: GameState;
  stats: Record<string, number>;
  reasons: Set<string>;
  refusals: { r: AllianceResult; turn: number }[];
  /** Turns with free transport and with the trade bonus, for each Trade alliance that was never renewed and ran its full time. */
  full: { free: number; bonus: number; research: number }[];
  play(): void;
}

function mixedGame(check: boolean): Run {
  const stats: Record<string, number> = {};
  const count = (k: string, n = 1): void => { stats[k] = (stats[k] ?? 0) + n; };
  const reasons = new Set<string>();
  const refusals: Run['refusals'] = [];
  const full: Run['full'] = [];
  const ids: string[] = [];
  let dice = 42;
  let renewals = 0; // there are few of them, so they are accepted, refused and left open in turn
  const rnd = (n: number): number => { dice = (dice * 1103515245 + 12345) % 2147483648; return Math.floor((dice / 2147483648) * n); };
  const place = (id: string): number => ids.indexOf(id);
  const silent = (id: string): boolean => place(id) % 6 === 1;
  const wrong = (id: string): boolean => place(id) % 10 === 2;
  const country = (id: string): CountryState => game.state.countries[place(id)];
  const R = (a: string, b: string): number => game.state.relations[pairOf(a, b)] ?? 0;

  // The model.
  const model = new Map<string, Model>();
  const sanctions = new Map<string, number>(); // by|target → turn it began
  const life = new Map<string, { free: number; bonus: number; research: number; renewed: boolean }>();
  const leave = new Map<string, string>(); // who will sanction which ally next turn
  const far = new Set<string>();
  const barred = (a: string, b: string): boolean => sanctions.has(`${a}|${b}`) || sanctions.has(`${b}|${a}`);
  const ally = (id: string, type: AllianceType): string | null => {
    for (const [k, m] of model) if (m.inForce && m.type === type && k.split('|').includes(id)) return otherOf(k, id);
    return null;
  };

  const conditions = (id: string, b: string, type: AllianceType, renewal: boolean): string => {
    if (!near(country(id)).includes(b)) return 'only neighbours can be allies';
    if (barred(id, b)) return 'there is a sanction between the two';
    if (!renewal && ally(id, type) !== null) return `${id} already has a ${type} alliance`;
    if (!renewal && ally(b, type) !== null) return `${b} already has a ${type} alliance`;
    return R(id, b) >= 50 ? '' : `the relation is ${R(id, b)}, below 50`;
  };
  const waits = (m: Model | undefined): m is Model => m !== undefined && (!m.inForce || m.renewal);

  /** What stage 6 must do with these orders; changes the model. */
  function follow(orders: ReadonlyMap<string, AllianceOrder | null>): Outcome[] {
    const turn = game.state.turn;
    const out: Outcome[] = [];
    const over = (k: string, why: string): void => {
      const m = model.get(k) as Model;
      count(`${m.inForce ? 'ended' : 'proposal ended'}: ${why}`);
      if (m.inForce && m.type === 'trade' && why === 'its turns are over') { const l = life.get(k); if (l !== undefined && !l.renewed) full.push(l); }
      if (m.inForce) life.delete(k);
      model.delete(k);
    };
    const accept = (id: string, b: string): void => {
      const k = pairOf(id, b);
      const m = model.get(k) as Model;
      if (m.inForce) { m.renewal = false; m.ends += 10; (life.get(k) as { renewed: boolean }).renewed = true; count(`renewed ${m.type}`); return; }
      Object.assign(m, { inForce: true, ends: turn + 10 });
      life.set(k, { free: 0, bonus: 0, research: 0, renewed: false });
      count(`agreed ${m.type}`);
      for (const [x, o] of [...model]) if (!o.inForce && o.type === m.type && (x.split('|').includes(id) || x.split('|').includes(b))) over(x, 'the first acceptance counts');
    };
    for (const [k, m] of [...model]) {
      const [a, b] = k.split('|');
      if (barred(a, b)) over(k, 'sanction');
      else if (m.inForce && R(a, b) < 40) over(k, 'relation below 40');
      else if (m.inForce && turn >= m.ends && !m.renewal) over(k, 'its turns are over');
    }
    const own = [...orders].filter((x): x is [string, AllianceOrder] => x[1] !== null);
    for (const [id, o] of own) {
      for (const b of o.cancel ?? []) {
        const m = b === id ? undefined : model.get(pairOf(id, b));
        const refusal = b === id ? 'a country cannot ally with itself' : place(b) < 0 ? `unknown country: ${b}` : m === undefined ? 'there is no alliance or own proposal to cancel'
          : !m.inForce && m.by !== id ? 'a proposal from another country is refused, not cancelled' : '';
        if (refusal === '') over(pairOf(id, b), 'cancelled');
        out.push({ id, what: 'cancel', other: b, refusal });
      }
      for (const b of o.refuse ?? []) {
        const m = model.get(pairOf(id, b));
        const refusal = !waits(m) || m.by === id ? 'there is no open proposal from this country' : '';
        if (refusal === '') { if ((m as Model).inForce) { (m as Model).renewal = false; count('renewal refused'); } else over(pairOf(id, b), 'refused'); }
        out.push({ id, what: 'refuse', other: b, refusal });
      }
    }
    for (const [id, o] of own) for (const b of o.accept ?? []) {
      const m = model.get(pairOf(id, b));
      const refusal = !waits(m) || m.by === id ? 'there is no open proposal from this country' : conditions(id, b, m.type, m.inForce);
      if (refusal === '') { count('answered a turn later'); accept(id, b); }
      out.push({ id, what: 'accept', other: b, refusal });
    }
    for (const [id, o] of own) for (const { with: b, type } of o.propose ?? []) {
      const k = pairOf(id, b);
      const m = b === id ? undefined : model.get(k);
      let what: Kind = 'propose';
      const refusal = b === id ? 'a country cannot ally with itself' : place(b) < 0 ? `unknown country: ${b}` : type !== 'research' && type !== 'trade' ? `unknown type of alliance: ${String(type)}`
        : m !== undefined && m.type !== type ? (m.inForce ? `they already have a ${m.type} alliance` : `a proposal for a ${m.type} alliance is still open`)
          : waits(m) && m.by === id ? 'its proposal is still open'
            : m !== undefined && m.inForce && !m.renewal && m.ends - turn > 2 ? 'it can be renewed only in its last 2 turns' : conditions(id, b, type, m?.inForce === true);
      if (refusal === '') {
        if (waits(m)) { what = 'accept'; count('both proposed'); accept(id, b); }
        else if (m !== undefined) Object.assign(m, { by: id, turn, renewal: true });
        else model.set(k, { type, by: id, turn, inForce: false, ends: 0, renewal: false });
      }
      out.push({ id, what, other: b, refusal });
    }
    // Countries without orders of their own: the best relation first.
    const asked = [...model].filter(([, m]) => waits(m)).map(([k, m]) => ({ k, id: otherOf(k, m.by), by: m.by, r: R(...(k.split('|') as [string, string])) }));
    for (const { k, id, by, r } of asked.sort((a, b) => b.r - a.r || (a.k < b.k ? -1 : 1))) {
      const m = model.get(k);
      if (orders.get(id) !== null || !waits(m)) continue;
      out.push({ id, what: r >= 50 ? 'accept' : 'refuse', other: by, refusal: '' });
      count(r >= 50 ? 'accepted by rule' : 'refused by rule');
      if (r >= 50) accept(id, by); else if (m.inForce) m.renewal = false; else over(k, 'refused');
    }
    for (const [k, m] of [...model]) {
      if (waits(m) && turn > m.turn) { if (m.inForce) { m.renewal = false; count('renewal lapsed'); } else { over(k, 'nobody answered'); continue; } }
      if (m.inForce && !m.renewal && turn >= m.ends) over(k, 'its turns are over');
    }
    return out;
  }

  /** The orders of one country; they look only at the state of the game. */
  function wish(id: string): AllianceOrder {
    const { turn, alliances } = game.state;
    const o = { cancel: [] as string[], refuse: [] as string[], accept: [] as string[], propose: [] as { with: string; type: AllianceType }[] };
    const mine = Object.entries(alliances).filter(([k]) => k.split('|').includes(id));
    const has = new Set(mine.filter(([, a]) => a.status === 2).map(([, a]) => a.type));
    if (leave.has(id)) o.cancel.push(leave.get(id) as string);
    for (const [k, a] of mine) {
      const b = otherOf(k, id);
      if (leave.get(id) === b) continue;
      if ((a.status === 1 || a.renewal === 1) && a.proposedBy !== id) { const n = a.renewal === 1 ? [0, 6, 9][renewals++ % 3] : rnd(10); if (n < 6) o.accept.push(b); else if (n === 6) o.refuse.push(b); }
      else if (a.status === 2 && a.renewal === 0 && a.ends - turn <= (place(id) % 4 === 2 ? 3 : 2) && a.ends > turn && place(id) % 5 !== 0) o.propose.push({ with: b, type: a.type });
      else if (a.status === 1 && a.proposedBy === id && rnd(12) === 0) o.cancel.push(b);
      else if (a.status === 2 && rnd(120) === 0) o.cancel.push(b);
    }
    const friends = near(country(id)).filter((b) => R(id, b) >= 50 && alliances[pairOf(id, b)] === undefined);
    for (const b of friends) {
      const type: AllianceType = (place(id) + place(b) + turn) % 2 === 0 ? 'research' : 'trade';
      if (!has.has(type) && (place(id) < place(b) || rnd(5) === 0)) o.propose.push({ with: b, type });
    }
    if (wrong(id)) {
      const c = country(id);
      const strangers = ids.filter((b) => b !== id && !near(c).includes(b));
      const cold = near(c).find((b) => R(id, b) < 50);
      const allied = mine.find(([, a]) => a.status === 2);
      const asked = mine.find(([, a]) => a.status === 1 && a.proposedBy !== id);
      const type = (allied?.[1].type ?? 'trade') as AllianceType;
      const all: AllianceOrder[] = [
        { propose: [{ with: id, type: 'trade' }] }, { propose: [{ with: 'atlantis', type: 'trade' }] }, { propose: [{ with: strangers[turn], type: 'research' }] },
        { propose: [{ with: strangers[0], type: 'military' as AllianceType }] }, { cancel: [strangers[1]], refuse: [strangers[1]], accept: [strangers[1]] },
        ...(cold === undefined ? [] : [{ propose: [{ with: cold, type: 'trade' as const }] }]),
        ...(allied === undefined ? [] : [{ propose: [{ with: otherOf(allied[0], id), type }] }, { propose: [{ with: otherOf(allied[0], id), type: type === 'trade' ? 'research' as const : 'trade' as const }] },
          { propose: friends.map((b) => ({ with: b, type })) }]),
        ...(asked === undefined ? [] : [{ cancel: [otherOf(asked[0], id)] }]),
        ...(friends.length === 0 ? [] : [{ propose: [{ with: friends[0], type: 'trade' as const }, { with: friends[0], type: 'trade' as const }, { with: friends[0], type: 'research' as const }] }]),
      ];
      const w = [all[(turn + place(id)) % all.length], all[(turn * 3 + 1) % all.length]];
      for (const x of w) { o.cancel.push(...(x.cancel ?? [])); o.refuse.push(...(x.refuse ?? [])); o.accept.push(...(x.accept ?? [])); o.propose.push(...(x.propose ?? [])); }
    }
    return o;
  }

  let expected: Outcome[] = [];
  let shops = new Map<string, Shop>();
  let hadSanctions: string[] = [];
  const own: TestOrders = {
    repay: () => () => null,
    orders: () => () => null,
    // Some do research in one or two sub-branches only, so that they reach the top speed.
    science: (g) => (id) => (g.turn === 6 && place(id) % 3 === 0 ? { mining: 1, ...(place(id) % 2 === 0 ? { trade: 2 } : {}) } : null),
    diplomacy: (g) => {
      const orders = new Map<string, DiplomacyOrder>();
      for (const [k, a] of Object.entries(g.alliances)) {
        const [x, y] = k.split('|');
        if (a.status !== 2 || g.turn < 7 || (place(x) + place(y)) % 5 !== 0) continue;
        for (const id of [x, y]) if (!far.has(id)) { far.add(id); orders.set(id, { [ids.find((b) => b !== id && !near(country(id)).includes(b)) as string]: 1 }); }
      }
      return (id) => orders.get(id) ?? null;
    },
    sanctions: (g) => {
      const orders = new Map<string, { lift: string[]; impose: string[] }>();
      const of = (id: string): { lift: string[]; impose: string[] } => { let o = orders.get(id); if (o === undefined) orders.set(id, o = { lift: [], impose: [] }); return o; };
      for (const [k, since] of [...sanctions]) if (g.turn >= since + 3) { const [by, target] = k.split('|'); of(by).lift.push(target); sanctions.delete(k); }
      // Those who cancelled last turn may sanction now.
      const refused: string[] = [];
      for (const [by, target] of leave) {
        of(by).impose.push(target);
        if (g.alliances[pairOf(by, target)]?.status === 2) { refused.push(`${by} ${target}`); count('cancelled and agreed again'); continue; } // both in one turn
        sanctions.set(`${by}|${target}`, g.turn);
        count('sanctioned after the end');
      }
      leave.clear();
      for (const [k, a] of Object.entries(g.alliances)) {
        const [x, y] = k.split('|');
        if (a.status !== 2 || g.turn < 8 || (place(x) + place(y) + g.turn) % 25 !== 0 || silent(x) || leave.has(x) || refused.includes(`${x} ${y}`) || sanctions.size > 8) continue;
        of(x).impose.push(y);
        leave.set(x, y);
      }
      // Some sanction a country far away: that is their own decision, and their allies go on trading with it.
      for (const [k, m] of g.turn === 22 ? model : []) {
        const id = k.split('|').find((x) => !silent(x)) as string;
        const stranger = ids.find((b) => b !== id && !near(country(id)).includes(b)) as string;
        if (!m.inForce || barred(id, stranger)) continue;
        of(id).impose.push(stranger);
        sanctions.set(`${id}|${stranger}`, g.turn);
        count('sanctioned a third country');
      }
      hadSanctions = [...refused, ...[...leave].map(([x, y]) => `${x} ${y}`)];
      return (id) => (orders.get(id) as SanctionOrder | undefined) ?? null;
    },
    alliances: (g) => {
      if (check) {
        assert.deepEqual(Object.keys(g.sanctions).sort(), [...sanctions.keys()].sort(), `turn ${g.turn}: sanctions`);
        const said = g.calcLog.entries.filter((e) => e.turn === g.turn && e.rule === 'sanction' && e.result.refused === 1);
        // An alliance that ends by its turns or relation this very turn is still in force when the sanctions are decided.
        assert.deepEqual(said.map((e) => e.note).sort(), hadSanctions.map((x) => `refused: impose a sanction, ${x.split(' ')[1]}: they are allies: the alliance must end first`).sort());
        count('sanctions refused', said.length);
      }
      const orders = new Map(ids.map((id): [string, AllianceOrder | null] => [id, silent(id) ? null : wish(id)]));
      expected = follow(orders);
      return (id) => orders.get(id) as AllianceOrder | null;
    },
    afterAlliances: (g, results) => {
      const r = results.map((x) => text({ id: x.countryId, what: x.what, other: x.with, refusal: x.refusal }));
      assert.deepEqual(r, expected.map(text), `turn ${g.turn}: orders`);
      const is = Object.entries(g.alliances).map(([k, a]) => `${k} ${a.type} ${a.proposedBy} ${a.proposedTurn} ${a.status === 2} ${a.ends} ${a.renewal === 1}`).sort();
      assert.deepEqual(is, [...model].map(([k, m]) => `${k} ${m.type} ${m.by} ${m.turn} ${m.inForce} ${m.ends} ${m.renewal}`).sort(), `turn ${g.turn}: alliances`);
      for (const x of results) {
        if (x.refusal === '') continue;
        refusals.push({ r: x, turn: g.turn });
        reasons.add(`${x.what} ${x.refusal.replace(/relation is -?[\d.e-]+/, 'relation is #').split(' ').filter((w) => !ids.includes(w)).join(' ')}`);
      }
      for (const id of ids) for (const type of ['research', 'trade'] as const) assert.ok(Object.entries(g.alliances).filter(([k, a]) => a.status === 2 && a.type === type && k.split('|').includes(id)).length <= 1, id);
      count('most in force', Math.max(0, [...model.values()].filter((m) => m.inForce).length - (stats['most in force'] ?? 0)));
    },
    // Friends agree on trade agreements, so that half the transport cost and none meet.
    agreements: (g) => (id) => {
      if (silent(id)) return null;
      const open = Object.entries(g.agreements).filter(([k, a]) => k.split('|').includes(id) && a.status === 1 && a.proposedBy !== id).map(([, a]) => a.proposedBy);
      return { accept: open, propose: near(country(id)).filter((b) => R(id, b) >= 20 && !barred(id, b) && g.agreements[pairOf(id, b)] === undefined).slice(0, 2) };
    },
    // Others, and the ally itself, want the goods of a trade ally by a deal.
    deals: (g) => {
      const orders = new Map<string, DealOrder>();
      for (const d of Object.values(g.deals)) {
        if (d.status !== 1) continue;
        const asked = d.offeredBy === d.seller ? d.buyer : d.seller;
        if (!silent(asked)) orders.set(asked, { accept: [...(orders.get(asked)?.accept ?? []), d.id] });
      }
      for (const [k, m] of model) {
        if (!m.inForce || m.type !== 'trade') continue;
        const [x, y] = k.split('|');
        for (const seller of [x, y]) {
          const r = priced.reduce((a, b) => (country(seller).stocks[b] > country(seller).stocks[a] ? b : a));
          const amount = Math.floor(country(seller).stocks[r] * (rnd(2) === 0 ? 0.3 : 1));
          const buyer = rnd(2) === 0 ? otherOf(k, seller) : ids[rnd(ids.length)];
          if (amount < 1 || buyer === seller || silent(buyer) || barred(buyer, seller) || orders.has(buyer)) continue;
          orders.set(buyer, { offers: [{ side: 'buy', with: seller, resource: r as ResourceKey, amount, percent: 110 }] });
        }
      }
      return (id) => orders.get(id) ?? (silent(id) ? null : {});
    },
    purchases: (g, planned) => {
      const out = [...planned];
      for (const id of ids) {
        const b = ally(id, 'trade');
        if (b === null) continue;
        for (const r of priced) if (country(b).stocks[r] >= 1 && rnd(3) > 0 && !out.some((o) => o.countryId === id && o.resource === r)) out.push({ countryId: id, resource: r as ResourceKey, amount: Math.ceil(country(b).stocks[r] * (rnd(2) + 0.5)) });
      }
      shops = new Map(g.countries.map((c) => [c.data.id, { stocks: { ...c.stocks }, missing: Math.max(0, c.food.needed - c.food.fish - c.food.farmed), peopleMoney: c.peopleMoney }]));
      return out;
    },
  };
  const game = playedGame(testSeed, true, null, own);
  ids.push(...game.state.countries.map((c) => c.data.id));

  /** Section 2 and 22: what transport costs between two countries. `levels` = the buyer's science. */
  function rate(b: CountryState, seller: string, km: number): number {
    if (ally(b.data.id, 'trade') === seller) return 0;
    const agreed = game.state.agreements[pairOf(b.data.id, seller)]?.status === 2 ? 0.5 : 1;
    if (near(b).includes(seller)) return 0.02 * agreed;
    const perKm = 0.00001 / (1 + 0.05 * (b.research.level.transport ?? 0) + 0.03 * (b.research.level.satellites ?? 0));
    return agreed * (0.02 + perKm * km + (b.data.coastal ? 0 : 0.05));
  }

  /** Sections 22 and 24: transport, prices and who buys first. */
  function checkTrade(turn: number, entries: CalcEntry[]): void {
    const g = game.state;
    const moves = new Map(g.ledger.moves.filter((m) => m.turn === turn).map((m) => [m.id, m]));
    const market = new Map<GoodKey, { buyer: string; seller: string; n: number }[]>(goodKeys.map((r) => [r, []]));
    const before = new Map<string, number>(); // sold to science departments and by deals, by seller and good
    const spentOnFood = new Map<string, number>();
    const shortDeals: string[] = [];
    const cutDeals = new Set<string>(); // the buyer had too little money, so goods stay
    for (const e of entries) {
      if (e.rule !== 'trade' && e.rule !== 'foodTrade' && e.rule !== 'dealTrade') continue;
      const buyer = e.subject;
      const seller = (e.note as string).replace(/^bought from ([\w-]+).*$/, '$1');
      const r = goodKeys.find((k) => e.result[k] !== undefined) as GoodKey;
      const n = e.result[r];
      const where = `turn ${turn}: ${r} from ${seller} to ${buyer}`;
      const allied = ally(buyer, 'trade') === seller;
      assert.equal(e.note?.includes('(trade ally)'), allied, where);
      const share = rate(country(buyer), seller, distanceKm(buyer, seller));
      assert.ok(Math.abs(e.inputs.transportRate - share) < 1e-12, `${where}: transport ${e.inputs.transportRate}, ${share} expected`);
      const price = e.inputs.price * (e.rule === 'dealTrade' ? e.inputs.percent / 100 : 1);
      assert.ok(Math.abs(e.result.paid - n * price) <= 1, `${where}: the price`); // an ally pays it in full
      assert.ok(Math.abs(e.result.transport - Math.ceil(e.result.paid * share - 1e-4)) <= (allied ? 0 : 1), `${where}: transport ${e.result.transport}`);
      if (allied) { count(`${e.rule} between allies`); if (g.agreements[pairOf(buyer, seller)]?.status === 2) count('allies with a trade agreement'); }
      if (e.rule === 'dealTrade' && e.result.notAvailable > 0) shortDeals.push(`${seller}.${r}`);
      if (e.rule === 'dealTrade' && e.result.cutForMoney > 0) cutDeals.add(`${seller}.${r}`);
      if (n === 0) continue;
      const own = e.moveIds.map((i) => moves.get(i)).filter((m) => m !== undefined);
      assert.ok(own.some((m) => m.from === `${seller}.stocks.${r}` && m.to === `${buyer}.stocks.${r}` && m.amount === n), where);
      if (e.rule === 'foodTrade') add(spentOnFood, buyer, e.result.paid + e.result.transport);
      else assert.ok(own.some((m) => m.from === `${buyer}.money` && m.to === `${seller}.money` && m.amount === e.result.paid), where);
      if (e.rule === 'dealTrade' || own.some((m) => m.department === 'science')) add(before, `${seller}.${r}`, n);
      else (market.get(r) as { buyer: string; seller: string; n: number }[]).push({ buyer, seller, n });
    }
    for (const k of shortDeals.filter((x) => !cutDeals.has(x))) { const [id, r] = k.split('.'); assert.equal(before.get(k) ?? 0, (shops.get(id) as Shop).stocks[r as GoodKey], `turn ${turn}: the deals of ${k} come before the ally`); count('deals took all'); }
    for (const r of goodKeys) {
      const sales = market.get(r) as { buyer: string; seller: string; n: number }[];
      const asked = new Map<string, number>();
      const cut = new Set<string>();
      if (r === 'food') {
        const price = (g.calcLog.entries.find((e) => e.turn === turn && e.rule === 'foodTrade')?.inputs.price ?? 0) * 1.5;
        for (const [id, x] of shops) if (x.missing > 0) { asked.set(id, x.missing); if (x.peopleMoney - (spentOnFood.get(id) ?? 0) < price) cut.add(id); }
      } else for (const e of entries) if (e.rule === 'tradeOrder' && e.result.refused === 0 && e.inputs[`${r}Asked`] !== undefined) { asked.set(e.subject, e.inputs[`${r}Asked`]); if (e.result.cutForMoney > 0) cut.add(e.subject); }
      const surplus = new Map(ids.map((id) => [id, (shops.get(id) as Shop).stocks[r] - (before.get(`${id}.${r}`) ?? 0)]));
      const fromAlly = new Map<string, number>();
      const fromOthers = new Map<string, number>();
      for (const x of sales) add(ally(x.buyer, 'trade') === x.seller ? fromAlly : fromOthers, x.buyer, x.n);
      let left = [...surplus.values()].reduce((a, n) => a + n, 0);
      let rest = 0;
      for (const [id, n] of asked) {
        const b = ally(id, 'trade');
        const first = b === null ? 0 : Math.min(n, surplus.get(b) as number);
        const got = fromAlly.get(id) ?? 0;
        left -= got;
        rest += n - got;
        if (first === 0) { assert.equal(got, 0); continue; }
        if (!cut.has(id) || (fromOthers.get(id) ?? 0) > 0) assert.equal(got, first, `turn ${turn}: ${id} asked ${n} ${r}, its ally ${b} had ${surplus.get(b as string)}`);
        else assert.ok(got <= first);
        count(r === 'food' ? 'first right to food' : 'first right to resources');
        if ((before.get(`${b}.${r}`) ?? 0) > 0) count('deals went before the ally');
        if (first < n && !cut.has(id)) count('ally short, rest from the world');
        if (cut.has(id)) count('ally cut for money');
      }
      // Everything still missing is shared equally, allies and others alike.
      if (cut.size > 0 || rest === 0 || left <= 0 || [...asked.keys()].some((id) => ids.some((b) => barred(id, b) && (surplus.get(b) as number) > 0))) continue;
      const share = Math.min(1, left / rest);
      if ([...asked].some(([id, n]) => (n - (fromAlly.get(id) ?? 0)) * share > left - (surplus.get(id) as number) + (ids.some((b) => ally(b, 'trade') === id) ? fromAlly.get(ally(id, 'trade') as string) ?? 0 : 0))) continue; // an exporter that buys nearly all of it
      for (const [id, n] of asked) {
        const should = (n - (fromAlly.get(id) ?? 0)) * share;
        assert.ok(Math.abs((fromOthers.get(id) ?? 0) - should) <= 1 + 1e-6 * should, `turn ${turn}: ${id} got ${fromOthers.get(id)} ${r} from others, ${should} expected`);
      }
      count('equal shares checked');
    }
  }

  /** Section 22: +10% research points, never above a top speed; +10% output and limit of the trade sector, not of finance. `research` and `trade` = who was
   *  allied when the turn began, `goods` = last turn's output of goods. */
  function checkBonus(turn: number, entries: CalcEntry[], had: { research: Set<string>; trade: Set<string>; goods: Map<string, number>; levels: Map<string, Record<string, number>> }): void {
    for (const e of entries) {
      const levels = had.levels.get(e.subject) ?? {};
      const at = (k: string): number => levels[k] ?? 0;
      if (e.rule === 'sciencePayment') {
        const speed = 1 + (had.research.has(e.subject) ? 0.1 : 0) + 0.05 * at('artificialIntelligence');
        const points = (e.inputs.scientists * e.result.funding * e.result.supply * speed * 500_000) / e.inputs.population;
        assert.ok(Math.abs(e.result.points - points) <= 1e-9 * points, `turn ${turn}: ${e.subject} has ${e.result.points} research points, ${points} expected`);
        assert.equal(e.inputs.allianceBonus, had.research.has(e.subject) ? 0.1 : undefined);
        if (had.research.has(e.subject)) count('research bonus');
      }
      if (e.rule === 'research') {
        for (const [k, n] of Object.entries(e.result)) {
          if (k === 'used' || k === 'wasted') continue;
          const next = at(k) + 1;
          const top = (500 * 1.3 ** (next - 1)) / (2 + Math.ceil(next / 2));
          assert.ok(n <= top * (1 + 1e-9), `turn ${turn}: ${e.subject} ${k} is faster than possible`);
          if (had.research.has(e.subject) && n >= top * (1 - 1e-9)) count('ally at the top speed');
        }
      }
      if (e.rule === 'production' && e.inputs.tradeCapital !== undefined) {
        const allied = had.trade.has(e.subject) ? 1.1 : 1;
        assert.equal(e.inputs.tradeAllianceBonus, allied > 1 ? 0.1 : undefined, `turn ${turn}: ${e.subject}`);
        const limit = (had.goods.get(e.subject) as number) * 0.2 * allied;
        const w = e.inputs.tradeEffectiveWorkers;
        const k = w === 0 ? 0 : e.inputs.tradeCapital / (1000 * w);
        const can = 1000 * w * (1 + (2 * k) / (k + 1)) * (1 + (at('trade') + at('computing')) / 10) * allied * (e.inputs.qualityOfLife ?? 1);
        const output = Math.min(can, limit) * (e.inputs.energyShare ?? 1);
        assert.ok(Math.abs((e.result.trade ?? 0) - output) <= 1 + 1e-9 * output, `turn ${turn}: ${e.subject} trade sector ${e.result.trade}, ${output} expected`);
        if (allied > 1) count(can > limit * 0.999 ? 'trade bonus at the limit' : 'trade bonus below the limit');
        // No other sector gets anything: finance, with the same formula.
        if (e.inputs.financeCapital !== undefined) {
          const f = e.inputs.financeEffectiveWorkers;
          const q = f === 0 ? 0 : e.inputs.financeCapital / (1000 * f);
          const finance = Math.min(1000 * f * (1 + (2 * q) / (q + 1)) * (1 + (at('finance') + at('computing')) / 10) * (e.inputs.qualityOfLife ?? 1), (had.goods.get(e.subject) as number) * 0.1) * (e.inputs.energyShare ?? 1);
          assert.ok(Math.abs((e.result.finance ?? 0) - finance) <= 1 + 1e-9 * finance, `turn ${turn}: ${e.subject} finance ${e.result.finance}, ${finance} expected`);
        }
      }
    }
  }

  /** Section 20: each country keeps its decisions, money and goods. */
  function checkIndependence(turn: number, entries: CalcEntry[]): void {
    const rules = new Map(entries.map((e) => [e.id, e]));
    for (const m of game.state.ledger.moves) {
      if (m.turn !== turn) continue;
      const [a, b] = [m.from.split('.')[0], m.to.split('.')[0]];
      if (a === b || a === 'outside' || b === 'outside') continue;
      const rule = rules.get(m.calcId as number)?.rule ?? '';
      assert.ok(['trade', 'dealTrade', ...(m.to.includes('.stocks.food') ? ['foodTrade'] : [])].includes(rule), `turn ${turn}: ${m.reason} from ${m.from} to ${m.to} by ${rule}`);
    }
    for (const e of entries) {
      if (e.rule.startsWith('alliance')) {
        assert.equal(e.moveIds.length, 0);
        for (const c of e.changes) assert.ok(c.address.startsWith('world.alliances.'), c.address);
        continue;
      }
      for (const c of e.changes) {
        const [id, field, what] = c.address.split('.');
        if (['taxRate', 'system', 'departmentShares', 'diplomacyShares', 'spyingShares', 'nationalIncome', 'budget'].includes(field) || (field === 'research' && what === 'share')) assert.equal(e.subject, id, `turn ${turn}: ${c.address} changed by ${e.subject}`);
      }
    }
  }

  const play = (): void => {
    const g = game.state;
    const turn = g.turn;
    const allied = (type: AllianceType): Set<string> => new Set([...model].filter(([, m]) => m.inForce && m.type === type).flatMap(([k]) => k.split('|')));
    const had = { research: allied('research'), trade: allied('trade'),
      goods: new Map(g.countries.map((c) => [c.data.id, (c.output.agriculture + c.output.mining + c.output.energy + c.output.industry + c.output.manufacturing) / (1 - c.strike)])),
      levels: new Map(g.countries.map((c) => [c.data.id, { ...c.research.level } as Record<string, number>])) };
    // These counts follow the alliances in the game, not the model.
    for (const [k, a] of Object.entries(g.alliances)) if (a.status === 2) (life.get(k) as { bonus: number }).bonus++;
    game.play();
    if (!check) return;
    const entries = g.calcLog.entries.filter((e) => e.turn === turn);
    for (const [k, a] of Object.entries(g.alliances)) if (a.status === 2) (life.get(k) as { free: number }).free++;
    checkTrade(turn, entries);
    checkBonus(turn, entries, had);
    checkIndependence(turn, entries);
  };
  return { game: game.state, stats, reasons, refusals, full, play };
}

const mixed = mixedGame(true);
const again = mixedGame(false);

test('the mixed game: every order, alliance, research point, trade and trade sector follows the rules', (t) => {
  for (let turn = 1; turn <= TURNS; turn++) mixed.play();
  t.diagnostic(`turn ${TURNS}: GDP and reserve ${world(mixed.game).join(' / ')}; ${JSON.stringify(mixed.stats)}`);
  for (const k of ['agreed research', 'agreed trade', 'renewed research', 'renewed trade', 'answered a turn later', 'both proposed', 'accepted by rule', 'renewal lapsed', 'renewal refused',
    'ended: cancelled', 'ended: relation below 40', 'ended: its turns are over', 'proposal ended: refused', 'proposal ended: cancelled', 'proposal ended: nobody answered', 'proposal ended: the first acceptance counts',
    'sanctions refused', 'sanctioned after the end', 'sanctioned a third country', 'research bonus', 'ally at the top speed', 'trade bonus at the limit', 'trade between allies', 'foodTrade between allies', 'dealTrade between allies', 'allies with a trade agreement',
    'first right to food', 'first right to resources', 'ally short, rest from the world', 'ally cut for money', 'deals went before the ally', 'equal shares checked']) assert.ok(mixed.stats[k] > 0, `${k} happened`);
});

test('a Trade alliance that runs its full time: 10 turns of free transport, 10 of the bonus from the next turn on', () => {
  assert.ok(mixed.full.length > 0);
  for (const x of mixed.full) assert.deepEqual([x.free, x.bonus], [10, 10]);
});

test('the game played twice with one seed are identical, both logs included', () => {
  for (let turn = 1; turn <= TURNS; turn++) again.play();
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
    assert.ok(e !== undefined && e.rule.startsWith('alliance') && e.turn === turn && e.subject === r.countryId && e.result.refused === 1, r.refusal);
    assert.ok(e.note?.startsWith('refused: ') && e.note.endsWith(r.refusal), r.refusal);
    assert.deepEqual([e.moveIds.length, e.changes.length], [0, 0], r.refusal);
  }
  t.diagnostic(`${mixed.refusals.length} refused, ${mixed.reasons.size} kinds: ${[...mixed.reasons].sort().join('; ')}`);
  assert.ok(mixed.reasons.size >= 14, `${mixed.reasons.size} kinds`);
});

test('totals balance and every change is logged', () => {
  const h = newGame(testSeed);
  assert.deepEqual(totalsByKind(snapshot(mixed.game)), totalsByKind(snapshot(h)));
  assert.deepEqual(checkCalcLog(calcSnapshot(h), mixed.game), []);
});

test('the same turn with and without alliances: the same decisions, taxes and budgets in every country', () => {
  const g = structuredClone(mixed.game);
  assert.ok(Object.values(g.alliances).some((a) => a.status === 2 && a.type === 'trade' && a.ends > g.turn) && Object.values(g.alliances).some((a) => a.status === 2 && a.type === 'research' && a.ends > g.turn));
  const none = structuredClone(g);
  none.alliances = {};
  nextTurn(g);
  nextTurn(none);
  const own = (h: GameState): unknown => h.countries.map((c) => [c.data.id, c.taxRate, c.system, c.departmentShares, c.diplomacyShares, c.spyingShares, c.research.share, c.nationalIncome, c.budgetEfficiency, c.debt, c.workers]);
  assert.deepEqual(own(g), own(none));
  assert.deepEqual(g.sanctions, none.sanctions);
  // Only the allies make more in this turn's trade sector and research.
  const allies = new Set(Object.entries(mixed.game.alliances).filter(([, a]) => a.status === 2 && a.type === 'trade').flatMap(([k]) => k.split('|')));
  g.countries.forEach((c, i) => { if (!allies.has(c.data.id)) assert.equal(c.output.trade, none.countries[i].output.trade, c.data.id); });
  assert.ok(g.countries.some((c, i) => allies.has(c.data.id) && c.output.trade > none.countries[i].output.trade));
});

test('a sanction ends an open proposal before it can be accepted, also when it was the other side that sanctioned', () => {
  for (const by of ['spain', 'france']) {
    const g = newGame(testSeed);
    calculate(g, { rule: 'testRelation', section: 'test', subject: 'world', inputs: {}, result: {}, sets: [{ address: 'world.relations.france|spain', value: 60 }] });
    const talk = (orders: Record<string, AllianceOrder>): AllianceResult[] => allianceStage(g, (id) => orders[id] ?? null);
    nextTurn(g, { stages: { ...stages, internationalActions: () => { talk({ spain: { propose: [{ with: 'france', type: 'trade' }] }, france: {} }); } } });
    assert.equal(g.alliances['france|spain'].status, 1);
    sanctionStage(g, (id) => (id === by ? { impose: [by === 'spain' ? 'france' : 'spain'] } : null));
    const [x] = talk({ france: { accept: ['spain'] }, spain: {} });
    assert.equal(x.refusal, 'there is no open proposal from this country');
    assert.deepEqual(g.alliances, {});
    assert.ok(g.calcLog.entries.some((e) => e.rule === 'allianceEnd' && e.note?.startsWith('there is a sanction between the two: proposal')));
  }
});
