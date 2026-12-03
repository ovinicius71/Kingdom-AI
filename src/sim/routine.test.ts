import { describe, expect, test } from 'vitest';
import { ACTIONS } from './actions/catalog';
import { GAME_MS_PER_HOUR, START_HOUR } from './clock';
import type { World } from './types';
import { createWorld } from './world';
import { chooseRoutineTask, isCriticalHunger, updateNeeds } from './routine';
import { mkNpc, mkWorld } from './test-helpers';

test('fome sobe ~4.17 por hora de jogo', () => {
  const n = mkNpc();
  n.needs.fome = 0;
  updateNeeds(n, GAME_MS_PER_HOUR);
  expect(n.needs.fome).toBeCloseTo(100 / 24, 1);
});

test('energia cai acordado e sobe descansando', () => {
  const n = mkNpc();
  updateNeeds(n, GAME_MS_PER_HOUR);
  expect(n.needs.energia).toBeCloseTo(100 - 100 / 16, 1);
  n.needs.energia = 50;
  n.task = { action: { tipo: 'descansar', params: {} }, fromPlan: false, phase: 'performing', target: n.pos, remainingMs: 1, elapsedMs: 0 };
  updateNeeds(n, GAME_MS_PER_HOUR);
  expect(n.needs.energia).toBeCloseTo(50 + 100 / 8, 1);
});

test('necessidades ficam entre 0 e 100', () => {
  const n = mkNpc();
  n.needs = { fome: 99, energia: 1 };
  updateNeeds(n, 200_000);
  expect(n.needs).toEqual({ fome: 100, energia: 0 });
});

test('isCriticalHunger a partir de 90', () => {
  const n = mkNpc();
  n.needs.fome = 89.9;
  expect(isCriticalHunger(n)).toBe(false);
  n.needs.fome = 90;
  expect(isCriticalHunger(n)).toBe(true);
});

test('comer vai ao mercado com ouro e para casa sem ouro', () => {
  const n = mkNpc({ home: 'casa_2' });
  const w = mkWorld([n]);
  n.needs.fome = 65;
  expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'comer', params: { local: 'mercado' } });
  n.purse = 0;
  expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'comer', params: { local: 'casa_2' } });
});

test('energia muito baixa de dia vai descansar', () => {
  const n = mkNpc();
  const w = mkWorld([n]);
  w.clock.simMs = 4 * GAME_MS_PER_HOUR; // 10h
  n.needs.energia = 10;
  expect(chooseRoutineTask(w, n).tipo).toBe('descansar');
});

test('fim de tarde é lazer na praça ou taverna', () => {
  const n = mkNpc();
  const w = mkWorld([n]);
  w.clock.simMs = 13 * GAME_MS_PER_HOUR; // 19h
  const a = chooseRoutineTask(w, n);
  expect(a.tipo).toBe('ir_a');
  expect(['praca', 'taverna']).toContain(a.params.local);
});

describe('rotina diária', () => {
  const at = (w: World, hour: number) => (w.clock.simMs = (hour - START_HOUR) * GAME_MS_PER_HOUR);

  test('a hora de jogo dura 30 s reais em 1x (dia de 12 min)', () => {
    expect(GAME_MS_PER_HOUR).toBe(30_000);
  });

  test('café da manhã em casa entre 6h e 8h quando já há alguma fome', () => {
    const w = createWorld(1);
    const n = w.npcs.ferreiro;
    n.needs.fome = 35;
    at(w, 6.5);
    expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'comer', params: { local: n.home } });
    n.needs.fome = 10;
    at(w, 7.5);
    expect(chooseRoutineTask(w, n).tipo).toBe('trabalhar');
  });

  test('sai para o trabalho às 7h para chegar no horário', () => {
    const w = createWorld(1);
    const n = w.npcs.ferreiro;
    n.needs.fome = 0;
    at(w, 7);
    expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'trabalhar', params: { local: n.workplace } });
    at(w, 6.5);
    expect(chooseRoutineTask(w, n).tipo).not.toBe('trabalhar');
  });

  test('durações da rotina em horas de jogo', () => {
    const dur = (tipo: string) => ACTIONS[tipo].durationMs;
    expect(dur('trabalhar')).toBe(2 * GAME_MS_PER_HOUR);
    expect(dur('descansar')).toBe(GAME_MS_PER_HOUR);
    expect(dur('comer')).toBe(GAME_MS_PER_HOUR / 2);
    expect(dur('ir_a')).toBe(GAME_MS_PER_HOUR / 2);
  });
});
