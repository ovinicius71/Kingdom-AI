import { gameMinutes } from '../clock';
import { cargosOf, isFree, reassignOrphanOrders } from '../economy/orders';
import { emitEvent } from '../events';
import { distance } from '../map';
import { getRelation } from '../relations';
import { withRng } from '../rng';
import { isResting } from '../routine';
import { proclaim } from '../royal';
import type { Npc, NpcId, World } from '../types';
import { ESCOLTA_RAIO, isBodyguard, isGuard } from './guard';
import { onLeaveKingdom } from '../family/couples';

/** Chance de o agressor barrado ser preso (senão morre na luta). */
export const PRESO_CHANCE = 0.7;

/** Membro de conspiração contra o rei, contratante ou contratado para matá-lo. */
export function isAccomplice(world: World, npcId: NpcId): boolean {
  return (
    world.conspiracies.some((c) => c.liderId === npcId || c.membros.includes(npcId)) ||
    world.contracts.some((c) => c.contratadoId === npcId || c.contratanteId === npcId)
  );
}

/** Tem motivo para agir contra o rei (as ações contra ele só aparecem para quem tem). */
export function hasRegicideMotive(world: World, npc: Npc): boolean {
  const af = getRelation(npc, 'rei').afinidade;
  return af <= -30 || (npc.traits.ambicao >= 80 && af < 0) || isAccomplice(world, npc.id);
}

/** Quem defende o rei agora: guardas e o guarda-costas, livres, a até ESCOLTA_RAIO dele. */
export function defendersOf(world: World): Npc[] {
  return Object.values(world.npcs).filter(
    (n) => isFree(n) && (isGuard(n) || isBodyguard(world, n)) && distance(n.pos, world.king.pos) <= ESCOLTA_RAIO,
  );
}

/** p = 0,15 + 0,6 × lealdade/100; metade se descansando; 0 se cúmplice. */
export function blockChance(world: World, d: Npc): number {
  if (isAccomplice(world, d.id)) return 0;
  const lealdade = isBodyguard(world, d) ? (getRelation(d, 'rei').afinidade + 100) / 2 : (d.lealdadeRei ?? 50);
  const p = 0.15 + (0.6 * lealdade) / 100;
  return isResting(d) ? p / 2 : p;
}

/** Fim do reinado por morte do rei. */
export function killKing(world: World, byId: NpcId, how: string): void {
  const k = world.king;
  if (!k.alive) return;
  k.alive = false;
  k.killedBy = byId;
  const nome = world.npcs[byId]?.name ?? byId;
  emitEvent(world, { kind: 'regicidio', actorId: byId, pos: { ...k.pos }, visibility: 'publico', importance: 10, description: `${nome} matou o rei` });
  world.economy.gameOver ??= { reason: `O rei foi ${how} por ${nome}`, timeMin: gameMinutes(world.clock) };
}

/** Quem herda o trono se o rei morre: o irmão, depois a filha. */
/** Filhos oficiais de alguém, do mais velho ao mais novo. */
const filhosPorIdade = (world: World, id: NpcId) =>
  Object.values(world.npcs)
    .filter((n) => n.maeId === id || n.paiId === id)
    .sort((a, b) => (a.nasceuMin ?? 0) - (b.nasceuMin ?? 0));

/** Linha de sucessão (vivos e livres): princesa → filhos dela → príncipe → filhos dele. */
export function successionLine(world: World): Npc[] {
  const line: Npc[] = [];
  for (const id of ['filha_rei', 'irmao_rei']) {
    const r = world.npcs[id];
    if (r) line.push(r, ...filhosPorIdade(world, id));
  }
  return line.filter((n) => isFree(n));
}

/** Quem herda o trono se o rei morre. */
export function heirOf(world: World): string {
  const h = successionLine(world)[0];
  return h ? (h.role === 'criança' ? `${h.name} (criança)` : h.name) : 'ninguém';
}

/** Morre na luta: sai dos cargos e da escala. */
function dieInFight(world: World, n: Npc): void {
  n.alive = false;
  onLeaveKingdom(world, n);
  n.task = null;
  if (n.mind) n.mind.plan = [];
  for (const c of cargosOf(world, n.id)) world.economy.cargos[c] = null;
  delete world.economy.escala[n.id];
  reassignOrphanOrders(world);
}

/** Um ataque ao rei: cada defensor presente tenta barrar, na ordem; se ninguém barra, o rei morre. */
export function resolveAttack(world: World, attacker: Npc, roll: () => number = () => withRng(world, (r) => r.next())): 'morto' | 'preso' | 'agressor_morto' {
  for (const d of defendersOf(world)) {
    if (d.id === attacker.id || roll() >= blockChance(world, d)) continue;
    if (roll() < PRESO_CHANCE) {
      attacker.status = 'preso';
      attacker.task = null;
      if (attacker.mind) attacker.mind.plan = [];
      proclaim(world, 'tentativa_regicidio', `${attacker.name} tentou matar o rei e foi preso`, 9, attacker.id);
      return 'preso';
    }
    dieInFight(world, attacker);
    proclaim(world, 'tentativa_regicidio', `${attacker.name} tentou matar o rei e morreu na luta`, 9, attacker.id);
    return 'agressor_morto';
  }
  killKing(world, attacker.id, 'assassinado');
  return 'morto';
}
