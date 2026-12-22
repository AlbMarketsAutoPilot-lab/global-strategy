// Resources (Phase 4, sections 4.2 and 53). Step 1: game units and yearly limits. The data file stays in real units;
// this file turns real yearly amounts into whole game units (settings.resourceUnits). Limits are calculated when
// needed, not stored, so changing a unit changes every limit. Nothing is extracted here.
import { resourceKeys, type CountryState, type ResourceKey } from './world-turn1.ts';
import { settings as defaultSettings, type Settings } from './settings.ts';

/** A country's real yearly amount of one resource, in the data file's measure (timber: m³). */
export function realYearlyAmount(c: CountryState, key: ResourceKey): number {
  if (key === 'forestKm2') return c.timberM3; // timber is a yearly cut, not the forest area
  if (key === 'fishT' && !c.data.coastal) return 0; // fish only if coastal (section 53)
  return c.data[key]; // uranium is already cumulative production ÷ 50 (section 4.2)
}

/** The most a country can extract of one resource per year, in whole game units (nearest unit). */
export function yearlyLimit(c: CountryState, key: ResourceKey, s: Settings = defaultSettings): number {
  const unit: number = s.resourceUnits[key];
  if (!(unit > 0)) throw new Error(`resourceUnits.${key} must be above 0`);
  return Math.round(realYearlyAmount(c, key) / unit);
}

/** All 13 yearly limits of a country, in whole game units. */
export function yearlyLimits(c: CountryState, s: Settings = defaultSettings): Record<ResourceKey, number> {
  return Object.fromEntries(resourceKeys.map((k) => [k, yearlyLimit(c, k, s)])) as Record<ResourceKey, number>;
}
