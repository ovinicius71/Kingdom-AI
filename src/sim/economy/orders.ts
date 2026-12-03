import { gameMinutes } from '../clock';
import { addMemory } from '../memory';
import { adjustRelation } from '../relations';
import type { Npc, NpcId, World } from '../types';
import { addAlert } from './alerts';
import { BUILDINGS, startConstruction } from './buildings';
import { seasonOf } from './calendar';
import { crisisActive } from './crises';
import { repress } from './satisfaction';
import { pocket, spend } from './treasury';
import { appoint, proclaim } from '../royal';
import { buildShifts, enlist, recruitable } from '../regicide/guard-orders';
import type { Cargo, Decree, DecreeKind, Order, OrderMode, TaxLevel } from './types';

export const CARGO_NAMES: Record<Cargo, string> = {
  tesoureiro: 'tesoureiro real',
  lider_camponeses: 'líder dos camponeses',
  chanceler: 'chanceler',
  mestre_obras: 'mestre de obras',
  capitao: 'capitão da guarda',
  espiao: 'espião-mor',
  guarda_costas: 'guarda-costas do rei',
};

/** Qual cargo executa cada tipo de decreto. */
export const DECREE_CARGO: Record<DecreeKind, Cargo> = {
  impostos: 'tesoureiro',
  comprar_comida: 'tesoureiro',
  cultura: 'lider_camponeses',
  racionamento: 'chanceler',
  banquete: 'chanceler',
  construir: 'mestre_obras',
  reprimir: 'capitao',
  investigar: 'espiao',
  organizar_guarda: 'capitao',
  recrutar: 'capitao',
  escolher_guarda_costas: 'capitao',
};

/** Vivo e livre (nem preso, nem exilado, nem executado). */
export function isFree(n: Npc | null | undefined): n is Npc {
  return !!n && n.alive && n.status === 'livre';
}

export function cargosOf(world: World, npcId: NpcId): Cargo[] {
  const c = world.economy.cargos;
  return (Object.keys(c) as Cargo[]).filter((k) => c[k] === npcId);
}

export const BANQUET_FOOD = 40;
export const BANQUET_GOLD = 60;
export const BANQUET_MIN = 2 * 1440;
export const DELIVERY_MIN = 12 * 60;
export const DELIVERY_LATE_MIN = 36 * 60;
export const MAX_ORDERS = 50;
/** Custo de cada recruta (fora o soldo diário). */
export const RECRUTA_OURO = 15;

/** Quem ocupa o cargo (vivo e livre); senão o chanceler (vivo e livre); senão ninguém. */
export function responsibleFor(world: World, kind: DecreeKind): Npc | null {
  const c = world.economy.cargos;
  const holder = c[DECREE_CARGO[kind]];
  const titular = holder ? world.npcs[holder] : undefined;
  if (isFree(titular)) return titular;
  const chanceler = c.chanceler ? world.npcs[c.chanceler] : undefined;
  return isFree(chanceler) ? chanceler : null;
}

export function foodPrice(world: World): number {
  if (seasonOf(world) !== 'inverno') return 2;
  return crisisActive(world, 'mercadores_atrasados') ? 5 : 4;
}

const TAX_NAMES: Record<TaxLevel, string> = { baixo: 'baixos', medio: 'médios', alto: 'altos' };
const CROP_NAMES = { trigo: 'trigo', cevada: 'cevada', nabo: 'nabo' } as const;

export function describeDecree(d: Decree): string {
  switch (d.kind) {
    case 'impostos':
      return `Impostos ${TAX_NAMES[d.level]}`;
    case 'cultura':
      return `Plantar ${CROP_NAMES[d.crop]} no próximo plantio`;
    case 'racionamento':
      return d.on ? 'Racionar a comida' : 'Acabar com o racionamento';
    case 'comprar_comida':
      return `Comprar comida (${d.verba} de ouro)`;
    case 'construir':
      return `Construir ${BUILDINGS[d.building].nome}`;
    case 'reprimir':
      return 'Reprimir os protestos';
    case 'banquete':
      return 'Dar um banquete';
    case 'investigar':
      return `Investigar ${d.nome}`;
    case 'organizar_guarda':
      return `Organizar a guarda do rei (${d.dia} de dia, ${d.noite} de noite)`;
    case 'recrutar':
      return `Recrutar ${d.quantidade} ${d.quantidade === 1 ? 'soldado' : 'soldados'}`;
    case 'escolher_guarda_costas':
      return 'Escolher um guarda-costas para o rei';
  }
}

/** Erro em pt-BR se o rei (com o que ele sabe) não pode pagar ou fazer isto; senão null. */
/** Decretos anunciados ao reino (investigar e as ordens internas da guarda ficam em segredo). */
export const PUBLIC_DECREES: DecreeKind[] = ['impostos', 'cultura', 'racionamento', 'comprar_comida', 'construir', 'reprimir', 'banquete', 'recrutar'];

/** Kinds em que um decreto novo substitui o anterior ainda sem resposta. */
const SUPERSEDES: DecreeKind[] = ['impostos', 'racionamento', 'cultura', 'organizar_guarda'];

/** O que as ordens ainda sem resposta já comprometeram (ouro, madeira, comida). */
function pendingCosts(world: World): { gold: number; wood: number; food: number } {
  const c = { gold: 0, wood: 0, food: 0 };
  for (const o of world.economy.orders) {
    if (o.status !== 'aguardando') continue;
    const d = o.decree;
    if (d.kind === 'comprar_comida') c.gold += d.verba;
    if (d.kind === 'construir') {
      c.gold += BUILDINGS[d.building].ouro;
      c.wood += BUILDINGS[d.building].madeira;
    }
    if (d.kind === 'banquete') {
      c.gold += BANQUET_GOLD;
      c.food += BANQUET_FOOD;
    }
    if (d.kind === 'recrutar') c.gold += RECRUTA_OURO * d.quantidade;
  }
  return c;
}

/** Ouro do tesouro declarado que ainda não foi comprometido por ordens sem resposta. */
export function freeDeclaredGold(world: World): number {
  return world.economy.treasuryDeclared - pendingCosts(world).gold;
}

function decreeError(world: World, d: Decree): string | null {
  const eco = world.economy;
  const pend = pendingCosts(world);
  const gold = eco.treasuryDeclared - pend.gold;
  const wood = eco.wood - pend.wood;
  const food = eco.food - pend.food;
  if (d.kind === 'comprar_comida') {
    if (!Number.isFinite(d.verba) || d.verba <= 0) return 'Informe uma verba maior que zero.';
    if (gold < d.verba) return `O tesouro não tem ${d.verba} de ouro livre (contando as ordens ainda não cumpridas).`;
  }
  if (d.kind === 'construir') {
    const def = BUILDINGS[d.building];
    const ordered = eco.orders.some((o) => o.status === 'aguardando' && o.decree.kind === 'construir' && o.decree.building === d.building);
    if (eco.buildings[d.building] || ordered) return `${def.nome} já existe, está em obra ou já foi mandado construir.`;
    if (gold < def.ouro) return `Falta ouro: ${def.nome} custa ${def.ouro}.`;
    if (wood < def.madeira) return `Falta madeira: ${def.nome} precisa de ${def.madeira}.`;
  }
  if (d.kind === 'investigar' && !world.npcs[d.alvo]?.alive) return 'Não dá para investigar quem não está no reino.';
  if (d.kind === 'recrutar') {
    if (!Number.isInteger(d.quantidade) || d.quantidade < 1 || d.quantidade > 3) return 'Recrute de 1 a 3 soldados por vez.';
    if (gold < RECRUTA_OURO * d.quantidade) return `Falta ouro: cada recruta custa ${RECRUTA_OURO}.`;
  }
  if (d.kind === 'organizar_guarda') {
    const ok = (v: number) => Number.isInteger(v) && v >= 0 && v <= 4;
    if (!ok(d.dia) || !ok(d.noite)) return 'Cada turno tem de 0 a 4 guardas.';
  }
  if (d.kind === 'banquete') {
    if (food < BANQUET_FOOD) return `Falta comida: o banquete gasta ${BANQUET_FOOD}.`;
    if (gold < BANQUET_GOLD) return `Falta ouro: o banquete custa ${BANQUET_GOLD}.`;
  }
  return null;
}

export function issueDecree(world: World, d: Decree): { ok: true; order: Order } | { ok: false; error: string } {
  const error = decreeError(world, d);
  if (error) return { ok: false, error };
  const eco = world.economy;
  const resp = responsibleFor(world, d.kind);
  const order: Order = {
    id: `o${world.nextId++}`,
    decree: d,
    responsibleId: resp?.id ?? null,
    issuedAtMin: gameMinutes(world.clock),
    status: resp ? 'aguardando' : 'sem_responsavel',
  };
  if (SUPERSEDES.includes(d.kind)) {
    for (const o of eco.orders) if (o.status === 'aguardando' && o.decree.kind === d.kind) o.status = 'cancelada';
  }
  if (d.kind === 'impostos') eco.taxLevelDeclared = d.level;
  if (d.kind === 'racionamento') eco.rationingDeclared = d.on;
  eco.orders.push(order);
  if (eco.orders.length > MAX_ORDERS) eco.orders.splice(0, eco.orders.length - MAX_ORDERS);
  if (!resp) addAlert(world, `Ninguém para executar: ${describeDecree(d)}`);
  if (PUBLIC_DECREES.includes(d.kind)) proclaim(world, 'decreto', `O rei decretou: ${describeDecree(d)}`, 5);
  return { ok: true, order };
}

/** Ordens aguardando cujo responsável morreu passam para o substituto (ou ficam sem responsável). */
export function reassignOrphanOrders(world: World): void {
  for (const o of world.economy.orders) {
    if (o.status !== 'aguardando') continue;
    if (o.responsibleId && isFree(world.npcs[o.responsibleId])) continue;
    const r = responsibleFor(world, o.decree.kind);
    if (r) o.responsibleId = r.id;
    else {
      o.responsibleId = null;
      o.status = 'sem_responsavel';
      addAlert(world, `Ninguém para executar: ${describeDecree(o.decree)}`);
    }
  }
}

const LEVELS: TaxLevel[] = ['baixo', 'medio', 'alto'];
function partialLevel(from: TaxLevel, to: TaxLevel): TaxLevel {
  return Math.abs(LEVELS.indexOf(from) - LEVELS.indexOf(to)) > 1 ? 'medio' : to;
}

export interface OrderDecision {
  modo: OrderMode;
  percentual: number;
  relato: string;
  pensamento: string;
  /** organizar_guarda: ids dos guardas na ordem (primeiro os do dia). */
  escolhidos?: string[];
  /** escolher_guarda_costas: id de quem a capitã escolheu. */
  escolhido?: string | null;
}

/** Aplica como o responsável decidiu executar a ordem (a IA só escolhe o modo e o percentual). */
export function applyOrderDecision(world: World, order: Order, dec: OrderDecision): void {
  if (order.status !== 'aguardando') return; // substituída, já executada ou sem responsável
  const eco = world.economy;
  const resp = order.responsibleId ? world.npcs[order.responsibleId] : undefined;
  const modo = dec.modo;
  const p = Math.max(0, Math.min(100, dec.percentual)) / 100;
  const d = order.decree;
  const now = gameMinutes(world.clock);
  let effectiveMode: OrderMode = modo;

  switch (d.kind) {
    case 'organizar_guarda': {
      const pedido = buildShifts(world, d.dia, d.noite, dec.escolhidos ?? []);
      eco.escalaRelatada = { ...pedido };
      if (modo === 'bem') eco.escala = pedido;
      else if (modo !== 'fingir') eco.escala = buildShifts(world, Math.floor(d.dia / 2), Math.floor(d.noite / 2), dec.escolhidos ?? []);
      break;
    }
    case 'recrutar': {
      const total = RECRUTA_OURO * d.quantidade;
      const n = modo === 'bem' ? d.quantidade : modo === 'parcial' ? Math.floor(d.quantidade / 2) : modo === 'desviar' ? Math.floor(d.quantidade * (1 - p)) : 0;
      const real = modo === 'fingir' ? 0 : modo === 'parcial' ? RECRUTA_OURO * n : total;
      if (!spend(world, `Recrutas (${d.quantidade})`, total, real)) {
        addAlert(world, 'O tesouro não tinha ouro para os recrutas');
        break;
      }
      if (modo === 'desviar' && resp) pocket(world, resp, total * p, 'do recrutamento');
      recruitable(world).slice(0, n).forEach(enlist);
      break;
    }
    case 'escolher_guarda_costas': {
      const id = dec.escolhido ?? '';
      if (modo === 'fingir' || !world.npcs[id] || !appoint(world, id, 'guarda_costas').ok) effectiveMode = 'fingir';
      break;
    }
    case 'impostos':
      if (modo === 'bem') Object.assign(eco, { taxLevel: d.level, taxSkimPct: 0 });
      else if (modo === 'parcial') Object.assign(eco, { taxLevel: partialLevel(eco.taxLevel, d.level), taxSkimPct: 0 });
      else if (modo === 'desviar') Object.assign(eco, { taxLevel: d.level, taxSkimPct: p });
      break;
    case 'cultura':
      if (modo === 'bem' || modo === 'parcial') eco.farm.nextCrop = d.crop;
      break;
    case 'racionamento':
      if (modo === 'bem') Object.assign(eco, { rationing: d.on, rationAlternate: false });
      else if (modo === 'parcial') Object.assign(eco, { rationing: d.on, rationAlternate: d.on });
      break;
    case 'comprar_comida': {
      const price = foodPrice(world);
      const delay = crisisActive(world, 'mercadores_atrasados') ? DELIVERY_LATE_MIN : DELIVERY_MIN;
      const real = modo === 'bem' || modo === 'desviar' ? d.verba : modo === 'parcial' ? d.verba / 2 : 0;
      if (!spend(world, 'Compra de comida', d.verba, real)) {
        addAlert(world, 'O tesouro não tinha ouro para a compra de comida');
        break;
      }
      const bought = modo === 'bem' ? d.verba : modo === 'parcial' ? d.verba / 2 : modo === 'desviar' ? d.verba * (1 - p) : 0;
      if (modo === 'desviar' && resp) pocket(world, resp, d.verba * p, 'da compra de comida');
      const food = Math.floor(bought / price);
      if (food > 0) eco.deliveries.push({ arrivesAtMin: now + delay, food });
      break;
    }
    case 'construir': {
      const def = BUILDINGS[d.building];
      if (modo === 'fingir') {
        spend(world, `Obra: ${def.nome}`, def.ouro, 0);
        break;
      }
      if (!spend(world, `Obra: ${def.nome}`, def.ouro, def.ouro)) {
        addAlert(world, `O tesouro não tinha ouro para ${def.nome}`);
        break;
      }
      if (modo === 'desviar' && resp) pocket(world, resp, def.ouro * p, `da obra (${def.nome})`);
      startConstruction(world, d.building, modo === 'desviar' ? 1 - p : 1, modo === 'parcial' ? 2 : 1);
      break;
    }
    case 'reprimir':
      if (modo === 'bem') repress(world, 1);
      else if (modo === 'parcial') repress(world, 0.5);
      break;
    case 'banquete':
      if (modo === 'fingir') break;
      if (!spend(world, 'Banquete', BANQUET_GOLD, BANQUET_GOLD)) {
        addAlert(world, 'O tesouro não tinha ouro para o banquete');
        break;
      }
      eco.food = Math.max(0, eco.food - BANQUET_FOOD);
      eco.banquetUntilMin = now + BANQUET_MIN;
      eco.banquetFactor = modo === 'parcial' ? 0.5 : 1;
      if (modo === 'desviar' && resp) pocket(world, resp, BANQUET_GOLD * p, 'do banquete');
      for (const n of Object.values(world.npcs)) if (n.alive && n.mind) adjustRelation(n, 'rei', { afinidade: 5 * eco.banquetFactor });
      break;
  }

  Object.assign(order, { status: 'executada', mode: effectiveMode, skimPct: effectiveMode === 'desviar' ? p * 100 : 0, relato: dec.relato, pensamento: dec.pensamento });
}

/** O que a simulação sabe de verdade sobre alguém (o espião descobre isto). */
export function investigationFacts(world: World, alvoId: NpcId): string[] {
  const facts: string[] = [];
  const skim = world.economy.skimmedBy[alvoId] ?? 0;
  if (skim > 0) facts.push(`Desviou ${Math.round(skim)} de ouro`);
  for (const e of world.events) {
    if (e.kind === 'assassinato' && e.actorId === alvoId && e.targetId) facts.push(`Matou ${world.npcs[e.targetId]?.name ?? e.targetId}`);
  }
  const nome = (id: NpcId) => world.npcs[id]?.name ?? id;
  const c = world.conspiracies.find((x) => x.liderId === alvoId || x.membros.includes(alvoId));
  if (c) facts.push(`Conspira contra o rei com ${[c.liderId, ...c.membros].filter((id) => id !== alvoId).map(nome).join(', ')}`);
  for (const t of world.contracts) {
    if (t.contratanteId === alvoId) facts.push(`Contratou ${nome(t.contratadoId)} para matar o rei`);
    if (t.contratadoId === alvoId) facts.push(`Foi contratado por ${nome(t.contratanteId)} para matar o rei`);
  }
  if (world.king.poisonAttempts.includes(alvoId)) facts.push('Tentou envenenar o rei');
  return facts.length ? facts : ['Nada de suspeito'];
}

/** Conclui uma investigação com o que o espião decidiu contar. */
export function applyInvestigation(world: World, order: Order, d: { pensamento: string; relato: string; verdade: boolean }): void {
  if (order.status !== 'aguardando' || order.decree.kind !== 'investigar') return;
  const fatos = investigationFacts(world, order.decree.alvo);
  const spy = order.responsibleId ? world.npcs[order.responsibleId] : undefined;
  if (spy?.alive) {
    addMemory(world, spy, { timeMin: gameMinutes(world.clock), text: `Investiguei ${order.decree.nome}: ${fatos.join('; ')}`, importance: 7, source: 'vivido' });
  }
  Object.assign(order, { status: 'executada', mode: d.verdade ? 'bem' : 'fingir', skimPct: 0, relato: d.relato, pensamento: d.pensamento, verdade: d.verdade, fatos });
}

/** Uma hora: entregas de comida que chegaram vão para o celeiro. */
export function hourlyDeliveries(world: World): void {
  const eco = world.economy;
  const now = gameMinutes(world.clock);
  const due = eco.deliveries.filter((d) => d.arrivesAtMin <= now);
  if (!due.length) return;
  eco.deliveries = eco.deliveries.filter((d) => d.arrivesAtMin > now);
  const food = due.reduce((a, d) => a + d.food, 0);
  eco.food += food;
  addAlert(world, `Chegou a comida comprada: +${food}`);
}
