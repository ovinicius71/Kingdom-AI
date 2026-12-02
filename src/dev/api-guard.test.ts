import { expect, test } from 'vitest';
import { isApiRequestAllowed } from './api-guard';

test('rotas que não são da IA passam sempre', () => {
  expect(isApiRequestAllowed({ url: '/src/main.ts', origin: 'https://malicioso.com', secFetchSite: 'cross-site' })).toBe(true);
});

test('o próprio jogo (mesma origem) pode chamar a IA', () => {
  expect(isApiRequestAllowed({ url: '/api/openrouter/chat/completions', origin: 'http://localhost:5173', secFetchSite: 'same-origin' })).toBe(true);
  expect(isApiRequestAllowed({ url: '/api/ollama/api/tags' })).toBe(true); // GET sem Origin
  expect(isApiRequestAllowed({ url: '/api/ollama/api/tags', origin: 'http://127.0.0.1:5173' })).toBe(true);
});

test('outro site não pode usar a chave pelo servidor local', () => {
  expect(isApiRequestAllowed({ url: '/api/openrouter/chat/completions', origin: 'https://malicioso.com', secFetchSite: 'cross-site' })).toBe(false);
  expect(isApiRequestAllowed({ url: '/api/openrouter/chat/completions', origin: 'https://malicioso.com' })).toBe(false);
  expect(isApiRequestAllowed({ url: '/api/openrouter/chat/completions', secFetchSite: 'cross-site' })).toBe(false);
});

test('outro app local em outra porta também é recusado', () => {
  expect(isApiRequestAllowed({ url: '/api/openrouter/chat/completions', origin: 'http://localhost:3000', secFetchSite: 'same-site' })).toBe(false);
});

test('origem "null" (iframe/arquivo) é recusada', () => {
  expect(isApiRequestAllowed({ url: '/api/openrouter/x', origin: 'null' })).toBe(false);
});

test('origem local precisa bater com o host do servidor', () => {
  expect(isApiRequestAllowed({ url: '/api/openrouter/x', origin: 'http://localhost:3000', host: 'localhost:5173' })).toBe(false);
  expect(isApiRequestAllowed({ url: '/api/openrouter/x', origin: 'http://localhost:5173', host: 'localhost:5173' })).toBe(true);
});
