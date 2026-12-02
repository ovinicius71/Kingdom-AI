import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../mind/prompt';
import { progressTask, startTask, validateAction } from './actions/execute';
import { dismissAudience, hourlyAudiences, receiveAudience } from './audiences';
import { GAME_MS_PER_HOUR } from './clock';
import { getRelation } from './relations';
import type { Npc, World } from './types';
import { createWorld } from './world';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

const ask = (n: Npc, motivo: string) => {
  const v = validateAction(w, n, { tipo: 'pedir_audiencia', motivo });
  if (!v.ok) throw new Error(v.error);
  startTask(w, n, v.action, true);
  for (let i = 0; i < 20 && n.task; i++) progressTask(w, n, 100);
};

test('pedir audiência cria uma pendente', () => {
  ask(w.npcs.campones, 'A comida está acabando');
  expect(w.audiences).toHaveLength(1);
  expect(w.audiences[0]).toMatchObject({ npcId: 'campones', motivo: 'A comida está acabando', status: 'pendente' });
});

test('o mesmo NPC não pode pedir de novo enquanto tem uma pendente', () => {
  ask(w.npcs.campones, 'x');
  expect(validateAction(w, w.npcs.campones, { tipo: 'pedir_audiencia', motivo: 'y' }).ok).toBe(false);
  expect(buildThinkMessages(w, w.npcs.campones)[1].content).not.toContain('- pedir_audiencia(');
});

test('no máximo 3 pendentes no reino', () => {
  ask(w.npcs.campones, 'a');
  ask(w.npcs.padeira, 'b');
  ask(w.npcs.ferreiro, 'c');
  expect(validateAction(w, w.npcs.sacerdote, { tipo: 'pedir_audiencia', motivo: 'd' }).ok).toBe(false);
});

test('receber: +3 e memória; dispensar: −5 e memória', () => {
  ask(w.npcs.campones, 'a');
  ask(w.npcs.padeira, 'b');
  const c0 = getRelation(w.npcs.campones, 'rei').afinidade;
  const p0 = getRelation(w.npcs.padeira, 'rei').afinidade;
  expect(receiveAudience(w, w.audiences[0].id)?.status).toBe('recebida');
  expect(getRelation(w.npcs.campones, 'rei').afinidade).toBe(c0 + 3);
  expect(w.kingChats.campones.at(-1)).toMatchObject({ from: 'npc', text: 'a' });
  dismissAudience(w, w.audiences[1].id);
  expect(w.audiences[1].status).toBe('dispensada');
  expect(getRelation(w.npcs.padeira, 'rei').afinidade).toBe(p0 - 5);
  expect(w.npcs.padeira.memories.some((m) => m.text === 'O rei não quis me ouvir')).toBe(true);
});

test('pendente por 1 dia vira ignorada com −8', () => {
  ask(w.npcs.campones, 'a');
  const c0 = getRelation(w.npcs.campones, 'rei').afinidade;
  w.clock.simMs += 24 * GAME_MS_PER_HOUR;
  hourlyAudiences(w);
  expect(w.audiences[0].status).toBe('ignorada');
  expect(getRelation(w.npcs.campones, 'rei').afinidade).toBe(c0 - 8);
});

test('intervalo de 6 h entre pedidos do mesmo NPC', () => {
  ask(w.npcs.campones, 'a');
  receiveAudience(w, w.audiences[0].id);
  expect(validateAction(w, w.npcs.campones, { tipo: 'pedir_audiencia', motivo: 'b' }).ok).toBe(false);
  w.clock.simMs += 6 * GAME_MS_PER_HOUR;
  expect(validateAction(w, w.npcs.campones, { tipo: 'pedir_audiencia', motivo: 'b' }).ok).toBe(true);
});

test('preso pode pedir audiência', () => {
  w.npcs.aldric.status = 'preso';
  expect(validateAction(w, w.npcs.aldric, { tipo: 'pedir_audiencia', motivo: 'clemência' }).ok).toBe(true);
});
