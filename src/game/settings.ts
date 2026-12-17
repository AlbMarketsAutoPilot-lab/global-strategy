// Starting settings for the turn-1 world (Phase 1 step 9). Values marked OPEN are provisional: the master concept
// gives them but marks them "to test", so they are set later by testing, not decided here.

export const settings = {
  /** OPEN — to test. Constant A: money units per effective worker per year on turn 1 (section 7). */
  productionConstantA: 1000,
  /** OPEN — to test. Starting age split, same for every country (section 8). Shares add up to 1. */
  ageSplit: { children: 0.25, workingAge: 0.65, elderly: 0.10 },
  /** OPEN — to test. Workforce = working age × this share (section 8). */
  workforceShare: 0.70,
  /** Fixed by the owner (section 8): every country starts with these worker shares. Shares add up to 1. */
  skillSplit: { unskilled: 0.89, skilled: 0.10, expert: 0.01 },
} as const;

export type Settings = typeof settings;
