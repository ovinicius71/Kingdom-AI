import { beforeEach, expect, test } from 'vitest';
import { progressTask, startTask } from '../actions/execute';
import { GAME_MS_PER_HOUR } from '../clock';
import type { Npc, World } from '../types';
import { createWorld } from '../world';
import { checkStarvation, dailyStock, eatFromGranary, hourlyWood } from './stock';

let w: World;
let n: Npc;
const taskOf = (x: Npc) => x.task;
beforeEach(() => {
  w = createWorld(1);
  n = w.npcs.ferreiro;
  w.economy.food = 10;
});

test('comer tira fome/100 do celeiro e zera a fome', () => {
  n.needs.fome = 60;
  expect(eatFromGranary(w, n, false)).toBe(true);
  expect(w.economy.food).toBeCloseTo(9.4);
  expect(n.needs.fome).toBe(0);
});

test('racionamento: metade do gasto, metade do alívio', () => {
  w.economy.rationing = true;
  n.needs.fome = 80;
  eatFromGranary(w, n, false);
  expect(w.economy.food).toBeCloseTo(9.6);
  expect(n.needs.fome).toBe(40);
});

test('racionamento alternado só vale em dias pares', () => {
  w.economy.rationing = true;
  w.economy.rationAlternate = true;
  w.clock.simMs = 24 * GAME_MS_PER_HOUR; // dia de índice 1 (ímpar)
  n.needs.fome = 80;
  eatFromGranary(w, n, false);
  expect(n.needs.fome).toBe(0);
});

test('no mercado paga 1 de ouro à padeira', () => {
  n.purse = 5;
  const before = w.npcs.padeira.purse;
  n.needs.fome = 60;
  eatFromGranary(w, n, true);
  expect(n.purse).toBe(4);
  expect(w.npcs.padeira.purse).toBe(before + 1);
});

test('celeiro vazio: não come, memória sem spam', () => {
  w.economy.food = 0.1;
  n.needs.fome = 70;
  expect(eatFromGranary(w, n, false)).toBe(false);
  expect(eatFromGranary(w, n, false)).toBe(false);
  expect(n.memories.filter((m) => m.text === 'Não havia comida')).toHaveLength(1);
  expect(n.needs.fome).toBe(70);
  expect(w.economy.food).toBeCloseTo(0.1);
});

test('ação comer sem comida termina sem zerar a fome', () => {
  w.economy.food = 0;
  n.needs.fome = 70;
  n.pos = { ...w.map.locations[n.home].entry };
  startTask(w, n, { tipo: 'comer', params: { local: n.home } }, false);
  for (let i = 0; i < 200 && taskOf(n); i++) progressTask(w, n, 100);
  expect(n.task).toBeNull();
  expect(n.needs.fome).toBe(70);
});

test('morte por fome após 2 dias em 100', () => {
  n.needs.fome = 100;
  checkStarvation(w, n);
  expect(n.alive).toBe(true);
  w.clock.simMs += 2 * 24 * GAME_MS_PER_HOUR + 1;
  checkStarvation(w, n);
  expect(n.alive).toBe(false);
  expect(w.events.at(-1)).toMatchObject({ kind: 'morte_fome', visibility: 'publico', importance: 8, description: 'Tomé morreu de fome' });
});

test('fome abaixo de 100 zera a contagem', () => {
  n.needs.fome = 100;
  checkStarvation(w, n);
  n.needs.fome = 50;
  checkStarvation(w, n);
  expect(n.starvingSinceMin).toBeUndefined();
});

test('testemunhas da morte por fome ficam sabendo', () => {
  const other = w.npcs.padeira;
  other.pos = { ...n.pos };
  n.needs.fome = 100;
  checkStarvation(w, n);
  w.clock.simMs += 2 * 24 * GAME_MS_PER_HOUR + 1;
  checkStarvation(w, n);
  expect(other.heardStarvationAtMin).toBeDefined();
});

test('decaimento diário 1% e 0,2% com celeiro pronto', () => {
  w.economy.food = 100;
  dailyStock(w);
  expect(w.economy.food).toBeCloseTo(99);
  w.economy.buildings.celeiro = { id: 'celeiro', progressHours: 24, requiredHours: 24, effect: 1, done: true };
  dailyStock(w);
  expect(w.economy.food).toBeCloseTo(99 * 0.998);
});

test('lenha no inverno e frio sem lenha', () => {
  w.clock.simMs = 9 * 24 * GAME_MS_PER_HOUR; // inverno
  w.economy.wood = 100;
  dailyStock(w);
  expect(w.economy.wood).toBeCloseTo(100 - 52 * 0.3);
  expect(w.economy.coldToday).toBe(false);
  w.economy.harshWinter = true;
  w.economy.wood = 100;
  dailyStock(w);
  expect(w.economy.wood).toBeCloseTo(100 - 52 * 0.6);
  w.economy.wood = 1;
  dailyStock(w);
  expect(w.economy.wood).toBe(0);
  expect(w.economy.coldToday).toBe(true);
});

test('fora do inverno não gasta lenha', () => {
  w.economy.wood = 100;
  dailyStock(w);
  expect(w.economy.wood).toBe(100);
});

test('lenhador trabalhando gera madeira por hora', () => {
  const l = Object.values(w.npcs).find((x) => x.role === 'lenhador')!;
  l.pos = { ...w.map.locations.floresta.entry };
  l.task = { action: { tipo: 'trabalhar', params: {} }, fromPlan: false, phase: 'performing', target: l.pos, remainingMs: 1000, elapsedMs: 0 };
  for (const x of Object.values(w.npcs)) if (x !== l && x.role === 'lenhador') x.task = null;
  w.economy.wood = 0;
  hourlyWood(w);
  expect(w.economy.wood).toBe(1);
});
