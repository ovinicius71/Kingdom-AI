import { isFree } from '../economy/orders';
import type { Npc, NpcId, World } from '../types';
import { isGuard, type Turno } from './guard';

/** Ofícios que ninguém tira do lugar para virar soldado. */
const NAO_RECRUTA = new Set(['soldado', 'servo do castelo', 'coroinha', 'carcereiro']);

/** Guardas livres, do mais leal ao rei para o menos leal. */
export function guardsByLoyalty(world: World): Npc[] {
  return Object.values(world.npcs)
    .filter((n) => isFree(n) && isGuard(n))
    .sort((a, b) => (b.lealdadeRei ?? 0) - (a.lealdadeRei ?? 0));
}

/**
 * Escala montada pela capitã: primeiro os escolhidos válidos (guardas livres, sem repetir),
 * depois os mais leais; os primeiros `dia` vão para o dia e os `noite` seguintes para a noite.
 */
export function buildShifts(world: World, dia: number, noite: number, escolhidos: string[]): Record<NpcId, Turno> {
  const valid = new Set(guardsByLoyalty(world).map((n) => n.id));
  const order: NpcId[] = [];
  for (const id of escolhidos) if (valid.has(id) && !order.includes(id)) order.push(id);
  for (const n of guardsByLoyalty(world)) if (!order.includes(n.id)) order.push(n.id);
  const out: Record<NpcId, Turno> = {};
  order.slice(0, dia).forEach((id) => (out[id] = 'dia'));
  order.slice(dia, dia + noite).forEach((id) => (out[id] = 'noite'));
  return out;
}

/** Quem pode ser recrutado: plebeus livres, sem mente, que não têm ofício de castelo. */
export function recruitable(world: World): Npc[] {
  return Object.values(world.npcs).filter((n) => isFree(n) && !n.mind && !NAO_RECRUTA.has(n.role) && n.role !== 'criança' && n.age >= 16);
}

/** O plebeu vira soldado: mora e trabalha no quartel, com lealdade 50 ao rei. */
export function enlist(n: Npc): void {
  n.role = 'soldado';
  n.name = n.name.replace(/\s*\(.*?\)\s*$/, '') + ' (soldado)';
  n.home = 'quartel';
  n.workplace = 'quartel';
  n.lealdadeRei = 50;
  n.task = null;
}
