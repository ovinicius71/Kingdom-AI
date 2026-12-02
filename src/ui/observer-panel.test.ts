import { beforeEach, expect, test } from 'vitest';
import { ObserverLog } from '../observer/log';
import { addMemory } from '../sim/memory';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { npcView, relationMatrix, timeline } from './observer-panel';

let w: World;
let log: ObserverLog;
beforeEach(() => {
  w = createWorld(1);
  log = new ObserverLog();
});

test('npcView mostra pensamento, intenção e plano', () => {
  const a = w.npcs.aldric;
  a.mind!.currentThought = 'odeio o rei';
  a.mind!.intention = 'juntar ouro';
  a.mind!.plan = [{ tipo: 'elogiar', params: { alvo: 'padeira' } }];
  const v = npcView(w, log, 'aldric');
  expect(v.header).toContain('Barão Aldric');
  expect(v.pensamento).toBe('odeio o rei');
  expect(v.intencao).toBe('juntar ouro');
  expect(v.plano[0]).toBe('elogiar (alvo: Mirela)');
});

test('npcView sem pensamento ainda', () => {
  expect(npcView(w, log, 'aldric').pensamento).toBe('Ainda não pensou.');
});

test('npcView lista memórias recentes primeiro, com origem', () => {
  addMemory(w, w.npcs.aldric, { timeMin: 400, text: 'velha', importance: 3, source: 'visto' });
  addMemory(w, w.npcs.aldric, { timeMin: 500, text: 'nova', importance: 3, source: 'ouvido' });
  const m = npcView(w, log, 'aldric').memorias;
  expect(m[0]).toContain('nova');
  expect(m[0]).toContain('ouvido');
  expect(m[1]).toContain('velha');
});

test('npcView inclui relação com o rei e conversas do NPC', () => {
  log.addConversation({ timeLabel: 't', aId: 'aldric', bId: 'padeira', objetivo: 'x', falas: [], resumo: 'r' });
  log.addConversation({ timeLabel: 't', aId: 'ferreiro', bId: 'padeira', objetivo: 'x', falas: [], resumo: 'r' });
  const v = npcView(w, log, 'aldric');
  expect(v.relacoes.some((r) => r.nome === 'o Rei')).toBe(true);
  expect(v.ultimasConversas).toHaveLength(1);
});

test('relationMatrix é 12x12 só com NPCs de mente, diagonal zero', () => {
  const m = relationMatrix(w);
  expect(m.ids).toHaveLength(12);
  expect(m.nomes).toContain('Barão Aldric');
  expect(m.afinidade.every((r) => r.length === 12)).toBe(true);
  const i = m.ids.indexOf('aldric');
  expect(m.afinidade[i][i]).toBe(0);
  const j = m.ids.indexOf('padeira');
  expect(m.afinidade[i][j]).toBe(w.npcs.aldric.relations.padeira.afinidade);
});

test('timeline intercala pensamentos e conversas, mais recentes primeiro, com filtro', () => {
  log.addThought({ timeLabel: 't1', npcId: 'aldric', pensamento: 'p1', intencao: 'i', acoes: [], dropped: [], provider: 'fake', model: 'f' });
  log.addConversation({ timeLabel: 't2', aId: 'ferreiro', bId: 'padeira', objetivo: 'x', falas: [], resumo: 'r' });
  log.addThought({ timeLabel: 't3', npcId: 'padeira', pensamento: 'p3', intencao: 'i', acoes: [], dropped: [], provider: 'fake', model: 'f' });
  expect(timeline(log).map((e) => e.timeLabel)).toEqual(['t3', 't2', 't1']);
  expect(timeline(log, 'padeira').map((e) => e.timeLabel)).toEqual(['t3', 't2']);
});
