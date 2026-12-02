import { beforeEach, expect, test } from 'vitest';
import { CONVERSATION_COOLDOWN_MS } from './actions/catalog';
import { LOCATION_TIMEOUT_MS, progressTask, resolveNpc, startTask, TARGET_TIMEOUT_MS, validateAction } from './actions/execute';
import { getRelation } from './relations';
import { mkNpc, mkWorld } from './test-helpers';
import type { Npc, World } from './types';

let w: World;
let a: Npc;
let b: Npc;
const taskOf = (n: Npc) => n.task;
const run = (n: Npc, steps: number) => {
  for (let i = 0; i < steps; i++) progressTask(w, n, 100);
};

beforeEach(() => {
  a = mkNpc({ id: 'aldric', name: 'Barão Aldric', pos: { x: 10, y: 10 } });
  b = mkNpc({ id: 'padeira', name: 'Mirela', pos: { x: 14, y: 10 } });
  w = mkWorld([a, b, mkNpc({ id: 'chanceler', name: 'Chanceler Otávio', pos: { x: 30, y: 30 } })]);
});

test('resolveNpc por nome, caixa e acento', () => {
  expect(resolveNpc(w, 'barão aldric')?.id).toBe('aldric');
  expect(resolveNpc(w, 'ALDRIC')?.id).toBe('aldric');
  expect(resolveNpc(w, 'barao aldric')?.id).toBe('aldric');
  expect(resolveNpc(w, 'Mirela')?.id).toBe('padeira');
  expect(resolveNpc(w, 'otavio')?.id).toBe('chanceler');
  expect(resolveNpc(w, 'padeira')?.id).toBe('padeira');
  expect(resolveNpc(w, 'Fulano')).toBeNull();
  expect(resolveNpc(w, 'aldric', 'aldric')).toBeNull();
});

test('valida e normaliza nome para id', () => {
  expect(validateAction(w, a, { tipo: 'elogiar', alvo: 'Mirela' })).toEqual({ ok: true, action: { tipo: 'elogiar', params: { alvo: 'padeira' } } });
});

test('aceita parâmetros aninhados em "params" e local por nome', () => {
  expect(validateAction(w, a, { tipo: 'ir_a', params: { local: 'Praça' } })).toEqual({ ok: true, action: { tipo: 'ir_a', params: { local: 'praca' } } });
});

test('rejeita tipo desconhecido, alvo inexistente, alvo = si mesmo, presente sem ouro, parâmetro faltando', () => {
  expect(validateAction(w, a, { tipo: 'voar' }).ok).toBe(false);
  expect(validateAction(w, a, { tipo: 'elogiar', alvo: 'Fulano' }).ok).toBe(false);
  expect(validateAction(w, a, { tipo: 'elogiar', alvo: a.id }).ok).toBe(false);
  expect(validateAction(w, a, { tipo: 'elogiar' }).ok).toBe(false);
  a.purse = 5;
  expect(validateAction(w, a, { tipo: 'dar_presente', alvo: 'padeira', valor: 10 }).ok).toBe(false);
  expect(validateAction(w, a, { tipo: 'dar_presente', alvo: 'padeira', valor: -1 }).ok).toBe(false);
});

test('rejeita alvo morto', () => {
  b.alive = false;
  expect(validateAction(w, a, { tipo: 'elogiar', alvo: 'padeira' }).ok).toBe(false);
});

test('insultar: anda até o alvo, aplica e emite evento', () => {
  startTask(w, a, { tipo: 'insultar', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id)).toMatchObject({ afinidade: -10, confianca: 25 });
  expect(w.events.at(-1)).toMatchObject({ kind: 'insultar', actorId: a.id, targetId: 'padeira', importance: 5, visibility: 'publico' });
  expect(w.events.at(-1)!.description).toBe('Barão Aldric insultou Mirela');
  expect(a.task).toBeNull();
});

test('elogiar: +5, ou +8 se o alvo for vaidoso', () => {
  startTask(w, a, { tipo: 'elogiar', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id).afinidade).toBe(5);
  b.traits.vaidade = 70;
  startTask(w, a, { tipo: 'elogiar', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id).afinidade).toBe(13);
});

test('dar_presente transfere ouro', () => {
  a.purse = 20;
  b.purse = 0;
  startTask(w, a, { tipo: 'dar_presente', params: { alvo: 'padeira', valor: 10 } }, true);
  run(a, 200);
  expect(a.purse).toBe(10);
  expect(b.purse).toBe(10);
  expect(getRelation(b, a.id).afinidade).toBe(5);
  expect(w.events.at(-1)).toMatchObject({ kind: 'dar_presente', visibility: 'discreto', importance: 4 });
});

test('dar_presente sem ouro na hora de entregar não transfere', () => {
  a.purse = 20;
  startTask(w, a, { tipo: 'dar_presente', params: { alvo: 'padeira', valor: 10 } }, true);
  a.purse = 3;
  run(a, 200);
  expect(a.purse).toBe(3);
  expect(b.purse).toBe(10);
});

test('cortejar sem afinidade suficiente piora', () => {
  getRelation(b, a.id).afinidade = 10;
  startTask(w, a, { tipo: 'cortejar', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id)).toMatchObject({ afinidade: 5, romance: 0 });
});

test('cortejar com afinidade >= 40 aumenta romance', () => {
  getRelation(b, a.id).afinidade = 45;
  startTask(w, a, { tipo: 'cortejar', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id)).toMatchObject({ afinidade: 50, romance: 10 });
});

test('fazer_as_pazes depende da confiança', () => {
  startTask(w, a, { tipo: 'fazer_as_pazes', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id).afinidade).toBe(8);
  getRelation(b, a.id).confianca = 10;
  startTask(w, a, { tipo: 'fazer_as_pazes', params: { alvo: 'padeira' } }, true);
  run(a, 200);
  expect(getRelation(b, a.id).afinidade).toBe(11);
});

test('alvo inalcançável no prazo abandona com memória', () => {
  a.pos = { x: 0, y: 0 };
  b.pos = { x: 10, y: 0 };
  startTask(w, a, { tipo: 'elogiar', params: { alvo: 'padeira' } }, true);
  expect(TARGET_TIMEOUT_MS).toBe(60_000);
  for (let i = 0; i <= TARGET_TIMEOUT_MS / 100; i++) {
    progressTask(w, a, 100);
    b.pos = { x: a.pos.x + 10, y: a.pos.y }; // o alvo sempre foge
  }
  expect(a.task).toBeNull();
  expect(a.memories.at(-1)?.text).toMatch(/^Não consegui/);
  expect(getRelation(b, a.id).afinidade).toBe(0);
});

test('alvo que morre no caminho cancela a ação', () => {
  startTask(w, a, { tipo: 'elogiar', params: { alvo: 'padeira' } }, true);
  progressTask(w, a, 100);
  b.alive = false;
  progressTask(w, a, 100);
  expect(a.task).toBeNull();
});

test('conversar_com cria pendência e põe ambos esperando', () => {
  startTask(w, a, { tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: 'sondar' } }, true);
  run(a, 50);
  expect(w.pendingConversations).toHaveLength(1);
  expect(w.pendingConversations[0]).toMatchObject({ aId: 'aldric', bId: 'padeira', objetivo: 'sondar' });
  expect(taskOf(a)?.phase).toBe('waiting');
  expect(taskOf(b)?.phase).toBe('waiting');
});

test('conversar_com devolve a ação do plano do alvo ao plano', () => {
  b.mind = { persona: '', bio: '', summary: '', currentThought: '', intention: '', plan: [], thinking: false, nextThinkAtMs: 0, lastImportantTriggerMs: 0 };
  startTask(w, b, { tipo: 'ir_a', params: { local: 'igreja' } }, true);
  b.pos = { x: 11, y: 10 };
  startTask(w, a, { tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: 'oi' } }, true);
  run(a, 5);
  expect(b.mind.plan[0]).toEqual({ tipo: 'ir_a', params: { local: 'igreja' } });
});

test('espera da conversa expira no prazo', () => {
  startTask(w, a, { tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: 'sondar' } }, true);
  run(a, 50);
  run(a, TARGET_TIMEOUT_MS / 100 + 1);
  expect(a.task).toBeNull();
});

test('destinos de local espalham os NPCs dentro do local', () => {
  const targets = [a, b].map((n) => {
    startTask(w, n, { tipo: 'ir_a', params: { local: 'fazendas' } }, false);
    return n.task!.target;
  });
  expect(targets[0]).not.toEqual(targets[1]);
  const r = w.map.locations.fazendas.rect;
  for (const t of targets) {
    expect(t.x).toBeGreaterThanOrEqual(r.x);
    expect(t.x).toBeLessThan(r.x + r.w);
    expect(t.y).toBeGreaterThanOrEqual(r.y);
    expect(t.y).toBeLessThan(r.y + r.h);
  }
});

test('depois de conversar, os dois ficam um tempo sem puxar outra conversa', () => {
  startTask(w, a, { tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: 'sondar' } }, true);
  run(a, 50);
  expect(a.lastConversationSimMs).toBe(w.clock.simMs);
  expect(b.lastConversationSimMs).toBe(w.clock.simMs);
  const again = validateAction(w, a, { tipo: 'conversar_com', alvo: 'chanceler', objetivo: 'oi' });
  expect(again.ok).toBe(false);
  expect(validateAction(w, b, { tipo: 'conversar_com', alvo: 'chanceler', objetivo: 'oi' }).ok).toBe(false);
  w.clock.simMs += CONVERSATION_COOLDOWN_MS + 1;
  expect(validateAction(w, a, { tipo: 'conversar_com', alvo: 'chanceler', objetivo: 'oi' }).ok).toBe(true);
});

test('ir_a: ao chegar fica 20 s no lugar antes de terminar', () => {
  a.pos = { ...w.map.locations.praca.entry };
  startTask(w, a, { tipo: 'ir_a', params: { local: 'praca' } }, false);
  run(a, 60); // chega (no máximo ~6 tiles dentro da praça) e começa a ficar
  expect(a.task).not.toBeNull();
  run(a, 200);
  expect(a.task).toBeNull();
});

test('ida a um local distante com passo lento não desiste no meio', () => {
  expect(LOCATION_TIMEOUT_MS).toBe(90_000);
  a.pos = { x: 62, y: 1 };
  startTask(w, a, { tipo: 'ir_a', params: { local: 'fazendas' } }, false);
  for (let i = 0; i < 700 && a.task?.phase === 'moving'; i++) progressTask(w, a, 100);
  expect(a.task?.phase).toBe('performing');
  expect(a.memories.some((m) => m.text.startsWith('Não consegui'))).toBe(false);
});
