import type { ClockState } from './types';

/** 30 s reais em 1x = 1 hora de jogo (dia de 12 min), calibrado para o passo de 1,5 tile/s. */
export const GAME_MS_PER_HOUR = 30_000;
export const START_HOUR = 6;

/** Avança o relógio e devolve o tempo de simulação aplicado (0 se pausado). */
export function advanceClock(c: ClockState, realDtMs: number): number {
  if (c.paused) return 0;
  const simDt = realDtMs * c.speed;
  c.simMs += simDt;
  return simDt;
}

/** Minutos de jogo desde o dia 1 às 00:00. */
export function gameMinutes(c: ClockState): number {
  return START_HOUR * 60 + (c.simMs / GAME_MS_PER_HOUR) * 60;
}

export function hourOfDay(c: ClockState): number {
  return (gameMinutes(c) / 60) % 24;
}

export function dayNumber(c: ClockState): number {
  return Math.floor(gameMinutes(c) / (24 * 60)) + 1;
}

/** Formata minutos de jogo (desde o dia 1 às 00:00) como "Dia N, HH:MM". */
export function formatGameMinutes(minutes: number): string {
  const total = Math.floor(minutes + 1e-9);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `Dia ${Math.floor(total / (24 * 60)) + 1}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatGameTime(c: ClockState): string {
  return formatGameMinutes(gameMinutes(c));
}
