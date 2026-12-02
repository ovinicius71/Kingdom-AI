import { expect, test } from 'vitest';
import { createWorld, stepWorld } from './world';
import type { Npc } from './types';

/** Lê a tarefa sem o estreitamento de tipo de `n.task = null`. */
const taskOf = (n: Npc) => n.task;

test('createWorld: 12 com mente, 40 de fundo, aldric ganancioso', () => {
  const w = createWorld(1);
  const all = Object.values(w.npcs);
  expect(all.filter((n) => n.mind)).toHaveLength(12);
  expect(all.filter((n) => !n.mind)).toHaveLength(40);
  expect(w.npcs.aldric.traits.ganancia).toBeGreaterThanOrEqual(80);
  expect(w.npcs.aldric.traits.lealdade).toBeLessThanOrEqual(30);
  expect(w.npcs.nobre_ambicioso.traits.ambicao).toBeGreaterThanOrEqual(85);
  for (const n of all) expect(w.map.locations[n.home], n.id).toBeDefined();
});

test('createWorld é determinístico pela seed', () => {
  expect(JSON.stringify(createWorld(5))).toBe(JSON.stringify(createWorld(5)));
});

test('pensamentos iniciais espalhados entre 0 e 30s', () => {
  const ts = Object.values(createWorld(1).npcs).filter((n) => n.mind).map((n) => n.mind!.nextThinkAtMs);
  for (const t of ts) expect(t).toBeGreaterThanOrEqual(0), expect(t).toBeLessThanOrEqual(30_000);
  expect(new Set(ts).size).toBeGreaterThan(1);
});

test('com fome vai comer', () => {
  const w = createWorld(1);
  const n = w.npcs.padeira;
  n.needs.fome = 70;
  n.task = null;
  stepWorld(w, 100);
  expect(taskOf(n)?.action.tipo).toBe('comer');
});

test('às 9h vai trabalhar', () => {
  const w = createWorld(1);
  w.clock.simMs = 3 * 20_000;
  const n = w.npcs.ferreiro;
  n.needs.fome = 0;
  n.task = null;
  stepWorld(w, 100);
  expect(taskOf(n)?.action.tipo).toBe('trabalhar');
});

test('às 23h vai descansar', () => {
  const w = createWorld(1);
  w.clock.simMs = 17 * 20_000;
  const n = w.npcs.ferreiro;
  n.needs.fome = 0;
  n.task = null;
  stepWorld(w, 100);
  expect(taskOf(n)?.action.tipo).toBe('descansar');
});

test('plano da mente tem prioridade sobre a rotina', () => {
  const w = createWorld(1);
  const n = w.npcs.aldric;
  n.needs.fome = 0;
  n.mind!.plan = [{ tipo: 'ir_a', params: { local: 'igreja' } }];
  n.task = null;
  stepWorld(w, 100);
  expect(n.task).toMatchObject({ action: { tipo: 'ir_a' }, fromPlan: true });
});

test('fome crítica interrompe tarefa do plano e devolve a ação ao plano', () => {
  const w = createWorld(1);
  const n = w.npcs.aldric;
  n.needs.fome = 0;
  n.mind!.plan = [{ tipo: 'ir_a', params: { local: 'igreja' } }];
  n.task = null;
  stepWorld(w, 100);
  n.needs.fome = 95;
  stepWorld(w, 100);
  expect(taskOf(n)?.action.tipo).toBe('comer');
  expect(n.mind!.plan[0]).toEqual({ tipo: 'ir_a', params: { local: 'igreja' } });
});

test('comer leva 30 min de jogo e zera a fome', () => {
  const w = createWorld(1);
  const n = w.npcs.ferreiro; // a padeira não paga a si mesma
  n.needs.fome = 70;
  n.task = null;
  n.pos = { ...w.map.locations.mercado.entry };
  const before = n.purse;
  stepWorld(w, 100);
  stepWorld(w, 15_000); // até ~2,5 s andando dentro do mercado + 10 s comendo
  expect(n.needs.fome).toBeLessThan(5);
  expect(n.purse).toBe(before - 1);
});

test('NPCs se movem com o tempo', () => {
  const w = createWorld(2);
  const before = JSON.stringify(Object.values(w.npcs).map((n) => n.pos));
  for (let i = 0; i < 50; i++) stepWorld(w, 100);
  expect(JSON.stringify(Object.values(w.npcs).map((n) => n.pos))).not.toBe(before);
});

test('despertar escalonado: cada um começa descansando por um tempo diferente', () => {
  const w = createWorld(1);
  const rest = Object.values(w.npcs).map((n) => n.task);
  expect(rest.every((t) => t?.action.tipo === 'descansar' && t.phase === 'performing')).toBe(true);
  const ms = rest.map((t) => t!.remainingMs);
  expect(Math.min(...ms)).toBeGreaterThanOrEqual(2000);
  expect(Math.max(...ms)).toBeLessThanOrEqual(40_000);
  expect(new Set(ms).size).toBeGreaterThan(10);
});
