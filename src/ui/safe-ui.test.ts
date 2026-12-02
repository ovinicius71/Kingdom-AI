import { expect, test } from 'vitest';
import { readMode, saveMode, setHtmlIfChanged } from './safe-ui';

test('modo salvo: lê, usa padrão e não quebra se o armazenamento falhar', () => {
  expect(readMode({ getItem: () => 'corte' })).toBe('corte');
  expect(readMode({ getItem: () => null })).toBe('telhados');
  expect(readMode({ getItem: () => 'qualquer' })).toBe('telhados');
  expect(readMode({ getItem: () => { throw new Error('SecurityError'); } })).toBe('telhados');
  expect(readMode(null)).toBe('telhados');
  expect(() => saveMode({ setItem: () => { throw new Error('bloqueado'); } }, 'corte')).not.toThrow();
});

test('só reescreve o HTML quando ele muda (não engole cliques)', () => {
  let writes = 0;
  let html = '';
  const el = { dataset: {} as Record<string, string>, get innerHTML() { return html; }, set innerHTML(v: string) { writes++; html = v; } };
  setHtmlIfChanged(el, '<li>a</li>');
  setHtmlIfChanged(el, '<li>a</li>');
  expect(writes).toBe(1);
  setHtmlIfChanged(el, '<li>b</li>');
  expect(writes).toBe(2);
});
