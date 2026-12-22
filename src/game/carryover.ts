// Stocks at the end of a turn (Phase 4 step 4, section 17: "Unsold surplus is not stored: mines simply produce
// less"). Food is never stored (Phase 5 step 4). Owner, 22 December 2026: what was not used or sold goes back to outside.nature; goods bought this turn are
// kept, because trade comes after use, so they can only be used next turn. What is still unused then is lost.
import type { GameState } from './state.ts';
import { resourceKeys, type ResourceKey } from './world-turn1.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';
import { yearlyLimit } from './resources.ts';

/** Units each stock account received from other countries this turn, by address (<country>.stocks.<resource>). */
function boughtThisTurn(state: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  const moves = state.ledger.moves;
  for (let i = moves.length - 1; i >= 0 && moves[i].turn === state.turn; i--) {
    const m = moves[i];
    if (m.from.split('.')[1] !== 'stocks' || m.to.split('.')[1] !== 'stocks') continue;
    out[m.to] = (out[m.to] ?? 0) + m.amount;
  }
  return out;
}

/**
 * The start of stage 9, after use (stage 4) and trade: each stock keeps at most what was bought this turn plus
 * settings.stockCarryOver × the yearly limit, rounded down to whole units. The rest is lost: one logged calculation
 * per country ("stockCarryOver"), one move per resource.
 */
export function carryOverStage(state: GameState): void {
  const years: Record<ResourceKey, number | null> = state.settings.stockCarryOver;
  for (const r of resourceKeys) {
    const y = years[r];
    if (y !== null && !(Number.isFinite(y) && y >= 0)) throw new Error(`stockCarryOver.${r} must be null or a number, 0 or more: ${y}`);
  }
  const boughtBy = boughtThisTurn(state);
  for (const c of state.countries) {
    const id = c.data.id;
    const inputs: Record<string, number> = {};
    const result: Record<string, number> = {};
    const moves: { from: string; to: string; amount: number; reason: string }[] = [];
    for (const r of resourceKeys) {
      const y = years[r];
      const stock = c.stocks[r];
      if (y === null || stock === 0) continue;
      const address = `${id}.stocks.${r}`;
      const bought = boughtBy[address] ?? 0;
      const reserve = y === 0 ? 0 : roundDown(y * yearlyLimit(c, r, state.settings), unitOf(state, r));
      const kept = Math.min(stock, bought + reserve);
      const lost = stock - kept;
      if (lost === 0) continue;
      inputs[`${r}Stock`] = stock;
      inputs[`${r}Bought`] = bought;
      inputs[`${r}Reserve`] = reserve;
      result[`${r}Kept`] = kept;
      result[`${r}Lost`] = lost;
      moves.push({ from: address, to: `outside.nature.${r}`, amount: lost, reason: 'surplus not stored' });
    }
    if (c.stocks.food > 0) {
      inputs.foodStock = c.stocks.food;
      result.foodLost = c.stocks.food;
      moves.push({ from: `${id}.stocks.food`, to: 'outside.nature.food', amount: c.stocks.food, reason: 'surplus not stored' });
    }
    if (moves.length > 0) calculate(state, { rule: 'stockCarryOver', section: '17', subject: id, inputs, result, note: 'surplus not stored', moves });
  }
}
