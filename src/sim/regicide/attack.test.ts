import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { startTask } from '../actions/execute';
import { GAME_MS_PER_HOUR, START_HOUR } from '../clock';
import { chooseRoutineTask } from '../routine';
import type { Npc, World } from '../types';
import { createWorld, stepWorld } from '../world';
import { blockChance, defendersOf, heirOf, resolveAttack } from './attack';
import { orderKingTo } from './king';

let w: World;
let guarda: Npc;
let agressor: Npc;
/** Sorteios na ordem dada. */
const rolls = (...vs: number[]) => () => vs.shift() ?? 0.99;
const taskOf = (n: Npc) => n.task;
const catalog = (n: Npc) => buildThinkMessages(w, n)[1].content;

beforeEach(() => {
  w = createWorld(1);
  w.clock.simMs = (10 - START_HOUR) * GAME_MS_PER_HOUR; // 10h: o soldado do dia está de serviço
  guarda = Object.values(w.npcs).find((n) => w.economy.escala[n.id] === 'dia')!;
  agressor = w.npcs.ferreiro;
  agressor.pos = { ...w.king.pos };
});

function guardaAoLado(lealdade: number) {
  guarda.lealdadeRei = lealdade;
  guarda.pos = { x: w.king.pos.x + 1, y: w.king.pos.y };
  guarda.task = null;
}

test('sem ninguém perto, o rei morre e o reinado acaba', () => {
  guarda.pos = { x: 1, y: 1 };
  expect(defendersOf(w)).toHaveLength(0);
  expect(resolveAttack(w, agressor, rolls())).toBe('morto');
  expect(w.king.alive).toBe(false);
  expect(w.king.killedBy).toBe('ferreiro');
  expect(w.economy.gameOver?.reason).toContain('assassinado');
  expect(w.economy.gameOver?.reason).toContain(agressor.name);
});

test('guarda leal ao lado barra conforme o sorteio', () => {
  guardaAoLado(100);
  expect(blockChance(w, guarda)).toBeCloseTo(0.75);
  expect(resolveAttack(w, agressor, rolls(0.8))).toBe('morto');
});

test('barrado: agressor preso (70%) e todos ficam sabendo', () => {
  guardaAoLado(100);
  expect(resolveAttack(w, agressor, rolls(0.5, 0.3))).toBe('preso');
  expect(w.king.alive).toBe(true);
  expect(agressor.status).toBe('preso');
  const ev = w.events.find((e) => e.kind === 'tentativa_regicidio')!;
  expect(ev.visibility).toBe('publico');
  expect(ev.description).toContain('foi preso');
  expect(ev.notified?.length).toBeGreaterThan(0);
});

test('barrado: agressor morre na luta (30%)', () => {
  guardaAoLado(100);
  expect(resolveAttack(w, agressor, rolls(0.5, 0.8))).toBe('agressor_morto');
  expect(agressor.alive).toBe(false);
  expect(w.events.find((e) => e.kind === 'tentativa_regicidio')?.description).toContain('morreu na luta');
});

test('descansando barra pela metade; cúmplice não barra', () => {
  guardaAoLado(100);
  startTask(w, guarda, { tipo: 'descansar', params: {} }, false);
  guarda.task!.phase = 'performing';
  expect(blockChance(w, guarda)).toBeCloseTo(0.375);
  guarda.task = null;
  w.conspiracies.push({ id: 'k1', liderId: 'nobre_ambicioso', membros: [guarda.id], criadaMin: 0 });
  expect(blockChance(w, guarda)).toBe(0);
});

test('atacar_rei só aparece para quem tem motivo', () => {
  const a = w.npcs.aldric;
  a.relations.rei.afinidade = 0;
  a.traits.ambicao = 50;
  expect(catalog(a)).not.toContain('- atacar_rei(');
  a.relations.rei.afinidade = -35;
  expect(catalog(a)).toContain('- atacar_rei(');
});

test('com o rei morto, quem ia até ele para, e a escolta acaba', () => {
  orderKingTo(w, 'praca');
  const a = w.npcs.aldric;
  a.relations.rei.afinidade = -60;
  a.pos = { x: 1, y: 1 };
  startTask(w, a, { tipo: 'atacar_rei', params: {} }, true);
  guarda.task = null;
  startTask(w, guarda, { tipo: 'escoltar', params: {} }, false);
  w.king.alive = false;
  stepWorld(w, 100);
  expect(taskOf(a)?.action.tipo).not.toBe('atacar_rei');
  expect(taskOf(guarda)?.action.tipo).not.toBe('escoltar');
  expect(catalog(a)).not.toContain('- atacar_rei(');
  expect(chooseRoutineTask(w, guarda).tipo).not.toBe('escoltar');
});

test('herdeiro: a filha do rei, depois o irmão (ordem da 3B)', () => {
  expect(heirOf(w)).toBe(w.npcs.filha_rei.name);
  w.npcs.filha_rei.alive = false;
  expect(heirOf(w)).toBe(w.npcs.irmao_rei.name);
});
