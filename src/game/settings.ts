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
  /** Fixed by the owner (section 4.2): yearly timber in m³ per km² of forest, the same for every country. World
   *  average: about 4 billion m³ of wood removed per year ÷ 40.6 million km² of forest (FAO), rounded to 100. */
  timberM3PerKm2: 100,
  /** Fixed by the owner (section 25, agreed): share of the national budget a member pays to its alliance. */
  allianceContribution: { voluntary: 0.25, forced: 0.50 },
  /** OPEN — not chosen (sections 39, 53.1). How the start seed is chosen, for example from the clock at game start
   *  or typed in by the player. Until the owner decides, newGame(seed) needs an explicit seed. */
  startSeed: null,
  /** Fixed by the owner (section 42 rule 3, 17 December 2026): the smallest amount the accounts hold. Money and debt
   *  move in whole money units, every resource in whole units of its own measure; workers are always whole people.
   *  Only whole numbers (1, 10, 1000 …) are accepted, so totals add up exactly. */
  roundingUnit: { money: 1, resources: 1 },
} as const;

export type Settings = typeof settings;
