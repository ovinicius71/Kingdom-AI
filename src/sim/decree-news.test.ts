import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../mind/prompt';
import { applyOrderDecision, issueDecree } from './economy/orders';
import type { World } from './types';
import { createWorld } from './world';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const user = (id: string) => buildThinkMessages(w, w.npcs[id])[1].content;

test('decreto público vira notícia para todas as mentes', () => {
  const r = issueDecree(w, { kind: 'impostos', level: 'alto' });
  expect(r.ok).toBe(true);
  const ev = w.events.find((e) => e.kind === 'decreto')!;
  expect(ev).toMatchObject({ visibility: 'publico', description: 'O rei decretou: Impostos altos' });
  expect(w.npcs.padeira.memories.some((m) => m.text.includes('O rei decretou: Impostos altos'))).toBe(true);
});

test('investigação e ordens internas da guarda não são anunciadas', () => {
  issueDecree(w, { kind: 'investigar', alvo: 'aldric', nome: w.npcs.aldric.name });
  issueDecree(w, { kind: 'organizar_guarda', dia: 1, noite: 1 });
  issueDecree(w, { kind: 'escolher_guarda_costas' });
  expect(w.events.filter((e) => e.kind === 'decreto')).toHaveLength(0);
});

test('a mente vê o estado do reino ao pensar (efeito real dos decretos)', () => {
  const r = issueDecree(w, { kind: 'racionamento', on: true });
  if (!r.ok) throw new Error(r.error);
  applyOrderDecision(w, r.order, { modo: 'bem', percentual: 0, relato: '', pensamento: '' });
  const t = user('padeira');
  expect(t).toContain('## O reino agora');
  expect(t).toContain('- Impostos: médios');
  expect(t).toContain('- Comida racionada');
  expect(t).toContain('- Comida no celeiro:');
  expect(t).toContain('- Decretos recentes: Racionar a comida');
});

test('o pedido de audiência pede a frase dita ao rei, em primeira pessoa', () => {
  w.npcs.chanceler.relations.rei.afinidade = 0;
  expect(user('chanceler')).toMatch(/pedir_audiencia\(motivo\): .*primeira pessoa/);
});

test('no chat com o rei o súdito também vê o reino', async () => {
  const { buildKingChatMessages } = await import('../mind/king-chat');
  issueDecree(w, { kind: 'impostos', level: 'alto' });
  const t = buildKingChatMessages(w, w.npcs.chanceler, 'O que acha dos impostos?').map((m) => m.content).join('\n');
  expect(t).toContain('## O reino agora');
  expect(t).toContain('- Decretos recentes: Impostos altos');
});
