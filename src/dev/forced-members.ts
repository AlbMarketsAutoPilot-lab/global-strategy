// Makes a country a forced member, for tests and trials only (Phase 9 step 5; owner, 22 December 2026). Not a game rule: the files in
// src/game never import it. A real game makes forced members by a default (defaults.ts, Phase 10) and later by a capture (Phase 12).
import { calculate } from '../game/calclog.ts';
import { foundSets } from '../game/alliances.ts';
import type { GameState } from '../game/state.ts';

/** The country becomes a forced member under this leader; a leader without an alliance founds one. */
export function forceMember(state: GameState, leaderId: string, countryId: string): void {
  if (leaderId === countryId) throw new Error(`${countryId} cannot be forced under itself`);
  const now = state.countries.find((c) => c.data.id === countryId)?.allianceId;
  if (now !== null) throw new Error(`${countryId} is unknown or already in an alliance`);
  const { alliance, sets } = foundSets(state, leaderId);
  if (alliance.leaderId !== leaderId) throw new Error(`${leaderId} does not lead its alliance`);
  calculate(state, { rule: 'testForcedMember', section: '26', subject: countryId, inputs: {}, result: {}, sets: [...sets, { address: `${countryId}.membership.${alliance.id}`, value: 2 }] });
}
