import { GAME_MS_PER_HOUR, gameMinutes, hourOfDay } from '../clock';
import { canRequestAudience, requestAudience } from '../audiences';
import { eatFromGranary } from '../economy/stock';
import { payWage } from '../economy/treasury';
import { emitEvent } from '../events';
import { adjustRelation, getRelation } from '../relations';
import { withRng } from '../rng';
import { hasRegicideMotive, resolveAttack } from '../regicide/attack';
import { hasCastleAccess, tryCoup, tryPoison } from '../regicide/coup';
import { kingInCastle } from '../regicide/king';
import { conspiracyOf } from '../regicide/plots';
import { onDuty } from '../regicide/guard';
import { onLeaveKingdom, coupleOf, partnerId, separate, spouseOf } from '../family/couples';
import { canRomance } from '../family/people';
import { courtingSeen } from '../family/jealousy';
import { canAskAffair, canAskDating, canAskMarriage } from '../family/romance';
import { isNight } from '../routine';
import type { Npc, NpcId, PendingConversation, Vec2, Visibility, World } from '../types';

export type ParamKind = 'npc' | 'location' | 'gold' | 'text';

export interface ParamSpec { name: string; kind: ParamKind; required: boolean; descricao: string }

export type Destination = { kind: 'pos'; pos: Vec2 } | { kind: 'npc'; id: NpcId } | { kind: 'rei' } | null;

export interface ActionDef {
  tipo: string;
  descricao: string;
  params: ParamSpec[];
  durationMs: number;
  /** true = ação de rotina (também disponível para a mente). */
  routine: boolean;
  /** Para onde ir antes de agir (null = age onde está). */
  destination(world: World, actor: Npc, params: Record<string, string | number>): Destination;
  /** Aplica o efeito ao fim de `performing`. */
  execute(world: World, actor: Npc, params: Record<string, string | number>): void;
  /** Se false, a ação nem aparece no catálogo do prompt e é rejeitada na validação. */
  available?(world: World, actor: Npc): boolean;
  /** Checagem extra depois dos parâmetros; devolve a mensagem de erro ou null. */
  validate?(world: World, actor: Npc, params: Record<string, string | number>): string | null;
  /** Se true ao fim da duração, repete mais um bloco de `durationMs`. */
  extendWhile?(world: World, actor: Npc): boolean;
  /** Vai até o rei (a posição dele é seguida enquanto anda). */
  targetsKing?: boolean;
  /** Enquanto faz a ação, se o rei se afasta além de ESCOLTA_RAIO, volta a segui-lo. */
  followsKing?: boolean;
}

const LOCAL: ParamSpec = { name: 'local', kind: 'location', required: true, descricao: 'id do local' };

/** Um ponto sorteado dentro do local (com margem), para os NPCs não se empilharem. */
const toLocation = (world: World, params: Record<string, string | number>): Destination => {
  const l = world.map.locations[String(params.local)];
  if (!l) return null;
  const r = l.rect;
  const pos = withRng(world, (rng) => ({ x: r.x + 0.5 + rng.next() * (r.w - 1), y: r.y + 0.5 + rng.next() * (r.h - 1) }));
  return { kind: 'pos', pos };
};

const routineDefs: ActionDef[] = [
  {
    tipo: 'ir_a',
    descricao: 'ir até um local (e ficar um tempo por lá)',
    params: [LOCAL],
    durationMs: GAME_MS_PER_HOUR / 2, // meia hora de jogo no lugar antes de decidir de novo
    routine: true,
    destination: (w, _a, p) => toLocation(w, p),
    execute: () => {},
  },
  {
    tipo: 'comer',
    descricao: 'comer do celeiro do reino (no mercado custa 1 de ouro; em casa é de graça)',
    params: [{ ...LOCAL, required: false }],
    durationMs: GAME_MS_PER_HOUR / 2, // meia hora de refeição
    routine: true,
    destination: (w, a, p) => toLocation(w, { local: p.local ?? a.home }),
    execute: (w, a, p) => {
      eatFromGranary(w, a, p.local === 'mercado');
    },
  },
  {
    tipo: 'descansar',
    descricao: 'descansar ou dormir em casa',
    params: [],
    durationMs: GAME_MS_PER_HOUR, // blocos de 1 hora de jogo (repete a noite toda)
    routine: true,
    destination: (w, a, p) => toLocation(w, { local: a.status === 'preso' ? 'prisao' : (p.local ?? a.home) }),
    execute: () => {},
    extendWhile: (w, a) => isNight(hourOfDay(w.clock)) && a.needs.energia < 100,
  },
  {
    tipo: 'escoltar',
    descricao: 'acompanhar e proteger o rei (guarda de serviço)',
    params: [],
    durationMs: GAME_MS_PER_HOUR / 4,
    routine: true,
    destination: () => ({ kind: 'rei' }),
    execute: () => {},
    available: (w, a) => onDuty(w, a),
    extendWhile: (w, a) => onDuty(w, a),
    targetsKing: true,
    followsKing: true,
  },
  {
    tipo: 'trabalhar',
    descricao: 'trabalhar no seu local de trabalho',
    params: [],
    durationMs: 2 * GAME_MS_PER_HOUR, // turno de 2 horas de jogo (paga um salário)
    routine: true,
    destination: (w, a) => toLocation(w, { local: a.workplace }),
    execute: (w, a) => payWage(w, a),
  },
];

/** Depois de uma conversa, os dois participantes esperam este tempo (sim ms; 3 min em 1x = 6 h de jogo) para puxar outra. */
export const CONVERSATION_COOLDOWN_MS = 180_000;

const ALVO: ParamSpec = { name: 'alvo', kind: 'npc', required: true, descricao: 'id da pessoa' };
const toTarget = (_w: World, _a: Npc, p: Record<string, string | number>): Destination => ({ kind: 'npc', id: String(p.alvo) });

function social(
  tipo: string,
  descricao: string,
  verbo: string,
  visibility: Visibility,
  importance: number,
  effect: (world: World, actor: Npc, target: Npc, params: Record<string, string | number>) => boolean | void,
  extra: Partial<ActionDef> = {},
): ActionDef {
  return {
    tipo,
    descricao,
    params: [ALVO],
    durationMs: 3000,
    routine: false,
    destination: toTarget,
    execute: (world, actor, params) => {
      const target = world.npcs[String(params.alvo)];
      if (!target?.alive) return;
      if (effect(world, actor, target, params) === false) return;
      emitEvent(world, {
        kind: tipo,
        actorId: actor.id,
        targetId: target.id,
        pos: { ...actor.pos },
        visibility,
        importance,
        description: `${actor.name} ${verbo} ${target.name}`,
      });
    },
    ...extra,
  };
}

/** Coragem e pouca honestidade para sequer cogitar matar alguém. */
const canAssassinate = (a: Npc) => a.traits.coragem >= 50 && a.traits.honestidade <= 50;
/** Ódio declarado, ou ambição grande contra alguém da corte de quem não gosta. */
function validVictim(a: Npc, t: Npc | undefined): boolean {
  if (!t?.alive || t.id === a.id) return false;
  const af = a.relations[t.id]?.afinidade ?? 0;
  // < −20: as relações iniciais são sorteadas entre −20 e 20, então ninguém começa apto
  return af <= -50 || (a.traits.ambicao >= 80 && t.mind !== null && af < -20);
}

const socialDefs: ActionDef[] = [
  social('elogiar', 'elogiar alguém', 'elogiou', 'publico', 2, (_w, a, t) => {
    adjustRelation(t, a.id, { afinidade: t.traits.vaidade > 60 ? 8 : 5 });
  }),
  social('insultar', 'insultar alguém', 'insultou', 'publico', 5, (_w, a, t) => {
    adjustRelation(t, a.id, { afinidade: -10, confianca: -5 });
  }),
  social(
    'dar_presente',
    'dar ouro de presente a alguém',
    'deu um presente a',
    'discreto',
    4,
    (_w, a, t, p) => {
      const valor = Number(p.valor);
      if (!(valor > 0) || a.purse < valor) return false;
      a.purse -= valor;
      t.purse += valor;
      adjustRelation(t, a.id, { afinidade: Math.min(15, Math.ceil(valor / 2)) });
    },
    {
      durationMs: 2000,
      params: [ALVO, { name: 'valor', kind: 'gold', required: true, descricao: 'quanto ouro dar' }],
      validate: (_w, a, p) => (a.purse >= Number(p.valor) ? null : `você só tem ${a.purse} de ouro`),
    },
  ),
  social('cortejar', 'cortejar alguém (flertar, demonstrar interesse amoroso)', 'cortejou', 'discreto', 4, (_w, a, t) => {
    if (getRelation(t, a.id).afinidade >= 20) adjustRelation(t, a.id, { romance: 10, afinidade: 5 });
    else adjustRelation(t, a.id, { afinidade: -5 });
    adjustRelation(a, t.id, { romance: 5 }); // quem corteja se envolve mais
    courtingSeen(_w, a, t);
  }),
  social('fazer_as_pazes', 'tentar fazer as pazes com alguém', 'fez as pazes com', 'publico', 3, (_w, a, t) => {
    adjustRelation(t, a.id, { afinidade: getRelation(t, a.id).confianca >= 20 ? 8 : 3 });
  }),
  {
    tipo: 'conversar_com',
    descricao: 'ir conversar com alguém sobre algo concreto (pedir, contar, combinar, sondar, resolver um conflito)',
    params: [ALVO, { name: 'objetivo', kind: 'text', required: true, descricao: 'o que você quer com a conversa' }],
    durationMs: 0,
    routine: false,
    destination: toTarget,
    available: (world, actor) => canTalk(world, actor),
    execute: (world, actor, params) => openConversation(world, actor, String(params.alvo), String(params.objetivo ?? '')),
  },
  {
    tipo: 'conspirar_com',
    descricao: 'chamar alguém em segredo para se juntar a você e derrubar o rei (traição: a pessoa pode recusar e te delatar)',
    params: [ALVO],
    durationMs: 0,
    routine: false,
    destination: toTarget,
    available: (w, a) => canTalk(w, a) && w.king.alive && !w.king.deposedBy && hasRegicideMotive(w, a),
    execute: (w, a, p) => {
      const t = w.npcs[String(p.alvo)];
      if (t) openConversation(w, a, t.id, `chamar ${t.name} para se juntar a você e derrubar o rei`, { tipo: 'conspiracao' });
    },
  },
  {
    tipo: 'contratar_assassino',
    descricao: 'oferecer ouro em segredo para alguém matar o rei (metade na hora, o resto depois)',
    params: [ALVO, { name: 'valor', kind: 'gold', required: true, descricao: 'quanto ouro oferecer no total' }],
    durationMs: 0,
    routine: false,
    destination: toTarget,
    available: (w, a) => canTalk(w, a) && w.king.alive && !w.king.deposedBy && hasRegicideMotive(w, a),
    validate: (_w, a, p) => (a.purse >= Math.ceil(Number(p.valor) / 2) ? null : `você precisa de ${Math.ceil(Number(p.valor) / 2)} de ouro para pagar a metade`),
    execute: (w, a, p) => {
      const t = w.npcs[String(p.alvo)];
      const valor = Number(p.valor);
      if (t) openConversation(w, a, t.id, `pagar ${valor} de ouro para ${t.name} matar o rei`, { tipo: 'contrato', valor });
    },
  },
];

const loveDefs: ActionDef[] = [
  {
    tipo: 'pedir_namoro',
    descricao: 'pedir alguém em namoro (a pessoa pode aceitar, recusar ou fingir)',
    params: [ALVO],
    durationMs: 0,
    routine: false,
    destination: toTarget,
    available: (w, a) => canTalk(w, a) && canRomance(a) && !coupleOf(w, a.id) && Object.values(w.npcs).some((t) => canAskDating(w, a, t)),
    validate: (w, a, p) => (canAskDating(w, a, w.npcs[String(p.alvo)]) ? null : 'vocês não estão livres ou não há atração suficiente'),
    execute: (w, a, p) => {
      const t = w.npcs[String(p.alvo)];
      if (t) openConversation(w, a, t.id, `pedir ${t.name} em namoro`, { tipo: 'namoro' });
    },
  },
  {
    tipo: 'pedir_em_casamento',
    descricao: 'pedir em casamento quem você namora',
    params: [ALVO],
    durationMs: 0,
    routine: false,
    destination: toTarget,
    available: (w, a) => {
      const c = coupleOf(w, a.id);
      return canTalk(w, a) && !!c && canAskMarriage(w, a, w.npcs[partnerId(c, a.id)]);
    },
    validate: (w, a, p) => (canAskMarriage(w, a, w.npcs[String(p.alvo)]) ? null : 'só dá para pedir em casamento quem você namora há pelo menos um dia'),
    execute: (w, a, p) => {
      const t = w.npcs[String(p.alvo)];
      if (t) openConversation(w, a, t.id, `pedir ${t.name} em casamento`, { tipo: 'casamento' });
    },
  },
  {
    tipo: 'terminar',
    descricao: 'terminar o namoro ou separar-se do cônjuge',
    params: [ALVO],
    durationMs: 1000,
    routine: false,
    destination: () => null,
    available: (w, a) => !!coupleOf(w, a.id),
    validate: (w, a, p) => {
      const c = coupleOf(w, a.id);
      return c && partnerId(c, a.id) === String(p.alvo) ? null : 'você não tem esse par';
    },
    execute: (w, a) => {
      const c = coupleOf(w, a.id);
      if (c) separate(w, c, a.id);
    },
  },
  {
    tipo: 'ter_um_caso',
    descricao: 'propor um caso escondido a alguém (traição; se o cônjuge descobrir, vem o ciúme)',
    params: [ALVO],
    durationMs: 0,
    routine: false,
    destination: toTarget,
    available: (w, a) => canTalk(w, a) && !!spouseOf(w, a.id) && Object.values(w.npcs).some((t) => canAskAffair(w, a, t)),
    validate: (w, a, p) => (canAskAffair(w, a, w.npcs[String(p.alvo)]) ? null : 'não há atração suficiente (ou é o seu cônjuge)'),
    execute: (w, a, p) => {
      const t = w.npcs[String(p.alvo)];
      if (t) openConversation(w, a, t.id, `propor um caso escondido a ${t.name}`, { tipo: 'caso' });
    },
  },
];

function canTalk(world: World, actor: Npc): boolean {
  return actor.lastConversationSimMs === undefined || world.clock.simMs - actor.lastConversationSimMs >= CONVERSATION_COOLDOWN_MS;
}

/** Abre uma conversa entre o ator (que fica esperando) e o alvo, que para o que fazia. */
function openConversation(world: World, actor: Npc, targetId: NpcId, objetivo: string, proposta?: PendingConversation['proposta']): void {
  const target = world.npcs[targetId];
  if (!target?.alive || !actor.task) return;
  if (target.task?.phase === 'waiting') return; // já está em outra conversa
  if (target.task?.fromPlan && target.mind) target.mind.plan.unshift(target.task.action);
  world.pendingConversations.push({ id: `c${world.nextId++}`, aId: actor.id, bId: target.id, objetivo, startedAtSimMs: world.clock.simMs, ...(proposta ? { proposta } : {}) });
  actor.lastConversationSimMs = world.clock.simMs;
  target.lastConversationSimMs = world.clock.simMs;
  actor.task.phase = 'waiting';
  actor.task.elapsedMs = 0;
  target.task = {
    action: { tipo: 'conversar_com', params: { alvo: actor.id, objetivo: '' } },
    fromPlan: false,
    phase: 'waiting',
    target: { ...actor.pos },
    remainingMs: 0,
    elapsedMs: 0,
  };
}

const assassinar: ActionDef = {
  tipo: 'assassinar',
  descricao: 'matar alguém em segredo (traição: se for descoberto, a punição é a morte)',
  params: [ALVO],
  durationMs: 2000,
  routine: false,
  destination: toTarget,
  available: (w, a) => canAssassinate(a) && Object.values(w.npcs).some((t) => validVictim(a, t)),
  validate: (w, a, p) => (validVictim(a, w.npcs[String(p.alvo)]) ? null : 'você não tem motivo para matar essa pessoa'),
  execute: (w, a, p) => {
    const t = w.npcs[String(p.alvo)];
    if (!t?.alive) return;
    t.alive = false;
    onLeaveKingdom(w, t);
    t.task = null;
    emitEvent(w, { kind: 'assassinato', actorId: a.id, targetId: t.id, pos: { ...t.pos }, visibility: 'discreto', importance: 10, description: `${a.name} matou ${t.name}` });
    w.economy.scheduled.push({ atMin: gameMinutes(w.clock) + 60, kind: 'encontrado_morto', npcId: t.id });
  },
};

const pedirAudiencia: ActionDef = {
  tipo: 'pedir_audiencia',
  descricao:
    'pedir uma audiência ao rei (para pedir, reclamar, avisar, delatar ou pedir clemência); em "motivo" escreva o que você diz ao rei ao chegar, em primeira pessoa e falando com ele (ex.: "Majestade, venho saber por que prenderam o Barão Aldric"), não uma anotação para si',
  params: [{ name: 'motivo', kind: 'text', required: true, descricao: 'o que você quer falar com o rei' }],
  durationMs: 1000,
  routine: false,
  destination: () => null,
  available: (w, a) => canRequestAudience(w, a),
  execute: (w, a, p) => requestAudience(w, a, String(p.motivo ?? '')),
};

const atacarRei: ActionDef = {
  tipo: 'atacar_rei',
  descricao: 'atacar o rei para matá-lo (traição: se a guarda te barrar, prisão ou morte)',
  params: [],
  durationMs: 2000,
  routine: false,
  destination: () => ({ kind: 'rei' }),
  targetsKing: true,
  available: (w, a) => w.king.alive && !w.king.deposedBy && hasRegicideMotive(w, a),
  execute: (w, a) => {
    resolveAttack(w, a);
  },
};

const envenenarRei: ActionDef = {
  tipo: 'envenenar_rei',
  descricao: 'pôr veneno na comida do rei (só no castelo; se falhar, ninguém sabe que foi você)',
  params: [],
  durationMs: 3000,
  routine: false,
  destination: (w) => toLocation(w, { local: 'sala_do_trono' }),
  available: (w, a) =>
    w.king.alive && !w.king.deposedBy && kingInCastle(w) && hasCastleAccess(w, a) && hasRegicideMotive(w, a) && !w.king.poisonAttempts.includes(a.id),
  execute: (w, a) => {
    tryPoison(w, a);
  },
};

const tentarGolpe: ActionDef = {
  tipo: 'tentar_golpe',
  descricao: 'liderar sua conspiração para tomar o trono (vai até o rei; se a guarda for mais forte, todos por perto vão presos)',
  params: [],
  durationMs: 2000,
  routine: false,
  destination: () => ({ kind: 'rei' }),
  targetsKing: true,
  available: (w, a) => {
    const c = conspiracyOf(w, a.id);
    return w.king.alive && !w.king.deposedBy && c?.liderId === a.id && c.membros.some((id) => w.npcs[id]?.alive);
  },
  execute: (w, a) => {
    tryCoup(w, a);
  },
};

export const ACTIONS: Record<string, ActionDef> = Object.fromEntries([...routineDefs, ...socialDefs, ...loveDefs, assassinar, pedirAudiencia, atacarRei, envenenarRei, tentarGolpe].map((d) => [d.tipo, d]));
