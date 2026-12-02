import type { CallLog } from '../ai/gateway';
import type { ProviderId } from '../ai/types';
import type { NpcId, PlannedAction } from '../sim/types';

export interface ThoughtLog {
  id: number;
  timeLabel: string;
  npcId: NpcId;
  pensamento: string;
  intencao: string;
  acoes: PlannedAction[];
  dropped: string[];
  provider: ProviderId;
  model: string;
  /** 'ordem' quando é a decisão sobre uma ordem do rei. */
  kind?: 'ordem' | 'chat';
}

export interface ConversationLog {
  id: number;
  timeLabel: string;
  aId: NpcId;
  bId: NpcId;
  objetivo: string;
  falas: { npcId: NpcId; texto: string }[];
  resumo: string;
}

export interface ObserverError { id: number; timeLabel: string; npcId?: NpcId; message: string }

/** Tudo que o modo observador mostra. Guarda no máximo CAP itens de cada tipo. */
export class ObserverLog {
  static readonly CAP = 500;
  thoughts: ThoughtLog[] = [];
  calls: CallLog[] = [];
  conversations: ConversationLog[] = [];
  errors: ObserverError[] = [];
  private nextId = 1;
  private listeners = new Set<() => void>();

  addThought(t: Omit<ThoughtLog, 'id'>): void {
    this.push(this.thoughts, { ...t, id: this.nextId++ });
  }

  addCall(c: CallLog): void {
    this.push(this.calls, c);
  }

  addConversation(c: Omit<ConversationLog, 'id'>): void {
    this.push(this.conversations, { ...c, id: this.nextId++ });
  }

  addError(e: Omit<ObserverError, 'id'>): void {
    this.push(this.errors, { ...e, id: this.nextId++ });
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private push<T>(arr: T[], item: T): void {
    arr.push(item);
    if (arr.length > ObserverLog.CAP) arr.splice(0, arr.length - ObserverLog.CAP);
    for (const fn of this.listeners) fn();
  }
}
