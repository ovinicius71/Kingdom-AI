import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { handleScheduledPlot } from '../regicide/plots';
import { hourlyPresence } from '../regicide/presence';
import { hourlyAffairs } from '../family/jealousy';
import { dailyCommonerCouples } from '../family/commoners';
import { dailyPregnancies, hourlyBirths } from '../family/births';
import { hourlyGrowth } from '../family/growth';
import { hourlyRegicide } from '../regicide/unrest';
import type { World } from '../types';
import { hourlyAudiences } from '../audiences';
import { hourlyBuildings } from './buildings';
import { dailyCrisisRoll, hourlyCrises, rollHarshWinter } from './crises';
import { dailyFarm, hourlyFarm } from './farm';
import { hourlyDeliveries } from './orders';
import { hourlySatisfaction } from './satisfaction';
import { checkStarvation, dailyStock, hourlyWood } from './stock';
import { collectTaxes, payGuard } from './treasury';
import type { EconomyState } from './types';

export function createEconomy(): EconomyState {
  return {
    food: 360,
    wood: 80,
    treasuryReal: 300,
    treasuryDeclared: 300,
    farm: { state: 'vazia', crop: 'trigo', nextCrop: 'trigo', growth: 0, health: 100, laborHours: 0, lastHarvestCrop: null },
    taxLevel: 'medio',
    taxLevelDeclared: 'medio',
    taxSkimPct: 0,
    rationing: false,
    rationAlternate: false,
    rationingDeclared: false,
    buildings: {},
    crises: [],
    harshWinter: false,
    coldToday: false,
    stage: 'calmo',
    stageChangedAtMin: -Infinity,
    lowSinceMin: null,
    revoltSinceMin: null,
    banquetUntilMin: -Infinity,
    banquetFactor: 1,
    wagesToday: {},
    deliveries: [],
    ledger: [],
    orders: [],
    alerts: [],
    scheduled: [],
    skimmedBy: {},
    cargos: { tesoureiro: 'aldric', lider_camponeses: 'campones', chanceler: 'chanceler', mestre_obras: 'mestre_obras', capitao: 'capitao_guarda', espiao: 'espia_mor', guarda_costas: null },
    lastHourTick: 6,
    gameOver: null,
    escala: {},
    escalaRelatada: {},
  };
}

/** Eventos agendados (ex.: o corpo de quem foi assassinado é encontrado). */
function hourlyScheduled(world: World): void {
  const now = gameMinutes(world.clock);
  const eco = world.economy;
  const due = eco.scheduled.filter((s) => s.atMin <= now);
  if (!due.length) return;
  eco.scheduled = eco.scheduled.filter((s) => s.atMin > now);
  for (const s of due) {
    if (handleScheduledPlot(world, s)) continue;
    const n = world.npcs[s.npcId];
    if (!n) continue;
    emitEvent(world, { kind: 'encontrado_morto', actorId: n.id, pos: { ...n.pos }, visibility: 'publico', importance: 8, description: `${n.name} foi encontrado morto` });
  }
}

type HourlyFn = (world: World, hour: number) => void;
const extraHourly: HourlyFn[] = [];

/** Uma hora de jogo: subsistemas horários e, nas horas 6/12/18, os diários. */
function runHour(world: World, hour: number): void {
  const h = hour % 24;
  hourlyWood(world);
  hourlyFarm(world);
  hourlyBuildings(world);
  hourlyCrises(world);
  hourlyDeliveries(world);
  hourlyScheduled(world);
  hourlyAudiences(world);
  for (const n of Object.values(world.npcs)) checkStarvation(world, n);
  hourlySatisfaction(world);
  hourlyRegicide(world);
  hourlyPresence(world);
  hourlyAffairs(world);
  hourlyBirths(world);
  hourlyGrowth(world);
  if (h === 6) {
    rollHarshWinter(world);
    dailyStock(world);
    dailyFarm(world);
    payGuard(world);
    dailyPregnancies(world);
  }
  if (h === 12) dailyCrisisRoll(world);
  if (h === 18) {
    collectTaxes(world);
    dailyCommonerCouples(world);
  }
  for (const fn of extraHourly) fn(world, hour);
  if (!world.economy.gameOver && !Object.values(world.npcs).some((n) => n.alive)) {
    world.economy.gameOver = { reason: 'Não sobrou ninguém no reino', timeMin: gameMinutes(world.clock) };
  }
}

/** Roda cada hora inteira de jogo ainda não processada, em ordem, uma única vez. */
export function stepEconomy(world: World): void {
  const eco = world.economy;
  const current = Math.floor(gameMinutes(world.clock) / 60);
  while (eco.lastHourTick < current && !eco.gameOver) {
    eco.lastHourTick++;
    runHour(world, eco.lastHourTick);
  }
}

/** Ganchos só para testes. */
export const __testing = {
  registerHourly(fn: HourlyFn): void {
    extraHourly.push(fn);
  },
  reset(): void {
    extraHourly.length = 0;
  },
};
