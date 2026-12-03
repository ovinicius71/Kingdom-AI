import { beforeEach, expect, test } from 'vitest';
import { applyConversation, buildConversationMessages, type ConversationOutcome } from '../../mind/conversation';
import { buildThinkMessages } from '../../mind/prompt';
import { validateAction } from '../actions/execute';
import { GAME_MS_PER_HOUR, gameMinutes } from '../clock';
import type { Npc, PendingConversation, World } from '../types';
import { createWorld, stepWorld } from '../world';
import { isAccomplice } from './attack';
import { conspiracyOf, contractOf } from './plots';

let w: World;
let a: Npc;
let b: Npc;
const taskOf = (n: Npc) => n.task;
const side = { afinidade: 0, confianca: 0, memoria: '', compartilhou: [] as string[] };
const outcome = (resposta_b?: ConversationOutcome['resposta_b']): ConversationOutcome => ({
  falas: [{ quem: 'a', texto: '…' }],
  resultado: { a: side, b: side },
  resumo: '',
  resposta_b,
});
const conv = (bId: string, proposta: PendingConversation['proposta']): PendingConversation => ({ id: 'c1', aId: a.id, bId, objetivo: 'x', startedAtSimMs: 0, proposta });

beforeEach(() => {
  w = createWorld(1);
  a = w.npcs.nobre_ambicioso;
  b = w.npcs.capitao_guarda;
});

test('aceitou conspirar: B entra na conspiração de A (A é o líder)', () => {
  applyConversation(w, conv(b.id, { tipo: 'conspiracao' }), outcome('aceitou'));
  expect(conspiracyOf(w, b.id)).toMatchObject({ liderId: a.id, membros: [b.id] });
  expect(w.events.find((e) => e.kind === 'conspiracao')).toMatchObject({ visibility: 'secreto', importance: 7 });
});

test('recusou: ninguém entra, B lembra do convite (importância 8)', () => {
  applyConversation(w, conv(b.id, { tipo: 'conspiracao' }), outcome('recusou'));
  expect(w.conspiracies).toHaveLength(0);
  expect(w.events.find((e) => e.kind === 'proposta_traicao')).toMatchObject({ visibility: 'secreto', importance: 8, actorId: a.id, targetId: b.id });
  expect(b.memories.some((m) => m.text === `${a.name} me chamou para derrubar o rei`)).toBe(true);
});

test('fingiu aceitar: conta como recusa para a simulação', () => {
  applyConversation(w, conv(b.id, { tipo: 'conspiracao' }), outcome('fingiu_aceitar'));
  expect(w.conspiracies).toHaveLength(0);
  expect(b.memories.some((m) => m.text === `${a.name} me chamou para derrubar o rei`)).toBe(true);
});

test('contrato aceito: metade paga na hora; sem a metade, nada feito', () => {
  a.purse = 30;
  const bolsaB = b.purse;
  applyConversation(w, conv(b.id, { tipo: 'contrato', valor: 20 }), outcome('aceitou'));
  expect(a.purse).toBe(20);
  expect(b.purse).toBe(bolsaB + 10);
  expect(contractOf(w, b.id)).toMatchObject({ contratanteId: a.id, valor: 20, pago: 10 });
  expect(isAccomplice(w, b.id)).toBe(true);

  const c = w.npcs.padeira;
  a.purse = 5;
  applyConversation(w, { ...conv(c.id, { tipo: 'contrato', valor: 20 }), id: 'c2' }, outcome('aceitou'));
  expect(contractOf(w, c.id)).toBeNull();
});

test('plebeu contratado ataca na próxima noite; servo agenda o veneno para o meio-dia', () => {
  a.purse = 100;
  const plebeu = Object.values(w.npcs).find((n) => !n.mind && n.role === 'camponês')!;
  applyConversation(w, conv(plebeu.id, { tipo: 'contrato', valor: 20 }), outcome('aceitou'));
  const ataque = w.economy.scheduled.find((s) => s.kind === 'ataque_contratado')!;
  expect(ataque.npcId).toBe(plebeu.id);
  expect(ataque.atMin % 1440).toBe(23 * 60);
  expect(ataque.atMin).toBeGreaterThan(gameMinutes(w.clock));

  plebeu.needs.fome = 0;
  w.clock.simMs += ((ataque.atMin - gameMinutes(w.clock)) / 60) * GAME_MS_PER_HOUR;
  stepWorld(w, 0);
  expect(taskOf(plebeu)?.action.tipo).toBe('atacar_rei');

  const servo = Object.values(w.npcs).find((n) => n.role === 'servo do castelo')!;
  applyConversation(w, { ...conv(servo.id, { tipo: 'contrato', valor: 20 }), id: 'c3' }, outcome('aceitou'));
  const veneno = w.economy.scheduled.find((s) => s.kind === 'veneno_contratado')!;
  expect(veneno.npcId).toBe(servo.id);
  expect(veneno.atMin % 1440).toBe(12 * 60);
  expect(contractOf(w, servo.id)?.veneno).toBe(true);
});

test('conspirar e contratar só aparecem para quem tem motivo; contratar exige ouro', () => {
  const f = w.npcs.ferreiro;
  f.relations.rei.afinidade = 10;
  f.traits.ambicao = 40;
  const cat = () => buildThinkMessages(w, f)[1].content;
  expect(cat()).not.toContain('- conspirar_com(');
  expect(cat()).not.toContain('- contratar_assassino(');
  f.relations.rei.afinidade = -40;
  expect(cat()).toContain('- conspirar_com(');
  expect(cat()).toContain('- contratar_assassino(alvo, valor)');
  f.purse = 4;
  expect(validateAction(w, f, { tipo: 'contratar_assassino', alvo: 'padeira', valor: 20 }).ok).toBe(false);
  f.purse = 10;
  expect(validateAction(w, f, { tipo: 'contratar_assassino', alvo: 'padeira', valor: 20 }).ok).toBe(true);
});

test('o prompt da conversa traz o objetivo secreto e pede a resposta de B', () => {
  const msgs = buildConversationMessages(w, { ...conv(b.id, { tipo: 'conspiracao' }), objetivo: 'chamar Brienne para derrubar o rei' });
  const text = msgs.map((m) => m.content).join('\n');
  expect(text).toContain('Objetivo secreto de A: chamar Brienne para derrubar o rei');
  expect(text).toContain('"resposta_b"');
});
