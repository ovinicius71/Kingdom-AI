import { beforeEach, expect, test } from 'vitest';
import { addMemory } from '../sim/memory';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { extractJson, parseDecision } from './parse';
import { buildThinkMessages } from './prompt';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

const all = (msgs: { content: string }[]) => msgs.map((m) => m.content).join('\n');

test('prompt não vaza memórias de outro NPC', () => {
  addMemory(w, w.npcs.padeira, { timeMin: 360, text: 'SEGREDO_DA_PADEIRA', importance: 9, source: 'visto' });
  expect(all(buildThinkMessages(w, w.npcs.aldric))).not.toContain('SEGREDO_DA_PADEIRA');
});

test('prompt inclui as próprias memórias, persona e bio', () => {
  addMemory(w, w.npcs.aldric, { timeMin: 360, text: 'escondi ouro no porão', importance: 7, source: 'vivido' });
  w.npcs.aldric.mind!.summary = 'RESUMO_ANTIGO';
  const [sys, user] = buildThinkMessages(w, w.npcs.aldric);
  expect(sys.role).toBe('system');
  expect(sys.content).toContain('Barão Aldric');
  expect(sys.content).toContain(w.npcs.aldric.mind!.bio);
  expect(user.content).toContain('escondi ouro no porão');
  expect(user.content).toContain('RESUMO_ANTIGO');
});

test('prompt lista o rei, as pessoas, as ações e as seções na ordem', () => {
  w.npcs.aldric.relations.padeira.afinidade = 90; // relações iniciais são sorteadas: garante a Mirela entre as conhecidas
  const u = buildThinkMessages(w, w.npcs.aldric)[1].content;
  expect(u).toContain('- rei: o Rei');
  expect(u).toMatch(/^- padeira: Mirela/m);
  expect(u).toContain('- conversar_com(alvo, objetivo):');
  expect(u).toContain('- ir_a(local):');
  const order = ['## Agora', '## Pessoas por perto', '## Pessoas que você conhece', '## Suas memórias', '## Seu plano atual', '## Ações possíveis', '## Formato'];
  const idx = order.map((h) => u.indexOf(h));
  expect(idx.every((i) => i >= 0)).toBe(true);
  expect([...idx].sort((a, b) => a - b)).toEqual(idx);
});

test('pessoas conhecidas: no máximo 8 + o rei, mais intensas primeiro', () => {
  const a = w.npcs.aldric;
  a.relations.filha_rei.afinidade = -90;
  const u = buildThinkMessages(w, a)[1].content;
  const section = u.split('## Pessoas que você conhece')[1].split('## Suas memórias')[0];
  const lines = section.split('\n').filter((l) => l.startsWith('- '));
  expect(lines).toHaveLength(9);
  expect(lines[0]).toMatch(/^- filha_rei: /);
});

test('extrai JSON de cercas e texto em volta', () => {
  expect(extractJson('Claro!\n```json\n{"a":1}\n```\nespero ter ajudado')).toEqual({ a: 1 });
  expect(extractJson('{"a":{"b":2}}')).toEqual({ a: { b: 2 } });
  expect(extractJson('nada aqui')).toBeNull();
  expect(extractJson('{quebrado')).toBeNull();
});

test('decisão válida com nome no alvo e campos extras', () => {
  const r = parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"elogiar","alvo":"Mirela"}],"extra":1}', w, w.npcs.aldric);
  expect(r).toMatchObject({ ok: true, decision: { pensamento: 'p', intencao: 'i', acoes: [{ tipo: 'elogiar', params: { alvo: 'padeira' } }], dropped: [] } });
});

test('fala é opcional e aceita null', () => {
  const r = parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"descansar"}],"fala":null}', w, w.npcs.aldric);
  expect(r.ok && r.decision.fala).toBeUndefined();
  const r2 = parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"descansar"}],"fala":"Olá!"}', w, w.npcs.aldric);
  expect(r2.ok && r2.decision.fala).toBe('Olá!');
});

test('descarta ação inválida mas mantém as válidas', () => {
  const r = parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"voar"},{"tipo":"ir_a","local":"praça"}]}', w, w.npcs.aldric);
  expect(r.ok && r.decision.acoes).toEqual([{ tipo: 'ir_a', params: { local: 'praca' } }]);
  expect(r.ok && r.decision.dropped).toHaveLength(1);
});

test('mais de 3 ações: usa só as 3 primeiras', () => {
  const acoes = Array.from({ length: 5 }, () => ({ tipo: 'descansar' }));
  const r = parseDecision(JSON.stringify({ pensamento: 'p', intencao: 'i', acoes }), w, w.npcs.aldric);
  expect(r.ok && r.decision.acoes).toHaveLength(3);
});

test('todas inválidas → erro', () => {
  expect(parseDecision('{"pensamento":"p","intencao":"i","acoes":[{"tipo":"voar"}]}', w, w.npcs.aldric).ok).toBe(false);
});

test('formato errado → erro com explicação', () => {
  const r = parseDecision('{"pensamento":"p"}', w, w.npcs.aldric);
  expect(r.ok).toBe(false);
  expect(!r.ok && r.error).toMatch(/acoes|intencao/);
});

test('lixo → erro', () => {
  expect(parseDecision('não sei', w, w.npcs.aldric)).toEqual({ ok: false, error: 'JSON não encontrado' });
});

test('conversar_com some do catálogo durante o intervalo entre conversas', () => {
  const a = w.npcs.aldric;
  a.lastConversationSimMs = w.clock.simMs;
  expect(buildThinkMessages(w, a)[1].content).not.toContain('- conversar_com(');
});

test('prompt pede conversa só com motivo e o exemplo do formato não puxa conversa', () => {
  const [sys, user] = buildThinkMessages(w, w.npcs.aldric);
  expect(sys.content).toMatch(/motivo concreto/);
  const formato = user.content.split('## Formato')[1];
  expect(formato).not.toContain('conversar_com');
});
