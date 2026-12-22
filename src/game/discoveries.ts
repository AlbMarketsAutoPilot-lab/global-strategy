// Names of the announced discoveries (Phase 7 step 1, sections 14, 47 and 53.1; owner, 22 December 2026). Not in the concept:
// 7 generic names per sub-branch, shuffled once when the game starts from the seed's `discoveries` stream, so every country
// meets them in the same order. Levels 1 to 7 use them as they are, 8 to 14 with "II", 15 to 20 with "III". A name never
// changes a result. "Space colony" is the "Colonize space" of section 54: a normal discovery. "Discovery of eternal life" is
// not here: it is the science victory's project.
import { nextInt, type RandomState } from './random.ts';
import { subBranchKeys, type SubBranchKey } from './world-turn1.ts';

export type Discoveries = Record<SubBranchKey, string[]>;

export const discoveryNames: Readonly<Record<SubBranchKey, readonly string[]>> = {
  land: ['Composite armour', 'Mobile artillery', 'Night vision', 'Field drones', 'Active protection', 'Rapid bridging', 'Secure field radio'],
  sea: ['Quiet propulsion', 'Long-range sonar', 'Hull coatings', 'Unmanned vessels', 'Deep-water docking', 'Fleet data link', 'Coastal defence'],
  air: ['Stealth shaping', 'Precision guidance', 'Aerial refuelling', 'Autonomous wingmen', 'Long-range radar', 'High-altitude engines', 'Air defence network'],
  space: ['Orbital tracking', 'Early-warning system', 'Protected satellites', 'Orbital manoeuvring', 'Space surveillance', 'Signal shielding', 'Rapid launch'],
  agriculture: ['Drought-resistant crops', 'Precision farming', 'Drip irrigation', 'Soil sensors', 'Better fertilisers', 'Vertical farms', 'Smart greenhouses'],
  mining: ['Deep drilling', 'Ore sorting', '3D seismic mapping', 'Remote-controlled mines', 'Low-waste refining', 'Tunnel boring', 'Tailings recovery'],
  energy: ['High-efficiency turbines', 'Smart grid', 'Modular reactors', 'Low-loss power lines', 'Heat recovery', 'Combined-cycle plants', 'Grid storage'],
  industry: ['Low-carbon steel', 'Continuous casting', 'Advanced chemicals', 'Predictive maintenance', 'Electric furnaces', 'Industrial recycling', 'Process automation'],
  manufacturing: ['3D printing', 'Modular assembly', 'Precision machining', 'Digital twins', 'Flexible production lines', 'Laser welding', 'Automated quality control'],
  services: ['Digital public services', 'Mobile payments', 'Online learning', 'Smart logistics desks', 'Customer analytics', 'Remote work platforms', 'One-stop offices'],
  robotics: ['Collaborative robots', 'Machine vision', 'Autonomous vehicles', 'Robotic arms', 'Swarm robotics', 'Soft grippers', 'Self-learning machines'],
  semiconductors: ['Smaller transistors', '3D chip stacking', 'Power chips', 'Photonic chips', 'Low-power processors', 'Advanced lithography', 'Memory breakthrough'],
  artificialIntelligence: ['Language models', 'Image recognition', 'Planning systems', 'Scientific AI', 'Forecasting models', 'Reasoning engines', 'AI assistants'],
  computing: ['Fibre networks', 'Cloud computing', 'Quantum computing', 'Secure encryption', 'Wireless broadband', 'Edge computing', 'Supercomputers'],
  materials: ['Graphene', 'High-strength alloys', 'Self-healing concrete', 'Superconductors', 'Ceramic composites', 'Corrosion-proof coatings', 'Smart materials'],
  renewableEnergy: ['Solid-state batteries', 'High-yield solar cells', 'Offshore wind', 'Tidal power', 'Green hydrogen', 'Deep geothermal', 'Long-life storage'],
  satellites: ['Weather satellites', 'Satellite navigation', 'Reusable rockets', 'Satellite internet', 'Earth observation', 'Orbital station', 'Space colony'],
  transport: ['High-speed rail', 'Container automation', 'Electric trucks', 'Efficient ship engines', 'Route optimisation', 'Smart ports', 'Cargo drones'],
  medicine: ['New antibiotics', 'Gene therapy', 'Early cancer detection', 'Robotic surgery', 'Artificial organs', 'Targeted drugs', 'Advanced imaging'],
  publicHealth: ['Universal vaccines', 'Clean water systems', 'Disease surveillance', 'Newborn screening', 'Malaria control', 'Safe sanitation', 'Mobile clinics'],
  biotechnology: ['Gene editing', 'High-yield seeds', 'Cultured proteins', 'Nitrogen-fixing crops', 'Bio-fertilisers', 'Pest-resistant plants', 'Precision fermentation'],
  longevity: ['Cell repair', 'Healthy ageing therapy', 'Bone regeneration', 'Memory protection', 'Heart renewal', 'Ageing biomarkers', 'Immune renewal'],
  wellbeing: ['Mental health care', 'Stress reduction', 'Sleep medicine', 'Healthy cities', 'Noise reduction', 'Community care', 'Balanced working time'],
};

/** The names in this game's order (Fisher–Yates). Moves the `discoveries` stream forward. */
export function shuffledDiscoveries(random: RandomState): Discoveries {
  const out = {} as Discoveries;
  for (const k of subBranchKeys) {
    const names = [...discoveryNames[k]];
    for (let i = names.length - 1; i > 0; i--) {
      const j = nextInt(random, 'discoveries', 0, i);
      [names[i], names[j]] = [names[j], names[i]];
    }
    out[k] = names;
  }
  return out;
}

/** The name announced when a sub-branch reaches this level (from 1). */
export function discoveryName(d: Discoveries, k: SubBranchKey, level: number): string {
  if (!Number.isSafeInteger(level) || level < 1) throw new Error(`A discovery needs a level from 1: ${level}`);
  const names = d[k];
  const round = Math.floor((level - 1) / names.length);
  return names[(level - 1) % names.length] + (round === 0 ? '' : ` ${'I'.repeat(round + 1)}`);
}
