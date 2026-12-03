import type { NpcId } from '../types';

export type Season = 'primavera' | 'verao' | 'outono' | 'inverno';
export type CropId = 'trigo' | 'cevada' | 'nabo';
export type FarmState = 'vazia' | 'plantando' | 'crescendo' | 'pronta' | 'colhendo';

export interface Farm {
  state: FarmState;
  crop: CropId;
  nextCrop: CropId;
  growth: number;
  health: number;
  laborHours: number;
  lastHarvestCrop: CropId | null;
}

export type TaxLevel = 'baixo' | 'medio' | 'alto';
export type Cargo = 'tesoureiro' | 'lider_camponeses' | 'chanceler' | 'mestre_obras' | 'capitao' | 'espiao' | 'guarda_costas';
export type UnrestStage = 'calmo' | 'agitacao' | 'protesto' | 'revolta';
export type BuildingId = 'celeiro' | 'moinho' | 'deposito';

export interface Construction {
  id: BuildingId;
  progressHours: number;
  requiredHours: number;
  /** 0..1 — cai quando o responsável desvia dinheiro da obra. */
  effect: number;
  done: boolean;
}

export type CrisisId = 'seca' | 'praga' | 'geada' | 'ratos' | 'incendio' | 'inverno_rigoroso' | 'mercadores_atrasados';
export interface ActiveCrisis { id: CrisisId; untilMin: number }

export interface LedgerEntry { timeMin: number; descricao: string; declarado: number; real: number }

export type DecreeKind =
  | 'impostos'
  | 'cultura'
  | 'racionamento'
  | 'comprar_comida'
  | 'construir'
  | 'reprimir'
  | 'banquete'
  | 'investigar'
  | 'organizar_guarda'
  | 'recrutar'
  | 'escolher_guarda_costas';
export type Decree =
  | { kind: 'impostos'; level: TaxLevel }
  | { kind: 'cultura'; crop: CropId }
  | { kind: 'racionamento'; on: boolean }
  | { kind: 'comprar_comida'; verba: number }
  | { kind: 'construir'; building: BuildingId }
  | { kind: 'reprimir' }
  | { kind: 'banquete' }
  | { kind: 'investigar'; alvo: NpcId; nome: string }
  | { kind: 'organizar_guarda'; dia: number; noite: number }
  | { kind: 'recrutar'; quantidade: number }
  | { kind: 'escolher_guarda_costas' };

export type OrderMode = 'bem' | 'parcial' | 'fingir' | 'desviar';

export interface Order {
  id: string;
  decree: Decree;
  responsibleId: NpcId | null;
  issuedAtMin: number;
  status: 'aguardando' | 'executada' | 'sem_responsavel' | 'cancelada';
  mode?: OrderMode;
  skimPct?: number;
  relato?: string;
  pensamento?: string;
  /** Investigação: o espião contou a verdade? (só o observador vê) */
  verdade?: boolean;
  /** Investigação: os fatos reais encontrados. */
  fatos?: string[];
}

export interface Alert { timeMin: number; text: string }

export interface ScheduledEvent { atMin: number; kind: 'encontrado_morto' | 'ataque_contratado' | 'veneno_contratado'; npcId: NpcId }

export interface EconomyState {
  food: number;
  wood: number;
  treasuryReal: number;
  treasuryDeclared: number;
  farm: Farm;
  taxLevel: TaxLevel;
  taxLevelDeclared: TaxLevel;
  /** 0..1 — fração de cada cobrança que o cobrador embolsa. */
  taxSkimPct: number;
  rationing: boolean;
  rationAlternate: boolean;
  rationingDeclared: boolean;
  buildings: Partial<Record<BuildingId, Construction>>;
  crises: ActiveCrisis[];
  harshWinter: boolean;
  coldToday: boolean;
  stage: UnrestStage;
  stageChangedAtMin: number;
  lowSinceMin: number | null;
  revoltSinceMin: number | null;
  banquetUntilMin: number;
  banquetFactor: number;
  wagesToday: Record<NpcId, number>;
  deliveries: { arrivesAtMin: number; food: number }[];
  ledger: LedgerEntry[];
  orders: Order[];
  alerts: Alert[];
  scheduled: ScheduledEvent[];
  lastComplaintMin?: number;
  /** Quanto cada NPC já embolsou (verdade; só o observador vê). */
  skimmedBy: Record<NpcId, number>;
  /** Quem ocupa cada cargo da corte (o rei pode nomear e demitir). */
  cargos: Record<Cargo, NpcId | null>;
  lastHourTick: number;
  gameOver: { reason: string; timeMin: number } | null;
  /** Escala real da guarda do rei (quem não está aqui fica no quartel). */
  escala: Record<NpcId, 'dia' | 'noite'>;
  /** A escala que o rei acredita existir (o que a capitã relatou ou ele mesmo mandou). */
  escalaRelatada: Record<NpcId, 'dia' | 'noite'>;
  /** Último surto de desespero contra o rei (min de jogo). */
  lastSurtoMin?: number;
}
