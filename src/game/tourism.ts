// Tourist money (Phase 5 step 8, sections 6 and 11; owner, 22 December 2026). Stage 9, after GDP, so it can be spent next
// turn: 5% of tourism output goes into the national budget as tourist fees and 5% into the infrastructure stock, both
// paid by the tourists. Tourism output itself is in GDP and taxed like any other; the fee comes on top and is not taxed.
// The infrastructure part is added in services.ts, with the wear and the infrastructure budget (Phase 6 step 5).
import type { GameState } from './state.ts';
import { calculate } from './calclog.ts';
import { roundDown, unitOf } from './ledger.ts';

export function tourismStage(state: GameState): void {
  const s = state.settings;
  const share = s.tourism.budgetShare;
  if (!(share >= 0 && share <= 1)) throw new Error(`tourism.budgetShare must be a number from 0 to 1: ${share}`);
  const unit = unitOf(state, 'money');
  for (const c of state.countries) {
    const id = c.data.id;
    const tourismOutput = c.output.tourism;
    const fees = roundDown(tourismOutput * share, unit);
    if (fees > 0) {
      calculate(state, { rule: 'touristFees', section: '6', subject: id, inputs: { tourismOutput, share }, result: { fees },
        moves: [{ from: 'outside.economy.money', to: `${id}.money`, amount: fees, reason: 'tourist fees' }] });
    }
  }
}
