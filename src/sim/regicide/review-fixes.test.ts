import { beforeEach, expect, test } from 'vitest';
import { buildConversationMessages } from '../../mind/conversation';
import { startTask } from '../actions/execute';
import { GAME_MS_PER_HOUR, gameMinutes, START_HOUR } from '../clock';
import type { Npc, World } from '../types';
import { createWorld, stepWorld } from '../world';

let w: World;
const taskOf = (n: Npc) => n.task;
beforeEach(() => {
  w = createWorld(1);
});

test('soldado de serviço contratado para matar não volta a escoltar', () => {
  w.clock.simMs = (10 - START_HOUR) * GAME_MS_PER_HOUR;
  const g = Object.values(w.npcs).find((n) => w.economy.escala[n.id] === 'dia')!;
  g.needs.fome = 0;
  w.contracts.push({ id: 't1', contratanteId: 'aldric', contratadoId: g.id, valor: 20, pago: 10, criadoMin: 0, veneno: false });
  g.pos = { x: 1, y: 1 };
  startTask(w, g, { tipo: 'atacar_rei', params: {} }, false);
  stepWorld(w, 100);
  expect(taskOf(g)?.action.tipo).toBe('atacar_rei');
});

test('surto com fome não vira refeição no passo seguinte', () => {
  const p = Object.values(w.npcs).find((n) => !n.mind && n.role === 'camponês')!;
  p.needs.fome = 95;
  p.relations.rei = { afinidade: -50, confianca: 0, medo: 0, romance: 0 };
  startTask(w, p, { tipo: 'atacar_rei', params: {} }, false);
  stepWorld(w, 100);
  expect(taskOf(p)?.action.tipo).toBe('atacar_rei');
});

test('guarda de serviço com fome crítica e refeição falhada não reinicia a tarefa a cada passo', () => {
  w.clock.simMs = (10 - START_HOUR) * GAME_MS_PER_HOUR;
  const g = Object.values(w.npcs).find((n) => w.economy.escala[n.id] === 'dia')!;
  g.needs.fome = 95;
  g.lastFailedMealMin = gameMinutes(w.clock);
  g.task = null;
  stepWorld(w, 100);
  const t = g.task;
  stepWorld(w, 100);
  expect(g.task).toBe(t);
});

test('na proposta, a conversa mostra o que B sente pelo rei e a lealdade do soldado', () => {
  const s = Object.values(w.npcs).find((n) => n.role === 'soldado')!;
  const text = buildConversationMessages(w, { id: 'c1', aId: 'nobre_ambicioso', bId: s.id, objetivo: 'x', startedAtSimMs: 0, proposta: { tipo: 'conspiracao' } })
    .map((m) => m.content)
    .join('\n');
  expect(text).toContain('O que sente pelo rei:');
  expect(text).toContain('Lealdade ao rei: 60');
});
