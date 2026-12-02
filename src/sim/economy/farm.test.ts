import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR } from '../clock';
import type { World } from '../types';
import { createWorld } from '../world';
import { CROPS, dailyFarm, hourlyFarm } from './farm';

let w: World;
const winter = () => (w.clock.simMs = 9 * 24 * GAME_MS_PER_HOUR);
beforeEach(() => {
  w = createWorld(1);
});

test('vazia → plantando → crescendo com 16 horas-trabalho, usando nextCrop', () => {
  w.economy.farm.nextCrop = 'cevada';
  hourlyFarm(w, 6);
  expect(w.economy.farm.state).toBe('plantando');
  hourlyFarm(w, 6);
  hourlyFarm(w, 6);
  expect(w.economy.farm).toMatchObject({ state: 'crescendo', crop: 'cevada', growth: 0, health: 100 });
});

test('sem camponeses não planta', () => {
  hourlyFarm(w, 0);
  expect(w.economy.farm.state).toBe('vazia');
});

test('trigo cresce 100/(6×24) por hora com trabalho cheio e metade sem ninguém no horário de trabalho', () => {
  w.clock.simMs = 4 * GAME_MS_PER_HOUR; // 10h
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'trigo', growth: 0 });
  hourlyFarm(w, 6);
  expect(w.economy.farm.growth).toBeCloseTo(100 / 144);
  hourlyFarm(w, 0);
  expect(w.economy.farm.growth).toBeCloseTo(100 / 144 + 50 / 144);
});

test('no inverno só o nabo cresce', () => {
  winter();
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'trigo', growth: 10 });
  hourlyFarm(w, 6);
  expect(w.economy.farm.growth).toBe(10);
  Object.assign(w.economy.farm, { crop: 'nabo' });
  hourlyFarm(w, 6);
  expect(w.economy.farm.growth).toBeGreaterThan(10);
});

test('chega a 100 → pronta', () => {
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'nabo', growth: 99.9 });
  hourlyFarm(w, 6);
  expect(w.economy.farm).toMatchObject({ state: 'pronta', growth: 100 });
});

test('colheita: +400 de trigo com saúde 100, metade com saúde 50', () => {
  w.economy.food = 0;
  Object.assign(w.economy.farm, { state: 'pronta', crop: 'trigo', growth: 100, health: 100 });
  for (let i = 0; i < 3; i++) hourlyFarm(w, 6);
  expect(w.economy.food).toBeCloseTo(400);
  expect(w.economy.farm).toMatchObject({ state: 'vazia', lastHarvestCrop: 'trigo', growth: 0 });
  expect(w.economy.alerts.at(-1)!.text).toBe('Colheita de trigo: +400 comida');
  w.economy.food = 0;
  Object.assign(w.economy.farm, { state: 'pronta', crop: 'trigo', growth: 100, health: 50 });
  for (let i = 0; i < 3; i++) hourlyFarm(w, 6);
  expect(w.economy.food).toBeCloseTo(200);
});

test('moinho pronto dá +25% no trigo', () => {
  w.economy.food = 0;
  w.economy.buildings.moinho = { id: 'moinho', progressHours: 36, requiredHours: 36, effect: 1, done: true };
  Object.assign(w.economy.farm, { state: 'pronta', crop: 'trigo', growth: 100, health: 100 });
  for (let i = 0; i < 3; i++) hourlyFarm(w, 6);
  expect(w.economy.food).toBeCloseTo(500);
});

test('fora de época: nabo planta no inverno, trigo não (com alerta único por dia)', () => {
  winter();
  w.economy.farm.nextCrop = 'trigo';
  hourlyFarm(w, 6);
  hourlyFarm(w, 6);
  expect(w.economy.farm.state).toBe('vazia');
  expect(w.economy.alerts.filter((a) => a.text === 'Fora de época para plantar trigo')).toHaveLength(1);
  w.economy.farm.nextCrop = 'nabo';
  hourlyFarm(w, 6);
  expect(w.economy.farm.state).toBe('plantando');
});

test('lavoura pronta apodrece: −5/dia, −20/dia no inverno', () => {
  Object.assign(w.economy.farm, { state: 'pronta', health: 100 });
  dailyFarm(w);
  expect(w.economy.farm.health).toBe(95);
  winter();
  dailyFarm(w);
  expect(w.economy.farm.health).toBe(75);
});

test('tabela de culturas da spec', () => {
  expect(CROPS.trigo).toMatchObject({ rendimento: 400, dias: 6, seca: 1, praga: 1, geada: 1 });
  expect(CROPS.cevada).toMatchObject({ rendimento: 300, dias: 5, seca: 0.5, praga: 0.8, geada: 0.8 });
  expect(CROPS.nabo).toMatchObject({ rendimento: 200, dias: 4, seca: 0.8, praga: 0.8, geada: 0.2 });
  expect(CROPS.nabo.estacoes).toContain('inverno');
  expect(CROPS.trigo.estacoes).toEqual(['primavera', 'verao']);
});

test('fora do horário de trabalho a lavoura cresce sozinha no ritmo normal', () => {
  w.clock.simMs = 16 * GAME_MS_PER_HOUR; // 22h
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'trigo', growth: 0 });
  hourlyFarm(w, 0);
  expect(w.economy.farm.growth).toBeCloseTo(100 / 144);
});
