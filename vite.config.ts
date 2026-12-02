import { defineConfig, loadEnv, type Plugin } from 'vite';
import { isApiRequestAllowed } from './src/dev/api-guard';

/** Recusa chamadas às rotas /api que não venham do próprio jogo (protege a chave da OpenRouter). */
function apiGuard(): Plugin {
  return {
    name: 'reino-api-guard',
    configureServer(server) {
      // registrado aqui (e não no retorno) roda antes dos middlewares internos, incluindo o proxy
      server.middlewares.use((req, res, next) => {
        const header = (name: string) => {
          const v = req.headers[name];
          return Array.isArray(v) ? v[0] : v;
        };
        const allowed = isApiRequestAllowed({
          url: req.url ?? '',
          origin: header('origin'),
          secFetchSite: header('sec-fetch-site'),
          host: header('host'),
        });
        if (allowed) return next();
        res.statusCode = 403;
        res.end('Requisição recusada: só o próprio jogo pode usar /api.');
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [apiGuard()],
    server: {
      proxy: {
        '/api/ollama': {
          target: env.OLLAMA_URL || 'http://localhost:11434',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/ollama/, ''),
        },
        '/api/openrouter': {
          target: 'https://openrouter.ai/api/v1',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/openrouter/, ''),
          headers: { Authorization: 'Bearer ' + (env.OPENROUTER_API_KEY ?? '') },
        },
      },
    },
  };
});
