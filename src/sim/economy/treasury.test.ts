import { beforeEach, expect, test } from 'vitest';
import { progressTask, startTask } from '../actions/execute';
import type { World } from '../types';
import { createWorld } from '../world';
import { collectTaxes, payGuard, spend, WAGE } from './treasury';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

const soldiers = () => Object.values(w.npcs).filter((n) => n.alive && (n.role === 'soldado' || n.id === 'capitao_guarda'));

test('trabalhar paga 2 e soma no salário do dia', () => {
  const f = w.npcs.ferreiro;
  f.pos = { x: 0, y: 0 };
  const before = f.purse;
  startTask(w, f, { tipo: 'trabalhar', params: {} }, false);
  for (let i = 0; i < 2000 && f.task; i++) progressTask(w, f, 100);
  expect(f.purse).toBe(before + WAGE);
  expect(w.economy.wagesToday.ferreiro).toBe(WAGE);
});

test('impostos médios: 20% do salário; com desvio de 50% o tesoureiro embolsa metade', () => {
  w.economy.wagesToday = { ferreiro: 10 };
  w.npcs.ferreiro.purse = 50;
  w.economy.taxSkimPct = 0.5;
  const aldric = w.npcs.aldric.purse;
  collectTaxes(w);
  expect(w.npcs.ferreiro.purse).toBe(48);
  expect(w.economy.treasuryReal).toBe(301);
  expect(w.economy.treasuryDeclared).toBe(302);
  expect(w.npcs.aldric.purse).toBe(aldric + 1);
  expect(w.economy.ledger.at(-1)).toMatchObject({ descricao: 'Impostos do dia', declarado: 2, real: 1 });
  expect(w.events.at(-1)).toMatchObject({ kind: 'desvio', visibility: 'discreto', actorId: 'aldric' });
  expect(w.economy.wagesToday).toEqual({});
});

test('imposto não passa do que a pessoa tem', () => {
  w.economy.taxLevel = 'alto';
  w.economy.wagesToday = { ferreiro: 10 };
  w.npcs.ferreiro.purse = 1;
  collectTaxes(w);
  expect(w.npcs.ferreiro.purse).toBe(0);
  expect(w.economy.treasuryReal).toBe(301);
});

test('cobrador morto → o chanceler cobra sem desvio', () => {
  w.npcs.aldric.alive = false;
  w.economy.taxSkimPct = 0.9;
  w.economy.wagesToday = { ferreiro: 10 };
  w.npcs.ferreiro.purse = 50;
  collectTaxes(w);
  expect(w.economy.treasuryReal).toBe(302);
});

test('soldo pago com tesouro suficiente', () => {
  const s = soldiers();
  payGuard(w);
  expect(w.economy.treasuryReal).toBe(300 - 2 * s.length);
  expect(w.economy.treasuryDeclared).toBe(300 - 2 * s.length);
  expect(s[0].lealdadeRei).toBe(65);
});

test('sem ouro a lealdade cai 15 e abaixo de 20 o soldado deserta', () => {
  w.economy.treasuryReal = 0;
  const s = soldiers()[0];
  s.lealdadeRei = 34;
  payGuard(w);
  expect(s.lealdadeRei).toBe(19);
  expect(s.alive).toBe(false);
  expect(w.events.some((e) => e.kind === 'desercao' && e.actorId === s.id && e.visibility === 'publico')).toBe(true);
});

test('spend falha sem saldo e não altera nada', () => {
  w.economy.treasuryReal = 10;
  expect(spend(w, 'x', 50, 50)).toBe(false);
  expect(w.economy.treasuryReal).toBe(10);
  expect(w.economy.treasuryDeclared).toBe(300);
  expect(spend(w, 'Compra', 8, 5)).toBe(true);
  expect(w.economy.treasuryReal).toBe(5);
  expect(w.economy.treasuryDeclared).toBe(292);
  expect(w.economy.ledger.at(-1)).toMatchObject({ descricao: 'Compra', declarado: -8, real: -5 });
});
