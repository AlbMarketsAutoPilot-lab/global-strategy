// Settings for tests that need unassigned workers: nobody is placed at the start and nobody is placed automatically
// (the defaults before Phase 5 step 1).
import { settings, type Settings } from '../src/game/settings.ts';

export const idleStart: Settings = { ...settings, startAllocation: 'allUnassigned', unassignedWorkers: 'wait' };
