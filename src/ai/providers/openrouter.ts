import { ProviderError, type ChatMessage, type LlmProvider, type ProviderResult } from '../types';

export class OpenRouterProvider implements LlmProvider {
  readonly id = 'cloud' as const;

  constructor(
    private baseUrl = '/api/openrouter',
    public defaultModel: string,
    private priceIn: number,
    private priceOut: number,
  ) {}

  async complete(messages: ChatMessage[], model: string, signal: AbortSignal): Promise<ProviderResult> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, response_format: { type: 'json_object' }, usage: { include: true }, temperature: 0.9, provider: { sort: 'price', require_parameters: true } }),
      signal,
    });
    if (!res.ok) throw new ProviderError(`OpenRouter respondeu ${res.status}`, res.status);
    const data = await res.json();
    const tokensIn = Number(data?.usage?.prompt_tokens ?? 0);
    const tokensOut = Number(data?.usage?.completion_tokens ?? 0);
    const cost = data?.usage?.cost;
    return {
      text: String(data?.choices?.[0]?.message?.content ?? ''),
      model,
      tokensIn,
      tokensOut,
      costUsd: typeof cost === 'number' ? cost : (tokensIn * this.priceIn + tokensOut * this.priceOut) / 1e6,
    };
  }

  /** Sem chamada de rede: a nuvem está "de pé" se houver modelo configurado. */
  async healthCheck(): Promise<boolean> {
    return this.defaultModel.trim() !== '';
  }
}
