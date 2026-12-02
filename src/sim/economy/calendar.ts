import { gameMinutes, START_HOUR } from '../clock';
import type { World } from '../types';
import type { Season } from './types';

export const SEASON_DAYS = 3;
export const SEASONS: Season[] = ['primavera', 'verao', 'outono', 'inverno'];
export const SEASON_NAMES: Record<Season, string> = { primavera: 'Primavera', verao: 'Verão', outono: 'Outono', inverno: 'Inverno' };

/** Dias completos desde o início (0 = Primavera, dia 1). Os dias viram às 06:00. */
export function dayIndex(world: World): number {
  return Math.floor((gameMinutes(world.clock) - START_HOUR * 60) / 1440);
}

export function seasonOf(world: World): Season {
  return SEASONS[Math.floor(dayIndex(world) / SEASON_DAYS) % SEASONS.length];
}

export function dayInSeason(world: World): 1 | 2 | 3 {
  return ((dayIndex(world) % SEASON_DAYS) + 1) as 1 | 2 | 3;
}

/** Dias até o próximo inverno começar (0 durante o inverno). */
export function daysUntilWinter(world: World): number {
  const yearDay = dayIndex(world) % (SEASON_DAYS * SEASONS.length);
  const winterStart = SEASON_DAYS * 3;
  return yearDay >= winterStart ? 0 : winterStart - yearDay;
}

export function formatSeason(world: World): string {
  return `${SEASON_NAMES[seasonOf(world)]}, dia ${dayInSeason(world)} de ${SEASON_DAYS}`;
}
