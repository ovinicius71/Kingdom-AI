import { emitEvent } from '../events';
import { addAlert } from './alerts';
import { workingAt } from './stock';
import type { World } from '../types';
import type { BuildingId } from './types';

/** 0 se a construção não está pronta; senão o efeito dela (0..1, menor se houve desvio). */
export function buildingEffect(world: World, id: BuildingId): number {
  const b = world.economy.buildings[id];
  return b?.done ? b.effect : 0;
}


export const BUILDINGS: Record<BuildingId, { nome: string; ouro: number; madeira: number; horas: number }> = {
  celeiro: { nome: 'Celeiro reforçado', ouro: 150, madeira: 60, horas: 24 },
  moinho: { nome: 'Moinho', ouro: 200, madeira: 80, horas: 36 },
  deposito: { nome: 'Depósito de lenha', ouro: 80, madeira: 40, horas: 12 },
};

/** Começa a obra: desconta a madeira (o ouro é tratado pela ordem). */
export function startConstruction(world: World, id: BuildingId, effect: number, hoursFactor: 1 | 2): void {
  const def = BUILDINGS[id];
  world.economy.wood = Math.max(0, world.economy.wood - def.madeira);
  world.economy.buildings[id] = { id, progressHours: 0, requiredHours: def.horas * hoursFactor, effect, done: false };
  addAlert(world, `Obra iniciada: ${def.nome}`);
}

/** Uma hora de obra por trabalhador ativo (mestre de obras e artesãos na Praça). */
export function hourlyBuildings(world: World, workers = workingAt(world, ['mestre de obras', 'artesão'], 'praca')): void {
  for (const b of Object.values(world.economy.buildings)) {
    if (!b || b.done || workers <= 0) continue;
    b.progressHours += workers;
    if (b.progressHours < b.requiredHours) continue;
    b.done = true;
    const nome = BUILDINGS[b.id].nome;
    addAlert(world, `${nome} concluído`);
    emitEvent(world, { kind: 'obra_concluida', actorId: 'mestre_obras', pos: { ...world.map.locations.praca.entry }, visibility: 'publico', importance: 4, description: `${nome} ficou pronto` });
  }
}
