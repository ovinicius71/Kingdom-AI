import { expect, test } from 'vitest';
import type { ClockState } from './types';
import { advanceClock, dayNumber, formatGameTime, GAME_MS_PER_HOUR, hourOfDay } from './clock';

const c = (): ClockState => ({ simMs: 0, speed: 1, paused: false });

test('começa no dia 1 às 06:00', () => expect(formatGameTime(c())).toBe('Dia 1, 06:00'));

test('30s reais = 1 hora de jogo em 1x', () => {
  const k = c();
  advanceClock(k, 30_000);
  expect(formatGameTime(k)).toBe('Dia 1, 07:00');
  expect(hourOfDay(k)).toBeCloseTo(7);
});

test('velocidade 3x', () => {
  const k: ClockState = { ...c(), speed: 3 };
  expect(advanceClock(k, 1000)).toBe(3000);
  expect(k.simMs).toBe(3000);
});

test('pausado não avança', () => {
  const k = { ...c(), paused: true };
  expect(advanceClock(k, 5000)).toBe(0);
  expect(k.simMs).toBe(0);
});

test('vira o dia', () => {
  const k = c();
  advanceClock(k, 18 * GAME_MS_PER_HOUR);
  expect(formatGameTime(k)).toBe('Dia 2, 00:00');
  expect(dayNumber(k)).toBe(2);
});
