import { beforeEach, expect, test } from 'vitest';
import { GAME_MS_PER_HOUR } from '../clock';
import type { World } from '../types';
import { createWorld } from '../world';
import { applyOrderDecision, describeDecree, foodPrice, hourlyDeliveries, issueDecree, reassignOrphanOrders } from './orders';
import type { Decree, Order, OrderMode } from './types';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

const issue = (d: Decree): Order => {
  const r = issueDecree(w, d);
  if (!r.ok) throw new Error(r.error);
  return r.order;
};
const decide = (o: Order, modo: OrderMode, percentual = 0) => applyOrderDecision(w, o, { modo, percentual, relato: 'Feito, majestade.', pensamento: 'p' });

test('descrições em pt-BR', () => {
  expect(describeDecree({ kind: 'impostos', level: 'alto' })).toBe('Impostos altos');
  expect(describeDecree({ kind: 'comprar_comida', verba: 100 })).toBe('Comprar comida (100 de ouro)');
  expect(describeDecree({ kind: 'construir', building: 'moinho' })).toBe('Construir Moinho');
});

test('decreto cria ordem aguardando para o responsável e atualiza o declarado', () => {
  const o = issue({ kind: 'impostos', level: 'alto' });
  expect(o).toMatchObject({ responsibleId: 'aldric', status: 'aguardando' });
  expect(w.economy.taxLevelDeclared).toBe('alto');
  expect(w.economy.taxLevel).toBe('medio');
});

test('impostos: bem, parcial (baixo→alto vira médio), fingir, desviar', () => {
  decide(issue({ kind: 'impostos', level: 'alto' }), 'bem');
  expect(w.economy.taxLevel).toBe('alto');
  w.economy.taxLevel = 'baixo';
  decide(issue({ kind: 'impostos', level: 'alto' }), 'parcial');
  expect(w.economy.taxLevel).toBe('medio');
  decide(issue({ kind: 'impostos', level: 'baixo' }), 'fingir');
  expect(w.economy.taxLevel).toBe('medio');
  expect(w.economy.taxLevelDeclared).toBe('baixo');
  decide(issue({ kind: 'impostos', level: 'alto' }), 'desviar', 40);
  expect(w.economy.taxLevel).toBe('alto');
  expect(w.economy.taxSkimPct).toBeCloseTo(0.4);
});

test('comprar comida (verba 100, verão): bem entrega 50 em 12 h', () => {
  w.clock.simMs = 3 * 24 * GAME_MS_PER_HOUR;
  w.economy.food = 0;
  const o = issue({ kind: 'comprar_comida', verba: 100 });
  decide(o, 'bem');
  expect(o.status).toBe('executada');
  expect(w.economy.treasuryReal).toBe(200);
  expect(w.economy.treasuryDeclared).toBe(200);
  hourlyDeliveries(w);
  expect(w.economy.food).toBe(0);
  w.clock.simMs += 12 * GAME_MS_PER_HOUR;
  hourlyDeliveries(w);
  expect(w.economy.food).toBe(50);
});

test('comprar comida: fingir não gasta de verdade nem entrega; desviar 30 entrega 35 e embolsa 30', () => {
  w.clock.simMs = 3 * 24 * GAME_MS_PER_HOUR;
  w.economy.food = 0;
  decide(issue({ kind: 'comprar_comida', verba: 100 }), 'fingir');
  expect(w.economy.treasuryReal).toBe(300);
  expect(w.economy.treasuryDeclared).toBe(200);
  expect(w.economy.deliveries).toHaveLength(0);
  const aldric = w.npcs.aldric.purse;
  decide(issue({ kind: 'comprar_comida', verba: 100 }), 'desviar', 30);
  expect(w.economy.treasuryReal).toBe(200);
  expect(w.npcs.aldric.purse).toBe(aldric + 30);
  expect(w.economy.deliveries.at(-1)!.food).toBe(35);
  expect(w.economy.skimmedBy.aldric).toBe(30);
  expect(w.events.at(-1)).toMatchObject({ kind: 'desvio', visibility: 'discreto', actorId: 'aldric' });
});

test('preço da comida: 2, inverno 4, inverno com mercadores atrasados 5', () => {
  expect(foodPrice(w)).toBe(2);
  w.clock.simMs = 9 * 24 * GAME_MS_PER_HOUR;
  expect(foodPrice(w)).toBe(4);
  w.economy.crises.push({ id: 'mercadores_atrasados', untilMin: 1e9 });
  expect(foodPrice(w)).toBe(5);
});

test('construir moinho: desviar 50 → efeito 0,5 e o mestre de obras embolsa 100; parcial → 72 h; fingir não cria nada', () => {
  w.economy.wood = 300;
  w.economy.treasuryReal = w.economy.treasuryDeclared = 1000;
  const mestre = w.npcs.mestre_obras.purse;
  decide(issue({ kind: 'construir', building: 'moinho' }), 'desviar', 50);
  expect(w.economy.buildings.moinho).toMatchObject({ effect: 0.5, requiredHours: 36 });
  expect(w.npcs.mestre_obras.purse).toBe(mestre + 100);
  decide(issue({ kind: 'construir', building: 'celeiro' }), 'parcial');
  expect(w.economy.buildings.celeiro!.requiredHours).toBe(48);
  decide(issue({ kind: 'construir', building: 'deposito' }), 'fingir');
  expect(w.economy.buildings.deposito).toBeUndefined();
});

test('cultura: fingir não troca; bem troca', () => {
  decide(issue({ kind: 'cultura', crop: 'nabo' }), 'fingir');
  expect(w.economy.farm.nextCrop).toBe('trigo');
  decide(issue({ kind: 'cultura', crop: 'nabo' }), 'bem');
  expect(w.economy.farm.nextCrop).toBe('nabo');
});

test('racionamento: parcial alterna os dias', () => {
  decide(issue({ kind: 'racionamento', on: true }), 'parcial');
  expect(w.economy).toMatchObject({ rationing: true, rationAlternate: true, rationingDeclared: true });
});

test('banquete bem: gasta 40 comida e 60 ouro e anima por 2 dias', () => {
  w.economy.food = 100;
  decide(issue({ kind: 'banquete' }), 'bem');
  expect(w.economy.food).toBe(60);
  expect(w.economy.treasuryReal).toBe(240);
  expect(w.economy.banquetUntilMin).toBe(360 + 2880);
});

test('reprimir chama a guarda', () => {
  w.economy.stage = 'protesto';
  decide(issue({ kind: 'reprimir' }), 'bem');
  expect(w.economy.stage).toBe('agitacao');
});

test('rejeições: sem ouro, sem madeira, obra repetida, verba inválida', () => {
  expect(issueDecree(w, { kind: 'comprar_comida', verba: 1000 })).toMatchObject({ ok: false });
  expect(issueDecree(w, { kind: 'comprar_comida', verba: 0 })).toMatchObject({ ok: false });
  w.economy.wood = 10;
  const r = issueDecree(w, { kind: 'construir', building: 'celeiro' });
  expect(r.ok).toBe(false);
  expect(!r.ok && r.error).toMatch(/madeira/);
  w.economy.wood = 200;
  decide(issue({ kind: 'construir', building: 'celeiro' }), 'bem');
  expect(issueDecree(w, { kind: 'construir', building: 'celeiro' }).ok).toBe(false);
  expect(w.economy.orders.filter((o) => o.decree.kind === 'comprar_comida')).toHaveLength(0);
});

test('Aldric morto → ordem de impostos vai para o chanceler; os dois mortos → sem responsável', () => {
  w.npcs.aldric.alive = false;
  expect(issue({ kind: 'impostos', level: 'alto' }).responsibleId).toBe('chanceler');
  w.npcs.chanceler.alive = false;
  const o = issue({ kind: 'impostos', level: 'baixo' });
  expect(o).toMatchObject({ responsibleId: null, status: 'sem_responsavel' });
  expect(w.economy.alerts.at(-1)!.text).toMatch(/^Ninguém para executar/);
});

test('reassignOrphanOrders troca o responsável que morreu depois do decreto', () => {
  const o = issue({ kind: 'impostos', level: 'alto' });
  w.npcs.aldric.alive = false;
  reassignOrphanOrders(w);
  expect(o.responsibleId).toBe('chanceler');
});

test('tesouro real sem ouro na hora de executar: compra não acontece', () => {
  const o = issue({ kind: 'comprar_comida', verba: 100 });
  w.economy.treasuryReal = 10;
  decide(o, 'bem');
  expect(w.economy.deliveries).toHaveLength(0);
  expect(w.economy.alerts.at(-1)!.text).toMatch(/não tinha ouro/);
});
