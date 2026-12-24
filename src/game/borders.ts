// Border policy (Phase 12 step 5e-4, section 8; owner, 24 December 2026). Every country has open doors or takes no immigrants; people can
// always leave. An order stands until it is changed; without one the doors stay open. It counts in the migration of the same turn
// (population.ts). Closing the borders to tourists and spies (section 46) is another rule, not built yet.
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';

export type BorderPolicy = 'open' | 'closed';
const policies: readonly string[] = ['open', 'closed'];

export interface BorderResult {
  countryId: string;
  order: BorderPolicy;
  /** Why it was refused; empty when done. */
  refusal: string;
  calcId: number;
}

/** An order per country, or null; null for all until players and the AI exist. */
export type BorderOrdersOf = (countryId: string) => BorderPolicy | null;

/** Stage 2, right after the systems of government. One logged "borders" calculation per order. */
export function borderStage(state: GameState, ordersOf: BorderOrdersOf = () => null): BorderResult[] {
  const out: BorderResult[] = [];
  for (const c of state.countries) {
    const id = c.data.id;
    const order = ordersOf(id);
    if (order === null) continue;
    const refusal = policies.includes(order) ? '' : `unknown border policy: ${String(order)}`;
    const closed = order === 'closed' ? 1 : 0;
    const e = calculate(state, { rule: 'borders', section: '8', subject: id, inputs: { closedBefore: c.bordersClosed }, result: { refused: refusal === '' ? 0 : 1 },
      note: refusal === '' ? `done: ${order === 'open' ? 'open doors' : 'no immigration'}` : `refused: ${refusal}`,
      sets: refusal === '' && closed !== c.bordersClosed ? [{ address: `${id}.bordersClosed`, value: closed }] : [] });
    out.push({ countryId: id, order, refusal, calcId: e.id });
  }
  return out;
}
