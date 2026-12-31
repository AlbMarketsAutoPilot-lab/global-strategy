// The settings without uprisings (Phase 12 step 12), for games whose separate models follow other rules; the uprisings themselves: uprisings.test.ts.
import { settings, type Settings } from '../src/game/settings.ts';

const s = structuredClone(settings) as unknown as { war: { uprising: { startBelow: number } } };
s.war.uprising.startBelow = -200;
export const noUprisings = s as unknown as Settings;
