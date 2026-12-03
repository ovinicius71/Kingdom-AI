import { beforeEach, expect, test, vi } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY } from '../ai/gateway';
import { FakeProvider } from '../ai/providers/fake';
import type { LlmRequest } from '../ai/types';
import { MindSystem } from '../mind/mind-system';
import { ObserverLog } from '../observer/log';
import { issueDecree } from './economy/orders';
import { getRelation } from './relations';
import { createRng } from './rng';
import { appoint, dismiss, execute, exile, giveGold, imprison, release } from './royal';
import type { World } from './types';
import { createWorld } from './world';

let w: World;
beforeEach(() => {
  w = createWorld(1);
});

test('nomear Severino tesoureiro: Aldric perde o cargo, decretos vão para Severino', () => {
  const aldricBefore = getRelation(w.npcs.aldric, 'rei').afinidade;
  const sevBefore = getRelation(w.npcs.nobre_ambicioso, 'rei').afinidade;
  expect(appoint(w, 'nobre_ambicioso', 'tesoureiro')).toEqual({ ok: true });
  expect(w.economy.cargos.tesoureiro).toBe('nobre_ambicioso');
  expect(w.npcs.aldric.memories.some((m) => m.text === 'O rei me tirou do cargo de tesoureiro real')).toBe(true);
  expect(getRelation(w.npcs.aldric, 'rei').afinidade).toBe(aldricBefore - 15);
  expect(getRelation(w.npcs.nobre_ambicioso, 'rei').afinidade).toBe(sevBefore + 10);
  const r = issueDecree(w, { kind: 'impostos', level: 'alto' });
  expect(r.ok && r.order.responsibleId).toBe('nobre_ambicioso');
  expect(w.events.find((e) => e.kind === 'nomeacao')).toMatchObject({ kind: 'nomeacao', actorId: 'rei', visibility: 'publico', importance: 6 });
});

test('demitir deixa o cargo vago e o chanceler assume', () => {
  expect(dismiss(w, 'mestre_obras')).toEqual({ ok: true });
  expect(w.economy.cargos.mestre_obras).toBeNull();
  expect(dismiss(w, 'mestre_obras').ok).toBe(false);
});

test('prender: vira preso, perde afinidade, amigo do preso se ressente; prender de novo é recusado', () => {
  const amigo = w.npcs.padeira;
  amigo.relations.ferreiro = { afinidade: 50, confianca: 30, medo: 0, romance: 0 };
  const amigoAntes = getRelation(amigo, 'rei').afinidade;
  const alvoAntes = getRelation(w.npcs.ferreiro, 'rei');
  const [af, medo] = [alvoAntes.afinidade, alvoAntes.medo];
  expect(imprison(w, 'ferreiro')).toEqual({ ok: true });
  expect(w.npcs.ferreiro.status).toBe('preso');
  expect(getRelation(w.npcs.ferreiro, 'rei')).toMatchObject({ afinidade: Math.max(-100, af - 30), medo: Math.min(100, medo + 20) });
  expect(getRelation(amigo, 'rei').afinidade).toBe(amigoAntes - 10);
  expect(imprison(w, 'ferreiro').ok).toBe(false);
  expect(release(w, 'ferreiro')).toEqual({ ok: true });
  expect(w.npcs.ferreiro.status).toBe('livre');
  expect(release(w, 'ferreiro').ok).toBe(false);
});

test('executar: morre, sai dos cargos, todos ficam com medo e sabendo', () => {
  const chan = w.npcs.chanceler;
  const medoAntes = getRelation(chan, 'rei').medo;
  expect(execute(w, 'aldric')).toEqual({ ok: true });
  expect(w.npcs.aldric).toMatchObject({ alive: false, status: 'executado' });
  expect(w.economy.cargos.tesoureiro).toBeNull();
  expect(getRelation(chan, 'rei').medo).toBe(Math.min(100, medoAntes + 15));
  expect(chan.memories.some((m) => m.text === 'Soube: O rei executou Barão Aldric' && m.source === 'ouvido')).toBe(true);
  const ev = w.events.at(-1)!;
  expect(ev).toMatchObject({ kind: 'execucao', importance: 9 });
  expect(ev.notified).toContain('chanceler');
  expect(exile(w, 'aldric').ok).toBe(false);
});

test('exilar: sai do reino', () => {
  expect(exile(w, 'irmao_rei')).toEqual({ ok: true });
  expect(w.npcs.irmao_rei).toMatchObject({ alive: false, status: 'exilado' });
});

test('proclamação faz mentes longe do trono reagirem', () => {
  for (const n of Object.values(w.npcs)) if (n.mind) n.mind.nextThinkAtMs = Infinity;
  const gw = new AiGateway({ fake: new FakeProvider(undefined, 0) }, { ...DEFAULT_GATEWAY, mode: 'fake', budgetUsd: 1 });
  const spy = vi.spyOn(gw, 'request');
  const ms = new MindSystem(w, gw, new ObserverLog(), createRng(1));
  w.npcs.campones.pos = { ...w.map.locations.fazendas.entry };
  execute(w, 'ferreiro');
  ms.update(16);
  const reqs = spy.mock.calls.map((c) => c[0] as LlmRequest);
  expect(reqs.some((r) => r.npcId === 'campones' && r.kind === 'think_important')).toBe(true);
});

test('dar ouro: sai do tesouro real e declarado; afinidade sobe min(15, valor/5)', () => {
  const antes = getRelation(w.npcs.padeira, 'rei').afinidade;
  const bolsa = w.npcs.padeira.purse;
  expect(giveGold(w, 'padeira', 50)).toEqual({ ok: true });
  expect(w.economy.treasuryReal).toBe(250);
  expect(w.economy.treasuryDeclared).toBe(250);
  expect(w.npcs.padeira.purse).toBe(bolsa + 50);
  expect(getRelation(w.npcs.padeira, 'rei').afinidade).toBe(antes + 10);
  expect(giveGold(w, 'padeira', 0).ok).toBe(false);
  expect(giveGold(w, 'padeira', 10_000).ok).toBe(false);
});

test('nomear preso é recusado', () => {
  imprison(w, 'ferreiro');
  expect(appoint(w, 'ferreiro', 'capitao').ok).toBe(false);
});
