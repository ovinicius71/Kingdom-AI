export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export type TaskKind = 'think' | 'think_important' | 'conversation' | 'summary' | 'king_chat' | 'order' | 'high_risk';
export type ProviderId = 'local' | 'cloud' | 'fake';

export interface LlmRequest {
  kind: TaskKind;
  priority: 1 | 2 | 3;
  messages: ChatMessage[];
  dedupeKey?: string;
  npcId?: string;
  modelOverride?: string;
}

export interface ProviderResult { text: string; model: string; tokensIn: number; tokensOut: number; costUsd: number }
export interface LlmResult extends ProviderResult { provider: ProviderId; latencyMs: number }

export interface LlmProvider {
  id: ProviderId;
  defaultModel: string;
  complete(messages: ChatMessage[], model: string, signal: AbortSignal): Promise<ProviderResult>;
  healthCheck(): Promise<boolean>;
}

export class ProviderError extends Error {
  override name = 'ProviderError';
  constructor(msg: string, public status?: number) {
    super(msg);
  }
}

export class TimeoutError extends Error {
  override name = 'TimeoutError';
}

export class SupersededError extends Error {
  override name = 'SupersededError';
}

export class NoProviderError extends Error {
  override name = 'NoProviderError';
}
