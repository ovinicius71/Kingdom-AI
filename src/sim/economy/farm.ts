import { hourOfDay } from '../clock';
import type { World } from '../types';
import { addAlert, addAlertOnce } from './alerts';
import { buildingEffect } from './buildings';
import { seasonOf } from './calendar';
import { workingAt } from './stock';
import type { CropId, Season } from './types';

export interface CropDef { nome: string; rendimento: number; dias: number; estacoes: Season[]; seca: number; praga: number; geada: number }

export const CROPS: Record<CropId, CropDef> = {
  trigo: { nome: 'trigo', rendimento: 400, dias: 6, estacoes: ['primavera', 'verao'], seca: 1, praga: 1, geada: 1 },
  cevada: { nome: 'cevada', rendimento: 300, dias: 5, estacoes: ['primavera', 'verao', 'outono'], seca: 0.5, praga: 0.8, geada: 0.8 },
  nabo: { nome: 'nabo', rendimento: 200, dias: 4, estacoes: ['primavera', 'verao', 'outono', 'inverno'], seca: 0.8, praga: 0.8, geada: 0.2 },
};

export const PLANT_HOURS = 16;
export const HARVEST_HOURS = 16;
export const FARMERS_FULL = 6;
export const MOINHO_BONUS = 0.25;

/** Uma hora de jogo na lavoura. `farmers` = camponeses trabalhando agora nas Fazendas. */
export function hourlyFarm(world: World, farmers = workingAt(world, 'camponês', 'fazendas')): void {
  const farm = world.economy.farm;
  const season = seasonOf(world);
  switch (farm.state) {
    case 'vazia': {
      const crop = CROPS[farm.nextCrop];
      if (!crop.estacoes.includes(season)) {
        addAlertOnce(world, `Fora de época para plantar ${crop.nome}`);
        return;
      }
      if (farmers > 0) {
        farm.state = 'plantando';
        farm.crop = farm.nextCrop;
        farm.laborHours = farmers;
      }
      return;
    }
    case 'plantando':
      farm.laborHours += farmers;
      if (farm.laborHours >= PLANT_HOURS) Object.assign(farm, { state: 'crescendo', growth: 0, health: 100, laborHours: 0 });
      return;
    case 'crescendo': {
      if (season === 'inverno' && farm.crop !== 'nabo') return;
      // fora do horário de trabalho a lavoura cresce sozinha; no horário, falta de camponeses atrasa
      const h = hourOfDay(world.clock);
      const workHours = h >= 8 && h < 17;
      const factor = workHours ? 0.5 + 0.5 * Math.min(1, farmers / FARMERS_FULL) : 1;
      farm.growth += (100 / (CROPS[farm.crop].dias * 24)) * factor;
      if (farm.growth >= 100) Object.assign(farm, { growth: 100, state: 'pronta' });
      return;
    }
    case 'pronta':
      if (farmers > 0) Object.assign(farm, { state: 'colhendo', laborHours: farmers });
      return;
    case 'colhendo': {
      farm.laborHours += farmers;
      if (farm.laborHours < HARVEST_HOURS) return;
      const bonus = farm.crop === 'trigo' ? 1 + MOINHO_BONUS * buildingEffect(world, 'moinho') : 1;
      const food = CROPS[farm.crop].rendimento * (farm.health / 100) * bonus;
      world.economy.food += food;
      addAlert(world, `Colheita de ${CROPS[farm.crop].nome}: +${Math.round(food)} comida`);
      Object.assign(farm, { state: 'vazia', growth: 0, laborHours: 0, lastHarvestCrop: farm.crop });
      return;
    }
  }
}

/** 06:00: lavoura pronta e não colhida estraga. */
export function dailyFarm(world: World): void {
  const farm = world.economy.farm;
  if (farm.state !== 'pronta') return;
  farm.health = Math.max(0, farm.health - (seasonOf(world) === 'inverno' ? 20 : 5));
}
