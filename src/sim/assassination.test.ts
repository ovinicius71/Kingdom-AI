import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../mind/prompt';
import { progressTask, startTask, validateAction } from './actions/execute';
import { GAME_MS_PER_HOUR } from './clock';
import { issueDecree, reassignOrphanOrders } from './economy/orders';
import { stepEconomy } from './economy/index';
import type { World } from './types';
import { createWorld } from './world';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const catalogOf = (id: string) => buildThinkMessages(w, w.npcs[id])[1].content;

test('não aparece para quem é honesto ou covarde', () => {
  expect(catalogOf('ferreiro')).not.toContain('- assassinar(');
});

test('aparece para quem odeia alguém e tem coragem e pouca honestidade', () => {
  const s = w.npcs.nobre_ambicioso;
  Object.assign(s.traits, { coragem: 60, honestidade: 25 });
  for (const r of Object.values(s.relations)) r.afinidade = 0; // relações iniciais são sorteadas
  expect(catalogOf('nobre_ambicioso')).not.toContain('- assassinar('); // ambição sem antipatia não basta
  s.relations.filha_rei.afinidade = -25;
  expect(catalogOf('nobre_ambicioso')).toContain('- assassinar(');
});

test('validação rejeita alvo sem ódio nem ambição', () => {
  const a = w.npcs.aldric;
  Object.assign(a.traits, { coragem: 60, honestidade: 20, ambicao: 50 });
  a.relations.padeira.afinidade = 0;
  a.relations.chanceler.afinidade = -60;
  expect(validateAction(w, a, { tipo: 'assassinar', alvo: 'padeira' }).ok).toBe(false);
  expect(validateAction(w, a, { tipo: 'assassinar', alvo: 'chanceler' }).ok).toBe(true);
});

test('execução mata o alvo, testemunha próxima vê, corpo é encontrado depois', () => {
  const a = w.npcs.aldric;
  const b = w.npcs.chanceler;
  const witness = w.npcs.padeira;
  Object.assign(a.traits, { coragem: 60, honestidade: 20 });
  a.relations.chanceler.afinidade = -60; // motivo para matar (checado também na hora de agir)
  a.pos = { x: 30, y: 30 };
  b.pos = { x: 31, y: 30 };
  witness.pos = { x: 32, y: 30 };
  startTask(w, a, { tipo: 'assassinar', params: { alvo: 'chanceler' } }, true);
  for (let i = 0; i < 30 && a.task; i++) progressTask(w, a, 100);
  expect(b.alive).toBe(false);
  expect(w.events.at(-1)).toMatchObject({ kind: 'assassinato', visibility: 'discreto', importance: 10, actorId: 'aldric', targetId: 'chanceler' });
  expect(witness.memories.at(-1)!.text).toBe('Vi: Barão Aldric matou Chanceler Otávio');
  w.clock.simMs += 2 * GAME_MS_PER_HOUR;
  stepEconomy(w);
  expect(w.events.some((e) => e.kind === 'encontrado_morto' && e.visibility === 'publico' && e.importance === 8 && e.description === 'Chanceler Otávio foi encontrado morto')).toBe(true);
});

test('cargo do morto: a ordem passa para o chanceler', () => {
  const r = issueDecree(w, { kind: 'construir', building: 'deposito' });
  if (!r.ok) throw new Error(r.error);
  w.npcs.mestre_obras.alive = false;
  reassignOrphanOrders(w);
  expect(r.order.responsibleId).toBe('chanceler');
});
