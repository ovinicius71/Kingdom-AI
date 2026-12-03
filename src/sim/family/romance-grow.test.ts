import { beforeEach, expect, test } from 'vitest';
import { applyConversation, buildConversationMessages, type ConversationOutcome } from '../../mind/conversation';
import { startTask, progressTask } from '../actions/execute';
import { getRelation } from '../relations';
import type { World } from '../types';
import { createWorld } from '../world';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const side = (romance?: number) => ({ afinidade: 0, confianca: 0, memoria: '', compartilhou: [] as string[], ...(romance === undefined ? {} : { romance }) });
const conv = { id: 'c1', aId: 'ferreiro', bId: 'padeira', objetivo: 'x', startedAtSimMs: 0 };

test('a conversa pode acender romance (preso entre −10 e 15)', () => {
  const r0 = getRelation(w.npcs.ferreiro, 'padeira').romance;
  applyConversation(w, conv, { falas: [{ quem: 'a', texto: '…' }], resultado: { a: side(12), b: side() }, resumo: '' } as ConversationOutcome);
  expect(getRelation(w.npcs.ferreiro, 'padeira').romance).toBe(r0 + 12);
  applyConversation(w, { ...conv, id: 'c2' }, { falas: [{ quem: 'a', texto: '…' }], resultado: { a: side(40), b: side() }, resumo: '' } as ConversationOutcome);
  expect(getRelation(w.npcs.ferreiro, 'padeira').romance).toBe(Math.min(100, r0 + 12 + 15));
  expect(buildConversationMessages(w, conv).map((m) => m.content).join('\n')).toContain('"romance"');
});

function cortejar(aId: string, bId: string) {
  const a = w.npcs[aId];
  a.pos = { ...w.npcs[bId].pos };
  startTask(w, a, { tipo: 'cortejar', params: { alvo: bId } }, true);
  for (let i = 0; i < 40 && a.task; i++) progressTask(w, a, 100);
}

test('cortejar mexe nos dois lados', () => {
  const f = w.npcs.ferreiro;
  const p = w.npcs.padeira;
  p.relations.ferreiro.afinidade = 25;
  const [rp, rf] = [getRelation(p, 'ferreiro').romance, getRelation(f, 'padeira').romance];
  cortejar('ferreiro', 'padeira');
  expect(getRelation(p, 'ferreiro').romance).toBe(rp + 10);
  expect(getRelation(f, 'padeira').romance).toBe(rf + 5);

  p.relations.ferreiro.afinidade = 10;
  const [rp2, rf2] = [getRelation(p, 'ferreiro').romance, getRelation(f, 'padeira').romance];
  cortejar('ferreiro', 'padeira');
  expect(getRelation(p, 'ferreiro').romance).toBe(rp2);
  expect(getRelation(p, 'ferreiro').afinidade).toBe(5);
  expect(getRelation(f, 'padeira').romance).toBe(rf2 + 5);
});
