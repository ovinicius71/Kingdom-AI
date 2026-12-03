import { startTask } from '../actions/execute';
import { gameMinutes } from '../clock';
import { isFree } from '../economy/orders';
import { emitEvent } from '../events';
import { locationAt } from '../map';
import { adjustRelation, getRelation } from '../relations';
import { withRng } from '../rng';
import type { Npc, World } from '../types';
import { kingLocationId } from './king';
import { isConsort } from '../family/couples';

export const SEED_COOLDOWN_MIN = 2 * 1440;
export const SURTO_CHANCE = 0.03;
/** Janela dos motivos recentes (prisão de amigo, soltura, cargo perdido, fome vista). */
const RECENTE_MIN = 2 * 1440;
const ATOS_DO_REI = new Set(['prisao', 'exilio', 'execucao']);

const recent = (world: World, t: number | undefined) => t !== undefined && gameMinutes(world.clock) - t < RECENTE_MIN;

/** Alguém por quem tem afinidade ≥ 40 foi preso, exilado ou executado pelo rei há pouco. */
function friendPunished(world: World, n: Npc): boolean {
  return world.events.some(
    (e) => e.actorId === 'rei' && ATOS_DO_REI.has(e.kind) && e.targetId && recent(world, e.timeMin) && (n.relations[e.targetId]?.afinidade ?? 0) >= 40,
  );
}

/** A simulação planta a ideia (a IA decide se faz algo com ela). */
export function seedIdeas(world: World): void {
  const now = gameMinutes(world.clock);
  if (!world.king.alive || world.king.deposedBy) return;
  for (const n of Object.values(world.npcs)) {
    if (!n.mind || !isFree(n)) continue;
    if (n.lastSeedMin !== undefined && now - n.lastSeedMin < SEED_COOLDOWN_MIN) continue;
    if (getRelation(n, 'rei').afinidade > -40) continue;
    const ambicaoMin = isConsort(world, n.id) ? 60 : 80; // perto da coroa, a ambição pesa mais
    const motivo = n.satisfacao < 25 || n.traits.ambicao >= ambicaoMin || recent(world, n.lostCargoMin) || friendPunished(world, n);
    if (!motivo) continue;
    n.lastSeedMin = now;
    emitEvent(world, {
      kind: 'semente',
      actorId: n.id,
      pos: { ...n.pos },
      visibility: 'secreto',
      importance: 7,
      description: 'Penso cada vez mais que o reino estaria melhor sem este rei',
    });
  }
}

/** A afinidade de cada plebeu com o rei anda 5% por hora em direção a (satisfação − 50) × 1,2. */
export function driftCommonersAnger(world: World): void {
  for (const n of Object.values(world.npcs)) {
    if (n.mind || !n.alive) continue;
    const r = getRelation(n, 'rei');
    const alvo = (n.satisfacao - 50) * 1.2;
    adjustRelation(n, 'rei', { afinidade: (alvo - r.afinidade) * 0.05 });
  }
}

function desperate(world: World, n: Npc): boolean {
  if (n.mind || !isFree(n) || n.satisfacao >= 10 || getRelation(n, 'rei').afinidade > -40) return false;
  return n.needs.fome >= 90 || recent(world, n.releasedAtMin) || recent(world, n.heardStarvationAtMin);
}

/** Surto de desespero: um plebeu sem mente parte para cima do rei (no máximo um por dia no reino). */
export function rollOutburst(world: World, roll: () => number = () => withRng(world, (r) => r.next())): void {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  if (!world.king.alive || world.king.deposedBy) return;
  if (eco.lastSurtoMin !== undefined && now - eco.lastSurtoMin < 1440) return;
  const ondeRei = kingLocationId(world);
  const agitado = eco.stage === 'protesto' || eco.stage === 'revolta';
  for (const n of Object.values(world.npcs)) {
    if (!desperate(world, n)) continue;
    const perto = ondeRei !== null && agitado && locationAt(world.map, n.pos)?.id === ondeRei;
    if (roll() >= SURTO_CHANCE * (perto ? 5 : 1)) continue;
    eco.lastSurtoMin = now;
    startTask(world, n, { tipo: 'atacar_rei', params: {} }, false);
    return;
  }
}

/** Uma hora de jogo: sementes, raiva do povo e surto. */
export function hourlyRegicide(world: World): void {
  seedIdeas(world);
  driftCommonersAnger(world);
  rollOutburst(world);
}
