import { afterEach, expect, test } from 'vitest';
import { advanceClock, GAME_MS_PER_HOUR } from '../clock';
import { createWorld, stepWorld } from '../world';
import { daysUntilWinter, formatSeason, seasonOf } from './calendar';
import { __testing, stepEconomy } from './index';

afterEach(() => __testing.reset());

test('começa na primavera, dia 1', () => {
  const w = createWorld(1);
  expect(formatSeason(w)).toBe('Primavera, dia 1 de 3');
  expect(seasonOf(w)).toBe('primavera');
  expect(daysUntilWinter(w)).toBe(9);
});

test('estações viram a cada 3 dias', () => {
  const w = createWorld(1);
  w.clock.simMs = 3 * 24 * GAME_MS_PER_HOUR;
  expect(seasonOf(w)).toBe('verao');
  expect(formatSeason(w)).toBe('Verão, dia 1 de 3');
  w.clock.simMs = 9 * 24 * GAME_MS_PER_HOUR;
  expect(seasonOf(w)).toBe('inverno');
  expect(daysUntilWinter(w)).toBe(0);
  w.clock.simMs = 12 * 24 * GAME_MS_PER_HOUR;
  expect(seasonOf(w)).toBe('primavera');
});

test('ticks horários: cada hora uma vez, mesmo com saltos', () => {
  const w = createWorld(1);
  const seen: number[] = [];
  __testing.registerHourly((_w, h) => seen.push(h));
  stepWorld(w, advanceClock(w.clock, 250));
  w.clock.simMs += 5 * GAME_MS_PER_HOUR;
  stepEconomy(w);
  stepEconomy(w);
  expect(seen).toEqual([7, 8, 9, 10, 11]);
});

test('economia inicial e satisfação 60', () => {
  const w = createWorld(1);
  expect(w.economy).toMatchObject({ food: 120, wood: 80, treasuryReal: 300, treasuryDeclared: 300, taxLevel: 'medio', taxLevelDeclared: 'medio', stage: 'calmo', gameOver: null });
  expect(w.economy.farm).toMatchObject({ state: 'vazia', nextCrop: 'trigo', health: 100 });
  expect(Object.values(w.npcs).every((n) => n.satisfacao === 60)).toBe(true);
  expect(w.npcs.capitao_guarda.lealdadeRei).toBe(60);
});

test('fim de jogo para os ticks', () => {
  const w = createWorld(1);
  const seen: number[] = [];
  __testing.registerHourly((_w, h) => seen.push(h));
  w.economy.gameOver = { reason: 'x', timeMin: 0 };
  w.clock.simMs += 3 * GAME_MS_PER_HOUR;
  stepEconomy(w);
  expect(seen).toEqual([]);
});

test('todos mortos → fim de jogo', () => {
  const w = createWorld(1);
  for (const n of Object.values(w.npcs)) n.alive = false;
  w.clock.simMs += GAME_MS_PER_HOUR;
  stepEconomy(w);
  expect(w.economy.gameOver?.reason).toBe('Não sobrou ninguém no reino');
});
