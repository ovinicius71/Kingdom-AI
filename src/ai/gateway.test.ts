import { expect, test } from 'vitest';
import { AiGateway, DEFAULT_GATEWAY, type CallLog, type GatewayConfig } from './gateway';
import { ProviderError, SupersededError, TimeoutError, NoProviderError, type ChatMessage, type LlmProvider, type LlmRequest, type ProviderId, type ProviderResult } from './types';

/** Provedor controlado pelo teste: cada chamada fica pendente até resolver/rejeitar. */
class Manual implements LlmProvider {
  calls: { label: string; resolve: (r: ProviderResult) => void; reject: (e: unknown) => void }[] = [];
  constructor(public id: ProviderId, public defaultModel = 'm') {}
  complete(messages: ChatMessage[], model: string, signal: AbortSignal): Promise<ProviderResult> {
    return new Promise((resolve, reject) => {
      this.calls.push({ label: messages[0].content, resolve, reject });
      signal.addEventListener('abort', () => reject(new DOMException('abort', 'AbortError')));
    }).then((r) => ({ ...(r as ProviderResult), model }));
  }
  async healthCheck() {
    return true;
  }
  ok(i: number, costUsd = 0) {
    this.calls[i].resolve({ text: 'ok', model: '', tokensIn: 1, tokensOut: 1, costUsd });
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const cfg = (over: Partial<GatewayConfig> = {}): GatewayConfig => ({ ...DEFAULT_GATEWAY, mode: 'real', budgetUsd: 0.5, ...over });
const req = (label: string, over: Partial<LlmRequest> = {}): LlmRequest => ({ kind: 'think', priority: 3, messages: [{ role: 'user', content: label }], ...over });

test('prioridade 1 passa na frente da 3 com concorrência 1', async () => {
  const local = new Manual('local');
  const gw = new AiGateway({ local }, cfg());
  const all = [gw.request(req('bloqueio')), gw.request(req('a')), gw.request(req('b')), gw.request(req('c', { priority: 1 }))];
  await flush();
  expect(local.calls.map((c) => c.label)).toEqual(['bloqueio']);
  expect(gw.pendingCount('local')).toBe(4);
  for (let i = 0; i < 4; i++) {
    local.ok(i);
    await flush();
  }
  await Promise.all(all);
  expect(local.calls.map((c) => c.label)).toEqual(['bloqueio', 'c', 'a', 'b']);
  expect(gw.pendingCount('local')).toBe(0);
});

test('dedupeKey substitui pedido na fila', async () => {
  const local = new Manual('local');
  const gw = new AiGateway({ local }, cfg());
  const blocker = gw.request(req('bloqueio'));
  const p1 = gw.request(req('velho', { dedupeKey: 'think:a' }));
  const p2 = gw.request(req('novo', { dedupeKey: 'think:a' }));
  await expect(p1).rejects.toBeInstanceOf(SupersededError);
  local.ok(0);
  await flush();
  local.ok(1);
  await expect(p2).resolves.toBeDefined();
  await blocker;
  expect(local.calls.map((c) => c.label)).toEqual(['bloqueio', 'novo']);
});

test('timeout', async () => {
  const local = new Manual('local');
  const gw = new AiGateway({ local }, cfg({ timeoutMs: 30 }));
  await expect(gw.request(req('x'))).rejects.toBeInstanceOf(TimeoutError);
  expect(gw.pendingCount('local')).toBe(0);
});

test('local cai → marca fora do ar e think vai para nuvem', async () => {
  const local = new Manual('local');
  const cloud = new Manual('cloud');
  const gw = new AiGateway({ local, cloud }, cfg());
  const p = gw.request(req('x'));
  await flush();
  local.calls[0].reject(new TypeError('Failed to fetch'));
  await expect(p).rejects.toThrow();
  expect(gw.health().localUp).toBe(false);
  const p2 = gw.request(req('y'));
  await flush();
  cloud.ok(0);
  expect((await p2).provider).toBe('cloud');
});

test('erro 5xx do local também marca fora do ar; 4xx não', async () => {
  const local = new Manual('local');
  const gw = new AiGateway({ local }, cfg());
  const p = gw.request(req('x'));
  await flush();
  local.calls[0].reject(new ProviderError('bad', 400));
  await expect(p).rejects.toThrow();
  expect(gw.health().localUp).toBe(true);
  const p2 = gw.request(req('y'));
  await flush();
  local.calls[1].reject(new ProviderError('down', 502));
  await expect(p2).rejects.toThrow();
  expect(gw.health().localUp).toBe(false);
});

test('sem provedor disponível → NoProviderError e log', async () => {
  const logs: CallLog[] = [];
  const gw = new AiGateway({}, cfg());
  gw.onCall = (l) => logs.push(l);
  await expect(gw.request(req('x'))).rejects.toBeInstanceOf(NoProviderError);
  expect(logs[0]).toMatchObject({ provider: null, error: expect.any(String) });
});

test('rate limit da nuvem: 21º espera a janela', async () => {
  let now = 0;
  const cloud = new Manual('cloud');
  const gw = new AiGateway({ cloud }, cfg({ concurrency: { local: 1, cloud: 100, fake: 1 } }), () => now);
  const ps = Array.from({ length: 21 }, (_, i) => gw.request(req(`p${i}`, { kind: 'order', priority: 2 })));
  await flush();
  expect(cloud.calls).toHaveLength(20);
  now = 59_999;
  gw.pump();
  expect(cloud.calls).toHaveLength(20);
  now = 60_001;
  gw.pump();
  expect(cloud.calls).toHaveLength(21);
  cloud.calls.forEach((_, i) => cloud.ok(i));
  await Promise.all(ps);
});

test('custo soma no orçamento e onCall recebe log', async () => {
  const cloud = new Manual('cloud', 'modelo-nuvem');
  const gw = new AiGateway({ cloud }, cfg());
  const logs: CallLog[] = [];
  gw.onCall = (l) => logs.push(l);
  const p = gw.request(req('x', { kind: 'order', npcId: 'aldric' }));
  await flush();
  cloud.ok(0, 0.01);
  const r = await p;
  expect(r).toMatchObject({ provider: 'cloud', model: 'modelo-nuvem', costUsd: 0.01 });
  expect(gw.budget.spentUsd).toBeCloseTo(0.01);
  expect(logs[0]).toMatchObject({ provider: 'cloud', costUsd: 0.01, npcId: 'aldric', kind: 'order', response: 'ok' });
});

test('orçamento estourado manda pedido de nuvem para o local', async () => {
  const local = new Manual('local');
  const cloud = new Manual('cloud');
  const gw = new AiGateway({ local, cloud }, cfg({ budgetUsd: 0.01 }));
  gw.budget.add(0.02);
  const p = gw.request(req('x', { kind: 'order' }));
  await flush();
  expect(cloud.calls).toHaveLength(0);
  local.ok(0);
  expect((await p).provider).toBe('local');
});

test('modelOverride é respeitado', async () => {
  const local = new Manual('local');
  const gw = new AiGateway({ local }, cfg());
  const p = gw.request(req('x', { modelOverride: 'outro' }));
  await flush();
  local.ok(0);
  expect((await p).model).toBe('outro');
});

test('pollHealth atualiza o estado', async () => {
  const local = new Manual('local');
  local.healthCheck = async () => false;
  const gw = new AiGateway({ local }, cfg());
  await gw.pollHealth();
  expect(gw.health().localUp).toBe(false);
  local.healthCheck = async () => true;
  await gw.pollHealth();
  expect(gw.health().localUp).toBe(true);
});

test('nuvem com chave inválida ou sem crédito (401/402/403) fica fora do ar', async () => {
  for (const status of [401, 402, 403]) {
    const cloud = new Manual('cloud');
    const gw = new AiGateway({ cloud }, cfg());
    const p = gw.request(req('x', { kind: 'order' }));
    await flush();
    cloud.calls[0].reject(new ProviderError('nope', status));
    await expect(p).rejects.toThrow();
    expect(gw.health().cloudUp).toBe(false);
  }
});

test('modelo local inexistente (404) marca o local fora do ar', async () => {
  const local = new Manual('local');
  const gw = new AiGateway({ local }, cfg());
  const p = gw.request(req('x'));
  await flush();
  local.calls[0].reject(new ProviderError('model not found', 404));
  await expect(p).rejects.toThrow();
  expect(gw.health().localUp).toBe(false);
});

test('só nuvem: pensamentos de rotina vão para a nuvem', async () => {
  const cloud = new Manual('cloud');
  const gw = new AiGateway({ cloud }, cfg());
  const p = gw.request(req('x'));
  await flush();
  cloud.ok(0);
  expect((await p).provider).toBe('cloud');
});
