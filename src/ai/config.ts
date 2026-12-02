export type AiMode = 'fake' | 'real' | 'cloud';

export interface AiConfig {
  /** fake: respostas prontas; real: Ollama + OpenRouter; cloud: só OpenRouter. */
  mode: AiMode;
  localModel: string;
  cloudModel: string;
  cloudPriceIn: number;
  cloudPriceOut: number;
  budgetUsd: number;
  cloudPerMinute: number;
}

type Env = Record<string, string | boolean | undefined>;

const str = (v: unknown, d: string) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : d);
const num = (v: unknown, d: number) => {
  if (typeof v !== 'string' || v.trim() === '') return d;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : d;
};

export function readAiConfig(env: Env = import.meta.env as Env): AiConfig {
  return {
    mode: (['real', 'cloud'] as const).find((m) => m === str(env.VITE_AI_MODE, 'fake')) ?? 'fake',
    localModel: str(env.VITE_LOCAL_MODEL, 'qwen3:8b'),
    cloudModel: str(env.VITE_CLOUD_MODEL, ''),
    cloudPriceIn: num(env.VITE_CLOUD_PRICE_IN, 0.3),
    cloudPriceOut: num(env.VITE_CLOUD_PRICE_OUT, 1),
    budgetUsd: num(env.VITE_BUDGET_USD, 0.5),
    cloudPerMinute: num(env.VITE_CLOUD_PER_MINUTE, 20),
  };
}
