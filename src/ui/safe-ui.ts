import type { BuildingMode } from '../art/layout';

export const MODE_KEY = 'reino.modo';

/** Lê o modo salvo sem quebrar se o navegador bloquear o armazenamento. */
export function readMode(storage: Pick<Storage, 'getItem'> | null | undefined): BuildingMode {
  try {
    return storage?.getItem(MODE_KEY) === 'corte' ? 'corte' : 'telhados';
  } catch {
    return 'telhados';
  }
}

export function saveMode(storage: Pick<Storage, 'setItem'> | null | undefined, mode: BuildingMode): void {
  try {
    storage?.setItem(MODE_KEY, mode);
  } catch {
    // armazenamento bloqueado: o modo só não fica salvo
  }
}

/** Só troca o HTML quando ele muda: redesenhar no meio de um clique faz o clique se perder. */
export function setHtmlIfChanged(el: { innerHTML: string; dataset: Record<string, string | undefined> }, html: string): void {
  if (el.dataset.html === html) return;
  el.dataset.html = html;
  el.innerHTML = html;
}

export type Shortcut = 'pause' | 'speed1' | 'speed2' | 'speed3' | 'observer' | 'kingdom' | 'mode' | 'people' | 'closePeople';

/**
 * Atalho do teclado para a tecla apertada. Com Ctrl, Cmd ou Alt a tecla é do navegador
 * (imprimir, recarregar…), não do jogo.
 */
export function shortcutAction(e: { key: string; code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }, peopleOpen: boolean, typing = false): Shortcut | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key === 'Escape') return peopleOpen ? 'closePeople' : null;
  if (typing) return null; // a letra é do campo de texto
  if (e.code === 'Space') return 'pause';
  if (e.key === '1' || e.key === '2' || e.key === '3') return `speed${e.key}` as Shortcut;
  const k = e.key.toLowerCase();
  if (k === 'o') return 'observer';
  if (k === 'r') return 'kingdom';
  if (k === 't') return 'mode';
  if (k === 'p') return 'people';
  return null;
}
