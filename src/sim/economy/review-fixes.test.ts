import { beforeEach, expect, test } from 'vitest';
import { buildThinkMessages } from '../../mind/prompt';
import { gameMinutes, GAME_MS_PER_HOUR } from '../clock';
import { chooseRoutineTask } from '../routine';
import type { World } from '../types';
import { createWorld, stepWorld } from '../world';
import { applyOrderDecision, issueDecree } from './orders';
import { eatFromGranary } from './stock';
import { collectTaxes } from './treasury';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

// 1. ordens pendentes reservam recursos
test('a mesma obra pedida duas vezes antes da resposta é recusada', () => {
  w.economy.wood = 200;
  w.economy.treasuryReal = w.economy.treasuryDeclared = 1000;
  expect(issueDecree(w, { kind: 'construir', building: 'celeiro' }).ok).toBe(true);
  const r = issueDecree(w, { kind: 'construir', building: 'celeiro' });
  expect(r.ok).toBe(false);
});

test('obras pendentes reservam madeira: Moinho (80) + Depósito (40) com 80 de madeira', () => {
  w.economy.wood = 80;
  w.economy.treasuryReal = w.economy.treasuryDeclared = 1000;
  expect(issueDecree(w, { kind: 'construir', building: 'moinho' }).ok).toBe(true);
  const r = issueDecree(w, { kind: 'construir', building: 'deposito' });
  expect(r.ok).toBe(false);
  expect(!r.ok && r.error).toMatch(/madeira/);
});

test('compras pendentes reservam ouro', () => {
  expect(issueDecree(w, { kind: 'comprar_comida', verba: 200 }).ok).toBe(true);
  expect(issueDecree(w, { kind: 'comprar_comida', verba: 200 }).ok).toBe(false);
  expect(issueDecree(w, { kind: 'comprar_comida', verba: 100 }).ok).toBe(true);
});

// 2. decreto novo do mesmo tipo substitui o antigo que ainda não foi respondido
test('impostos altos e logo depois baixos: o primeiro é substituído e não se aplica mais', () => {
  const a = issueDecree(w, { kind: 'impostos', level: 'alto' });
  const b = issueDecree(w, { kind: 'impostos', level: 'baixo' });
  if (!a.ok || !b.ok) throw new Error('decreto recusado');
  expect(a.order.status).toBe('cancelada');
  applyOrderDecision(w, b.order, { modo: 'bem', percentual: 0, relato: 'ok', pensamento: 'p' });
  applyOrderDecision(w, a.order, { modo: 'bem', percentual: 0, relato: 'ok', pensamento: 'p' }); // resposta atrasada
  expect(w.economy.taxLevel).toBe('baixo');
  expect(a.order.status).toBe('cancelada');
});

test('compras não se substituem', () => {
  const a = issueDecree(w, { kind: 'comprar_comida', verba: 50 });
  issueDecree(w, { kind: 'comprar_comida', verba: 50 });
  expect(a.ok && a.order.status).toBe('aguardando');
});

// 3. fome não trava o trabalho
test('quem não conseguiu comer vai trabalhar em vez de tentar comer de novo', () => {
  const n = w.npcs.ferreiro;
  w.economy.food = 0;
  n.needs.fome = 95;
  w.clock.simMs = 4 * GAME_MS_PER_HOUR; // 10h
  eatFromGranary(w, n, false);
  expect(chooseRoutineTask(w, n).tipo).toBe('trabalhar');
});

test('fome crítica não interrompe o trabalho logo depois de uma refeição que falhou', () => {
  const n = w.npcs.campones;
  w.economy.food = 0;
  w.clock.simMs = 4 * GAME_MS_PER_HOUR;
  n.needs.fome = 95;
  n.lastFailedMealMin = gameMinutes(w.clock);
  n.task = { action: { tipo: 'trabalhar', params: {} }, fromPlan: false, phase: 'performing', target: n.pos, remainingMs: 5000, elapsedMs: 0 };
  stepWorld(w, 100);
  expect(n.task?.action.tipo).toBe('trabalhar');
});

// 4. ninguém pode assassinar no primeiro minuto
test('afinidade inicial −20 (limite do sorteio) não libera assassinato', () => {
  const s = w.npcs.nobre_ambicioso;
  for (const r of Object.values(s.relations)) r.afinidade = 0;
  s.relations.filha_rei.afinidade = -20;
  expect(buildThinkMessages(w, s)[1].content).not.toContain('- assassinar(');
});

// 5. desvio pode ser testemunhado a até 3 tiles
test('quem está perto do cobrador vê o desvio', () => {
  const aldric = w.npcs.aldric;
  const espia = w.npcs.espia_mor;
  espia.pos = { x: aldric.pos.x + 1, y: aldric.pos.y };
  w.economy.taxSkimPct = 0.5;
  w.economy.wagesToday = { ferreiro: 10 };
  w.npcs.ferreiro.purse = 50;
  collectTaxes(w);
  expect(w.events.at(-1)).toMatchObject({ kind: 'desvio', visibility: 'discreto' });
  expect(espia.memories.at(-1)!.text).toMatch(/^Vi: Barão Aldric embolsou/);
});
