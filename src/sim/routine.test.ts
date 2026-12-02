import { expect, test } from 'vitest';
import { chooseRoutineTask, isCriticalHunger, updateNeeds } from './routine';
import { mkNpc, mkWorld } from './test-helpers';

test('fome sobe ~4.17 por hora de jogo', () => {
  const n = mkNpc();
  n.needs.fome = 0;
  updateNeeds(n, 20_000);
  expect(n.needs.fome).toBeCloseTo(100 / 24, 1);
});

test('energia cai acordado e sobe descansando', () => {
  const n = mkNpc();
  updateNeeds(n, 20_000);
  expect(n.needs.energia).toBeCloseTo(100 - 100 / 16, 1);
  n.needs.energia = 50;
  n.task = { action: { tipo: 'descansar', params: {} }, fromPlan: false, phase: 'performing', target: n.pos, remainingMs: 1, elapsedMs: 0 };
  updateNeeds(n, 20_000);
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
  w.clock.simMs = 4 * 20_000; // 10h
  n.needs.energia = 10;
  expect(chooseRoutineTask(w, n).tipo).toBe('descansar');
});

test('fim de tarde é lazer na praça ou taverna', () => {
  const n = mkNpc();
  const w = mkWorld([n]);
  w.clock.simMs = 13 * 20_000; // 19h
  const a = chooseRoutineTask(w, n);
  expect(a.tipo).toBe('ir_a');
  expect(['praca', 'taverna']).toContain(a.params.local);
});
