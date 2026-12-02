import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR } from '../clock';
import type { World } from '../types';
import { createWorld } from '../world';
import { BUILDINGS, hourlyBuildings, startConstruction } from './buildings';
import { applyCrisis, CRISES, crisisActive, dailyCrisisRoll, hourlyCrises, rollHarshWinter } from './crises';

let w: World;
const day = (d: number) => (w.clock.simMs = d * 24 * GAME_MS_PER_HOUR);
beforeEach(() => {
  w = createWorld(1);
});

test('tabela de construções da spec', () => {
  expect(BUILDINGS.celeiro).toMatchObject({ ouro: 150, madeira: 60, horas: 24 });
  expect(BUILDINGS.moinho).toMatchObject({ ouro: 200, madeira: 80, horas: 36 });
  expect(BUILDINGS.deposito).toMatchObject({ ouro: 80, madeira: 40, horas: 12 });
});

test('celeiro: desconta madeira, 24 h com 1 trabalhador → pronto; sem trabalhador não avança', () => {
  startConstruction(w, 'celeiro', 1, 1);
  expect(w.economy.wood).toBe(20);
  hourlyBuildings(w, 0);
  expect(w.economy.buildings.celeiro!.progressHours).toBe(0);
  for (let i = 0; i < 23; i++) hourlyBuildings(w, 1);
  expect(w.economy.buildings.celeiro!.done).toBe(false);
  hourlyBuildings(w, 1);
  expect(w.economy.buildings.celeiro!.done).toBe(true);
  expect(w.economy.alerts.at(-1)!.text).toBe('Celeiro reforçado concluído');
});

test('fator de tempo 2 precisa de 48 h', () => {
  startConstruction(w, 'deposito', 1, 2);
  expect(w.economy.buildings.deposito!.requiredHours).toBe(24);
});

test('ratos tiram 15% (7,5% com celeiro)', () => {
  w.economy.food = 100;
  applyCrisis(w, 'ratos');
  expect(w.economy.food).toBeCloseTo(85);
  w.economy.buildings.celeiro = { id: 'celeiro', progressHours: 24, requiredHours: 24, effect: 1, done: true };
  w.economy.food = 100;
  applyCrisis(w, 'ratos');
  expect(w.economy.food).toBeCloseTo(92.5);
});

test('geada com nabo tira 50 × 0,2 = 10 de saúde; com lavoura vazia nada', () => {
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'nabo', health: 100 });
  applyCrisis(w, 'geada');
  expect(w.economy.farm.health).toBe(90);
  Object.assign(w.economy.farm, { state: 'vazia', health: 100 });
  applyCrisis(w, 'geada');
  expect(w.economy.farm.health).toBe(100);
});

test('praga com trigo tira 40', () => {
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'trigo', health: 100 });
  applyCrisis(w, 'praga');
  expect(w.economy.farm.health).toBe(60);
});

test('seca de 2 dias tira ~40 × sens no total e expira', () => {
  day(3);
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'cevada', health: 100 });
  applyCrisis(w, 'seca');
  expect(crisisActive(w, 'seca')).toBe(true);
  for (let i = 0; i < 48; i++) {
    w.clock.simMs += GAME_MS_PER_HOUR;
    hourlyCrises(w);
  }
  expect(w.economy.farm.health).toBeCloseTo(80, 0);
  expect(crisisActive(w, 'seca')).toBe(false);
});

test('crise gera alerta e evento público de importância 6', () => {
  w.economy.food = 100;
  applyCrisis(w, 'ratos');
  expect(w.economy.alerts.at(-1)!.text).toBe(CRISES.ratos.alerta);
  expect(w.events.at(-1)).toMatchObject({ kind: 'crise', visibility: 'publico', importance: 6 });
});

test('sorteio: só crises da estação, no máximo uma por dia', () => {
  day(3); // verão
  dailyCrisisRoll(w, () => 0);
  expect(w.events.filter((e) => e.kind === 'crise')).toHaveLength(1);
  const name = w.economy.alerts.at(-1)!.text;
  const allowed = Object.values(CRISES).filter((c) => c.estacoes === 'todas' || c.estacoes.includes('verao')).map((c) => c.alerta);
  expect(allowed).toContain(name);
  dailyCrisisRoll(w, () => 0.99);
  expect(w.events.filter((e) => e.kind === 'crise')).toHaveLength(1);
});

test('inverno rigoroso só é sorteado no dia 1 do inverno', () => {
  day(4);
  rollHarshWinter(w, () => 0);
  expect(w.economy.harshWinter).toBe(false);
  day(9);
  rollHarshWinter(w, () => 0);
  expect(w.economy.harshWinter).toBe(true);
  day(12);
  rollHarshWinter(w, () => 0);
  expect(w.economy.harshWinter).toBe(false); // nova primavera zera
});
