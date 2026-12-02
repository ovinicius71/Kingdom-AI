import { afterEach, expect, test, vi } from 'vitest';
import { readAiConfig } from './config';
import { defaultFakeResponder, FakeProvider } from './providers/fake';
import { OllamaProvider } from './providers/ollama';
import { OpenRouterProvider } from './providers/openrouter';
import type { ChatMessage } from './types';

function mockFetch(body: unknown, status = 200) {
  const rec = { lastUrl: '', lastBody: undefined as unknown, lastInit: undefined as RequestInit | undefined };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      rec.lastUrl = url;
      rec.lastInit = init;
      rec.lastBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      return new Response(JSON.stringify(body), { status });
    }),
  );
  return rec;
}

afterEach(() => vi.unstubAllGlobals());

const msgs: ChatMessage[] = [{ role: 'user', content: 'oi' }];
const sig = () => new AbortController().signal;

test('ollama: corpo e leitura', async () => {
  const f = mockFetch({ message: { content: '{"a":1}' }, prompt_eval_count: 100, eval_count: 20 });
  const r = await new OllamaProvider('/api/ollama', 'qwen3:8b').complete(msgs, 'qwen3:8b', sig());
  expect(f.lastUrl).toBe('/api/ollama/api/chat');
  expect(f.lastInit?.method).toBe('POST');
  expect(f.lastBody).toMatchObject({ model: 'qwen3:8b', stream: false, format: 'json', think: false, messages: msgs });
  expect(r).toEqual({ text: '{"a":1}', model: 'qwen3:8b', tokensIn: 100, tokensOut: 20, costUsd: 0 });
});

test('ollama: status 500 vira ProviderError', async () => {
  mockFetch({ error: 'x' }, 500);
  await expect(new OllamaProvider('/api/ollama', 'm').complete(msgs, 'm', sig())).rejects.toMatchObject({ name: 'ProviderError', status: 500 });
});

test('openrouter: corpo e usage.cost quando existe', async () => {
  const f = mockFetch({ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 1000, completion_tokens: 100, cost: 0.0042 } });
  const r = await new OpenRouterProvider('/api/openrouter', 'm', 0.3, 1).complete(msgs, 'outro', sig());
  expect(f.lastUrl).toBe('/api/openrouter/chat/completions');
  expect(f.lastBody).toMatchObject({ model: 'outro', response_format: { type: 'json_object' }, usage: { include: true } });
  expect(r).toEqual({ text: 'x', model: 'outro', tokensIn: 1000, tokensOut: 100, costUsd: 0.0042 });
});

test('openrouter: sem usage.cost calcula pela tabela', async () => {
  mockFetch({ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 } });
  const r = await new OpenRouterProvider('/api/openrouter', 'm', 0.3, 1.0).complete(msgs, 'm', sig());
  expect(r.costUsd).toBeCloseTo(1.3);
});

test('openrouter: 429 vira ProviderError com status', async () => {
  mockFetch({}, 429);
  await expect(new OpenRouterProvider('/api/openrouter', 'm', 0, 0).complete(msgs, 'm', sig())).rejects.toMatchObject({ status: 429 });
});

test('openrouter: healthCheck depende de ter modelo, sem rede', async () => {
  const f = vi.fn();
  vi.stubGlobal('fetch', f);
  expect(await new OpenRouterProvider('/api/openrouter', 'm', 0, 0).healthCheck()).toBe(true);
  expect(await new OpenRouterProvider('/api/openrouter', '', 0, 0).healthCheck()).toBe(false);
  expect(f).not.toHaveBeenCalled();
});

test('ollama fora do ar: healthCheck false', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fail')));
  expect(await new OllamaProvider('/api/ollama', 'm').healthCheck()).toBe(false);
});

test('ollama de pé: healthCheck usa /api/tags', async () => {
  const f = mockFetch({ models: [{ name: 'm' }] });
  expect(await new OllamaProvider('/api/ollama', 'm').healthCheck()).toBe(true);
  expect(f.lastUrl).toBe('/api/ollama/api/tags');
});

test('fake: decisão parseável e alvo tirado do prompt, ignorando o rei', () => {
  for (let i = 0; i < 30; i++) {
    const out = JSON.parse(defaultFakeResponder([{ role: 'system', content: 'x' }, { role: 'user', content: '- rei: o Rei\n- padeira: Mirela, padeira' }]));
    expect(out.acoes.length).toBeGreaterThan(0);
    for (const a of out.acoes) if (a.alvo !== undefined) expect(a.alvo).toBe('padeira');
  }
});

test('fake: modos conversa e resumo', () => {
  const conv = JSON.parse(defaultFakeResponder([{ role: 'system', content: 'MODO: conversa' }]));
  expect(conv.falas.length).toBeGreaterThan(0);
  expect(conv.resultado.a).toBeDefined();
  expect(JSON.parse(defaultFakeResponder([{ role: 'system', content: 'MODO: resumo' }])).resumo).toContain('(falso)');
});

test('fake provider respeita o abort', async () => {
  const p = new FakeProvider(() => '{}', 1000);
  const ac = new AbortController();
  const pr = p.complete(msgs, 'fake', ac.signal);
  ac.abort();
  await expect(pr).rejects.toThrow();
});

test('config: padrões', () => {
  expect(readAiConfig({})).toEqual({ mode: 'fake', localModel: 'qwen3:8b', cloudModel: '', cloudPriceIn: 0.3, cloudPriceOut: 1, budgetUsd: 0.5, cloudPerMinute: 20 });
  expect(readAiConfig({ VITE_AI_MODE: 'real', VITE_BUDGET_USD: '2' })).toMatchObject({ mode: 'real', budgetUsd: 2 });
});

test('ollama: healthCheck false quando o modelo não foi baixado', async () => {
  mockFetch({ models: [{ name: 'llama3.1:8b' }] });
  expect(await new OllamaProvider('/api/ollama', 'qwen3:8b').healthCheck()).toBe(false);
  mockFetch({ models: [{ name: 'qwen3:8b' }] });
  expect(await new OllamaProvider('/api/ollama', 'qwen3:8b').healthCheck()).toBe(true);
  mockFetch({ models: [{ name: 'qwen3:latest' }] });
  expect(await new OllamaProvider('/api/ollama', 'qwen3').healthCheck()).toBe(true);
});

test('config: modo só nuvem e limite por minuto', () => {
  expect(readAiConfig({ VITE_AI_MODE: 'cloud' }).mode).toBe('cloud');
  expect(readAiConfig({}).cloudPerMinute).toBe(20);
  expect(readAiConfig({ VITE_CLOUD_PER_MINUTE: '60' }).cloudPerMinute).toBe(60);
});

test('openrouter: pede o provedor mais barato que aceite todos os parâmetros', async () => {
  const f = mockFetch({ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } });
  await new OpenRouterProvider('/api/openrouter', 'm', 0, 0).complete(msgs, 'm', sig());
  expect(f.lastBody).toMatchObject({ provider: { sort: 'price', require_parameters: true } });
});
