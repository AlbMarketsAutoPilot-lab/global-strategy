// Tourist money (Phase 5 step 8, sections 6 and 11; owner, 22 December 2026). Stage 9, after GDP, so it can be spent next
// turn: 5% of tourism output goes into the national budget as tourist fees and 5% into the infrastructure stock, both
// paid by the tourists. Tourism output itself is in GDP and taxed like any other; the fee comes on top and is not taxed.
// Infrastructure loses 5% a turn first (section 11). Phase 6 adds the infrastructure budget to the same formula.
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';

export function tourismStage(state: GameState): void {
  const s = state.settings;
  for (const [k, v] of [['tourism.budgetShare', s.tourism.budgetShare], ['tourism.infrastructureShare', s.tourism.infrastructureShare], ['infrastructureWear', s.infrastructureWear]] as const) {
    if (!(v >= 0 && v <= 1)) throw new Error(`${k} must be a number from 0 to 1: ${v}`);
  }
  const unit = unitOf(state, 'money');
  for (const c of state.countries) {
    const id = c.data.id;
    const tourismOutput = c.output.tourism;
    const fees = roundDown(tourismOutput * s.tourism.budgetShare, unit);
    if (fees > 0) {
      calculate(state, { rule: 'touristFees', section: '6', subject: id, inputs: { tourismOutput, share: s.tourism.budgetShare }, result: { fees },
        moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount: fees, reason: 'tourist fees' }] });
    }
    const before = c.infrastructure;
    const fromTourists = tourismOutput * s.tourism.infrastructureShare;
    const infrastructure = roundDown(before * (1 - s.infrastructureWear) + fromTourists, unit);
    if (infrastructure === before) continue;
    calculate(state, { rule: 'infrastructure', section: '11', subject: id, inputs: { before, wearRate: s.infrastructureWear, fromTourists }, result: { infrastructure },
      sets: [{ address: `${id}.infrastructure`, value: infrastructure }] });
  }
}
