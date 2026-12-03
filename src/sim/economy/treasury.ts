import { onLeaveKingdom } from '../family/couples';
import { gameMinutes } from '../clock';
import { emitEvent } from '../events';
import type { Npc, World } from '../types';
import { addAlertOnce } from './alerts';
import { responsibleFor } from './orders';
import type { TaxLevel } from './types';

export const WAGE = 2;
export const TAX_RATES: Record<TaxLevel, number> = { baixo: 0.1, medio: 0.2, alto: 0.35 };
export const SOLDO = 2;
export const MAX_LEDGER = 300;
export const DESERT_BELOW = 20;

export function addLedger(world: World, descricao: string, declarado: number, real: number): void {
  const l = world.economy.ledger;
  l.push({ timeMin: gameMinutes(world.clock), descricao, declarado: declarado + 0, real: real + 0 }); // + 0 tira o -0
  if (l.length > MAX_LEDGER) l.splice(0, l.length - MAX_LEDGER);
}

/** Gasta do tesouro: o real sai de verdade, o declarado é o que o rei vê. False se não houver ouro real. */
export function spend(world: World, descricao: string, declarado: number, real: number): boolean {
  const eco = world.economy;
  if (eco.treasuryReal < real) return false;
  eco.treasuryReal -= real;
  eco.treasuryDeclared -= declarado;
  addLedger(world, descricao, -declarado, -real);
  return true;
}

/** O responsável embolsa ouro: vai para a bolsa dele e gera um evento secreto (só ele sabe, salvo testemunhas). */
export function pocket(world: World, npc: Npc, amount: number, what: string): void {
  if (amount <= 0) return;
  npc.purse += amount;
  world.economy.skimmedBy[npc.id] = (world.economy.skimmedBy[npc.id] ?? 0) + amount;
  emitEvent(world, {
    kind: 'desvio',
    actorId: npc.id,
    pos: { ...npc.pos },
    visibility: 'discreto',
    importance: 6,
    description: `${npc.name} embolsou ${amount.toFixed(1)} de ouro ${what}`,
  });
}

export function payWage(world: World, npc: Npc): void {
  npc.purse += WAGE;
  world.economy.wagesToday[npc.id] = (world.economy.wagesToday[npc.id] ?? 0) + WAGE;
}

/** 18:00: o cobrador recolhe a taxa sobre os salários do dia; pode embolsar parte. */
export function collectTaxes(world: World): void {
  const eco = world.economy;
  const collector = responsibleFor(world, 'impostos');
  if (!collector) {
    addAlertOnce(world, 'Ninguém para cobrar os impostos');
    eco.wagesToday = {};
    return;
  }
  const rate = TAX_RATES[eco.taxLevel];
  let total = 0;
  for (const [id, wages] of Object.entries(eco.wagesToday)) {
    const payer = world.npcs[id];
    if (!payer?.alive) continue;
    const tax = Math.min(payer.purse, wages * rate);
    payer.purse -= tax;
    total += tax;
  }
  eco.wagesToday = {};
  if (total <= 0) return;
  const skimPct = collector.id === eco.cargos.tesoureiro ? eco.taxSkimPct : 0;
  const skim = total * skimPct;
  eco.treasuryReal += total - skim;
  eco.treasuryDeclared += total;
  addLedger(world, 'Impostos do dia', total, total - skim);
  if (skim > 0) pocket(world, collector, skim, 'dos impostos');
}

/** 06:00: paga o soldo. Sem soldo, a lealdade cai; abaixo de 20, o soldado deserta. */
export function payGuard(world: World): void {
  const eco = world.economy;
  let paid = 0;
  for (const s of Object.values(world.npcs)) {
    if (!s.alive || (s.role !== 'soldado' && s.id !== 'capitao_guarda')) continue;
    const loyalty = s.lealdadeRei ?? 60;
    if (eco.treasuryReal >= SOLDO) {
      eco.treasuryReal -= SOLDO;
      eco.treasuryDeclared -= SOLDO;
      paid += SOLDO;
      s.lealdadeRei = Math.min(100, loyalty + 5);
      continue;
    }
    s.lealdadeRei = loyalty - 15;
    if (s.lealdadeRei < DESERT_BELOW) {
      s.alive = false;
      onLeaveKingdom(world, s);
      s.task = null;
      emitEvent(world, { kind: 'desercao', actorId: s.id, pos: { ...s.pos }, visibility: 'publico', importance: 6, description: `${s.name} desertou da guarda` });
    }
  }
  if (paid > 0) addLedger(world, 'Soldo da guarda', -paid, -paid);
}
