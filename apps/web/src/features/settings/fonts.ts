export const FONTS = [
  ['system', '系统默认'], ['serif', '宋体'], ['wenkai', '手写体'],
] as const;
export type FontChoice = typeof FONTS[number][0];

const KEY = 'onething-font';

export function readFont(): FontChoice {
  try {
    const saved = globalThis.localStorage?.getItem(KEY);
    if (saved === 'sans') return 'system';
    return FONTS.find(([key]) => key === saved)?.[0] ?? 'wenkai';
  } catch { return 'wenkai'; }
}

/** Font files are only fetched for the chosen font, and only the parts a page needs. */
export async function applyFont(font: FontChoice): Promise<void> {
  if (font === 'serif') await import('@fontsource/noto-serif-sc/500.css');
  document.documentElement.dataset.font = font;
}

export async function chooseFont(font: FontChoice): Promise<void> {
  await applyFont(font);
  try { globalThis.localStorage?.setItem(KEY, font); } catch { /* Kept until reload. */ }
}
