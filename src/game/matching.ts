// Sharing out a good when some buyers may not buy from some sellers (Phase 8 step 5, sanctions.ts). Every buyer gets the same share
// of what it asked, like equalShares in trade.ts. Only buyers whose open sellers have too little for that share get less: all that
// these sellers have. The others share the rest equally. Others give way: they buy from sellers that are closed to such a buyer.
// Only used by the market for goods with a closed pair; without sanctions trade.ts works as before. Plain functions, no game state.

type Amount = number | bigint;
/** sent[seller].get(buyer) = what this seller delivers to this buyer. */
type Sent<T extends Amount> = readonly Map<number, T>[];

/** The shortest chain of swaps that brings `buyer` one more delivery: it buys from a seller, whose earlier buyer goes to another one,
 *  and so on to a seller with goods left. hops = who now buys where, from the end of the chain to `buyer`; null if there is no such
 *  chain, and then `buyers` are those who together ask for more than all their open sellers have. */
export function route<T extends Amount>(buyer: number, open: readonly (readonly number[])[], sent: Sent<T>, free: readonly T[]): { hops: [number, number][] | null; buyers: number[] } {
  const buyers = [buyer];
  const leaves = new Map<number, number>([[buyer, -1]]); // the seller each buyer would give up
  const via = new Map<number, number>();
  for (let k = 0; k < buyers.length; k++) {
    const b = buyers[k];
    for (const s of open[b]) {
      if (via.has(s)) continue;
      via.set(s, b);
      if (free[s] > 0) {
        const hops: [number, number][] = [];
        for (let at = s; at !== -1; at = leaves.get(via.get(at) as number) as number) hops.push([via.get(at) as number, at]);
        return { hops, buyers };
      }
      for (const [x, n] of sent[s]) {
        if (!(n > 0) || leaves.has(x)) continue;
        leaves.set(x, s);
        buyers.push(x);
      }
    }
  }
  return { hops: null, buyers };
}

/** The most that can move along a chain. */
export function mostAlong<T extends Amount>(hops: readonly [number, number][], sent: Sent<T>, free: readonly T[], most: T): T {
  let n = free[hops[0][1]] < most ? free[hops[0][1]] : most;
  for (let i = 1; i < hops.length; i++) {
    const held = sent[hops[i][1]].get(hops[i - 1][0]) as T;
    if (held < n) n = held;
  }
  return n;
}

function moveAlong(hops: readonly [number, number][], sent: Sent<bigint>, free: bigint[], n: bigint): void {
  free[hops[0][1]] -= n;
  for (let i = 0; i < hops.length; i++) {
    const [b, s] = hops[i];
    sent[s].set(b, (sent[s].get(b) ?? 0n) + n);
    if (i > 0) sent[s].set(hops[i - 1][0], (sent[s].get(hops[i - 1][0]) as bigint) - n);
  }
}

/** Delivers up to `want` more units to one buyer. Returns null when it got them all, or else the buyers who ask for too much together. */
function serve(buyer: number, want: bigint, open: readonly (readonly number[])[], sent: Sent<bigint>, free: bigint[]): number[] | null {
  let left = want;
  while (left > 0n) {
    const { hops, buyers } = route(buyer, open, sent, free);
    if (hops === null) return buyers;
    const n = mostAlong(hops, sent, free, left);
    moveAlong(hops, sent, free, n);
    left -= n;
  }
  return null;
}

/**
 * How much each buyer gets, in whole units: the largest equal share of what it asked that can really be delivered; then the same
 * again for those who can still get more. open[buyer] = the sellers it may buy from. Units left over by rounding down go to the
 * largest remainders (ties: earlier buyer first), as in splitAmount.
 */
export function openShares(asked: readonly number[], supply: readonly number[], open: readonly (readonly number[])[], unit: number): number[] {
  const ask = asked.map((n) => BigInt(n / unit)); // exact, so that a share a hair too large is never taken for one that fits
  const have = supply.map((n) => BigInt(n / unit));
  const out = asked.map(() => 0n);
  let sellers = open.map((list) => list.filter((s) => have[s] > 0n));
  let left = ask.map((_, b) => b).filter((b) => ask[b] > 0n && sellers[b].length > 0);
  while (left.length > 0) {
    // The share is num ÷ den. While it is too large, some buyers together want more than their open sellers have: they set it lower.
    // It starts with all buyers together.
    const goodsOf = (buyers: readonly number[]): bigint => [...new Set(buyers.flatMap((b) => sellers[b]))].reduce((n, s) => n + have[s], 0n);
    const askedBy = (buyers: readonly number[]): bigint => buyers.reduce((n, b) => n + ask[b], 0n);
    let group = left;
    let num = goodsOf(group);
    let den = askedBy(group);
    if (num >= den) {
      num = den = 1n;
      group = [];
    }
    for (;;) {
      const free = have.map((n) => n * den);
      const sent = have.map(() => new Map<number, bigint>());
      let short: number[] | null = null;
      for (const b of left) {
        short = serve(b, ask[b] * num, sellers, sent, free);
        if (short !== null) break;
      }
      if (short === null) break;
      group = short;
      num = goodsOf(group);
      den = askedBy(group);
    }
    if (group.length === 0) { // everyone left gets all it asked
      for (const b of left) out[b] = ask[b];
      break;
    }
    // This group takes all the goods open to it: whole units, rounded down, then one more each while there are any.
    const goods = new Set(group.flatMap((b) => sellers[b]));
    const free = have.map((n, s) => (goods.has(s) ? n : 0n));
    const sent = have.map(() => new Map<number, bigint>());
    let over = num;
    for (const b of group) {
      out[b] = (ask[b] * num) / den;
      over -= out[b];
      serve(b, out[b], sellers, sent, free);
    }
    const rest = group.map((b) => ({ b, rem: (ask[b] * num) % den })).sort((x, y) => (x.rem === y.rem ? x.b - y.b : x.rem > y.rem ? -1 : 1));
    for (const { b } of rest) {
      if (over === 0n) break;
      if (serve(b, 1n, sellers, sent, free) !== null) continue;
      out[b] += 1n;
      over -= 1n;
    }
    for (const s of goods) have[s] = 0n;
    sellers = sellers.map((list) => list.filter((s) => have[s] > 0n));
    const done = new Set(group);
    left = left.filter((b) => !done.has(b) && sellers[b].length > 0);
  }
  return out.map((n) => Number(n) * unit);
}
