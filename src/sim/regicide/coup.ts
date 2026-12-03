import { gameMinutes } from '../clock';
import { isFree } from '../economy/orders';
import { emitEvent } from '../events';
import { addMemory } from '../memory';
import { distance, VISION_RADIUS } from '../map';
import { withRng } from '../rng';
import { proclaim } from '../royal';
import type { Conspiracy, Npc, World } from '../types';
import { blockChance, defendersOf, isAccomplice, killKing } from './attack';
import { isBodyguard, isGuard } from './guard';
import { kingInCastle } from './king';
import { isConsort, isRoyal } from '../family/couples';

export const VENENO_CHANCE = 0.35;
/** Nobres com mente: cada um soma meia força a um golpe. */
const NOBRES = new Set(['chanceler', 'aldric', 'nobre_ambicioso', 'irmao_rei', 'filha_rei']);

/** Mora ou trabalha no castelo, ou está escalado na guarda do rei. */
export function hasCastleAccess(world: World, n: Npc): boolean {
  return n.home === 'sala_do_trono' || n.workplace === 'sala_do_trono' || world.economy.escala[n.id] !== undefined || isBodyguard(world, n);
}

/** Envenenar a comida do rei: só funciona com ele no castelo; a guarda não impede. */
export function tryPoison(world: World, actor: Npc, roll: () => number = () => withRng(world, (r) => r.next())): boolean {
  if (!world.king.alive || world.king.deposedBy || !kingInCastle(world)) return false;
  if (roll() < VENENO_CHANCE) {
    killKing(world, actor.id, 'envenenado');
    return true;
  }
  world.king.poisonAttempts.push(actor.id);
  addMemory(world, actor, { timeMin: gameMinutes(world.clock), text: 'Tentei envenenar o rei e falhei', importance: 8, source: 'vivido' });
  proclaim(world, 'tentativa_veneno', 'Tentaram envenenar o rei', 9);
  return false;
}

/** Filho (já adulto) da princesa ou do príncipe. */
const isRoyalChild = (n: Npc) => !!((n.maeId && isRoyal(n.maeId)) || (n.paiId && isRoyal(n.paiId))) && n.role !== 'criança';

const members = (world: World, c: Conspiracy): Npc[] => [c.liderId, ...c.membros].map((id) => world.npcs[id]).filter(isFree);

/** 1 por guarda (ou o guarda-costas) da conspiração, onde estiver; 0,5 por nobre com mente. */
export function coupStrength(world: World, c: Conspiracy): number {
  let s = 0;
  for (const n of members(world, c)) {
    if (isGuard(n) || isBodyguard(world, n)) s += 1;
    else if (n.mind && (NOBRES.has(n.id) || isConsort(world, n.id) || isRoyalChild(n))) s += 0.5;
  }
  return s;
}

/**
 * Defesa: chance de barrar de cada defensor leal ao lado do rei, mais 0,5 por guarda leal
 * longe dele (eles acorrem), mais 1 se a capitã é leal (ela conta só por esse 1).
 */
export function coupDefense(world: World, _c: Conspiracy): number {
  const perto = new Set(defendersOf(world).map((n) => n.id));
  let d = 0;
  for (const n of Object.values(world.npcs)) {
    if (!isFree(n) || !(isGuard(n) || isBodyguard(world, n)) || isAccomplice(world, n.id)) continue;
    if (n.id === 'capitao_guarda') d += 1;
    else d += perto.has(n.id) ? blockChance(world, n) : 0.5;
  }
  return d;
}

/** O líder tenta tomar o trono: vence se a força da conspiração passar a defesa. */
export function tryCoup(world: World, leader: Npc): 'deposto' | 'fracassou' {
  const c = world.conspiracies.find((x) => x.liderId === leader.id);
  if (!c || !world.king.alive || world.king.deposedBy) return 'fracassou';
  if (coupStrength(world, c) > coupDefense(world, c)) {
    world.king.deposedBy = leader.id;
    emitEvent(world, { kind: 'golpe', actorId: leader.id, pos: { ...world.king.pos }, visibility: 'publico', importance: 10, description: `${leader.name} tomou o trono` });
    world.economy.gameOver ??= { reason: `${leader.name} tomou o trono`, timeMin: gameMinutes(world.clock) };
    return 'deposto';
  }
  for (const n of members(world, c)) {
    if (distance(n.pos, world.king.pos) > VISION_RADIUS) continue;
    n.status = 'preso';
    n.task = null;
    if (n.mind) n.mind.plan = [];
  }
  proclaim(world, 'tentativa_golpe', `${leader.name} tentou tomar o trono`, 10, leader.id);
  return 'fracassou';
}
