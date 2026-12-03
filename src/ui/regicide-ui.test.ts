import { beforeEach, expect, test } from 'vitest';
import { applyOrderDecision, issueDecree } from '../sim/economy/orders';
import { joinConspiracy } from '../sim/regicide/plots';
import type { World } from '../sim/types';
import { createWorld } from '../sim/world';
import { kingView, subjectView } from './kingdom-panel';
import { againstKingView } from './observer-panel';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('painel do rei: onde ele está e a escala (dia e noite)', () => {
  const v = kingView(w);
  expect(v.onde).toBe('Sala do Trono');
  expect(v.escala.map((e) => e.turno)).toEqual(['dia', 'noite']);
});

test('painel do rei mostra a escala relatada pela capitã, não a real', () => {
  const soldados = Object.values(w.npcs).filter((n) => n.role === 'soldado');
  const r = issueDecree(w, { kind: 'organizar_guarda', dia: 2, noite: 2 });
  if (!r.ok) throw new Error(r.error);
  applyOrderDecision(w, r.order, { modo: 'fingir', percentual: 0, relato: 'Feito.', pensamento: '', escolhidos: soldados.slice(0, 4).map((s) => s.id) });
  expect(kingView(w).escala).toHaveLength(4);
  expect(Object.keys(w.economy.escala)).toHaveLength(2);
});

test('observador: conspirações, contratos e quem está mesmo no posto', () => {
  joinConspiracy(w, 'nobre_ambicioso', 'aldric');
  w.contracts.push({ id: 't1', contratanteId: 'chanceler', contratadoId: 'ferreiro', valor: 20, pago: 10, criadoMin: 0, veneno: false });
  const v = againstKingView(w);
  expect(v.conspiracoes).toEqual([{ lider: w.npcs.nobre_ambicioso.name, membros: [w.npcs.aldric.name] }]);
  expect(v.contratos).toEqual([{ contratante: w.npcs.chanceler.name, contratado: w.npcs.ferreiro.name, valor: 20, pago: 10 }]);
  const diurno = Object.values(w.npcs).find((n) => w.economy.escala[n.id] === 'dia')!;
  diurno.pos = { x: 1, y: 1 };
  expect(v.escalaReal.length).toBe(2);
  expect(againstKingView(w).escalaReal.find((e) => e.nome === diurno.name)?.noPosto).toBe(false);
});

test('a ficha oferece o turno só para quem é da guarda', () => {
  const s = Object.values(w.npcs).find((n) => n.role === 'soldado')!;
  expect(subjectView(w, s.id).podeTurno).toBe(true);
  expect(subjectView(w, 'capitao_guarda').podeTurno).toBe(true);
  expect(subjectView(w, 'padeira').podeTurno).toBe(false);
});

test('linhas do painel escondidas somem de verdade (o display: flex não pode vencer o hidden)', async () => {
  const { readFileSync } = await import('fs');
  const css = readFileSync('src/ui/styles.css', 'utf8');
  expect(css).toMatch(/\.kg-row\[hidden\]\s*\{\s*display:\s*none/);
});
