import { gameMinutes } from '../clock';
import { addMemory } from '../memory';
import { getRelation } from '../relations';
import type { Npc, PendingConversation, World } from '../types';
import { coupleOf, marry, partnerId, spouseOf, startAffair, startDating } from './couples';
import { canRomance } from './people';

/** Romance mínimo para pedir namoro ou propor um caso. */
export const ROMANCE_PEDIR = 30;
/** Tempo mínimo de namoro antes de pedir em casamento. */
export const NAMORO_MIN = 1440;

export type LoveTipo = 'namoro' | 'casamento' | 'caso';
export const LOVE_TIPOS: readonly string[] = ['namoro', 'casamento', 'caso'];

export const wantsRomance = (a: Npc, t: Npc) => getRelation(a, t.id).romance >= ROMANCE_PEDIR;

/** Pode pedir `t` em namoro agora. */
export function canAskDating(world: World, a: Npc, t: Npc | undefined): boolean {
  return canRomance(a) && canRomance(t) && a.id !== t.id && !coupleOf(world, a.id) && !coupleOf(world, t.id) && wantsRomance(a, t);
}

/** Pode pedir `t` em casamento: namoram há pelo menos 1 dia. */
export function canAskMarriage(world: World, a: Npc, t: Npc | undefined): boolean {
  const c = coupleOf(world, a.id);
  return !!t && canRomance(a) && canRomance(t) && !!c && c.estado === 'namorando' && partnerId(c, a.id) === t.id && gameMinutes(world.clock) - c.desdeMin >= NAMORO_MIN;
}

/** Pode propor um caso: é casado(a), e `t` não é o cônjuge. */
export function canAskAffair(world: World, a: Npc, t: Npc | undefined): boolean {
  const s = spouseOf(world, a.id);
  return !!s && canRomance(a) && canRomance(t) && t.id !== s.id && t.id !== a.id && wantsRomance(a, t);
}

/** Resultado de uma proposta de amor (a IA da conversa decidiu a resposta de B). */
export function applyLoveProposal(world: World, conv: PendingConversation, resposta: 'aceitou' | 'recusou' | 'fingiu_aceitar'): void {
  const a = world.npcs[conv.aId];
  const b = world.npcs[conv.bId];
  const tipo = conv.proposta?.tipo as LoveTipo | undefined;
  if (!a?.alive || !b?.alive || !tipo) return;
  const now = gameMinutes(world.clock);
  if (resposta === 'recusou') {
    const o = tipo === 'namoro' ? 'meu pedido de namoro' : tipo === 'casamento' ? 'meu pedido de casamento' : 'minha proposta';
    addMemory(world, a, { timeMin: now, text: `${b.name} recusou ${o}`, importance: 5, source: 'vivido' });
    return;
  }
  const fingido = resposta === 'fingiu_aceitar' ? b.id : undefined;
  // as condições podem ter mudado durante a conversa: nunca forma um segundo par
  const ok =
    tipo === 'namoro'
      ? !!startDating(world, a, b, fingido)
      : tipo === 'casamento'
        ? canAskMarriage(world, a, b) && !!marry(world, a, b, { arranjado: false, fingido })
        : !!spouseOf(world, a.id) && !!startAffair(world, a, b, fingido);
  if (ok && fingido) addMemory(world, b, { timeMin: now, text: `Aceitei ${a.name} só por interesse`, importance: 6, source: 'vivido' });
}
