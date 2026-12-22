// For tests about capacity, stocks, prices and trade alone: the extraction part of stage 4 with every mine running in
// full, as if it had all the workers and energy it needs (as the game did before Phase 5 step 3).
import { extract, extractionStage, minedKeys, type CapacityOrdersOf, type CapacityResult } from '../src/game/extraction.ts';
import type { GameState } from '../src/game/state.ts';

export function fullMinesStage(state: GameState, ordersOf?: CapacityOrdersOf): CapacityResult[] {
  return extractionStage(state, (c) => { extract(state, c, minedKeys(state.settings), 1); }, ordersOf);
}
