import type { ChatMessage, LlmProvider, ProviderResult } from '../types';

const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Respostas plausíveis sem LLM, para desenvolver e testar. */
export function defaultFakeResponder(messages: ChatMessage[]): string {
  const system = [...messages].reverse().find((m) => m.role === 'system')?.content ?? '';
  if (system.includes('MODO: conversa')) {
    return JSON.stringify({
      falas: [
        { quem: 'a', texto: '(falso) Bom dia! Tem um minuto?' },
        { quem: 'b', texto: '(falso) Para você, sempre.' },
      ],
      resultado: {
        a: { afinidade: 2, confianca: 1, romance: 0, memoria: '(falso) Conversamos um pouco.', compartilhou: [] },
        b: { afinidade: 2, confianca: 1, romance: 0, memoria: '(falso) Conversamos um pouco.', compartilhou: [] },
      },
      resumo: '(falso) Uma conversa amigável.',
      ...(messages.some((m) => m.content.includes('"resposta_b"'))
        ? { resposta_b: ((r) => (r < 0.5 ? 'recusou' : r < 0.8 ? 'aceitou' : 'fingiu_aceitar'))(Math.random()) }
        : {}),
    });
  }
  if (system.includes('MODO: chat')) {
    const last = messages.filter((m) => m.role === 'user').at(-1)?.content.split('## O rei diz agora').at(-1) ?? '';
    const ordem = /comprar comida/i.test(last) ? { tipo: 'comprar_comida', verba: 100 } : null;
    return JSON.stringify({ fala: ordem ? '(falso) Vou providenciar a compra, majestade.' : '(falso) Como quiser, majestade.', pensamento: '(falso) O que será que ele quer?', memoria: '(falso) Conversei com o rei.', afinidade_rei: 1, promessa: null, ordem });
  }
  if (system.includes('MODO: investigacao')) {
    const verdade = Math.random() < 0.6;
    return JSON.stringify({ pensamento: '(falso) Vejamos o que convém contar.', relato_ao_rei: verdade ? '(falso) Contei tudo o que descobri.' : '(falso) Nada de suspeito, majestade.', contou_a_verdade: verdade });
  }
  if (system.includes('MODO: ordem')) {
    const r = Math.random();
    const modo = r < 0.7 ? 'bem' : r < 0.9 ? 'desviar' : 'fingir';
    const user = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
    const ids = [...user.matchAll(/^- ([a-z_0-9]+): /gm)].map((m) => m[1]);
    return JSON.stringify({ pensamento: '(falso) Vou ver o que dá para fazer.', modo, percentual_desviado: modo === 'desviar' ? 30 : 0, relato_ao_rei: '(falso) Feito, majestade.', escolhidos: ids, escolhido: ids[0] ?? null });
  }
  if (system.includes('MODO: casamento_arranjado')) {
    const aceita = Math.random() < 0.7;
    return JSON.stringify({ aceita, pensamento: '(falso) Pesei o que o rei quer.', fala: aceita ? '(falso) Como quiser, majestade.' : '(falso) Perdoe, majestade, não posso.' });
  }
  if (system.includes('MODO: resumo')) return JSON.stringify({ resumo: '(falso) Dias comuns no reino.' });

  const user = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');
  const ids = [...user.matchAll(/^- ([a-z_0-9]+): /gm)].map((m) => m[1]).filter((id) => id !== 'rei');
  const options: Record<string, unknown>[] = [
    { tipo: 'ir_a', local: pick(['praca', 'taverna', 'mercado']) },
    { tipo: 'descansar' },
  ];
  if (ids.length) {
    options.push({ tipo: 'elogiar', alvo: pick(ids) });
    if (user.includes('- conversar_com(')) options.push({ tipo: 'conversar_com', alvo: pick(ids), objetivo: 'saber as novidades' });
  }
  return JSON.stringify({
    pensamento: '(falso) Vou seguir meu dia e ver no que dá.',
    intencao: '(falso) passar o tempo',
    acoes: [pick(options)],
  });
}

export class FakeProvider implements LlmProvider {
  readonly id = 'fake' as const;
  readonly defaultModel = 'fake';

  constructor(
    private responder: (messages: ChatMessage[]) => string = defaultFakeResponder,
    private latencyMs = 50,
  ) {}

  complete(messages: ChatMessage[], model: string, signal: AbortSignal): Promise<ProviderResult> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        try {
          resolve({ text: this.responder(messages), model, tokensIn: 0, tokensOut: 0, costUsd: 0 });
        } catch (e) {
          reject(e);
        }
      }, this.latencyMs);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new DOMException('abortado', 'AbortError'));
      });
    });
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }
}
