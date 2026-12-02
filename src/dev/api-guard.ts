/**
 * Proteção do servidor de desenvolvimento: só o próprio jogo pode usar as rotas /api
 * (que injetam a chave da OpenRouter). Impede que outro site aberto no navegador
 * gaste seus créditos mandando requisições para o localhost.
 */
export interface ApiRequestInfo {
  url: string;
  /** Cabeçalho Origin, se houver. */
  origin?: string;
  /** Cabeçalho Sec-Fetch-Site, se houver. */
  secFetchSite?: string;
  /** Cabeçalho Host (ex.: "localhost:5173"), se houver. */
  host?: string;
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function isApiRequestAllowed(req: ApiRequestInfo): boolean {
  if (!req.url.startsWith('/api/')) return true;
  if (req.secFetchSite && req.secFetchSite !== 'same-origin' && req.secFetchSite !== 'none') return false;
  if (req.origin !== undefined) {
    let origin: URL;
    try {
      origin = new URL(req.origin);
    } catch {
      return false; // inclui "null"
    }
    if (!LOCAL_HOSTNAMES.has(origin.hostname)) return false;
    if (req.host && origin.host !== req.host) return false;
  }
  return true;
}
