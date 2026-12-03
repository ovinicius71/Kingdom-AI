import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import type { ChatMessage, LlmRequest } from '../ai/types';
import { ObserverLog } from '../observer/log';
import { advanceClock } from '../sim/clock';
import { emitEvent } from '../sim/events';
import { createRng } from '../sim/rng';
import type { Npc, World } from '../sim/types';
import { createWorld, stepWorld } from '../sim/world';
import { issueDecree } from '../sim/economy/orders';
import { loadMultiplier, MAX_ACTIVE_TURNS, MindSystem, TURN_MAX_MS } from './mind-system';

const VALID = '{"pensamento":"quero passear","intencao":"ir à igreja","acoes":[{"tipo":"ir_a","local":"igreja"}],"fala":"Vou rezar."}';

let w: World;
let log: ObserverLog;
let responses: string[];
let seen: ChatMessage[][];
let gw: AiGateway;
let ms: MindSystem;
let npc: Npc;

/** Simula o NPC terminando tudo o que planejou. */
const finishTurn = (n: Npc) => {
  n.mind!.plan = [];
  n.task = null;
};

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};

// chamadas pendentes de um teste não podem consumir as respostas do próximo
afterEach(async () => {
  await flush();
});

beforeEach(() => {
  w = createWorld(1);
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = Infinity;
  npc = w.npcs.aldric;
  responses = [];
  seen = [];
  const fake = new FakeProvider((m) => {
    seen.push(m);
    return responses.shift() ?? VALID;
  }, 0);
  gw = new AiGateway({ fake }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  log = new ObserverLog();
  ms = new MindSystem(w, gw, log, createRng(3));
});

test('loadMultiplier', () => {
  expect(loadMultiplier(0)).toBe(1);
  expect(loadMultiplier(5)).toBe(2);
  expect(loadMultiplier(50)).toBe(2);
});

test('pensa quando chega a hora e aplica o plano', async () => {
  npc.mind!.nextThinkAtMs = 0;
  npc.task = { action: { tipo: 'trabalhar', params: {} }, fromPlan: false, phase: 'performing', target: npc.pos, remainingMs: 1000, elapsedMs: 0 };
  ms.update(16);
  expect(npc.mind!.thinking).toBe(true);
  await flush();
  expect(npc.mind!.thinking).toBe(false);
  expect(npc.mind!.currentThought).toBe('quero passear');
  expect(npc.mind!.intention).toBe('ir à igreja');
  expect(npc.mind!.plan).toEqual([{ tipo: 'ir_a', params: { local: 'igreja' } }]);
  expect(npc.task).toBeNull(); // rotina cancelada para o plano começar
  expect(w.bubbles.at(-1)).toMatchObject({ npcId: 'aldric', text: 'Vou rezar.' });
  expect(log.thoughts).toHaveLength(1);
  expect(log.thoughts[0]).toMatchObject({ npcId: 'aldric', pensamento: 'quero passear', provider: 'fake' });
  expect(seen[0][1].content).toContain('## Suas memórias');
});

test('ao terminar a vez, a próxima vem entre 30 e 60 s depois', async () => {
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  await flush();
  finishTurn(npc);
  ms.update(16);
  expect(ms.activeTurns()).not.toContain('aldric');
  const d = npc.mind!.nextThinkAtMs - ms.activeMs;
  expect(d).toBeGreaterThanOrEqual(30_000);
  expect(d).toBeLessThanOrEqual(60_000);
});

test('pausado não acumula nem dispara', () => {
  npc.mind!.nextThinkAtMs = 0;
  w.clock.paused = true;
  ms.update(120_000);
  expect(ms.activeMs).toBe(0);
  expect(seen).toHaveLength(0);
  expect(npc.mind!.thinking).toBe(false);
});

test('resposta chega com o jogo pausado: plano guardado, NPC parado', async () => {
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  w.clock.paused = true;
  await flush();
  expect(npc.mind!.plan.length).toBeGreaterThan(0);
  const pos = { ...npc.pos };
  stepWorld(w, advanceClock(w.clock, 1000));
  expect(npc.pos).toEqual(pos);
});

test('não cancela tarefa de plano nem conversa em andamento', async () => {
  npc.mind!.nextThinkAtMs = 0;
  npc.task = { action: { tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: '' } }, fromPlan: false, phase: 'waiting', target: npc.pos, remainingMs: 0, elapsedMs: 0 };
  ms.update(16);
  await flush();
  expect(npc.task).not.toBeNull();
});

test('retenta uma vez com mensagem de correção', async () => {
  responses = ['lixo', VALID];
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  await flush();
  expect(seen).toHaveLength(2);
  expect(seen[1].at(-2)).toEqual({ role: 'assistant', content: 'lixo' });
  expect(seen[1].at(-1)!.content).toMatch(/^Sua resposta foi inválida/);
  expect(log.thoughts).toHaveLength(1);
  expect(log.errors).toHaveLength(0);
});

test('duas inválidas → erro no observador, sem plano', async () => {
  responses = ['lixo', 'lixo de novo'];
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  await flush();
  expect(log.errors).toHaveLength(1);
  expect(log.errors[0]).toMatchObject({ npcId: 'aldric' });
  expect(npc.mind!.plan).toEqual([]);
  expect(npc.mind!.thinking).toBe(false);
});

test('evento importante dispara think_important com prioridade 2', () => {
  const spy = vi.spyOn(gw, 'request');
  emitEvent(w, { kind: 'agressao', actorId: 'padeira', targetId: 'aldric', pos: { ...npc.pos }, visibility: 'publico', importance: 8, description: 'Mirela agrediu Barão Aldric' });
  ms.update(16);
  const reqs = spy.mock.calls.map((c) => c[0] as LlmRequest);
  expect(reqs.find((r) => r.npcId === 'aldric')).toMatchObject({ kind: 'think_important', priority: 2, dedupeKey: 'think:aldric' });
  expect(reqs.find((r) => r.npcId === 'padeira')).toMatchObject({ kind: 'think_important' });
});

test('evento pouco importante não dispara; cooldown de 10 s', async () => {
  const spy = vi.spyOn(gw, 'request');
  const ev = { kind: 'x', actorId: 'padeira', targetId: 'aldric', pos: { ...npc.pos }, visibility: 'secreto' as const, description: 'x' };
  emitEvent(w, { ...ev, importance: 6 });
  ms.update(16);
  expect(spy).not.toHaveBeenCalled();
  emitEvent(w, { ...ev, importance: 9 });
  ms.update(16);
  await flush();
  emitEvent(w, { ...ev, importance: 9 });
  ms.update(16);
  expect(spy.mock.calls.filter((c) => (c[0] as LlmRequest).npcId === 'aldric')).toHaveLength(1);
});

test('intervalo usa multiplicador de carga', async () => {
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  await flush();
  vi.spyOn(gw, 'pendingCount').mockReturnValue(5);
  finishTurn(npc);
  ms.update(16);
  expect(npc.mind!.nextThinkAtMs - ms.activeMs).toBeGreaterThanOrEqual(60_000);
});

test('NPC morto não pensa', () => {
  npc.mind!.nextThinkAtMs = 0;
  npc.alive = false;
  ms.update(16);
  expect(seen).toHaveLength(0);
});

test('ObserverLog respeita CAP e avisa inscritos', () => {
  let n = 0;
  const unsub = log.subscribe(() => n++);
  for (let i = 0; i < 501; i++) log.addError({ timeLabel: '', message: String(i) });
  expect(log.errors).toHaveLength(500);
  expect(log.errors[0].message).toBe('1');
  expect(n).toBe(501);
  unsub();
  log.addError({ timeLabel: '', message: 'x' });
  expect(n).toBe(501);
});

test('update também processa conversas pendentes', async () => {
  w.pendingConversations.push({ id: 'c1', aId: 'aldric', bId: 'padeira', objetivo: 'oi', startedAtSimMs: 0 });
  responses = [JSON.stringify({ falas: [{ quem: 'a', texto: 'Olá' }], resultado: { a: { afinidade: 1, confianca: 0, memoria: 'x', compartilhou: [] }, b: { afinidade: 1, confianca: 0, memoria: 'y', compartilhou: [] } }, resumo: 'r' })];
  ms.update(16);
  await flush();
  expect(w.pendingConversations).toHaveLength(0);
  expect(log.conversations).toHaveLength(1);
});

test('intervalo considera a fila da nuvem (modo só nuvem)', async () => {
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  await flush();
  vi.spyOn(gw, 'pendingCount').mockImplementation((p) => (p === 'cloud' ? 5 : 0));
  finishTurn(npc);
  ms.update(16);
  expect(npc.mind!.nextThinkAtMs - ms.activeMs).toBeGreaterThanOrEqual(60_000);
});

test('no máximo 4 NPCs com a vez ao mesmo tempo', () => {
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = 0;
  ms.update(16);
  expect(ms.activeTurns()).toHaveLength(MAX_ACTIVE_TURNS);
  expect(MAX_ACTIVE_TURNS).toBe(4);
  expect(Object.values(w.npcs).filter((n) => n.mind?.thinking)).toHaveLength(4);
});

test('quando um termina, a vez passa para quem espera há mais tempo', async () => {
  const ids = ['aldric', 'padeira', 'ferreiro', 'chanceler', 'campones', 'sacerdote'];
  ids.forEach((id, i) => (w.npcs[id].mind!.nextThinkAtMs = i));
  ms.update(16);
  expect(ms.activeTurns().sort()).toEqual(['aldric', 'chanceler', 'ferreiro', 'padeira']);
  await flush();
  finishTurn(w.npcs.padeira);
  ms.update(16);
  expect(ms.activeTurns().sort()).toEqual(['aldric', 'campones', 'chanceler', 'ferreiro']);
});

test('quem segue o plano mantém a vez; vez longa expira em 120 s (plano de ~3 ações no passo calmo)', async () => {
  expect(TURN_MAX_MS).toBe(120_000);
  npc.mind!.nextThinkAtMs = 0;
  ms.update(16);
  await flush();
  ms.update(16);
  expect(ms.activeTurns()).toContain('aldric'); // ainda tem plano
  ms.update(TURN_MAX_MS);
  expect(ms.activeTurns()).not.toContain('aldric');
});

test('quem está esperando numa conversa não recebe a vez', () => {
  npc.mind!.nextThinkAtMs = 0;
  npc.task = { action: { tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: '' } }, fromPlan: false, phase: 'waiting', target: npc.pos, remainingMs: 0, elapsedMs: 0 };
  ms.update(16);
  expect(ms.activeTurns()).toEqual([]);
});

test('reação a evento importante não ocupa vaga da vez', () => {
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = 0;
  emitEvent(w, { kind: 'agressao', actorId: 'padeira', targetId: 'aldric', pos: { ...npc.pos }, visibility: 'secreto', importance: 8, description: 'x' });
  ms.update(16);
  expect(npc.mind!.thinking).toBe(true);
  expect(ms.activeTurns()).toHaveLength(MAX_ACTIVE_TURNS);
});

const ORDER_OK = '{"pensamento":"vou obedecer","modo":"bem","percentual_desviado":0,"relato_ao_rei":"Feito, majestade."}';

test('ordem aguardando vira request order (prioridade 2) e é executada', async () => {
  const spy = vi.spyOn(gw, 'request');
  const r = issueDecree(w, { kind: 'impostos', level: 'alto' });
  if (!r.ok) throw new Error(r.error);
  responses = [ORDER_OK];
  ms.update(16);
  expect(spy.mock.calls.map((c) => c[0] as LlmRequest).find((q) => q.kind === 'order')).toMatchObject({ priority: 2, npcId: 'aldric' });
  ms.update(16); // não duplica enquanto decide
  expect(spy.mock.calls.filter((c) => (c[0] as LlmRequest).kind === 'order')).toHaveLength(1);
  await flush();
  expect(r.order).toMatchObject({ status: 'executada', mode: 'bem', relato: 'Feito, majestade.' });
  expect(w.economy.taxLevel).toBe('alto');
  expect(log.errors).toEqual([]);
  expect(log.thoughts.at(-1)).toMatchObject({ npcId: 'aldric', kind: 'ordem', pensamento: 'vou obedecer' });
});

test('duas respostas inválidas → ordem cumprida "bem" e erro no observador', async () => {
  const r = issueDecree(w, { kind: 'impostos', level: 'baixo' });
  if (!r.ok) throw new Error(r.error);
  responses = ['lixo', 'lixo'];
  ms.update(16);
  await flush();
  expect(r.order).toMatchObject({ status: 'executada', mode: 'bem' });
  expect(log.errors.some((e) => e.npcId === 'aldric')).toBe(true);
});

test('responsável morre antes de decidir → reatribuída ao chanceler', () => {
  const r = issueDecree(w, { kind: 'impostos', level: 'alto' });
  if (!r.ok) throw new Error(r.error);
  w.npcs.aldric.alive = false;
  const spy = vi.spyOn(gw, 'request');
  ms.update(16);
  expect(r.order.responsibleId).toBe('chanceler');
  expect(spy.mock.calls.map((c) => c[0] as LlmRequest).find((q) => q.kind === 'order')?.npcId).toBe('chanceler');
});

test('fim de jogo: nenhuma chamada de IA', () => {
  const spy = vi.spyOn(gw, 'request');
  npc.mind!.nextThinkAtMs = 0;
  issueDecree(w, { kind: 'impostos', level: 'alto' });
  w.economy.gameOver = { reason: 'x', timeMin: 0 };
  ms.update(16);
  expect(spy).not.toHaveBeenCalled();
});
