import { afterEach, beforeEach, expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import { MindSystem } from '../mind/mind-system';
import { buildThinkMessages } from '../mind/prompt';
import { ObserverLog } from '../observer/log';
import { isConfirmFresh } from '../ui/kingdom-panel';
import { progressTask, startTask, validateAction } from './actions/execute';
import { issueDecree } from './economy/orders';
import { collectTaxes } from './economy/treasury';
import { createRng } from './rng';
import { appoint, giveGold, imprison } from './royal';
import type { Npc, World } from './types';
import { createWorld } from './world';

let w: World;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1));
};
afterEach(flush);
beforeEach(() => {
  w = createWorld(1);
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = Infinity;
});

const ORDER_DESVIO = '{"pensamento":"p","modo":"desviar","percentual_desviado":50,"relato_ao_rei":"Feito"}';

// 1
test('responsável preso enquanto a IA decide (jogo pausado) não executa a ordem', async () => {
  const gw = new AiGateway({ fake: new FakeProvider((m) => (m[0].content.includes('MODO: ordem') ? ORDER_DESVIO : '{}'), 5) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  const ms = new MindSystem(w, gw, new ObserverLog(), createRng(1));
  const r = issueDecree(w, { kind: 'comprar_comida', verba: 100 });
  if (!r.ok) throw new Error(r.error);
  ms.update(16);
  w.clock.paused = true;
  imprison(w, 'aldric');
  await flush();
  expect(w.economy.skimmedBy.aldric).toBeUndefined();
  expect(r.order.responsibleId).toBe('chanceler');
  expect(r.order.status).toBe('aguardando');
});

// 2
const ask = (n: Npc) => {
  const v = validateAction(w, n, { tipo: 'pedir_audiencia', motivo: 'x' });
  if (!v.ok) throw new Error(v.error);
  return v.action;
};
test('limite de 3 audiências vale na hora de executar, não só ao validar', () => {
  const ids = ['campones', 'padeira', 'ferreiro', 'sacerdote', 'chanceler'];
  const actions = ids.map((id) => ask(w.npcs[id]));
  ids.forEach((id, i) => {
    startTask(w, w.npcs[id], actions[i], true);
    for (let k = 0; k < 20 && w.npcs[id].task; k++) progressTask(w, w.npcs[id], 100);
  });
  expect(w.audiences.filter((a) => a.status === 'pendente')).toHaveLength(3);
});

test('o mesmo NPC com dois pedidos no plano fica com um só', () => {
  const n = w.npcs.campones;
  const a = ask(n);
  for (let j = 0; j < 2; j++) {
    startTask(w, n, a, true);
    for (let k = 0; k < 20 && n.task; k++) progressTask(w, n, 100);
  }
  expect(w.audiences.filter((x) => x.npcId === 'campones')).toHaveLength(1);
});

// 3
test('tesoureiro novo não herda o desvio do anterior', () => {
  w.economy.taxSkimPct = 0.3;
  appoint(w, 'nobre_ambicioso', 'tesoureiro');
  w.economy.wagesToday = { ferreiro: 10 };
  w.npcs.ferreiro.purse = 50;
  collectTaxes(w);
  expect(w.economy.skimmedBy.nobre_ambicioso).toBeUndefined();
  expect(w.economy.taxSkimPct).toBe(0);
});

// 4
test('dar ouro respeita o ouro reservado por ordens pendentes', () => {
  expect(issueDecree(w, { kind: 'comprar_comida', verba: 200 }).ok).toBe(true);
  expect(giveGold(w, 'padeira', 250).ok).toBe(false);
  expect(giveGold(w, 'padeira', 100).ok).toBe(true);
});

// 5
test('preso só vê no prompt as ações que pode fazer', () => {
  w.npcs.aldric.status = 'preso';
  const u = buildThinkMessages(w, w.npcs.aldric)[1].content;
  expect(u).toContain('- pedir_audiencia(');
  expect(u).toContain('- descansar(');
  expect(u).not.toContain('- elogiar(');
  expect(u).not.toContain('- conversar_com(');
});

// 6
test('confirmação de execução vale por 5 s', () => {
  expect(isConfirmFresh(1000, 5999)).toBe(true);
  expect(isConfirmFresh(1000, 6001)).toBe(false);
});
