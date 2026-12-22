// What the test page and the game beside it say to each other (Phase 8b).

export type ToGame = { type: 'start'; withPlan: boolean } | { type: 'play' };

export interface WorldView {
  gdp: number;
  population: number;
  reserve: number;
}

export type FromGame =
  | { type: 'position'; /** The turn to play next. */ turn: number; /** How long the last turn took; 0 for a new game. */ ms: number; fingerprint: string; world: WorldView }
  | { type: 'problem'; text: string };

/** fingerprints.json, written by scripts/page-build.ts: after turn 1, 2, … as played by Node. */
export interface KnownFingerprints {
  withPlan: string[];
  withoutOrders: string[];
}
