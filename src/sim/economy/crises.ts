import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { withRng } from '../rng';
import type { World } from '../types';
import { addAlert } from './alerts';
import { buildingEffect } from './buildings';
import { dayInSeason, seasonOf } from './calendar';
import { CROPS } from './farm';
import type { CrisisId, Season } from './types';

export interface CrisisDef { nome: string; estacoes: Season[] | 'todas'; chance: number; duracaoDias: number; alerta: string }

export const CRISES: Record<CrisisId, CrisisDef> = {
  seca: { nome: 'Seca', estacoes: ['verao'], chance: 0.2, duracaoDias: 2, alerta: 'Seca: a lavoura perde saúde por 2 dias' },
  praga: { nome: 'Praga', estacoes: ['primavera', 'verao'], chance: 0.1, duracaoDias: 0, alerta: 'Praga na lavoura!' },
  geada: { nome: 'Geada precoce', estacoes: ['outono'], chance: 0.15, duracaoDias: 0, alerta: 'Geada precoce queimou a lavoura' },
  ratos: { nome: 'Ratos no celeiro', estacoes: 'todas', chance: 0.08, duracaoDias: 0, alerta: 'Ratos no celeiro: parte da comida se perdeu' },
  incendio: { nome: 'Incêndio', estacoes: 'todas', chance: 0.04, duracaoDias: 0, alerta: 'Incêndio! Parte dos estoques queimou' },
  inverno_rigoroso: { nome: 'Inverno rigoroso', estacoes: ['inverno'], chance: 0.35, duracaoDias: 3, alerta: 'Inverno rigoroso: o dobro de lenha por dia' },
  mercadores_atrasados: { nome: 'Mercadores atrasados', estacoes: 'todas', chance: 0.1, duracaoDias: 2, alerta: 'Mercadores atrasados: compras de comida demoram 36 horas' },
};

export function crisisActive(world: World, id: CrisisId): boolean {
  const now = gameMinutes(world.clock);
  return world.economy.crises.some((c) => c.id === id && now < c.untilMin);
}

function damageFarm(world: World, base: number, kind: 'seca' | 'praga' | 'geada'): void {
  const farm = world.economy.farm;
  if (farm.state === 'vazia') return;
  farm.health = Math.max(0, farm.health - base * CROPS[farm.crop][kind]);
}

export function applyCrisis(world: World, id: CrisisId, rand: () => number = () => withRng(world, (r) => r.next())): void {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  const def = CRISES[id];
  switch (id) {
    case 'seca':
    case 'mercadores_atrasados':
      eco.crises.push({ id, untilMin: now + def.duracaoDias * 1440 });
      break;
    case 'praga':
      damageFarm(world, 40, 'praga');
      break;
    case 'geada':
      damageFarm(world, 50, 'geada');
      break;
    case 'ratos':
      eco.food *= 1 - 0.15 * (1 - 0.5 * buildingEffect(world, 'celeiro'));
      break;
    case 'incendio':
      if (rand() < 0.5) eco.wood *= 1 - 0.4 * (1 - 0.5 * buildingEffect(world, 'deposito'));
      else eco.food *= 0.8;
      break;
    case 'inverno_rigoroso':
      eco.harshWinter = true;
      break;
  }
  addAlert(world, def.alerta);
  const where = id === 'seca' || id === 'praga' || id === 'geada' ? 'fazendas' : 'praca';
  emitEvent(world, { kind: 'crise', actorId: 'povo', pos: { ...world.map.locations[where].entry }, visibility: 'publico', importance: 6, description: def.alerta });
}

/** 12:00: no máximo uma crise por dia, entre as possíveis na estação. */
export function dailyCrisisRoll(world: World, rand: () => number = () => withRng(world, (r) => r.next())): void {
  const season = seasonOf(world);
  const candidates = (Object.keys(CRISES) as CrisisId[]).filter((id) => {
    const e = CRISES[id].estacoes;
    return id !== 'inverno_rigoroso' && (e === 'todas' || e.includes(season));
  });
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const id of candidates) {
    if (rand() < CRISES[id].chance) {
      applyCrisis(world, id, rand);
      return;
    }
  }
}

/** 06:00: sorteia o inverno rigoroso no dia 1 do inverno; a primavera zera. */
export function rollHarshWinter(world: World, rand: () => number = () => withRng(world, (r) => r.next())): void {
  if (dayInSeason(world) !== 1) return;
  const season = seasonOf(world);
  if (season === 'primavera') world.economy.harshWinter = false;
  if (season === 'inverno' && rand() < CRISES.inverno_rigoroso.chance) applyCrisis(world, 'inverno_rigoroso', rand);
}

/** Uma hora: tira crises vencidas e aplica a seca em curso. */
export function hourlyCrises(world: World): void {
  const now = gameMinutes(world.clock);
  world.economy.crises = world.economy.crises.filter((c) => now < c.untilMin);
  if (crisisActive(world, 'seca')) damageFarm(world, 20 / 24, 'seca');
}
