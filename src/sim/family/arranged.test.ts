import { beforeEach, expect, test } from 'vitest';
import { buildArrangedMessages, parseArranged } from '../../mind/arranged-marriage';
import { getRelation } from '../relations';
import { exile } from '../royal';
import type { World } from '../types';
import { createWorld } from '../world';
import { answerArrangement, arrangeMarriage } from './arranged';
import { coupleOf, marry, startDating } from './couples';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});
const arr = () => w.arrangements.at(-1)!;

test('recusa o padre, criança, casado e a mesma pessoa', () => {
  expect(arrangeMarriage(w, 'sacerdote', 'padeira').ok).toBe(false);
  expect(arrangeMarriage(w, 'ferreiro', 'ferreiro').ok).toBe(false);
  w.npcs.padeira.age = 12;
  expect(arrangeMarriage(w, 'ferreiro', 'padeira').ok).toBe(false);
  w.npcs.padeira.age = 28;
  marry(w, w.npcs.ferreiro, w.npcs.espia_mor, { arranjado: false });
  const r = arrangeMarriage(w, 'ferreiro', 'padeira');
  expect(r.ok).toBe(false);
  expect(!r.ok && r.error).toContain('casad');
});

test('os dois aceitam: casam, o rei proclama, cada um +5 com o rei; a contragosto fica registrado', () => {
  w.npcs.padeira.relations.ferreiro.afinidade = -10;
  const [rf, rp] = [getRelation(w.npcs.ferreiro, 'rei').afinidade, getRelation(w.npcs.padeira, 'rei').afinidade];
  expect(arrangeMarriage(w, 'ferreiro', 'padeira').ok).toBe(true);
  answerArrangement(w, arr().id, 'ferreiro', true, 'Sim, majestade.');
  expect(coupleOf(w, 'ferreiro')).toBeNull();
  answerArrangement(w, arr().id, 'padeira', true, 'Como quiser.');
  expect(coupleOf(w, 'ferreiro')).toMatchObject({ estado: 'casados', arranjado: true });
  expect(arr().status).toBe('feito');
  expect(w.events.find((e) => e.kind === 'casamento_arranjado')).toMatchObject({ visibility: 'publico', importance: 7 });
  expect(getRelation(w.npcs.ferreiro, 'rei').afinidade).toBe(rf + 5);
  expect(getRelation(w.npcs.padeira, 'rei').afinidade).toBe(rp + 5);
  expect(w.npcs.padeira.memories.some((m) => m.text === 'Casei por ordem do rei')).toBe(true);
  expect(w.kingChats.padeira?.at(-1)?.text).toBe('Como quiser.');
});

test('um recusa: custa afinidade e medo, e o rei proclama a recusa', () => {
  const r0 = getRelation(w.npcs.padeira, 'rei');
  const [af, medo] = [r0.afinidade, r0.medo];
  arrangeMarriage(w, 'ferreiro', 'padeira');
  answerArrangement(w, arr().id, 'padeira', false, 'Não, majestade.');
  expect(arr().status).toBe('recusado');
  expect(getRelation(w.npcs.padeira, 'rei').afinidade).toBe(af - 10);
  expect(getRelation(w.npcs.padeira, 'rei').medo).toBe(medo + 10);
  expect(w.events.find((e) => e.kind === 'recusa_casamento')?.description).toBe(`${w.npcs.padeira.name} recusou o casamento arranjado pelo rei`);
  expect(coupleOf(w, 'padeira')).toBeNull();
});

test('casar com a princesa: o noivo ganha +25 com o rei', () => {
  const r0 = getRelation(w.npcs.nobre_ambicioso, 'rei').afinidade;
  arrangeMarriage(w, 'nobre_ambicioso', 'filha_rei');
  answerArrangement(w, arr().id, 'nobre_ambicioso', true, '');
  answerArrangement(w, arr().id, 'filha_rei', true, '');
  expect(getRelation(w.npcs.nobre_ambicioso, 'rei').afinidade).toBe(r0 + 5 + 25);
});

test('quem namorava outro perde o namoro e culpa o rei', () => {
  startDating(w, w.npcs.padeira, w.npcs.mestre_obras);
  const rm = getRelation(w.npcs.mestre_obras, 'rei').afinidade;
  arrangeMarriage(w, 'ferreiro', 'padeira');
  answerArrangement(w, arr().id, 'ferreiro', true, '');
  answerArrangement(w, arr().id, 'padeira', true, '');
  expect(coupleOf(w, 'padeira')?.bId === 'ferreiro' || coupleOf(w, 'padeira')?.aId === 'ferreiro').toBe(true);
  expect(getRelation(w.npcs.mestre_obras, 'rei').afinidade).toBe(rm - 15);
  expect(w.npcs.mestre_obras.memories.some((m) => m.text === `O rei me separou de ${w.npcs.padeira.name}`)).toBe(true);
});

test('se alguém casou com outro ou saiu do reino antes de responder, o arranjo é cancelado', () => {
  arrangeMarriage(w, 'ferreiro', 'padeira');
  marry(w, w.npcs.padeira, w.npcs.mestre_obras, { arranjado: false });
  answerArrangement(w, arr().id, 'ferreiro', true, '');
  answerArrangement(w, arr().id, 'padeira', true, '');
  expect(arr().status).toBe('cancelado');
  arrangeMarriage(w, 'aldric', 'espia_mor');
  exile(w, 'aldric');
  expect(arr().status).toBe('cancelado');
});

test('quem não tem mente responde na hora pela regra (medo + lealdade/2 ≥ 40)', () => {
  const [a, b] = Object.values(w.npcs).filter((n) => !n.mind && n.age >= 16 && !w.couples.some((c) => c.aId === n.id || c.bId === n.id)).slice(0, 2);
  a.traits.lealdade = 80;
  b.traits.lealdade = 80;
  arrangeMarriage(w, a.id, b.id);
  expect(arr().status).toBe('feito');
});

test('o prompt e o parse do casamento arranjado', () => {
  arrangeMarriage(w, 'ferreiro', 'padeira');
  const t = buildArrangedMessages(w, arr(), w.npcs.padeira).map((m) => m.content).join('\n');
  expect(t).toContain('MODO: casamento_arranjado');
  expect(t).toContain(w.npcs.ferreiro.name);
  expect(t).toContain('O que você sente pelo rei');
  expect(parseArranged('```json\n{"aceita": false, "pensamento": "p", "fala": "Nunca."}\n```')).toEqual({ ok: true, decision: { aceita: false, pensamento: 'p', fala: 'Nunca.' } });
  expect(parseArranged('nada').ok).toBe(false);
});
