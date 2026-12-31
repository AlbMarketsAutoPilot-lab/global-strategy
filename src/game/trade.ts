// Trade between countries (Phase 4 step 6, sections 2, 17, 50 and 53). Owner, 22 December 2026: all that is left in
// stock after home use is on offer at the world price. When more is asked than there is, every buyer gets the same share of what it asked
// for. Goods then come from the lowest transport cost first. A buyer that cannot pay has all its orders cut by the
// same proportion, and the goods go to the others. The whole market is planned first, from the stocks and money at the
// start, so nothing bought or earned now can be sold or spent now; then each trade is one logged calculation.
// The economy department pays, transport included, and budget efficiency takes nothing (Phase 6 step 3, departments.ts).
// The science departments buy their metals first (Phase 7 step 3, metals.ts), from their own money, by the same rules.
// Right after them the defence departments buy the materials of the forces (Phase 12 step 1, forces.ts), from theirs.
// Then they buy the oil for the next year of an attack (Phase 12 step 5d, supplies.ts).
// Deals at an own price (Phase 8 step 3, deals.ts) come after the science departments and before the world market.
// Countries under a sanction (Phase 8 step 5, sanctions.ts) never trade with each other. For a good with such a pair matching.ts finds
// the largest equal share that the open sellers can deliver.
// Between trade allies (Phase 9 step 2, alliance-terms.ts) transport is free, and on the market for resources and food each buys the
// other's surplus first, up to what it ordered; what it still misses then shares equally with the others. Not for science metals: they
// are bought before anyway. A buyer short of money keeps its ally's goods first when its orders are cut.
// A protector (Phase 12 step 11, section 26) buys the surplus of its vassals before anybody else, at settings.vassals.surplusPrice of the world price and without
// transport (firstRight below): in every group of purchases before the others of that group, and with its own orders even before the vassal's agreed deals.
// From several vassals it takes in proportion to their surplus. A deal between the two keeps its own price. What it bought is its own and can be resold.
// Food (Phase 5 step 4) uses the same market, but the people buy it, not the budget: foodmarket.ts.
import type { Deal, GameState } from './state.ts';
import { goodKeys, resourceKeys, type CountryState, type GoodKey, type ResourceKey } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { allianceTransportShare, allyOf } from './alliance-terms.ts';
import { pairKey } from './diplomacy.ts';
import { costPerKm } from './effects.ts';
import { calculate, type Calculation } from './calclog.ts';
import { splitAmount, unitOf } from './ledger.ts';
import { mostAlong, openShares, route } from './matching.ts';
import { civilMaterialOrders, materialOrders } from './forces.ts';
import { metalOrders } from './metals.ts';
import { blockedGood, blockedPairs, vassalPairs } from './sanctions.ts';
import { supplyOrders, type SupplyOrder } from './supplies.ts';
import { roundUp } from './use.ts';
import { hasFirstRight, priceShareOf, vassalsOf } from './vassal-terms.ts';
import { distanceKm } from '../maps/distance.ts';

/** One buy order at the world price. */
export interface TradeOrder {
  countryId: string;
  resource: ResourceKey;
  amount: number;
}

/** What happened to one order. asked = bought + cutForMoney + notAvailable when it was not refused. */
export interface TradeOrderResult {
  order: TradeOrder;
  /** Why it was refused; empty when accepted. An order nobody can fill is accepted, with bought 0. */
  refusal: string;
  bought: number;
  /** Units it was offered but could not pay for. */
  cutForMoney: number;
  /** Units no seller, or none open to it, had for it. */
  notAvailable: number;
  /** The calculation-log entry that records it. */
  calcId: number;
}

/** One sale from one country to another. */
export interface Trade {
  buyer: string;
  seller: string;
  resource: ResourceKey;
  amount: number;
  /** Money to the seller: amount × world price, or the share of it that a protector pays its vassal. */
  paid: number;
  /** Money for transport, rounded up to whole money once per trade. */
  transport: number;
  calcId: number;
}

export function countryOf(state: GameState, id: string): CountryState | null {
  for (const c of state.countries) if (c.data.id === id) return c;
  return null;
}

/** Whether they are neighbours by land or sea. */
export function areNeighbours(a: CountryState, b: CountryState): boolean {
  for (const n of a.landNeighbours) if (n.id === b.data.id) return true;
  for (const n of a.seaNeighbours) if (n.id === b.data.id) return true;
  return false;
}

/** Transport cost as a share of the price (section 2): the base between neighbours. The buyer's
 *  science lowers the cost per km (section 47). With a trade agreement the two pay only a share of it, neighbours too
 *  (Phase 8 step 4, agreements.ts); with a Trade alliance nothing. The lower of the two counts.
 *  A protector pays nothing for what it buys from its vassal (Phase 12 step 11). */
export function transportRate(state: GameState, buyer: CountryState, seller: CountryState): number {
  const s = state.settings;
  const t = s.transportCost;
  for (const n of [t.base, t.perKm, t.landlockedExtra] as number[]) {
    if (!(Number.isFinite(n) && n >= 0)) throw new Error(`transportCost values must be numbers, 0 or more: ${n}`);
  }
  if (s.landlockedPays !== 'buyer' && s.landlockedPays !== 'either') throw new Error(`Unknown landlockedPays: ${String(s.landlockedPays)}`);
  if (hasFirstRight(state, buyer.data.id, seller.data.id)) return 0;
  const agreement = state.agreements[pairKey(buyer.data.id, seller.data.id)]?.status === 2;
  const byAgreement: number = agreement ? s.tradeAgreements.transportShare : 1;
  if (!(byAgreement >= 0 && byAgreement <= 1)) throw new Error(`tradeAgreements.transportShare must be from 0 to 1: ${byAgreement}`);
  const share = Math.min(byAgreement, allianceTransportShare(state, buyer.data.id, seller.data.id));
  if (areNeighbours(buyer, seller)) return share * t.base;
  const landlocked = !buyer.data.coastal || (s.landlockedPays === 'either' && !seller.data.coastal);
  return share * (t.base + costPerKm(buyer, s) * distanceKm(buyer.data.id, seller.data.id) + (landlocked ? t.landlockedExtra : 0));
}

export function checkTradeSettings(s: Settings): void {
  if (s.tradeMatching !== 'equalShareNearest') throw new Error(`Unknown tradeMatching: ${String(s.tradeMatching)}`);
  if (s.shortOfMoney !== 'cutAllEqually') throw new Error(`Unknown shortOfMoney: ${String(s.shortOfMoney)}`);
  if (s.salesIncomeUsable !== 'nextTurn') throw new Error(`Unknown salesIncomeUsable: ${String(s.salesIncomeUsable)}`);
  if (s.resaleAllowed !== true) throw new Error('resaleAllowed: only true is built');
}

/** Why an order must be refused, or '' if it may go to the market. `already` = resources this country has ordered. */
export function tradeRefusal(state: GameState, o: TradeOrder, already: readonly GoodKey[] = []): string {
  const c = countryOf(state, o.countryId);
  if (c === null) return `unknown country: ${String(o.countryId)}`;
  if ((o.resource as string) === 'food') return 'food is bought by the people, not by order';
  if (!(resourceKeys as readonly string[]).includes(o.resource)) return `unknown resource: ${String(o.resource)}`;
  const price = state.prices[o.resource];
  if (price === undefined) return `${o.resource} has no world price and is not traded`;
  const unit = unitOf(state, o.resource);
  if (!Number.isSafeInteger(o.amount) || o.amount <= 0 || o.amount % unit !== 0) {
    return `amount must be more than 0 and a whole multiple of ${unit}: ${o.amount}`;
  }
  if (already.includes(o.resource)) return `${o.resource} is already ordered this turn`;
  if (c.budget.economy < price * unit) return `not enough money: one unit costs ${price * unit} without transport, the economy department has ${c.budget.economy}`;
  return '';
}

/**
 * How much each buyer gets of one resource: the same share of what it asked, in whole units, never more than its cap
 * (what countries other than itself have for sale). What a capped buyer cannot take goes to the others.
 */
export function equalShares(asked: readonly number[], caps: readonly number[], supply: number, unit: number): number[] {
  const out: number[] = asked.map(() => 0);
  let open: number[] = [];
  for (let i = 0; i < asked.length; i++) if (asked[i] > 0) open.push(i);
  let left = supply;
  for (;;) {
    let total = 0;
    for (const i of open) total += asked[i];
    if (total === 0 || left === 0) return out;
    const share = Math.min(1, left / total);
    const free: number[] = [];
    for (const i of open) {
      if (asked[i] * share > caps[i]) out[i] = caps[i];
      else free.push(i);
    }
    if (free.length === open.length) {
      if (share === 1) for (const i of open) out[i] = asked[i];
      else {
        const parts = splitAmount(left, open.map((i) => asked[i] / total), unit);
        for (let k = 0; k < open.length; k++) out[open[k]] = parts[k];
      }
      return out;
    }
    for (const i of open) if (!free.includes(i)) left -= out[i];
    open = free;
  }
}

/** One buyer and one seller of a good, with what transport costs between them. */
export interface Pair {
  buyer: number;
  seller: number;
  rate: number;
  km: number;
}
interface Lot {
  pair: Pair;
  amount: number;
}

/**
 * Finds the sellers for the amounts in `want`: cheapest transport first. A buyer that is still short, because only its own surplus or
 * that of sellers closed to it is left, takes over a delivery to another buyer, who takes the goods that are left: the swap that
 * adds the least transport. Behind sanctions it can take a chain of swaps; then the shortest. Lowers `supply`.
 */
function deliver(want: number[], supply: number[], pairs: readonly Pair[]): Lot[] {
  const lots: Lot[] = [];
  const left = [...want];
  for (const p of pairs) {
    const n = Math.min(left[p.buyer], supply[p.seller]);
    if (n <= 0) continue;
    left[p.buyer] -= n;
    supply[p.seller] -= n;
    lots.push({ pair: p, amount: n });
  }
  if (left.every((n) => n === 0)) return lots;
  const byPair = new Map(pairs.map((p) => [p.buyer * want.length + p.seller, p]));
  const find = (buyer: number, seller: number): Pair | undefined => byPair.get(buyer * want.length + seller);
  for (let a = 0; a < left.length; a++) {
    while (left[a] > 0) {
      const withGoods: number[] = [];
      for (let i = 0; i < supply.length; i++) if (supply[i] > 0) withGoods.push(i);
      let best: { lot: Lot; toA: Pair; instead: Pair; extra: number } | null = null;
      for (const lot of lots) {
        if (lot.amount === 0 || lot.pair.buyer === a || lot.pair.seller === a) continue;
        const toA = find(a, lot.pair.seller);
        if (toA === undefined) continue;
        for (const i of withGoods) {
          const instead = find(lot.pair.buyer, i);
          if (instead === undefined) continue;
          const extra = toA.rate + instead.rate - lot.pair.rate;
          if (best === null || extra < best.extra) best = { lot, toA, instead, extra };
        }
      }
      if (best === null) {
        left[a] -= swapChain(a, left[a], supply, pairs, lots, find);
        continue;
      }
      const from = best.instead.seller;
      const n = Math.min(left[a], best.lot.amount, supply[from]);
      if (n <= 0) throw new Error('Trade matching failed: more was shared out than is for sale');
      best.lot.amount -= n;
      supply[from] -= n;
      left[a] -= n;
      lots.push({ pair: best.toA, amount: n }, { pair: best.instead, amount: n });
    }
  }
  return lots.filter((l) => l.amount > 0);
}

/** Brings buyer `a` up to `most` units by a chain of more than one swap. Returns how many. */
function swapChain(a: number, most: number, supply: number[], pairs: readonly Pair[], lots: Lot[], find: (buyer: number, seller: number) => Pair | undefined): number {
  const open: number[][] = supply.map(() => []);
  for (const p of pairs) open[p.buyer].push(p.seller);
  const sent = supply.map(() => new Map<number, number>());
  for (const l of lots) sent[l.pair.seller].set(l.pair.buyer, (sent[l.pair.seller].get(l.pair.buyer) ?? 0) + l.amount);
  const { hops } = route(a, open, sent, supply);
  if (hops === null) throw new Error('Trade matching failed: no seller found for an amount that was shared out');
  const n = mostAlong(hops, sent, supply, most);
  supply[hops[0][1]] -= n;
  for (let i = 1; i < hops.length; i++) {
    let give = n;
    for (const l of lots) {
      if (l.pair.buyer !== hops[i - 1][0] || l.pair.seller !== hops[i][1]) continue;
      const part = Math.min(give, l.amount);
      l.amount -= part;
      give -= part;
    }
  }
  for (const [buyer, seller] of hops) lots.push({ pair: find(buyer, seller) as Pair, amount: n });
  return n;
}

/** One accepted order while the market is planned. Countries are numbered as in state.countries. */
export interface Line {
  buyer: number;
  resource: GoodKey;
  asked: number;
  open: number;
  bought: number;
  cutForMoney: number;
}
interface Offer {
  line: Line;
  /** Cheapest transport first. */
  lots: Lot[];
  /** Whole units kept. */
  keep: number;
}

const lotsTotal = (lots: readonly Lot[]): number => {
  let n = 0;
  for (const l of lots) n += l.amount;
  return n;
};

/** The first `keep` units of the lots. */
function firstLots(lots: readonly Lot[], keep: number): Lot[] {
  const out: Lot[] = [];
  let left = keep;
  for (const l of lots) {
    const n = Math.min(left, l.amount);
    if (n > 0) out.push({ pair: l.pair, amount: n });
    left -= n;
  }
  return out;
}

/** Cuts what a buyer keeps of all its orders to the same proportion when `total` is more than its money. Returns whether it did. */
function cutToMoney<T extends { keep: number }>(own: readonly T[], total: () => number, money: number, unitFor: (o: T) => number, most: (o: T) => number): boolean {
  const full = total();
  if (full <= money) return false;
  // Every order to the same proportion, rounded down; then one more unit each where the money still allows.
  const rest: { o: T; rem: number }[] = [];
  for (const o of own) {
    const unit = unitFor(o);
    const raw = (o.keep * money) / full;
    o.keep = Math.floor(raw / unit) * unit;
    rest.push({ o, rem: raw - o.keep });
  }
  while (total() > money) { // transport is rounded up per trade, so it can still be slightly too much
    let largest = own[0];
    for (const o of own) if (o.keep > largest.keep) largest = o;
    largest.keep -= unitFor(largest);
  }
  rest.sort((x, y) => y.rem - x.rem);
  for (const { o } of rest) {
    const unit = unitFor(o);
    if (o.keep + unit > most(o)) continue;
    o.keep += unit;
    if (total() > money) o.keep -= unit;
  }
  return true;
}

/** Added to the note of a trade between a protector and its vassal, or between trade allies. */
export const partnerNote = (state: GameState, buyer: string, seller: string): string => hasFirstRight(state, buyer, seller) ? ' (our vassal)' : (allyOf(state, buyer, 'trade') === seller ? ' (trade ally)' : '');

/** Units one country sells to another. */
export interface Sale {
  resource: GoodKey;
  pair: Pair;
  amount: number;
}

/** What a purchase at the world price costs: money to the seller, less from an own vassal, and transport. */
export function costOf(state: GameState, r: GoodKey, amount: number, pair: Pair): { paid: number; transport: number; share: number } {
  const unit = unitOf(state, 'money');
  const share = priceShareOf(state, state.countries[pair.buyer].data.id, state.countries[pair.seller].data.id);
  const full = amount * (state.prices[r] as number);
  const paid = share === 1 ? full : roundUp(full * share, unit);
  return { paid, transport: roundUp(paid * pair.rate, unit), share };
}

/** For the log of a trade with an own vassal: the share of the world price, and what the goods are worth at the full one (relations count that). */
export const shareLog = (state: GameState, r: GoodKey, amount: number, share: number): { inputs: Record<string, number>; result: Record<string, number> } =>
  share === 1 ? { inputs: {}, result: {} } : { inputs: { priceShare: share }, result: { worldValue: amount * (state.prices[r] as number) } };

/**
 * What the protectors among these buyers take from their vassals before anybody else, up to what they ordered; it lowers `purses` by what that costs. All goods
 * left after `taken` are the surplus. A protector that cannot pay has all it would get from vassals cut alike, and leaves this market.
 */
export function firstRight(state: GameState, lines: readonly Line[], purses: number[], taken: readonly Sale[] = []): Sale[] {
  const all = state.countries;
  const out: Sale[] = [];
  for (const b of [...new Set(lines.map((l) => l.buyer))]) {
    const vassals = vassalsOf(state, all[b].data.id).map((v) => all.findIndex((c) => c.data.id === v)).sort((x, y) => x - y);
    if (vassals.length === 0) continue;
    const own = lines.filter((l) => l.buyer === b && l.open > 0).map((line) => {
      const r = line.resource;
      const have = vassals.map((v) => (blockedGood(state, all[b], all[v], r) ? 0 : all[v].stocks[r] - taken.reduce((n, t) => n + (t.resource === r && t.pair.seller === v ? t.amount : 0), 0)));
      const total = have.reduce((n, x) => n + x, 0);
      const keep = Math.min(line.open, total);
      return { line, have, total, most: keep, keep };
    }).filter((o) => o.keep > 0);
    if (own.length === 0) continue;
    const sales = (o: (typeof own)[number]): Sale[] => {
      const parts = o.keep === o.total ? o.have : splitAmount(o.keep, o.have.map((n) => n / o.total), unitOf(state, o.line.resource));
      return parts.map((amount, i) => ({ resource: o.line.resource, amount, pair: { buyer: b, seller: vassals[i], rate: transportRate(state, all[b], all[vassals[i]]), km: distanceKm(all[b].data.id, all[vassals[i]].data.id) } })).filter((x) => x.amount > 0);
    };
    const total = (): number => own.reduce((n, o) => n + sales(o).reduce((m, x) => { const c = costOf(state, x.resource, x.amount, x.pair); return m + c.paid + c.transport; }, 0), 0);
    const cut = cutToMoney(own, total, purses[b], (o) => unitOf(state, o.line.resource), (o) => o.most);
    purses[b] -= total();
    for (const o of own) {
      out.push(...sales(o));
      o.line.open -= o.most;
      o.line.bought += o.keep;
      o.line.cutForMoney += o.most - o.keep;
    }
    if (cut) for (const l of lines) if (l.buyer === b) { l.cutForMoney += l.open; l.open = 0; }
  }
  return out;
}

/** One group of purchases: protectors from their vassals first, then the market for all. */
export function planGroup(state: GameState, lines: Line[], purses: readonly number[], taken: readonly Sale[], alliesFirst: boolean): Sale[] {
  if (lines.length === 0) return [];
  const money = [...purses];
  const first = firstRight(state, lines, money, taken);
  return [...first, ...planMarket(state, lines, money, [...taken, ...first], alliesFirst)];
}

/**
 * Plans the whole market without changing the state. Each round shares out and matches what is still asked.
 * A buyer whose lots cost more than the money it has left is cut and leaves the market, and the
 * goods it gave up go into the next round. It ends with a round in which nobody is cut. `purses` = the money each country
 * can spend. All stock is on offer, less what `taken`, an earlier plan of the same turn, has sold. With `alliesFirst` a trade ally
 * buys in each round before the goods are shared out.
 */
export function planMarket(state: GameState, lines: Line[], purses: readonly number[], taken: readonly Sale[] = [], alliesFirst = true): Sale[] {
  const s = state.settings;
  const all = state.countries;
  const money = [...purses];
  const out = new Set<number>();
  const supply: Partial<Record<GoodKey, number[]>> = {};
  const pairs: Partial<Record<GoodKey, Pair[]>> = {};
  const closed = new Set<GoodKey>(); // goods with a buyer and a seller that a sanction keeps apart
  const resources = goodKeys.filter((r) => lines.some((l) => l.resource === r));
  for (const r of resources) {
    const have = all.map((c) => c.stocks[r]);
    for (const t of taken) if (t.resource === r) have[t.pair.seller] -= t.amount;
    const list: Pair[] = [];
    for (const l of lines) {
      if (l.resource !== r) continue;
      for (let i = 0; i < all.length; i++) {
        if (i === l.buyer || have[i] === 0) continue;
        if (blockedGood(state, all[l.buyer], all[i], r)) { closed.add(r); continue; }
        list.push({ buyer: l.buyer, seller: i, rate: transportRate(state, all[l.buyer], all[i]), km: distanceKm(all[l.buyer].data.id, all[i].data.id) });
      }
    }
    list.sort((a, b) => a.rate - b.rate || a.km - b.km || a.buyer - b.buyer || a.seller - b.seller);
    supply[r] = have;
    pairs[r] = list;
  }

  /** The trade ally of each buyer, by number. */
  const allyAt = new Map<number, number>();
  if (alliesFirst) {
    for (const b of new Set(lines.map((l) => l.buyer))) {
      const ally = allyOf(state, all[b].data.id, 'trade');
      if (ally !== null) allyAt.set(b, all.findIndex((c) => c.data.id === ally));
    }
  }

  const cost = (r: GoodKey, lots: readonly Lot[]): number => {
    let n = 0;
    for (const l of lots) { const c = costOf(state, r, l.amount, l.pair); n += c.paid + c.transport; }
    return n;
  };

  const done = new Map<string, Sale>();
  for (;;) {
    const offers: Offer[] = [];
    for (const r of resources) {
      const have = supply[r] as number[];
      const unit = unitOf(state, r);
      const mine = lines.filter((l) => l.resource === r && !out.has(l.buyer));
      const lotsOf = new Map<Line, Lot[]>();
      for (const l of mine) lotsOf.set(l, []);
      for (const l of mine) { // a country has one trade ally, so no two buyers have first right to the same goods
        const ally = allyAt.get(l.buyer);
        const n = ally === undefined ? 0 : Math.min(l.open, have[ally]);
        if (n <= 0) continue;
        const pair = (pairs[r] as Pair[]).find((p) => p.buyer === l.buyer && p.seller === ally);
        if (pair === undefined) continue; // a sanction between them; the alliance then ends in the next stage 6
        (lotsOf.get(l) as Lot[]).push({ pair, amount: n });
        have[ally as number] -= n;
        l.open -= n;
      }
      const buyers = mine.filter((l) => l.open > 0);
      const total = have.reduce((n, x) => n + x, 0);
      if (buyers.length > 0 && total > 0) {
        const allowed = pairs[r] as Pair[];
        let shares: number[];
        if (closed.has(r)) {
          const open = new Map(buyers.map((l): [number, number[]] => [l.buyer, []]));
          for (const p of allowed) open.get(p.buyer)?.push(p.seller);
          shares = openShares(buyers.map((l) => l.open), have, [...open.values()], unit);
        } else shares = equalShares(buyers.map((l) => l.open), buyers.map((l) => total - have[l.buyer]), total, unit);
        const want = all.map(() => 0);
        for (let k = 0; k < buyers.length; k++) want[buyers[k].buyer] = shares[k];
        const lots = deliver(want, have, allowed);
        for (let k = 0; k < buyers.length; k++) {
          const l = buyers[k];
          l.open -= shares[k];
          for (const lot of lots) if (lot.pair.buyer === l.buyer) (lotsOf.get(l) as Lot[]).push(lot);
        }
      }
      for (const l of mine) {
        const lots = lotsOf.get(l) as Lot[];
        if (lots.length === 0) continue;
        const first = (x: Lot): number => (x.pair.seller === allyAt.get(l.buyer) ? 0 : 1);
        lots.sort((a, b) => first(a) - first(b) || a.pair.rate - b.pair.rate || a.pair.km - b.pair.km);
        offers.push({ line: l, lots, keep: lotsTotal(lots) });
      }
    }

    let cut = false;
    for (let b = 0; b < all.length; b++) {
      const own = offers.filter((o) => o.line.buyer === b);
      if (own.length === 0) continue;
      const total = (): number => {
        let n = 0;
        for (const o of own) n += cost(o.line.resource, firstLots(o.lots, o.keep));
        return n;
      };
      if (cutToMoney(own, total, money[b], (o) => unitOf(state, o.line.resource), (o) => lotsTotal(o.lots))) {
        out.add(b);
        cut = true;
      }
      money[b] -= total();
      for (const o of own) {
        const r = o.line.resource;
        const kept = firstLots(o.lots, o.keep);
        for (const l of o.lots) (supply[r] as number[])[l.pair.seller] += l.amount;
        for (const l of kept) {
          (supply[r] as number[])[l.pair.seller] -= l.amount;
          const key = `${r}.${b}.${l.pair.seller}`;
          const before = done.get(key);
          if (before === undefined) done.set(key, { resource: r, pair: l.pair, amount: l.amount });
          else before.amount += l.amount;
        }
        o.line.bought += o.keep;
        o.line.cutForMoney += lotsTotal(o.lots) - o.keep;
      }
    }
    if (!cut) return [...done.values()];
  }
}

/** What one agreed deal delivered this turn. deal.amount = amount + cutForMoney + notAvailable. */
export interface DealDelivery {
  deal: Deal;
  amount: number;
  /** Money to the seller: amount × world price × percent, rounded up to whole money. */
  paid: number;
  transport: number;
  /** Units the buyer could not pay for. */
  cutForMoney: number;
  /** Units the seller did not have. */
  notAvailable: number;
  calcId: number;
}
interface DealPlan {
  deal: Deal;
  pair: Pair;
  /** What the seller could deliver. */
  offered: number;
  /** What the buyer takes. */
  keep: number;
}

/** What an amount of a deal costs: the price paid, and transport on it. */
function dealCost(state: GameState, p: DealPlan, amount: number): { paid: number; transport: number } {
  const unit = unitOf(state, 'money');
  const paid = roundUp((amount * (state.prices[p.deal.resource] as number) * p.deal.percent) / 100, unit);
  return { paid, transport: roundUp(paid * p.pair.rate, unit) };
}

/**
 * Plans the agreed deals from the money in `purses` and the stocks less `taken`. A seller short of goods gives all its deals
 * for that resource the same share. A buyer short of money has all its deals cut by the same proportion, and the goods go to
 * the seller's other deals.
 */
function planDeals(state: GameState, deals: readonly Deal[], purses: readonly number[], taken: readonly Sale[]): DealPlan[] {
  const at = new Map(state.countries.map((c, i) => [c.data.id, i]));
  const plans = deals.map((deal): DealPlan => {
    const buyer = at.get(deal.buyer) as number;
    const seller = at.get(deal.seller) as number;
    return { deal, offered: 0, keep: 0, pair: { buyer, seller, rate: transportRate(state, state.countries[buyer], state.countries[seller]), km: distanceKm(deal.buyer, deal.seller) } };
  });
  const goods = (p: DealPlan): string => `${p.pair.seller}.${p.deal.resource}`;
  const left = new Map(plans.map((p) => [goods(p), state.countries[p.pair.seller].stocks[p.deal.resource]]));
  for (const t of taken) {
    const key = `${t.pair.seller}.${t.resource}`;
    if (left.has(key)) left.set(key, (left.get(key) as number) - t.amount);
  }
  let open = plans;
  for (;;) {
    for (const [key, have] of left) {
      const mine = open.filter((p) => goods(p) === key);
      const asked = mine.map((p) => p.deal.amount);
      const shares = equalShares(asked, asked, have, mine.length === 0 ? 1 : unitOf(state, mine[0].deal.resource));
      mine.forEach((p, i) => { p.offered = p.keep = shares[i]; });
    }
    const cut = new Set<number>();
    for (const b of new Set(open.map((p) => p.pair.buyer))) {
      const own = open.filter((p) => p.pair.buyer === b);
      const total = (): number => own.reduce((n, p) => { const c = dealCost(state, p, p.keep); return n + c.paid + c.transport; }, 0);
      if (!cutToMoney(own, total, purses[b], (p) => unitOf(state, p.deal.resource), (p) => p.offered)) continue;
      cut.add(b);
      for (const p of own) left.set(goods(p), (left.get(goods(p)) as number) - p.keep);
    }
    if (cut.size === 0) return plans;
    open = open.filter((p) => !cut.has(p.pair.buyer));
  }
}

/** Carries out one planned deal: one logged "dealTrade" calculation, also when nothing could be delivered. A one-time deal is then over. */
function carryOutDeal(state: GameState, p: DealPlan): DealDelivery {
  const { id, seller, buyer, resource: r, percent, standing } = p.deal;
  const price = state.prices[r] as number;
  const { paid, transport } = dealCost(state, p, p.keep);
  const cutForMoney = p.offered - p.keep;
  const notAvailable = p.deal.amount - p.offered;
  const moves: Calculation['moves'] = [];
  if (p.keep > 0) {
    moves.push({ from: `${seller}.stocks.${r}`, to: `${buyer}.stocks.${r}`, amount: p.keep, reason: `sold by ${seller} to ${buyer}` },
      { from: `${buyer}.money`, to: `${seller}.money`, amount: paid, reason: `${r} bought from ${seller}`, department: 'economy' });
  }
  if (transport > 0) moves.push({ from: `${buyer}.money`, to: `outside.${state.settings.transportMoneyTo}.money`, amount: transport, reason: `transport of ${r} from ${seller}`, department: 'economy' });
  const why = [...(cutForMoney > 0 ? ['not enough money'] : []), ...(notAvailable > 0 ? ['not enough for sale'] : [])];
  const e = calculate(state, { rule: 'dealTrade', section: '17', subject: buyer,
    inputs: { deal: id, [`${r}Agreed`]: p.deal.amount, price, percent, km: p.pair.km, transportRate: p.pair.rate },
    result: { [r]: p.keep, paid, transport, worldValue: p.keep * price, cutForMoney, notAvailable },
    note: `bought from ${seller}${partnerNote(state, buyer, seller)} by ${standing ? 'standing' : 'one-time'} deal ${id}${why.length === 0 ? '' : `: ${why.join(', ')}`}`,
    moves, sets: standing ? [] : [{ address: `world.deals.${id}`, value: 0 }] });
  return { deal: { ...p.deal }, amount: p.keep, paid, transport, cutForMoney, notAvailable, calcId: e.id };
}

/**
 * Takes the buy orders of all countries for this turn and trades. Refused orders change nothing and are logged with
 * the reason ("tradeOrder"), as are all others with what they got; each trade is one calculation ("trade") with its
 * moves: goods, price, transport. `forceOrders` are those of the defence departments, right after the science ones ("materialPurchase"). `scienceOrders` are those of the science departments: they are planned and carried out first and
 * logged as "metalPurchase"; what they buy is not on offer to the others. `agreed` are the agreed deals; those between two countries under a sanction pause ("dealPaused", sanctions.ts). The other deals
 * come next, after what protectors order from their vassals (before them the economy department buys `civilOrders`, the materials of civil satellites, "civilPurchase"), then trade allies buy from each other and the world market shares out the rest (planMarket). Purchases are not demand or supply for the price formula (prices.ts).
 */
export function tradeResources(state: GameState, orders: readonly TradeOrder[], scienceOrders: readonly TradeOrder[] = [], agreed: readonly Deal[] = [], forceOrders: readonly TradeOrder[] = [], armyOil: readonly SupplyOrder[] = [], civilOrders: readonly TradeOrder[] = []): { orders: TradeOrderResult[]; trades: Trade[]; deals: DealDelivery[] } {
  const s = state.settings;
  checkTradeSettings(s);
  const lineOf: (Line | null)[] = [];
  const refusals: string[] = [];
  const lines: Line[] = [];
  for (const o of orders) {
    const buyer = state.countries.findIndex((c) => c.data.id === o.countryId);
    const refusal = tradeRefusal(state, o, lines.filter((l) => l.buyer === buyer).map((l) => l.resource));
    const line: Line | null = refusal !== '' ? null
      : { buyer, resource: o.resource, asked: o.amount, open: o.amount, bought: 0, cutForMoney: 0 };
    if (line !== null) lines.push(line);
    lineOf.push(line);
    refusals.push(refusal);
  }
  const lineFor = (o: TradeOrder): Line => ({ buyer: state.countries.findIndex((c) => c.data.id === o.countryId), resource: o.resource, asked: o.amount, open: o.amount, bought: 0, cutForMoney: 0 });
  const scienceLines = scienceOrders.map(lineFor);
  const forceLines = forceOrders.map(lineFor);
  const forScience = planGroup(state, scienceLines, state.countries.map((c) => c.budget.science), [], false);
  const forForces = planGroup(state, forceLines, state.countries.map((c) => c.budget.defence), forScience, false);
  // Oil for next year's attacks (Phase 12 step 5d): the defence department pays, or the economy department if it has more left (supplies.ts).
  const spentOn = (sales: readonly Sale[]): number[] => {
    const out = state.countries.map(() => 0);
    for (const t of sales) { const c = costOf(state, t.resource, t.amount, t.pair); out[t.pair.buyer] += c.paid + c.transport; }
    return out;
  };
  const oilLines = armyOil.map(lineFor);
  const spentOnPower = spentOn(forForces);
  const oilFrom = new Map<number, 'defence' | 'economy'>();
  const oilPurses = state.countries.map((c, i) => {
    const left = c.budget.defence - spentOnPower[i];
    const asked = oilLines.find((l) => l.buyer === i)?.asked ?? 0;
    const enough = asked * (state.prices.oilKbd as number) * (armyOil.find((o) => o.countryId === c.data.id)?.dearest ?? 1);
    oilFrom.set(i, left >= enough || left >= c.budget.economy ? 'defence' : 'economy');
    return oilFrom.get(i) === 'defence' ? left : c.budget.economy;
  });
  const forAttack = planGroup(state, oilLines, oilPurses, [...forScience, ...forForces], false);
  const spentOnOil = spentOn(forAttack);
  const purses = state.countries.map((c, i) => c.budget.economy - (oilFrom.get(i) === 'economy' ? spentOnOil[i] : 0));
  const civilLines = civilOrders.map(lineFor);
  const forCivil = planGroup(state, civilLines, purses, [...forScience, ...forForces, ...forAttack], false);
  spentOn(forCivil).forEach((n, i) => { purses[i] -= n; });
  const bySelf = [...forScience, ...forForces, ...forAttack, ...forCivil];
  const isPaused = (d: Deal): boolean => blockedGood(state, countryOf(state, d.buyer) as CountryState, countryOf(state, d.seller) as CountryState, d.resource);
  const deals = agreed.filter((d) => !isPaused(d));
  const fromVassals = firstRight(state, lines, purses, bySelf);
  const dealPlans = planDeals(state, deals, purses, [...bySelf, ...fromVassals]);
  const dealMoney = purses.map(() => 0);
  for (const p of dealPlans) {
    const c = dealCost(state, p, p.keep);
    purses[p.pair.buyer] -= c.paid + c.transport;
    dealMoney[p.pair.buyer] += c.paid + c.transport;
  }
  const sold = [...bySelf, ...fromVassals, ...dealPlans.map((p): Sale => ({ resource: p.deal.resource, pair: p.pair, amount: p.keep }))];
  const planned = lines.length === 0 ? fromVassals : [...fromVassals, ...planMarket(state, lines, purses, sold)];
  for (const l of scienceLines) {
    const c = state.countries[l.buyer];
    calculate(state, { rule: 'metalPurchase', section: '47', subject: c.data.id,
      inputs: { [`${l.resource}Asked`]: l.asked, price: state.prices[l.resource] as number, scienceBudget: c.budget.science },
      result: { [`${l.resource}Bought`]: l.bought, cutForMoney: l.cutForMoney, notAvailable: l.asked - l.bought - l.cutForMoney }, note: 'metals for next turn\'s research' });
  }
  for (const l of forceLines) {
    const c = state.countries[l.buyer];
    calculate(state, { rule: 'materialPurchase', section: '53', subject: c.data.id,
      inputs: { [`${l.resource}Asked`]: l.asked, price: state.prices[l.resource] as number, defenceBudget: c.budget.defence },
      result: { [`${l.resource}Bought`]: l.bought, cutForMoney: l.cutForMoney, notAvailable: l.asked - l.bought - l.cutForMoney }, note: 'materials for next turn\'s forces' });
  }
  for (const l of oilLines) {
    calculate(state, { rule: 'supplyPurchase', section: '48', subject: state.countries[l.buyer].data.id,
      inputs: { oilKbdAsked: l.asked, price: state.prices.oilKbd as number, budget: oilPurses[l.buyer] },
      result: { oilKbdBought: l.bought, cutForMoney: l.cutForMoney, notAvailable: l.asked - l.bought - l.cutForMoney }, note: `oil for next year's attack, paid by ${oilFrom.get(l.buyer)}` });
  }
  for (const l of civilLines) {
    calculate(state, { rule: 'civilPurchase', section: '53', subject: state.countries[l.buyer].data.id,
      inputs: { [`${l.resource}Asked`]: l.asked, price: state.prices[l.resource] as number },
      result: { [`${l.resource}Bought`]: l.bought, cutForMoney: l.cutForMoney, notAvailable: l.asked - l.bought - l.cutForMoney }, note: 'materials for next year\'s civil satellites' });
  }

  const results: TradeOrderResult[] = [];
  const sanctioned = new Set([...blockedPairs(state), ...vassalPairs(state)].flatMap((p) => p.split('|')));
  for (let i = 0; i < orders.length; i++) {
    const o = orders[i];
    const line = lineOf[i];
    if (line === null) {
      const e = calculate(state, { rule: 'tradeOrder', section: '53', subject: countryOf(state, o.countryId) === null ? 'world' : o.countryId,
        inputs: {}, result: { refused: 1 }, note: `refused: buy ${String(o.amount)} ${String(o.resource)}: ${refusals[i]}` });
      results.push({ order: o, refusal: refusals[i], bought: 0, cutForMoney: 0, notAvailable: 0, calcId: e.id });
      continue;
    }
    const notAvailable = line.asked - line.bought - line.cutForMoney;
    const why: string[] = [];
    if (line.cutForMoney > 0) why.push('not enough money');
    if (notAvailable > 0) why.push(sanctioned.has(o.countryId) ? 'not enough for sale in countries open to it under sanctions or in a war' : 'not enough for sale');
    const e = calculate(state, { rule: 'tradeOrder', section: '53', subject: o.countryId,
      inputs: { [`${o.resource}Asked`]: line.asked, price: state.prices[o.resource] as number, economyBudget: state.countries[line.buyer].budget.economy, ...(dealMoney[line.buyer] > 0 ? { paidForDeals: dealMoney[line.buyer] } : {}) },
      result: { [`${o.resource}Bought`]: line.bought, cutForMoney: line.cutForMoney, notAvailable, refused: 0 },
      note: why.length === 0 ? 'filled' : why.join(', ') });
    results.push({ order: o, refusal: '', bought: line.bought, cutForMoney: line.cutForMoney, notAvailable, calcId: e.id });
  }

  const trades: Trade[] = [];
  const trade = (t: Sale, department: 'science' | 'defence' | 'economy'): void => {
    const r = t.resource as ResourceKey;
    const buyer = state.countries[t.pair.buyer].data.id;
    const seller = state.countries[t.pair.seller].data.id;
    const price = state.prices[r] as number;
    const { paid, transport, share } = costOf(state, r, t.amount, t.pair);
    const more = shareLog(state, r, t.amount, share);
    const moves: Calculation['moves'] = [
      { from: `${seller}.stocks.${r}`, to: `${buyer}.stocks.${r}`, amount: t.amount, reason: `sold by ${seller} to ${buyer}` },
      { from: `${buyer}.money`, to: `${seller}.money`, amount: paid, reason: `${r} bought from ${seller}`, department },
    ];
    if (transport > 0) {
      moves.push({ from: `${buyer}.money`, to: `outside.${s.transportMoneyTo}.money`, amount: transport, reason: `transport of ${r} from ${seller}`, department });
    }
    const e = calculate(state, { rule: 'trade', section: '53', subject: buyer,
      inputs: { price, ...more.inputs, km: t.pair.km, transportRate: t.pair.rate }, result: { [r]: t.amount, paid, transport, ...more.result }, note: `bought from ${seller}${partnerNote(state, buyer, seller)}`, moves });
    trades.push({ buyer, seller, resource: r, amount: t.amount, paid, transport, calcId: e.id });
  };
  for (const t of forScience) trade(t, 'science');
  for (const t of forForces) trade(t, 'defence');
  for (const t of forAttack) trade(t, oilFrom.get(t.pair.buyer) as 'defence' | 'economy');
  for (const t of forCivil) trade(t, 'economy');
  const delivered = dealPlans.map((p) => carryOutDeal(state, p));
  for (const d of agreed) {
    if (!isPaused(d)) continue;
    calculate(state, { rule: 'dealPaused', section: '17', subject: d.buyer, inputs: { deal: d.id, [`${d.resource}Agreed`]: d.amount }, result: { [d.resource]: 0 },
      note: `deal ${d.id} with ${d.seller} pauses: a sanction stops all trade between the two` });
  }
  for (const t of planned) trade(t, 'economy');
  return { orders: results, trades, deals: delivered };
}

/**
 * The trade part of stage 8 (section 41): after home use (stage 4) and every country's decisions, before stage 9 takes
 * back what was not sold. Goods bought can be used next turn (carryover.ts). Only the science and defence departments buy by themselves, and
 * agreed deals are delivered; no other orders until players and the AI exist.
 */
export function tradeStage(state: GameState, orders: readonly TradeOrder[] = []): ReturnType<typeof tradeResources> {
  return tradeResources(state, orders, metalOrders(state), Object.values(state.deals).filter((d) => d.status === 2), materialOrders(state), supplyOrders(state), civilMaterialOrders(state));
}
