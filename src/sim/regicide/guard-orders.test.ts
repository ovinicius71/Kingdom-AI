import { beforeEach, expect, test } from 'vitest';
import { parseKingChat } from '../../mind/king-chat';
import { buildOrderMessages } from '../../mind/order-decision';
import { applyOrderDecision, issueDecree, type OrderDecision } from '../economy/orders';
import type { Decree, Order } from '../economy/types';
import type { Npc, World } from '../types';
import { createWorld } from '../world';

let w: World;
let soldados: Npc[];
const dec = (modo: OrderDecision['modo'], extra: Partial<OrderDecision> = {}): OrderDecision => ({ modo, percentual: 0, relato: 'Feito.', pensamento: '', ...extra });
const order = (d: Decree): Order => {
  const r = issueDecree(w, d);
  if (!r.ok) throw new Error(r.error);
  return r.order;
};

beforeEach(() => {
  w = createWorld(1);
  soldados = Object.values(w.npcs).filter((n) => n.role === 'soldado');
});

test('organizar a guarda (bem): os escolhidos vão para os turnos, na ordem', () => {
  const ids = soldados.slice(0, 3).map((s) => s.id);
  applyOrderDecision(w, order({ kind: 'organizar_guarda', dia: 2, noite: 1 }), dec('bem', { escolhidos: ids }));
  expect(w.economy.escala).toEqual({ [ids[0]]: 'dia', [ids[1]]: 'dia', [ids[2]]: 'noite' });
  expect(w.economy.escalaRelatada).toEqual(w.economy.escala);
});

test('organizar a guarda (fingir): nada muda, mas o rei acredita no pedido', () => {
  const antes = { ...w.economy.escala };
  const ids = soldados.slice(2, 4).map((s) => s.id);
  applyOrderDecision(w, order({ kind: 'organizar_guarda', dia: 1, noite: 1 }), dec('fingir', { escolhidos: ids }));
  expect(w.economy.escala).toEqual(antes);
  expect(w.economy.escalaRelatada).toEqual({ [ids[0]]: 'dia', [ids[1]]: 'noite' });
});

test('organizar a guarda (parcial): metade de cada turno, arredondando para baixo', () => {
  const ids = soldados.slice(0, 5).map((s) => s.id);
  applyOrderDecision(w, order({ kind: 'organizar_guarda', dia: 3, noite: 2 }), dec('parcial', { escolhidos: ids }));
  expect(Object.values(w.economy.escala).filter((t) => t === 'dia')).toHaveLength(1);
  expect(Object.values(w.economy.escala).filter((t) => t === 'noite')).toHaveLength(1);
  expect(Object.keys(w.economy.escalaRelatada)).toHaveLength(5);
});

test('escolhidos inválidos, repetidos ou sem farda são ignorados; completa pela lealdade', () => {
  soldados.forEach((s, i) => (s.lealdadeRei = 40 + i * 5));
  const melhor = [...soldados.slice(1), w.npcs.capitao_guarda].sort((a, b) => (b.lealdadeRei ?? 0) - (a.lealdadeRei ?? 0))[0];
  applyOrderDecision(w, order({ kind: 'organizar_guarda', dia: 2, noite: 0 }), dec('bem', { escolhidos: ['ninguem', 'padeira', soldados[0].id, soldados[0].id] }));
  expect(w.economy.escala).toEqual({ [soldados[0].id]: 'dia', [melhor.id]: 'dia' });
});

test('recrutar (bem): plebeus viram soldados e o tesouro paga 15 por cabeça', () => {
  const antes = soldados.length;
  const ouro = w.economy.treasuryReal;
  applyOrderDecision(w, order({ kind: 'recrutar', quantidade: 2 }), dec('bem'));
  const agora = Object.values(w.npcs).filter((n) => n.role === 'soldado');
  expect(agora).toHaveLength(antes + 2);
  const novo = agora.find((n) => !soldados.includes(n))!;
  expect(novo).toMatchObject({ lealdadeRei: 50, home: 'quartel', workplace: 'quartel', mind: null });
  expect(novo.name).toContain('(soldado)');
  expect(w.economy.treasuryReal).toBe(ouro - 30);
});

test('recrutar (desviar 50%): recruta metade e a capitã embolsa o resto', () => {
  const bolsa = w.npcs.capitao_guarda.purse;
  applyOrderDecision(w, order({ kind: 'recrutar', quantidade: 2 }), dec('desviar', { percentual: 50 }));
  expect(Object.values(w.npcs).filter((n) => n.role === 'soldado')).toHaveLength(soldados.length + 1);
  expect(w.npcs.capitao_guarda.purse).toBe(bolsa + 15);
});

test('servos, coroinhas, carcereiros e quem tem mente não são recrutados', () => {
  applyOrderDecision(w, order({ kind: 'recrutar', quantidade: 3 }), dec('bem'));
  for (const n of Object.values(w.npcs).filter((n) => n.role === 'soldado' && !soldados.includes(n))) {
    expect(n.mind).toBeNull();
  }
  expect(Object.values(w.npcs).some((n) => n.role === 'servo do castelo')).toBe(Object.values(createWorld(1).npcs).some((n) => n.role === 'servo do castelo'));
});

test('escolher guarda-costas: a capitã escolhe; inválido vira "fingir"', () => {
  applyOrderDecision(w, order({ kind: 'escolher_guarda_costas' }), dec('bem', { escolhido: 'ferreiro' }));
  expect(w.economy.cargos.guarda_costas).toBe('ferreiro');
  const o = order({ kind: 'escolher_guarda_costas' });
  applyOrderDecision(w, o, dec('bem', { escolhido: 'ninguem' }));
  expect(w.economy.cargos.guarda_costas).toBe('ferreiro');
  expect(o.mode).toBe('fingir');
});

test('o chat do rei reconhece as ordens da guarda', () => {
  const r1 = parseKingChat(JSON.stringify({ fala: 'Sim.', ordem: { tipo: 'recrutar', quantidade: 2 } }), w);
  expect(r1.ok && r1.reply.ordem).toEqual({ kind: 'recrutar', quantidade: 2 });
  const r2 = parseKingChat(JSON.stringify({ fala: 'Sim.', ordem: { tipo: 'organizar_guarda', dia: 1, noite: 1 } }), w);
  expect(r2.ok && r2.reply.ordem).toEqual({ kind: 'organizar_guarda', dia: 1, noite: 1 });
  const r3 = parseKingChat(JSON.stringify({ fala: 'Sim.', ordem: { tipo: 'escolher_guarda_costas' } }), w);
  expect(r3.ok && r3.reply.ordem).toEqual({ kind: 'escolher_guarda_costas' });
});

test('o prompt da capitã lista os candidatos', () => {
  const cap = w.npcs.capitao_guarda;
  const org = buildOrderMessages(w, order({ kind: 'organizar_guarda', dia: 1, noite: 1 }), cap)[1].content;
  expect(org).toContain(`- ${soldados[0].id}: ${soldados[0].name} (lealdade ao rei 60)`);
  expect(org).toContain('"escolhidos"');
  const gc = buildOrderMessages(w, order({ kind: 'escolher_guarda_costas' }), cap)[1].content;
  expect(gc).toContain(`- ferreiro: ${w.npcs.ferreiro.name}, ${w.npcs.ferreiro.role}`);
  expect(gc).toContain('"escolhido"');
});

test('recrutar sem ouro livre é recusado', () => {
  w.economy.treasuryDeclared = 10;
  expect(issueDecree(w, { kind: 'recrutar', quantidade: 1 }).ok).toBe(false);
});
