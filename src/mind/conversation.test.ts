import { beforeEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import type { ChatMessage } from '../ai/types';
import { ObserverLog } from '../observer/log';
import { addMemory } from '../sim/memory';
import { getRelation } from '../sim/relations';
import type { Npc, PendingConversation, World } from '../sim/types';
import { createWorld } from '../sim/world';
import { applyConversation, buildConversationMessages, ConversationSystem, parseConversation, type ConversationOutcome, type SideOutcome } from './conversation';
import { buildSummaryMessages, SummarySystem } from './summary';

let w: World;
let a: Npc;
let b: Npc;
let conv: PendingConversation;
let log: ObserverLog;
let responder: (m: ChatMessage[]) => string;
let gw: AiGateway;

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};
const side = (o: Partial<SideOutcome> = {}): SideOutcome => ({ afinidade: 0, confianca: 0, memoria: 'conversei', compartilhou: [], ...o });
const outcome = (o: { a?: Partial<SideOutcome>; b?: Partial<SideOutcome> } = {}): ConversationOutcome => ({
  falas: [
    { quem: 'a', texto: 'Olá' },
    { quem: 'b', texto: 'Oi' },
  ],
  resultado: { a: side(o.a), b: side(o.b) },
  resumo: 'conversaram',
});
const waiting = (n: Npc, alvo: string) => {
  n.task = { action: { tipo: 'conversar_com', params: { alvo, objetivo: '' } }, fromPlan: false, phase: 'waiting', target: n.pos, remainingMs: 0, elapsedMs: 0 };
};

beforeEach(() => {
  w = createWorld(1);
  a = w.npcs.aldric;
  b = w.npcs.padeira;
  getRelation(a, b.id).afinidade = 0;
  getRelation(a, b.id).confianca = 30;
  getRelation(b, a.id).afinidade = 0;
  conv = { id: 'c1', aId: a.id, bId: b.id, objetivo: 'sondar', startedAtSimMs: 0 };
  w.pendingConversations.push(conv);
  waiting(a, b.id);
  waiting(b, a.id);
  log = new ObserverLog();
  responder = () => JSON.stringify(outcome());
  gw = new AiGateway({ fake: new FakeProvider((m) => responder(m), 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
});

test('aplica deltas com limite e memórias', () => {
  applyConversation(w, conv, outcome({ a: { afinidade: 40, confianca: -3 } }));
  expect(getRelation(a, b.id).afinidade).toBe(15);
  expect(getRelation(a, b.id).confianca).toBe(27);
  expect(a.memories.some((m) => m.text === 'conversei' && m.source === 'vivido' && m.importance === 3)).toBe(true);
});

test('informação compartilhada vira "Ouvi de"', () => {
  const m = addMemory(w, a, { timeMin: 0, text: 'Aldric esconde ouro', importance: 6, source: 'visto' });
  applyConversation(w, conv, outcome({ a: { compartilhou: [m.id, 'inexistente'] } }));
  const heard = b.memories.filter((x) => x.source === 'ouvido');
  expect(heard).toHaveLength(1);
  expect(heard[0]).toMatchObject({ text: `Ouvi de ${a.name}: Aldric esconde ouro`, fromNpcId: a.id, importance: 5 });
});

test('não dá para compartilhar memória alheia', () => {
  const m = addMemory(w, b, { timeMin: 0, text: 'segredo da Mirela', importance: 6, source: 'visto' });
  applyConversation(w, conv, outcome({ a: { compartilhou: [m.id] } }));
  expect(b.memories.filter((x) => x.source === 'ouvido')).toHaveLength(0);
});

test('libera tarefas, remove pendência, emite evento discreto, cria balões em sequência', () => {
  applyConversation(w, conv, outcome());
  expect(a.task).toBeNull();
  expect(b.task).toBeNull();
  expect(w.pendingConversations).toHaveLength(0);
  expect(w.events.at(-1)).toMatchObject({ kind: 'conversa', visibility: 'discreto', importance: 3, description: `${a.name} conversou com ${b.name}` });
  const bubbles = w.bubbles.slice(-2);
  expect(bubbles[0]).toMatchObject({ npcId: a.id, text: 'Olá', fromSimMs: 0, untilSimMs: 3000 });
  expect(bubbles[1]).toMatchObject({ npcId: b.id, text: 'Oi', fromSimMs: 3000, untilSimMs: 6000 });
});

test('prompt da conversa separa o que cada lado sabe', () => {
  addMemory(w, a, { timeMin: 0, text: 'MEMORIA_DO_ALDRIC', importance: 6, source: 'visto' });
  addMemory(w, b, { timeMin: 0, text: 'MEMORIA_DA_MIRELA', importance: 6, source: 'visto' });
  const msgs = buildConversationMessages(w, conv);
  expect(msgs[0].content).toContain('MODO: conversa');
  const u = msgs[1].content;
  const [secA, secB] = u.split('## Pessoa B');
  expect(secA).toContain('MEMORIA_DO_ALDRIC');
  expect(secA).not.toContain('MEMORIA_DA_MIRELA');
  expect(secB).toContain('MEMORIA_DA_MIRELA');
  expect(u).toContain('sondar');
});

test('parseConversation aceita números em texto e limita falas a 8', () => {
  const raw = { ...outcome(), falas: Array.from({ length: 10 }, (_, i) => ({ quem: i % 2 ? 'b' : 'a', texto: `f${i}` })) };
  (raw.resultado.a as unknown as Record<string, unknown>).afinidade = '5';
  const r = parseConversation('```json\n' + JSON.stringify(raw) + '\n```');
  expect(r.ok && r.outcome.falas).toHaveLength(8);
  expect(r.ok && r.outcome.resultado.a.afinidade).toBe(5);
  expect(parseConversation('{"falas":[]}').ok).toBe(false);
});

test('sistema envia, aplica e registra no observador', async () => {
  const cs = new ConversationSystem(w, gw, log);
  cs.update();
  await flush();
  expect(w.pendingConversations).toHaveLength(0);
  expect(a.task).toBeNull();
  expect(log.conversations).toHaveLength(1);
  expect(log.conversations[0]).toMatchObject({ aId: a.id, bId: b.id, objetivo: 'sondar', falas: [{ npcId: a.id, texto: 'Olá' }, { npcId: b.id, texto: 'Oi' }] });
});

test('enquanto a IA responde, os dois continuam esperando', async () => {
  let release!: () => void;
  gw = new AiGateway({ fake: new FakeProvider(() => JSON.stringify(outcome()), 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  const gate = new Promise<void>((r) => (release = r));
  const orig = gw.request.bind(gw);
  gw.request = async (req) => {
    await gate;
    return orig(req);
  };
  const cs = new ConversationSystem(w, gw, log);
  cs.update();
  a.task!.elapsedMs = 25_000;
  cs.update();
  expect(a.task!.elapsedMs).toBe(0);
  expect(w.pendingConversations).toHaveLength(1);
  release();
  await flush();
  expect(w.pendingConversations).toHaveLength(0);
});

test('falha do LLM libera os dois', async () => {
  responder = () => {
    throw new Error('falhou');
  };
  const cs = new ConversationSystem(w, gw, log);
  cs.update();
  await flush();
  expect(a.task).toBeNull();
  expect(b.task).toBeNull();
  expect(w.pendingConversations).toHaveLength(0);
  expect(log.errors).toHaveLength(1);
});

test('resumo remove o lote e preserva importantes', async () => {
  const n = w.npcs.chanceler;
  n.memories = [];
  for (let i = 0; i < 41; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: i === 0 ? 9 : 3, source: 'visto' });
  const ss = new SummarySystem(w, new AiGateway({ fake: new FakeProvider(undefined, 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 }), log);
  ss.update();
  ss.update(); // não duplica o pedido
  await flush();
  expect(n.memories).toHaveLength(21);
  expect(n.memories.some((m) => m.text === 'm0')).toBe(true);
  expect(n.mind!.summary).toContain('(falso)');
});

test('prompt do resumo inclui o resumo anterior e o lote', () => {
  const n = w.npcs.chanceler;
  n.mind!.summary = 'RESUMO_VELHO';
  const msgs = buildSummaryMessages(n, [{ id: 'm1', timeMin: 0, text: 'LEMBRANCA', importance: 3, source: 'visto' }]);
  expect(msgs[0].content).toContain('MODO: resumo');
  expect(msgs[1].content).toContain('RESUMO_VELHO');
  expect(msgs[1].content).toContain('LEMBRANCA');
});

test('resumo que falha não é reenviado a cada quadro (espera 60 s de jogo)', async () => {
  const n = w.npcs.chanceler;
  n.memories = [];
  for (let i = 0; i < 45; i++) addMemory(w, n, { timeMin: i, text: `m${i}`, importance: 3, source: 'visto' });
  let calls = 0;
  const failing = new FakeProvider(() => {
    calls++;
    return '{"summary":"formato errado"}';
  }, 0);
  const ss = new SummarySystem(w, new AiGateway({ fake: failing }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 }), log);
  for (let i = 0; i < 10; i++) {
    ss.update();
    await flush();
  }
  expect(calls).toBe(1);
  w.clock.simMs += 60_001;
  ss.update();
  await flush();
  expect(calls).toBe(2);
});
