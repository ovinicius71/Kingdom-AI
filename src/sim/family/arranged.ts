import { addChatLine } from '../audiences';
import { gameMinutes } from '../clock';
import { addMemory } from '../memory';
import { adjustRelation, getRelation } from '../relations';
import { proclaim, type RoyalResult } from '../royal';
import type { Arrangement, Npc, NpcId, World } from '../types';
import { coupleOf, isRoyal, marry, partnerId, spouseOf } from './couples';
import { canRomance, childrenOf, isChild, parentsOf } from './people';

const fail = (error: string): RoyalResult => ({ ok: false, error });

function whyNot(world: World, n: Npc | undefined): string | null {
  if (!n?.alive) return 'Essa pessoa não está no reino.';
  if (isChild(n) || !canRomance(n)) return n.id === 'sacerdote' ? `${n.name} é padre e não se casa.` : `${n.name} não pode se casar agora.`;
  if (spouseOf(world, n.id)) return `${n.name} já é casado(a).`;
  if (world.arrangements.some((a) => a.status === 'pendente' && (a.aId === n.id || a.bId === n.id))) return `${n.name} já tem um casamento arranjado esperando resposta.`;
  return null;
}

/** Quem não tem mente obedece se o medo do rei somado a metade da lealdade passa de 40. */
export function commonerAccepts(n: Npc): boolean {
  return getRelation(n, 'rei').medo + n.traits.lealdade / 2 >= 40;
}

/** O rei manda duas pessoas se casarem; cada uma decide (quem não tem mente, pela regra, na hora). */
export function arrangeMarriage(world: World, aId: NpcId, bId: NpcId): RoyalResult {
  if (aId === bId) return fail('Escolha duas pessoas diferentes.');
  const [a, b] = [world.npcs[aId], world.npcs[bId]];
  const err = whyNot(world, a) ?? whyNot(world, b);
  if (err) return fail(err);
  const arr: Arrangement = { id: `m${world.nextId++}`, aId, bId, respostas: {}, criadoMin: gameMinutes(world.clock), status: 'pendente' };
  world.arrangements.push(arr);
  for (const n of [a, b]) if (!n.mind) answerArrangement(world, arr.id, n.id, commonerAccepts(n), '');
  return { ok: true };
}

/** O rei separa um namoro para fazer o casamento: os dois namorados culpam o rei. */
function breakForArrangement(world: World, n: Npc, noivoId: NpcId): void {
  const c = coupleOf(world, n.id);
  if (!c || partnerId(c, n.id) === noivoId) return;
  world.couples = world.couples.filter((x) => x !== c);
  const ex = world.npcs[partnerId(c, n.id)];
  for (const [x, y] of [[n, ex], [ex, n]] as const) {
    if (!x?.alive || !y) continue;
    addMemory(world, x, { timeMin: gameMinutes(world.clock), text: `O rei me separou de ${y.name}`, importance: 7, source: 'vivido' });
    adjustRelation(x, 'rei', { afinidade: -15 });
  }
}

function finish(world: World, arr: Arrangement): void {
  const [a, b] = [world.npcs[arr.aId], world.npcs[arr.bId]];
  // as condições podem ter mudado enquanto esperava as respostas
  const ok = (n: Npc, outro: Npc) => canRomance(n) && !spouseOf(world, n.id) && (coupleOf(world, n.id) === null || partnerId(coupleOf(world, n.id)!, n.id) === outro.id || coupleOf(world, n.id)!.estado === 'namorando');
  if (!a || !b || !ok(a, b) || !ok(b, a)) {
    arr.status = 'cancelado';
    return;
  }
  const contragosto = [a, b].filter((x) => getRelation(x, (x === a ? b : a).id).afinidade < 0);
  breakForArrangement(world, a, b.id);
  breakForArrangement(world, b, a.id);
  if (!marry(world, a, b, { arranjado: true })) {
    arr.status = 'cancelado';
    return;
  }
  arr.status = 'feito';
  for (const x of [a, b]) adjustRelation(x, 'rei', { afinidade: 5 });
  for (const x of contragosto) addMemory(world, x, { timeMin: gameMinutes(world.clock), text: 'Casei por ordem do rei', importance: 6, source: 'vivido' });
  // casar com a realeza: o rei compra a lealdade do noivo e da família dele
  const noivo = isRoyal(a.id) && !isRoyal(b.id) ? b : isRoyal(b.id) && !isRoyal(a.id) ? a : null;
  if (noivo) {
    adjustRelation(noivo, 'rei', { afinidade: 25 });
    for (const f of [...parentsOf(world, noivo), ...childrenOf(world, noivo.id)]) if (f.alive) adjustRelation(f, 'rei', { afinidade: 10 });
  }
  proclaim(world, 'casamento_arranjado', `O rei casou ${a.name} e ${b.name}`, 7);
}

/** Resposta de um dos noivos (da IA, ou da regra para quem não tem mente). */
export function answerArrangement(world: World, arrId: string, npcId: NpcId, aceita: boolean, fala: string): void {
  const arr = world.arrangements.find((x) => x.id === arrId);
  if (!arr || arr.status !== 'pendente' || (arr.aId !== npcId && arr.bId !== npcId)) return;
  arr.respostas[npcId] = aceita;
  const n = world.npcs[npcId];
  if (fala.trim() && n) addChatLine(world, npcId, 'npc', fala.trim());
  if (!aceita) {
    arr.status = 'recusado';
    if (n?.alive) {
      adjustRelation(n, 'rei', { afinidade: -10, medo: 10 });
      proclaim(world, 'recusa_casamento', `${n.name} recusou o casamento arranjado pelo rei`, 7, n.id);
    }
    return;
  }
  if (arr.respostas[arr.aId] && arr.respostas[arr.bId]) finish(world, arr);
}
