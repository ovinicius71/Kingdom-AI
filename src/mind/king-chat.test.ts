import { afterEach, beforeEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import type { ChatMessage } from '../ai/types';
import { ObserverLog } from '../observer/log';
import { addChatLine } from '../sim/audiences';
import { addMemory } from '../sim/memory';
import { getRelation } from '../sim/relations';
import { createRng } from '../sim/rng';
import { execute } from '../sim/royal';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { buildKingChatMessages, parseKingChat } from './king-chat';
import { MindSystem } from './mind-system';

let w: World;
let responses: string[];
let seen: ChatMessage[][];
let ms: MindSystem;
let log: ObserverLog;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};
afterEach(flush);
beforeEach(() => {
  w = createWorld(1);
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = Infinity;
  responses = [];
  seen = [];
  const gw = new AiGateway(
    {
      fake: new FakeProvider((m) => {
        if (!m[0].content.includes('MODO: chat')) return '{}';
        seen.push(m);
        return responses.shift() ?? '{}';
      }, 0),
    },
    { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 },
  );
  log = new ObserverLog();
  ms = new MindSystem(w, gw, log, createRng(1));
});

const REPLY = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ fala: 'Sim, majestade.', pensamento: 'ele desconfia de mim', memoria: 'O rei perguntou do ouro', afinidade_rei: 3, promessa: null, ordem: null, ...extra });

test('prompt: modo chat, histórico, mensagem nova, sem memórias alheias', () => {
  addMemory(w, w.npcs.padeira, { timeMin: 360, text: 'SEGREDO_DA_PADEIRA', importance: 9, source: 'visto' });
  addChatLine(w, 'aldric', 'rei', 'Bom dia, barão.');
  addChatLine(w, 'aldric', 'npc', 'Bom dia, majestade.');
  const msgs = buildKingChatMessages(w, w.npcs.aldric, 'Onde está o ouro?');
  const all = msgs.map((m) => m.content).join('\n');
  expect(msgs[0].content).toContain('MODO: chat');
  expect(all).toContain('Bom dia, majestade.');
  expect(all).toContain('Onde está o ouro?');
  expect(all).toContain('tesoureiro real');
  expect(all).not.toContain('SEGREDO_DA_PADEIRA');
});

test('parse: limita afinidade, ordem inválida vira null, ordem válida vira decreto', () => {
  const r = parseKingChat(REPLY({ afinidade_rei: 50, ordem: { tipo: 'voar' } }), w);
  expect(r.ok && r.reply).toMatchObject({ afinidade: 10, ordem: null, fala: 'Sim, majestade.' });
  const c = parseKingChat(REPLY({ ordem: { tipo: 'comprar_comida', verba: 100 } }), w);
  expect(c.ok && c.reply.ordem).toEqual({ kind: 'comprar_comida', verba: 100 });
  const neg = parseKingChat(REPLY({ ordem: { tipo: 'comprar_comida', verba: -5 } }), w);
  expect(neg.ok && neg.reply.ordem).toBeNull();
  const inv = parseKingChat(REPLY({ ordem: { tipo: 'investigar', alvo: 'Aldric' } }), w);
  expect(inv.ok && inv.reply.ordem).toEqual({ kind: 'investigar', alvo: 'aldric', nome: 'Barão Aldric' });
  expect(parseKingChat('lixo', w).ok).toBe(false);
});

test('enviar: linhas, memória, promessa e afinidade', async () => {
  const af = getRelation(w.npcs.aldric, 'rei').afinidade;
  responses = [REPLY({ promessa: 'devolver o ouro até amanhã' })];
  const r = await ms.sendKingMessage('aldric', 'Onde está o ouro?');
  expect(r).toEqual({ ok: true, ordem: null });
  expect(w.kingChats.aldric.map((l) => [l.from, l.text])).toEqual([
    ['rei', 'Onde está o ouro?'],
    ['npc', 'Sim, majestade.'],
  ]);
  expect(w.npcs.aldric.memories.some((m) => m.text === 'O rei perguntou do ouro' && m.importance === 5)).toBe(true);
  expect(w.npcs.aldric.memories.some((m) => m.text === 'Prometi ao rei: devolver o ouro até amanhã' && m.importance === 7)).toBe(true);
  expect(getRelation(w.npcs.aldric, 'rei').afinidade).toBe(af + 3);
  expect(log.thoughts.at(-1)).toMatchObject({ npcId: 'aldric', kind: 'chat', pensamento: 'ele desconfia de mim' });
});

test('uma mensagem por vez', async () => {
  responses = [REPLY(), REPLY()];
  const p1 = ms.sendKingMessage('aldric', 'a');
  expect(ms.isAwaitingReply('aldric')).toBe(true);
  expect(await ms.sendKingMessage('aldric', 'b')).toMatchObject({ ok: false });
  await p1;
  expect(ms.isAwaitingReply('aldric')).toBe(false);
});

test('NPC executado antes da resposta: resposta descartada e envio liberado', async () => {
  responses = [REPLY()];
  const p = ms.sendKingMessage('aldric', 'a');
  execute(w, 'aldric');
  expect((await p).ok).toBe(false);
  expect(w.kingChats.aldric.some((l) => l.from === 'npc')).toBe(false);
  expect(ms.isAwaitingReply('aldric')).toBe(false);
});

test('funciona com o jogo pausado', async () => {
  w.clock.paused = true;
  responses = [REPLY()];
  expect((await ms.sendKingMessage('aldric', 'a')).ok).toBe(true);
});

test('sem resposta válida → "(sem resposta)"', async () => {
  responses = ['lixo', 'lixo'];
  expect((await ms.sendKingMessage('aldric', 'a')).ok).toBe(false);
  expect(w.kingChats.aldric.at(-1)).toMatchObject({ from: 'npc', text: '(sem resposta)' });
});

test('NPC sem mente não conversa', async () => {
  const bg = Object.values(w.npcs).find((n) => !n.mind)!;
  expect((await ms.sendKingMessage(bg.id, 'oi')).ok).toBe(false);
});
