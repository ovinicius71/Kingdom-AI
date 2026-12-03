import { beforeEach, expect, test } from 'vitest';
import { applyConversation, type ConversationOutcome } from '../../mind/conversation';
import { buildThinkMessages } from '../../mind/prompt';
import { validateAction } from '../actions/execute';
import { GAME_MS_PER_HOUR } from '../clock';
import { getRelation } from '../relations';
import { exile } from '../royal';
import type { Npc, PendingConversation, World } from '../types';
import { createWorld } from '../world';
import { coupleOf, isConsort, marry, separate, startDating } from './couples';

let w: World;
let n = 0;
const side = { afinidade: 0, confianca: 0, memoria: '', compartilhou: [] as string[] };
function propor(a: string, b: string, tipo: NonNullable<PendingConversation['proposta']>['tipo'], resposta: ConversationOutcome['resposta_b']) {
  applyConversation(w, { id: `c${++n}`, aId: a, bId: b, objetivo: 'x', startedAtSimMs: 0, proposta: { tipo } }, { falas: [{ quem: 'a', texto: '…' }], resultado: { a: side, b: side }, resumo: '', resposta_b: resposta });
}
const catalog = (id: string) => buildThinkMessages(w, w.npcs[id])[1].content;
const gostar = (a: Npc, b: Npc, romance: number) => (a.relations[b.id] = { ...getRelation(a, b.id), romance });

beforeEach(() => {
  w = createWorld(1);
});

test('namoro: aceito cria par; recusado não; fingido cria com a marca', () => {
  propor('ferreiro', 'padeira', 'namoro', 'aceitou');
  expect(coupleOf(w, 'padeira')).toMatchObject({ estado: 'namorando', aId: 'ferreiro', bId: 'padeira' });
  w.couples = [];
  propor('ferreiro', 'padeira', 'namoro', 'recusou');
  expect(coupleOf(w, 'padeira')).toBeNull();
  propor('ferreiro', 'padeira', 'namoro', 'fingiu_aceitar');
  expect(coupleOf(w, 'padeira')?.fingido).toBe('padeira');
  expect(w.npcs.padeira.memories.some((m) => m.text === `Aceitei ${w.npcs.ferreiro.name} só por interesse`)).toBe(true);
});

test('casamento: só depois de 1 dia de namoro; quem tem moradia pior se muda; afinidade ≥ 40', () => {
  propor('aldric', 'padeira', 'namoro', 'aceitou');
  propor('aldric', 'padeira', 'casamento', 'aceitou');
  expect(coupleOf(w, 'padeira')?.estado).toBe('namorando'); // cedo demais
  w.clock.simMs += 24 * GAME_MS_PER_HOUR;
  w.npcs.padeira.relations.aldric.afinidade = -10;
  propor('aldric', 'padeira', 'casamento', 'aceitou');
  expect(coupleOf(w, 'padeira')?.estado).toBe('casados');
  expect(w.npcs.padeira.home).toBe('mansao_2');
  expect(getRelation(w.npcs.padeira, 'aldric').afinidade).toBe(40);
  expect(w.events.find((e) => e.kind === 'casamento')).toMatchObject({ visibility: 'publico', description: `${w.npcs.aldric.name} e ${w.npcs.padeira.name} se casaram` });
});

test('as ações de amor só aparecem quando fazem sentido; o padre nunca', () => {
  const f = w.npcs.ferreiro;
  const p = w.npcs.padeira;
  for (const o of Object.keys(f.relations)) f.relations[o].romance = 0;
  expect(catalog('ferreiro')).not.toContain('- pedir_namoro(');
  gostar(f, p, 35);
  expect(catalog('ferreiro')).toContain('- pedir_namoro(');
  expect(validateAction(w, f, { tipo: 'pedir_namoro', alvo: 'padeira' }).ok).toBe(true);
  expect(catalog('ferreiro')).not.toContain('- pedir_em_casamento(');
  startDating(w, f, p);
  w.clock.simMs += 24 * GAME_MS_PER_HOUR;
  expect(catalog('ferreiro')).toContain('- pedir_em_casamento(');
  expect(catalog('ferreiro')).not.toContain('- ter_um_caso(');
  separate(w, coupleOf(w, 'ferreiro')!, 'ferreiro');
  marry(w, f, p, { arranjado: false });
  gostar(f, w.npcs.espia_mor, 40);
  expect(catalog('ferreiro')).toContain('- ter_um_caso(');
  const s = w.npcs.sacerdote;
  gostar(s, p, 90);
  for (const a of ['- pedir_namoro(', '- ter_um_caso(', '- pedir_em_casamento(']) expect(catalog('sacerdote')).not.toContain(a);
});

test('terminar e separar: evento e afinidade −20; separar do arranjado ofende o rei', () => {
  const f = w.npcs.ferreiro;
  const p = w.npcs.padeira;
  const c = marry(w, f, p, { arranjado: true })!;
  const [af, rei] = [getRelation(f, 'padeira').afinidade, getRelation(f, 'rei').afinidade];
  separate(w, c, 'ferreiro');
  expect(coupleOf(w, 'ferreiro')).toBeNull();
  expect(getRelation(f, 'padeira').afinidade).toBe(af - 20);
  expect(getRelation(f, 'rei').afinidade).toBe(rei - 10);
  expect(w.events.at(-1)?.kind).toBe('separacao');
});

test('nunca se forma um segundo par: se B arranjou outro par antes de responder, nada muda', () => {
  startDating(w, w.npcs.padeira, w.npcs.mestre_obras);
  propor('ferreiro', 'padeira', 'namoro', 'aceitou');
  expect(coupleOf(w, 'padeira')?.aId).toBe('padeira');
  expect(w.couples.filter((c) => c.aId === 'padeira' || c.bId === 'padeira')).toHaveLength(1);
});

test('quem sai do reino desfaz o par; o outro sente a perda', () => {
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
  exile(w, 'ferreiro');
  expect(coupleOf(w, 'padeira')).toBeNull();
  expect(w.npcs.padeira.memories.some((m) => m.text === `Perdi ${w.npcs.ferreiro.name}`)).toBe(true);
});

test('casar com a princesa faz um consorte real', () => {
  marry(w, w.npcs.nobre_ambicioso, w.npcs.filha_rei, { arranjado: false });
  expect(isConsort(w, 'nobre_ambicioso')).toBe(true);
  expect(isConsort(w, 'filha_rei')).toBe(false);
  expect(w.npcs.nobre_ambicioso.home).toBe('sala_do_trono');
});

test('caso aceito fica em segredo', () => {
  marry(w, w.npcs.ferreiro, w.npcs.padeira, { arranjado: false });
  propor('ferreiro', 'espia_mor', 'caso', 'aceitou');
  expect(w.affairs).toHaveLength(1);
  expect(w.events.find((e) => e.kind === 'caso')?.visibility).toBe('secreto');
});
