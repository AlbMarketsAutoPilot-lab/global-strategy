// Revolts (Phase 6 step 8, sections 13 and 46; owner, 22 December 2026).
// - The last part of stage 9, right after happiness H. H below the revolt threshold of the country's system for
//   settings.revolt.startTurns turns in a row starts a revolt; it acts from the next turn. H at the threshold is not below it.
// - A revolt goes on until H is no longer below the threshold, plus one extra turn. If H falls below again at the end of
//   that extra turn, the revolt goes on without a new wait.
// - Damage: a strike in every turn of a revolt, the extra turn included. It closes the share damageShare × |H| (H = −30: 15%;
//   none when H is 0 or more) of every economic sector: workers, machines and mines, so output, energy and materials all fall
//   by that share, and the tax follows a turn later. Nothing else is reduced. Strikers have a job: they are not unemployed,
//   and nobody takes their place. Government, health and teaching staff and students do not strike.
// - When a revolt is over, the country may change its system of government for settings.revolt.systemChangeTurns turns
//   (country.systemChangeOpen counts them down); one change closes it (systems.ts).
// Uprisings in conquered countries are in uprisings.ts. Dark ages (section 52) wait for a later phase.
import type { GameState } from './state.ts';
import type { CountryState } from './world-turn1.ts';
import type { Settings } from './settings.ts';
import { calculate } from './calclog.ts';
import { systemRules } from './systems.ts';
import { fightingShare } from './uprising-terms.ts';
import { ownWavesLost } from './war-terms.ts';

/** country.revolt: none, in revolt, or in the extra turn after happiness came back. */
export const revoltPhases = { none: 0, revolt: 1, extraTurn: 2 } as const;

/** Share of every economic sector that is on strike in the turn being played, from last turn's happiness: 0 without a revolt. */
export function strikeShare(c: CountryState, s: Settings): number {
  const { damageShare } = s.revolt;
  if (!(damageShare >= 0 && damageShare < 1)) throw new Error(`revolt.damageShare must be a number from 0 to below 1: ${damageShare}`);
  return c.revolt === revoltPhases.none ? 0 : (damageShare * Math.max(0, -c.happiness)) / 100;
}

/** Share of every economic sector that stands still because the enemy holds that part of the country (Phase 12 step 4, section 48):
 *  settings.war.outputPerWave for every lost wave, from the front after the last battle. ★ It works like a strike: those workers are not
 *  unemployed, and nobody takes their place. Government, military, research and students go on. */
export function occupiedShare(state: GameState, c: CountryState): number {
  const { outputPerWave } = state.settings.war;
  if (!(outputPerWave >= 0 && outputPerWave < 0.25)) throw new Error(`war.outputPerWave must be a number from 0 to below 0.25: ${outputPerWave}`);
  return outputPerWave * ownWavesLost(state, c.data.id);
}

/** The share that works: neither on strike, nor in the hands of the enemy, nor fighting in an uprising. */
export const atWork = (state: GameState, c: CountryState): number => (1 - strikeShare(c, state.settings)) * (1 - occupiedShare(state, c)) * (1 - fightingShare(state, c));

/** End of stage 9, after happinessStage: starts and ends revolts and counts down the turns in which a system may be changed.
 *  One logged "revolt" calculation per country for which something changes. */
export function revoltStage(state: GameState): void {
  const { startTurns, systemChangeTurns } = state.settings.revolt;
  for (const [k, v] of [['startTurns', startTurns], ['systemChangeTurns', systemChangeTurns]] as const) {
    if (!(Number.isSafeInteger(v) && v >= 1)) throw new Error(`revolt.${k} must be a whole number, 1 or more: ${v}`);
  }
  for (const c of state.countries) {
    const id = c.data.id;
    const threshold = systemRules(c, state.settings).revoltThreshold;
    const below = c.happiness < threshold;
    const unhappyTurns = below ? c.unhappyTurns + 1 : 0;
    let systemChangeOpen = Math.max(0, c.systemChangeOpen - 1);
    let revolt: number = revoltPhases.none;
    let note = '';
    if (c.revolt === revoltPhases.none) {
      if (unhappyTurns >= startTurns) {
        revolt = revoltPhases.revolt;
        note = 'a revolt starts next turn';
      }
    } else if (below) {
      revolt = revoltPhases.revolt;
      note = 'the revolt goes on';
    } else if (c.revolt === revoltPhases.revolt) {
      revolt = revoltPhases.extraTurn;
      note = 'happiness is back: one more turn of revolt';
    } else {
      systemChangeOpen = systemChangeTurns;
      note = 'the revolt is over: the system of government may be changed';
    }
    const sets: { address: string; value: number }[] = [];
    for (const [k, v] of [['unhappyTurns', unhappyTurns], ['revolt', revolt], ['systemChangeOpen', systemChangeOpen]] as const) {
      if (v !== c[k]) sets.push({ address: `${id}.${k}`, value: v });
    }
    if (sets.length === 0) continue;
    calculate(state, { rule: 'revolt', section: '13', subject: id,
      inputs: { happiness: c.happiness, threshold, revoltBefore: c.revolt, unhappyTurnsBefore: c.unhappyTurns, changeOpenBefore: c.systemChangeOpen },
      result: { unhappyTurns, revolt, systemChangeOpen }, ...(note === '' ? {} : { note }), sets });
  }
}
