import { expect, test } from 'vitest';
import { readMode, saveMode, setHtmlIfChanged, shortcutAction } from './safe-ui';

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

test('atalhos: tecla simples vira ação; com Ctrl/Cmd/Alt fica para o navegador; Esc fecha o menu aberto', () => {
  const k = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({ key, code: key === ' ' ? 'Space' : `Key${key.toUpperCase()}`, ctrlKey: false, metaKey: false, altKey: false, ...mods });
  expect(shortcutAction(k('p'), false)).toBe('people');
  expect(shortcutAction(k('P'), false)).toBe('people');
  expect(shortcutAction(k('p', { ctrlKey: true }), false)).toBeNull();
  expect(shortcutAction(k('r', { metaKey: true }), false)).toBeNull();
  expect(shortcutAction(k('o', { altKey: true }), false)).toBeNull();
  expect(shortcutAction(k('Escape'), true)).toBe('closePeople');
  expect(shortcutAction(k('Escape'), false)).toBeNull();
  expect(shortcutAction(k(' '), false)).toBe('pause');
  expect(shortcutAction(k('2'), false)).toBe('speed2');
  expect(shortcutAction(k('t'), false)).toBe('mode');
  expect(shortcutAction(k('x'), false)).toBeNull();
});

test('atalhos com o foco num campo de texto: letras ficam no campo, mas Esc ainda fecha o menu', () => {
  const k = (key: string) => ({ key, code: `Key${key.toUpperCase()}`, ctrlKey: false, metaKey: false, altKey: false });
  expect(shortcutAction(k('p'), true, true)).toBeNull();
  expect(shortcutAction(k('Escape'), true, true)).toBe('closePeople');
});
