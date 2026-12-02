import { afterEach, beforeEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import { ObserverLog } from '../observer/log';
import { describeDecree, investigationFacts, issueDecree } from '../sim/economy/orders';
import { pocket } from '../sim/economy/treasury';
import { emitEvent } from '../sim/events';
import { createRng } from '../sim/rng';
import { execute } from '../sim/royal';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { MindSystem } from './mind-system';
import { buildInvestigationMessages, parseInvestigation } from './order-decision';

let w: World;
let responses: string[];
let ms: MindSystem;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};
afterEach(flush);
beforeEach(() => {
  w = createWorld(1);
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = Infinity;
  responses = [];
  const gw = new AiGateway({ fake: new FakeProvider((m) => (m[0].content.includes('MODO: investigacao') ? (responses.shift() ?? '{}') : '{}'), 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  ms = new MindSystem(w, gw, new ObserverLog(), createRng(1));
});

const investigate = (alvo: string) => {
  const r = issueDecree(w, { kind: 'investigar', alvo, nome: w.npcs[alvo].name });
  if (!r.ok) throw new Error(r.error);
  return r.order;
};

test('descrição e responsável (espião)', () => {
  expect(describeDecree({ kind: 'investigar', alvo: 'aldric', nome: 'Barão Aldric' })).toBe('Investigar Barão Aldric');
  expect(investigate('aldric').responsibleId).toBe('espia_mor');
});

test('fatos: desvio e assassinato; sem nada → "Nada de suspeito"', () => {
  expect(investigationFacts(w, 'aldric')).toEqual(['Nada de suspeito']);
  pocket(w, w.npcs.aldric, 40, 'dos impostos');
  emitEvent(w, { kind: 'assassinato', actorId: 'aldric', targetId: 'chanceler', pos: { x: 0, y: 0 }, visibility: 'discreto', importance: 10, description: 'x' });
  expect(investigationFacts(w, 'aldric')).toEqual(['Desviou 40 de ouro', 'Matou Chanceler Otávio']);
});

test('prompt tem os fatos e o modo; parse funciona', () => {
  pocket(w, w.npcs.aldric, 40, 'dos impostos');
  const o = investigate('aldric');
  const msgs = buildInvestigationMessages(w, o, w.npcs.espia_mor);
  expect(msgs[0].content).toContain('MODO: investigacao');
  expect(msgs.map((m) => m.content).join('\n')).toContain('Desviou 40 de ouro');
  expect(parseInvestigation('```json\n{"pensamento":"p","relato_ao_rei":"Ele é honesto","contou_a_verdade":false}\n```')).toEqual({ ok: true, decision: { pensamento: 'p', relato: 'Ele é honesto', verdade: false } });
  expect(parseInvestigation('{"pensamento":"p"}').ok).toBe(false);
});

test('espião decide: ordem executada com relato e verdade gravada; espião passa a saber', async () => {
  pocket(w, w.npcs.aldric, 40, 'dos impostos');
  const o = investigate('aldric');
  responses = ['{"pensamento":"vou proteger o barão","relato_ao_rei":"Nada de errado, majestade.","contou_a_verdade":false}'];
  ms.update(16);
  await flush();
  expect(o).toMatchObject({ status: 'executada', relato: 'Nada de errado, majestade.', verdade: false, fatos: ['Desviou 40 de ouro'] });
  expect(w.npcs.espia_mor.memories.some((m) => m.text.startsWith('Investiguei Barão Aldric: Desviou 40 de ouro'))).toBe(true);
});

test('alvo morre depois do decreto: ainda conclui', async () => {
  const o = investigate('aldric');
  execute(w, 'aldric');
  responses = ['{"pensamento":"p","relato_ao_rei":"Ele morreu.","contou_a_verdade":true}'];
  ms.update(16);
  await flush();
  expect(o.status).toBe('executada');
});

test('investigar quem já foi executado é recusado', () => {
  execute(w, 'aldric');
  expect(issueDecree(w, { kind: 'investigar', alvo: 'aldric', nome: 'Barão Aldric' }).ok).toBe(false);
});
