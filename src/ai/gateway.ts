import { BudgetTracker } from './budget';
import { routeTask } from './router';
import {
  NoProviderError,
  ProviderError,
  SupersededError,
  TimeoutError,
  type ChatMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResult,
  type ProviderId,
  type TaskKind,
} from './types';

export interface GatewayConfig {
  mode: 'fake' | 'real';
  concurrency: Record<ProviderId, number>;
  cloudPerMinute: number;
  timeoutMs: number;
  budgetUsd: number;
}

export const DEFAULT_GATEWAY: Omit<GatewayConfig, 'mode' | 'budgetUsd'> = {
  concurrency: { local: 1, cloud: 4, fake: 4 },
  cloudPerMinute: 20,
  timeoutMs: 30_000,
};

export interface CallLog {
  id: number;
  kind: TaskKind;
  npcId?: string;
  provider: ProviderId | null;
  model: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  messages: ChatMessage[];
  response?: string;
  error?: string;
}

interface Pending {
  req: LlmRequest;
  provider: ProviderId;
  seq: number;
  resolve: (r: LlmResult) => void;
  reject: (e: unknown) => void;
}

const PROVIDERS: ProviderId[] = ['local', 'cloud', 'fake'];

export class AiGateway {
  readonly budget: BudgetTracker;
  onCall: ((log: CallLog) => void) | null = null;

  private queues: Record<ProviderId, Pending[]> = { local: [], cloud: [], fake: [] };
  private inFlight: Record<ProviderId, number> = { local: 0, cloud: 0, fake: 0 };
  private cloudStarts: number[] = [];
  private up: Record<ProviderId, boolean>;
  private seq = 0;
  private logId = 0;

  constructor(
    private providers: Partial<Record<ProviderId, LlmProvider>>,
    private cfg: GatewayConfig,
    private now: () => number = () => Date.now(),
  ) {
    this.budget = new BudgetTracker(cfg.budgetUsd);
    this.up = { local: !!providers.local, cloud: !!providers.cloud, fake: !!providers.fake || cfg.mode === 'fake' };
  }

  request(req: LlmRequest): Promise<LlmResult> {
    return new Promise<LlmResult>((resolve, reject) => {
      const provider = routeTask(req.kind, {
        mode: this.cfg.mode,
        localUp: this.up.local && !!this.providers.local,
        cloudUp: this.up.cloud && !!this.providers.cloud,
        budgetExceeded: this.budget.exceeded,
      });
      if (!provider || !this.providers[provider]) {
        const err = new NoProviderError('nenhum provedor de IA disponível');
        this.log(req, null, '', 0, undefined, err);
        reject(err);
        return;
      }
      if (req.dedupeKey) {
        for (const p of PROVIDERS) {
          const q = this.queues[p];
          const i = q.findIndex((x) => x.req.dedupeKey === req.dedupeKey);
          if (i >= 0) q.splice(i, 1)[0].reject(new SupersededError('substituído por um pedido mais novo'));
        }
      }
      const q = this.queues[provider];
      q.push({ req, provider, seq: this.seq++, resolve, reject });
      q.sort((a, b) => a.req.priority - b.req.priority || a.seq - b.seq);
      this.pump();
    });
  }

  pendingCount(p: ProviderId): number {
    return this.queues[p].length + this.inFlight[p];
  }

  setHealth(p: ProviderId, up: boolean): void {
    this.up[p] = up;
  }

  health(): { localUp: boolean; cloudUp: boolean } {
    return { localUp: this.up.local && !!this.providers.local, cloudUp: this.up.cloud && !!this.providers.cloud };
  }

  async pollHealth(): Promise<void> {
    await Promise.all(
      PROVIDERS.map(async (p) => {
        const prov = this.providers[p];
        if (prov) this.setHealth(p, await prov.healthCheck().catch(() => false));
      }),
    );
  }

  /** Inicia o que couber nos limites. Chamado também por um timer, para a janela da nuvem. */
  pump(): void {
    for (const p of PROVIDERS) {
      const q = this.queues[p];
      while (q.length && this.inFlight[p] < this.cfg.concurrency[p] && (p !== 'cloud' || this.cloudRateOk())) {
        this.start(q.shift()!);
      }
    }
  }

  private cloudRateOk(): boolean {
    const t = this.now();
    this.cloudStarts = this.cloudStarts.filter((s) => t - s < 60_000);
    return this.cloudStarts.length < this.cfg.cloudPerMinute;
  }

  private start(item: Pending): void {
    const provider = this.providers[item.provider]!;
    const model = item.req.modelOverride ?? provider.defaultModel;
    this.inFlight[item.provider]++;
    if (item.provider === 'cloud') this.cloudStarts.push(this.now());
    const t0 = this.now();
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, this.cfg.timeoutMs);

    provider
      .complete(item.req.messages, model, ac.signal)
      .then((res) => {
        const result: LlmResult = { ...res, provider: item.provider, latencyMs: this.now() - t0 };
        this.budget.add(res.costUsd);
        this.log(item.req, item.provider, res.model, result.latencyMs, result);
        item.resolve(result);
      })
      .catch((e: unknown) => {
        const err = timedOut ? new TimeoutError(`sem resposta em ${this.cfg.timeoutMs} ms`) : e;
        if (!timedOut && isDownError(item.provider, e)) this.setHealth(item.provider, false);
        this.log(item.req, item.provider, model, this.now() - t0, undefined, err);
        item.reject(err);
      })
      .finally(() => {
        clearTimeout(timer);
        this.inFlight[item.provider]--;
        this.pump();
      });
  }

  private log(req: LlmRequest, provider: ProviderId | null, model: string, latencyMs: number, res?: LlmResult, err?: unknown): void {
    this.onCall?.({
      id: ++this.logId,
      kind: req.kind,
      npcId: req.npcId,
      provider,
      model,
      latencyMs,
      tokensIn: res?.tokensIn ?? 0,
      tokensOut: res?.tokensOut ?? 0,
      costUsd: res?.costUsd ?? 0,
      messages: req.messages,
      response: res?.text,
      error: err === undefined ? undefined : err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    });
  }
}

/**
 * O provedor deve ser marcado fora do ar (até o próximo pollHealth)?
 * Local: erro de rede, 5xx ou 404 (modelo não baixado). Nuvem: 401/402/403 (chave inválida ou sem crédito).
 */
function isDownError(provider: ProviderId, e: unknown): boolean {
  const status = e instanceof ProviderError ? (e.status ?? 0) : null;
  if (provider === 'local') return status === null ? e instanceof TypeError : status >= 500 || status === 404;
  if (provider === 'cloud') return status === 401 || status === 402 || status === 403;
  return false;
}
