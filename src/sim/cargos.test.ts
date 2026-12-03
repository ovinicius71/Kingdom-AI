import { beforeEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import { MindSystem } from '../mind/mind-system';
import { buildThinkMessages } from '../mind/prompt';
import { ObserverLog } from '../observer/log';
import { validateAction } from './actions/execute';
import { GAME_MS_PER_HOUR } from './clock';
import { cargosOf, issueDecree, responsibleFor } from './economy/orders';
import { locationAt } from './map';
import { createRng } from './rng';
import { chooseRoutineTask } from './routine';
import type { World } from './types';
import { createWorld, stepWorld } from './world';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('cargos iniciais', () => {
  expect(w.economy.cargos).toEqual({ tesoureiro: 'aldric', lider_camponeses: 'campones', chanceler: 'chanceler', mestre_obras: 'mestre_obras', capitao: 'capitao_guarda', espiao: 'espia_mor', guarda_costas: null });
  expect(cargosOf(w, 'aldric')).toEqual(['tesoureiro']);
  expect(Object.values(w.npcs).every((n) => n.status === 'livre')).toBe(true);
});

test('tesoureiro preso → impostos vão para o chanceler', () => {
  w.npcs.aldric.status = 'preso';
  expect(responsibleFor(w, 'impostos')?.id).toBe('chanceler');
  const r = issueDecree(w, { kind: 'impostos', level: 'alto' });
  expect(r.ok && r.order.responsibleId).toBe('chanceler');
});

test('preso vai para a prisão e come lá', () => {
  const n = w.npcs.ferreiro;
  n.status = 'preso';
  w.clock.simMs = 4 * GAME_MS_PER_HOUR;
  n.needs.fome = 0;
  expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'ir_a', params: { local: 'prisao' } });
  n.needs.fome = 70;
  expect(chooseRoutineTask(w, n)).toEqual({ tipo: 'comer', params: { local: 'prisao' } });
});

test('preso não pode elogiar ninguém', () => {
  w.npcs.aldric.status = 'preso';
  expect(validateAction(w, w.npcs.aldric, { tipo: 'elogiar', alvo: 'padeira' }).ok).toBe(false);
  expect(validateAction(w, w.npcs.aldric, { tipo: 'descansar' }).ok).toBe(true);
});

test('preso com plano antigo de conversa não sai da prisão', () => {
  const a = w.npcs.aldric;
  a.status = 'preso';
  a.pos = { ...w.map.locations.prisao.entry };
  a.task = null;
  a.mind!.plan = [{ tipo: 'conversar_com', params: { alvo: 'padeira', objetivo: 'x' } }];
  for (let i = 0; i < 50; i++) stepWorld(w, 100);
  expect(locationAt(w.map, a.pos)?.id).toBe('prisao');
});

test('preso não recebe a vez', () => {
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = Infinity;
  w.npcs.aldric.mind!.nextThinkAtMs = 0;
  w.npcs.aldric.status = 'preso';
  const gw = new AiGateway({ fake: new FakeProvider(undefined, 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  const ms = new MindSystem(w, gw, new ObserverLog(), createRng(1));
  ms.update(16);
  expect(ms.activeTurns()).toEqual([]);
});

test('prompt mostra cargos e prisão', () => {
  const a = w.npcs.aldric;
  expect(buildThinkMessages(w, a)[1].content).toContain('- Seus cargos: tesoureiro real');
  a.status = 'preso';
  expect(buildThinkMessages(w, a)[1].content).toContain('- Você está PRESO na prisão do castelo.');
});
