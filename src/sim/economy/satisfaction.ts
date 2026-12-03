import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import { locationAt } from '../map';
import { adjustRelation } from '../relations';
import type { Npc, World } from '../types';
import { addAlert } from './alerts';
import { seasonOf } from './calendar';
import { rationingActive } from './stock';
import { addLedger } from './treasury';
import type { UnrestStage } from './types';

export const STAGE_MIN_HOURS = 6;
export const REVOLT_AFTER_MIN = 720;
export const DEPOSE_AFTER_MIN = 1440;
export const COMPLAINT_EVERY_MIN = 360;
const DRIFT = 0.1;

const TAX_MOD = { baixo: 5, medio: 0, alto: -12 } as const;

/** Cada modificador ativo para esta pessoa (nome da causa → valor). */
function modifiers(world: World, npc: Npc): Record<string, number> {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  const m: Record<string, number> = {};
  if (npc.needs.fome >= 90) m.fome = -30;
  else if (npc.needs.fome >= 60) m.fome = -15;
  if (TAX_MOD[eco.taxLevel]) m['impostos altos'] = TAX_MOD[eco.taxLevel];
  if (rationingActive(world)) m.racionamento = -5;
  if (seasonOf(world) === 'inverno' && eco.coldToday) m.frio = -15;
  if (now < eco.banquetUntilMin) m.banquete = 10 * eco.banquetFactor;
  if (eco.farm.lastHarvestCrop === 'cevada') m.cerveja = 1;
  if (npc.heardStarvationAtMin !== undefined && now - npc.heardStarvationAtMin < 1440) m['mortes por fome'] = -10;
  return m;
}

export function satisfactionTarget(world: World, npc: Npc): number {
  const sum = Object.values(modifiers(world, npc)).reduce((a, b) => a + b, 60);
  return Math.max(0, Math.min(100, sum));
}

export function kingdomSatisfaction(world: World): number {
  const alive = Object.values(world.npcs).filter((n) => n.alive);
  return alive.length ? alive.reduce((a, n) => a + n.satisfacao, 0) / alive.length : 0;
}

/** A causa que mais pesa no reino agora (para as reclamações). */
function mainComplaint(world: World): string {
  const totals: Record<string, number> = {};
  for (const n of Object.values(world.npcs)) {
    if (!n.alive) continue;
    for (const [k, v] of Object.entries(modifiers(world, n))) if (v < 0) totals[k] = (totals[k] ?? 0) + v;
  }
  const worst = Object.entries(totals).sort((a, b) => a[1] - b[1])[0];
  return worst ? worst[0] : 'tudo';
}

const STAGE_ALERT: Record<UnrestStage, string> = {
  calmo: 'O povo se acalmou',
  agitacao: 'O povo está agitado',
  protesto: 'O povo está em protesto: muitos pararam de trabalhar',
  revolta: 'REVOLTA! O povo saqueou o celeiro e o tesouro',
};

function setStage(world: World, stage: UnrestStage): void {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  eco.stage = stage;
  eco.stageChangedAtMin = now;
  addAlert(world, STAGE_ALERT[stage]);
  if (stage === 'revolta') {
    eco.revoltSinceMin = now;
    eco.food *= 0.6;
    const lostReal = eco.treasuryReal * 0.3;
    const lostDeclared = eco.treasuryDeclared * 0.3;
    eco.treasuryReal -= lostReal;
    eco.treasuryDeclared -= lostDeclared;
    addLedger(world, 'Saque na revolta', -lostDeclared, -lostReal);
    emitEvent(world, {
      kind: 'revolta',
      actorId: 'povo',
      pos: { ...world.map.locations.praca.entry },
      visibility: 'publico',
      importance: 9,
      description: 'O povo se revoltou e saqueou o celeiro e o tesouro',
    });
  } else {
    eco.revoltSinceMin = null;
  }
}

function updateStage(world: World): void {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  const avg = kingdomSatisfaction(world);
  if (avg < 15) eco.lowSinceMin ??= now;
  else eco.lowSinceMin = null;

  if (eco.stage === 'revolta' && eco.revoltSinceMin !== null && now - eco.revoltSinceMin >= DEPOSE_AFTER_MIN) {
    const lid = eco.cargos.lider_camponeses ? world.npcs[eco.cargos.lider_camponeses] : undefined;
    eco.gameOver = { reason: lid?.alive && lid.status === 'livre' ? `O povo, liderado por ${lid.name}, depôs o rei` : 'O povo depôs o rei', timeMin: now };
    addAlert(world, 'O povo depôs o rei');
    return;
  }

  if (now - eco.stageChangedAtMin >= STAGE_MIN_HOURS * 60) {
    const s = eco.stage;
    if (s === 'calmo' && avg < 40) setStage(world, 'agitacao');
    else if (s === 'agitacao' && avg < 25) setStage(world, 'protesto');
    else if (s === 'protesto' && eco.lowSinceMin !== null && now - eco.lowSinceMin >= REVOLT_AFTER_MIN) setStage(world, 'revolta');
    else if (s === 'agitacao' && avg >= 45) setStage(world, 'calmo');
    else if (s === 'protesto' && avg >= 30) setStage(world, 'agitacao');
    else if (s === 'revolta' && avg >= 20) setStage(world, 'protesto');
  }

  if (eco.stage !== 'calmo' && now - (eco.lastComplaintMin ?? -Infinity) >= COMPLAINT_EVERY_MIN) {
    eco.lastComplaintMin = now;
    emitEvent(world, {
      kind: 'reclamacao',
      actorId: 'povo',
      pos: { ...world.map.locations.praca.entry },
      visibility: 'publico',
      importance: 5,
      description: `O povo reclama de ${mainComplaint(world)}`,
    });
  }
}

/** Uma hora: a satisfação de cada um anda 10% em direção ao alvo; depois atualiza o estágio. */
export function hourlySatisfaction(world: World): void {
  for (const n of Object.values(world.npcs)) {
    if (!n.alive) continue;
    n.satisfacao += (satisfactionTarget(world, n) - n.satisfacao) * DRIFT;
  }
  updateStage(world);
}

const DOWN: Record<UnrestStage, UnrestStage> = { calmo: 'calmo', agitacao: 'calmo', protesto: 'agitacao', revolta: 'protesto' };

/** A guarda reprime: desce um estágio, mas assusta e irrita quem está na praça. */
export function repress(world: World, factor: 1 | 0.5): boolean {
  const guards = Object.values(world.npcs).filter((n) => n.alive && (n.role === 'soldado' || n.id === 'capitao_guarda')).length;
  if (guards < 3) {
    addAlert(world, 'A guarda é pequena demais para reprimir');
    return false;
  }
  if (world.economy.stage !== 'calmo') setStage(world, DOWN[world.economy.stage]);
  for (const n of Object.values(world.npcs)) {
    if (!n.alive || locationAt(world.map, n.pos)?.id !== 'praca') continue;
    n.satisfacao = Math.max(0, n.satisfacao - 10 * factor);
    adjustRelation(n, 'rei', { medo: 15 * factor });
  }
  emitEvent(world, {
    kind: 'repressao',
    actorId: 'capitao_guarda',
    pos: { ...world.map.locations.praca.entry },
    visibility: 'publico',
    importance: 7,
    description: 'A guarda reprimiu o povo na praça',
  });
  return true;
}
