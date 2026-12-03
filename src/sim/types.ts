import type { EconomyState } from './economy/types';
import type { GameMap } from './map';

export type { GameMap };

/** Id de NPC. O rei é 'rei' e não está em world.npcs. */
export type NpcId = string;
export type LocationId = string;

/** Posição em tiles (float). */
export interface Vec2 { x: number; y: number }

/** Traços de personalidade, 0..100. */
export interface Traits {
  lealdade: number;
  ganancia: number;
  ambicao: number;
  honestidade: number;
  coragem: number;
  compaixao: number;
  vaidade: number;
}

/** fome: 0 (saciado)..100; energia: 100 (descansado)..0. */
export interface Needs { fome: number; energia: number }

/** afinidade -100..100; demais 0..100. */
export interface Relation { afinidade: number; confianca: number; medo: number; romance: number }

export type MemorySource = 'vivido' | 'visto' | 'ouvido';

export interface MemoryEntry {
  id: string;
  timeMin: number;
  text: string;
  importance: number;
  source: MemorySource;
  fromNpcId?: NpcId;
  eventId?: string;
}

export interface PlannedAction { tipo: string; params: Record<string, string | number> }

export type TaskPhase = 'moving' | 'performing' | 'waiting';

export interface ActiveTask {
  action: PlannedAction;
  fromPlan: boolean;
  phase: TaskPhase;
  target: Vec2;
  remainingMs: number;
  elapsedMs: number;
}

export interface MindState {
  persona: string;
  bio: string;
  summary: string;
  currentThought: string;
  intention: string;
  plan: PlannedAction[];
  thinking: boolean;
  nextThinkAtMs: number;
  lastImportantTriggerMs: number;
}

export type NpcStatus = 'livre' | 'preso' | 'exilado' | 'executado';

export interface Npc {
  id: NpcId;
  name: string;
  age: number;
  role: string;
  home: LocationId;
  workplace: LocationId;
  pos: Vec2;
  traits: Traits;
  needs: Needs;
  purse: number;
  alive: boolean;
  memories: MemoryEntry[];
  relations: Record<NpcId, Relation>;
  task: ActiveTask | null;
  mind: MindState | null;
  /** Quando participou da última conversa (sim ms); usado no intervalo entre conversas. */
  lastConversationSimMs?: number;
  status: NpcStatus;
  /** 0..100 — satisfação com a vida no reino. */
  satisfacao: number;
  /** Só soldados e a capitã: lealdade ao rei (cai sem soldo). */
  lealdadeRei?: number;
  /** Desde quando está com fome em 100 (min de jogo). */
  starvingSinceMin?: number;
  /** Quando soube de alguém morrendo de fome (min de jogo). */
  heardStarvationAtMin?: number;
  /** Última memória de "Não havia comida" (evita spam). */
  lastNoFoodMemoryMin?: number;
  /** Última tentativa de comer que falhou (celeiro vazio). */
  lastFailedMealMin?: number;
  /** Última vez que pediu audiência (min de jogo). */
  lastAudienceMin?: number;
  /** Casa e ofício de antes de virar guarda-costas (voltam quando deixa o cargo). */
  prevHome?: LocationId;
  prevWorkplace?: LocationId;
  /** Última semente de ideia contra o rei (min de jogo). */
  lastSeedMin?: number;
  /** Quando foi solto da prisão (min de jogo). */
  releasedAtMin?: number;
  /** Quando o rei lhe tirou um cargo (min de jogo). */
  lostCargoMin?: number;
  sexo: 'f' | 'm';
  /** Pai oficial e mãe. */
  paiId?: NpcId;
  maeId?: NpcId;
  /** Pai verdadeiro, quando não é o oficial (só o observador vê). */
  paiVerdadeiroId?: NpcId;
  /** Grávida até quando (min de jogo) e de quem (o pai verdadeiro). */
  gravidaAteMin?: number;
  gravidaDeId?: NpcId;
  /** Quando nasceu (min de jogo), para quem nasceu na partida. */
  nasceuMin?: number;
}

export type Visibility = 'publico' | 'discreto' | 'secreto';

export interface WorldEvent {
  id: string;
  timeMin: number;
  kind: string;
  actorId: NpcId;
  targetId?: NpcId;
  pos: Vec2;
  visibility: Visibility;
  importance: number;
  description: string;
  /** Mentes avisadas por proclamação (reagem como se tivessem visto). */
  notified?: NpcId[];
}

export interface PendingConversation {
  id: string;
  aId: NpcId;
  bId: NpcId;
  objetivo: string;
  startedAtSimMs: number;
  /** Proposta secreta contra o rei (a IA da conversa decide a resposta de B). */
  proposta?: { tipo: 'conspiracao' | 'contrato' | 'namoro' | 'casamento' | 'caso'; valor?: number };
}

/** Balão de fala; aparece de `fromSimMs` (padrão: já) até `untilSimMs`. */
export interface SpeechBubble { npcId: NpcId; text: string; untilSimMs: number; fromSimMs?: number }

export interface Audience { id: string; npcId: NpcId; motivo: string; atMin: number; status: 'pendente' | 'recebida' | 'dispensada' | 'ignorada' }

export interface ChatLine { from: 'rei' | 'npc'; text: string; timeMin: number }

export interface ClockState { simMs: number; speed: 1 | 2 | 3; paused: boolean }

export interface World {
  clock: ClockState;
  map: GameMap;
  npcs: Record<NpcId, Npc>;
  events: WorldEvent[];
  pendingConversations: PendingConversation[];
  bubbles: SpeechBubble[];
  rngState: number;
  nextId: number;
  economy: EconomyState;
  /** Seed do mundo (o mapa desenhado depende dela). */
  seed: number;
  audiences: Audience[];
  /** Conversas do rei com cada súdito. */
  kingChats: Record<NpcId, ChatLine[]>;
  king: KingState;
  /** Conspirações contra o rei (verdade; só o observador vê). */
  conspiracies: Conspiracy[];
  /** Contratos para matar o rei (verdade; só o observador vê). */
  contracts: Contract[];
  /** Namoros e casamentos ativos. */
  couples: Couple[];
  /** Casos secretos (traição; só o observador vê). */
  affairs: Affair[];
  /** Casamentos arranjados pelo rei, esperando as respostas. */
  arrangements: Arrangement[];
}

export interface Arrangement {
  id: string;
  aId: NpcId;
  bId: NpcId;
  respostas: Partial<Record<NpcId, boolean>>;
  criadoMin: number;
  status: 'pendente' | 'feito' | 'recusado' | 'cancelado';
}

export interface Couple {
  id: string;
  aId: NpcId;
  bId: NpcId;
  estado: 'namorando' | 'casados';
  desdeMin: number;
  /** Arranjado pelo rei. */
  arranjado: boolean;
  /** Quem só fingiu aceitar (interesse; só o observador vê). */
  fingido?: NpcId;
}

export interface Affair { id: string; aId: NpcId; bId: NpcId; desdeMin: number; descoberto: boolean; fingido?: NpcId }

export interface Conspiracy { id: string; liderId: NpcId; membros: NpcId[]; criadaMin: number }

export interface Contract { id: string; contratanteId: NpcId; contratadoId: NpcId; valor: number; pago: number; criadoMin: number; veneno: boolean }

/** O rei: não é um NPC; anda só quando o jogador manda. */
export interface KingState {
  alive: boolean;
  pos: Vec2;
  destino: LocationId;
  deposedBy?: NpcId;
  killedBy?: NpcId;
  /** Quem tentou envenená-lo e falhou (só a investigação descobre). */
  poisonAttempts: NpcId[];
}
