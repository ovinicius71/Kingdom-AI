import { ProviderError, type ChatMessage, type LlmProvider, type ProviderResult } from '../types';

export class OllamaProvider implements LlmProvider {
  readonly id = 'local' as const;

  constructor(
    private baseUrl = '/api/ollama',
    public defaultModel: string,
  ) {}

  async complete(messages: ChatMessage[], model: string, signal: AbortSignal): Promise<ProviderResult> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false, format: 'json', think: false, options: { temperature: 0.9 } }),
      signal,
    });
    if (!res.ok) throw new ProviderError(`Ollama respondeu ${res.status}`, res.status);
    const data = await res.json();
    return {
      text: String(data?.message?.content ?? ''),
      model,
      tokensIn: Number(data?.prompt_eval_count ?? 0),
      tokensOut: Number(data?.eval_count ?? 0),
      costUsd: 0,
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`);
      return res.ok;
    } catch {
      return false;
    }
  }
}
