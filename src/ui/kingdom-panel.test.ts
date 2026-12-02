import { beforeEach, expect, test } from 'vitest';
import { applyOrderDecision, issueDecree } from '../sim/economy/orders';
import type { Order } from '../sim/economy/types';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { economyTruthView, kingdomView } from './kingdom-panel';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const issue = (d: Parameters<typeof issueDecree>[1]): Order => {
  const r = issueDecree(w, d);
  if (!r.ok) throw new Error(r.error);
  return r.order;
};

test('estação, inverno e comida com alerta', () => {
  w.economy.food = 120;
  const v = kingdomView(w);
  expect(v.estacao).toBe('Primavera, dia 1 de 3');
  expect(v.invernoEm).toBe('Inverno em 9 dias');
  expect(v.comida).toBe('120 (−52/dia, ~2 dias)');
  expect(v.comidaAlerta).toBe(true);
  w.economy.food = 52 * 20;
  expect(kingdomView(w).comidaAlerta).toBe(false);
});

test('lavoura e povo em texto', () => {
  Object.assign(w.economy.farm, { state: 'crescendo', crop: 'trigo', growth: 34.4, health: 90 });
  const v = kingdomView(w);
  expect(v.lavoura).toBe('trigo, crescendo 34%, saúde 90');
  expect(v.povo).toBe('60 de satisfação, calmo');
  Object.assign(w.economy.farm, { state: 'vazia', nextCrop: 'nabo' });
  expect(kingdomView(w).lavoura).toBe('vazia (próximo plantio: nabo)');
});

test('o rei vê o tesouro declarado, a taxa declarada e o relato, mesmo com desvio e fingimento', () => {
  const o = issue({ kind: 'comprar_comida', verba: 100 });
  applyOrderDecision(w, o, { modo: 'fingir', percentual: 0, relato: 'Comprei tudo, majestade.', pensamento: 'ha' });
  const t = issue({ kind: 'impostos', level: 'baixo' });
  applyOrderDecision(w, t, { modo: 'fingir', percentual: 0, relato: 'Baixei os impostos.', pensamento: 'ha' });
  const v = kingdomView(w);
  expect(v.tesouro).toBe(200);
  expect(v.taxa).toBe('baixo');
  expect(v.ordens[0]).toMatchObject({ responsavel: 'Barão Aldric', decreto: 'Impostos baixos', status: 'feito (segundo o responsável)', relato: 'Baixei os impostos.' });
});

test('ordem aguardando aparece como aguardando', () => {
  issue({ kind: 'cultura', crop: 'nabo' });
  expect(kingdomView(w).ordens[0]).toMatchObject({ responsavel: 'Bento', status: 'aguardando resposta' });
});

test('alertas mais recentes primeiro, no máximo 6', () => {
  for (let i = 0; i < 8; i++) w.economy.alerts.push({ timeMin: i, text: `a${i}` });
  expect(kingdomView(w).alertas).toEqual(['a7', 'a6', 'a5', 'a4', 'a3', 'a2']);
});

test('verdade (observador): tesouro real x declarado, diferença no livro-caixa e desvio por NPC', () => {
  w.clock.simMs = 0;
  const o = issue({ kind: 'comprar_comida', verba: 100 });
  applyOrderDecision(w, o, { modo: 'desviar', percentual: 30, relato: 'ok', pensamento: 'p' });
  const t = economyTruthView(w);
  expect(t.tesouroReal).toBe(200);
  expect(t.tesouroDeclarado).toBe(200);
  expect(t.desvios).toEqual([{ nome: 'Barão Aldric', total: 30 }]);
  expect(t.ordens[0]).toMatchObject({ decreto: 'Comprar comida (100 de ouro)', modo: 'desviar', percentual: 30 });
  const f = issue({ kind: 'comprar_comida', verba: 50 });
  applyOrderDecision(w, f, { modo: 'fingir', percentual: 0, relato: 'ok', pensamento: 'p' });
  expect(economyTruthView(w).livro[0]).toMatchObject({ descricao: 'Compra de comida', declarado: -50, real: 0, diferenca: 50 });
});

test('singular: ~1 dia e inverno em 1 dia', () => {
  w.economy.food = 60;
  w.clock.simMs = 8 * 24 * 20_000;
  const v = kingdomView(w);
  expect(v.comida).toBe('60 (−52/dia, ~1 dia)');
  expect(v.invernoEm).toBe('Inverno em 1 dia');
});

test('ficha do súdito: cargo, situação e chat, sem pensamentos nem bolsa', async () => {
  const { subjectView } = await import('./kingdom-panel');
  const { addChatLine } = await import('../sim/audiences');
  addChatLine(w, 'aldric', 'rei', 'Olá');
  addChatLine(w, 'aldric', 'npc', 'Majestade.');
  const v = subjectView(w, 'aldric');
  expect(v).toMatchObject({ nome: 'Barão Aldric', profissao: 'tesoureiro real', cargos: ['tesoureiro real'], situacao: 'livre', temMente: true, podePrender: true, podeSoltar: false });
  expect(v.chat).toEqual([
    { quem: 'Rei', texto: 'Olá' },
    { quem: 'Barão Aldric', texto: 'Majestade.' },
  ]);
  const json = JSON.stringify(v);
  expect(json).not.toContain('pensamento');
  expect(json).not.toContain('purse');
  w.npcs.aldric.status = 'preso';
  expect(subjectView(w, 'aldric')).toMatchObject({ situacao: 'preso', podePrender: false, podeSoltar: true });
});

test('audiências: só as pendentes', async () => {
  const { audiencesView } = await import('./kingdom-panel');
  w.audiences.push({ id: 'a1', npcId: 'campones', motivo: 'fome', atMin: 0, status: 'pendente' }, { id: 'a2', npcId: 'padeira', motivo: 'x', atMin: 0, status: 'recebida' });
  expect(audiencesView(w)).toEqual([{ id: 'a1', nome: 'Bento', motivo: 'fome' }]);
});

test('pessoas: com mente e vivas, por nome, com o lugar e se estão escondidas no modo telhados', async () => {
  const { peopleView } = await import('./kingdom-panel');
  const f = w.npcs.ferreiro;
  f.pos = { ...w.map.locations.casa_1.entry };
  w.npcs.padeira.pos = { ...w.map.locations.praca.entry };
  w.npcs.aldric.alive = false;
  const a = peopleView(w, 'telhados');
  expect(a.map((p) => p.nome)).toEqual([...a.map((p) => p.nome)].sort((x, y) => x.localeCompare(y, 'pt')));
  expect(a.find((p) => p.id === 'aldric')).toBeUndefined();
  expect(a.find((p) => p.id === 'ferreiro')).toMatchObject({ onde: 'Casa 1', escondido: true });
  expect(a.find((p) => p.id === 'padeira')).toMatchObject({ onde: 'Praça', escondido: false });
  expect(peopleView(w, 'corte').find((p) => p.id === 'ferreiro')!.escondido).toBe(false);
});
