import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR } from '../clock';
import { chooseRoutineTask } from '../routine';
import type { World } from '../types';
import { createWorld } from '../world';
import { hourlySatisfaction, kingdomSatisfaction, repress, satisfactionTarget } from './satisfaction';

let w: World;
const setAll = (v: number) => Object.values(w.npcs).forEach((n) => (n.satisfacao = v));
const hours = (h: number) => (w.clock.simMs += h * GAME_MS_PER_HOUR);
/** Fixa o alvo em `v` para todos (fome 0, impostos médios…): ajustando satisfacao direto antes de cada hora. */
const holdAt = (v: number, n: number) => {
  for (let i = 0; i < n; i++) {
    setAll(v);
    hours(1);
    hourlySatisfaction(w);
  }
};

beforeEach(() => {
  w = createWorld(1);
  for (const n of Object.values(w.npcs)) n.needs.fome = 0;
});

test('alvo com fome 95 e imposto alto: 60 − 30 − 12 = 18', () => {
  const n = w.npcs.ferreiro;
  n.needs.fome = 95;
  w.economy.taxLevel = 'alto';
  expect(satisfactionTarget(w, n)).toBe(18);
});

test('alvo: imposto baixo +5, racionamento −5, banquete +10, cevada +1, morte por fome sabida −10', () => {
  const n = w.npcs.ferreiro;
  w.economy.taxLevel = 'baixo';
  expect(satisfactionTarget(w, n)).toBe(65);
  w.economy.rationing = true;
  expect(satisfactionTarget(w, n)).toBe(60);
  w.economy.banquetUntilMin = 1e9;
  w.economy.farm.lastHarvestCrop = 'cevada';
  expect(satisfactionTarget(w, n)).toBe(71);
  n.heardStarvationAtMin = 360;
  expect(satisfactionTarget(w, n)).toBe(61);
});

test('inverno sem lenha −15', () => {
  w.clock.simMs = 9 * 24 * GAME_MS_PER_HOUR;
  w.economy.coldToday = true;
  expect(satisfactionTarget(w, w.npcs.ferreiro)).toBe(45);
});

test('deriva 10% por hora em direção ao alvo', () => {
  setAll(30);
  hourlySatisfaction(w);
  expect(w.npcs.ferreiro.satisfacao).toBeCloseTo(33);
});

test('média 35 → agitação; não muda de novo antes de 6 h; média 46 → volta a calmo', () => {
  holdAt(35, 1);
  expect(w.economy.stage).toBe('agitacao');
  holdAt(20, 3);
  expect(w.economy.stage).toBe('agitacao');
  holdAt(20, 4);
  expect(w.economy.stage).toBe('protesto');
  holdAt(46, 7);
  expect(w.economy.stage).toBe('agitacao');
  holdAt(46, 7);
  expect(w.economy.stage).toBe('calmo');
});

test('< 15 por 12 h em protesto → revolta com saque; revolta por 24 h → deposição', () => {
  w.economy.food = 100;
  holdAt(5, 1); // agitação
  holdAt(5, 6); // protesto
  expect(w.economy.stage).toBe('protesto');
  holdAt(5, 12);
  expect(w.economy.stage).toBe('revolta');
  expect(w.economy.food).toBeCloseTo(60);
  expect(w.economy.treasuryReal).toBeCloseTo(210);
  expect(w.events.some((e) => e.kind === 'revolta' && e.importance === 9)).toBe(true);
  holdAt(5, 25);
  expect(w.economy.gameOver?.reason).toMatch(/^O povo(, liderado por .+,)? depôs o rei$/);
});

test('kingdomSatisfaction ignora mortos', () => {
  setAll(50);
  w.npcs.ferreiro.satisfacao = 0;
  w.npcs.ferreiro.alive = false;
  expect(kingdomSatisfaction(w)).toBe(50);
});

test('agitação gera reclamações públicas a cada 6 h', () => {
  holdAt(35, 1);
  holdAt(35, 12);
  expect(w.events.filter((e) => e.kind === 'reclamacao').length).toBeGreaterThanOrEqual(2);
  expect(w.events.find((e) => e.kind === 'reclamacao')!.description).toMatch(/^O povo reclama de /);
});

test('reprimir com guarda pequena falha', () => {
  for (const n of Object.values(w.npcs)) if (n.role === 'soldado') n.alive = false;
  w.npcs.capitao_guarda.alive = true;
  w.economy.stage = 'protesto';
  expect(repress(w, 1)).toBe(false);
  expect(w.economy.stage).toBe('protesto');
  expect(w.economy.alerts.at(-1)!.text).toBe('A guarda é pequena demais para reprimir');
});

test('reprimir desce um estágio e assusta quem está na praça', () => {
  w.economy.stage = 'protesto';
  const n = w.npcs.ferreiro;
  n.pos = { ...w.map.locations.praca.entry };
  n.satisfacao = 30;
  expect(repress(w, 1)).toBe(true);
  expect(w.economy.stage).toBe('agitacao');
  expect(n.satisfacao).toBe(20);
  expect(n.relations.rei.medo).toBeGreaterThanOrEqual(15);
});

test('no protesto, NPC de fundo insatisfeito às 10h vai para a praça em vez de trabalhar', () => {
  w.economy.stage = 'protesto';
  const n = Object.values(w.npcs).find((x) => !x.mind)!;
  n.satisfacao = 20;
  w.clock.simMs = 4 * GAME_MS_PER_HOUR;
  expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'ir_a', params: { local: 'praca' } });
  n.satisfacao = 50;
  expect(chooseRoutineTask(w, n).tipo).toBe('trabalhar');
});
