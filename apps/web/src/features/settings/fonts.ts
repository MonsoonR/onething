export const FONTS = [
  ['wenkai', '霞鹜文楷'], ['serif', '思源宋体'], ['sans', 'TikTok Sans'], ['system', '系统字体'],
] as const;
export type FontChoice = typeof FONTS[number][0];

const KEY = 'onething-font';

export function readFont(): FontChoice {
  try {
    const saved = globalThis.localStorage?.getItem(KEY);
    return FONTS.find(([key]) => key === saved)?.[0] ?? 'wenkai';
  } catch { return 'wenkai'; }
}

/** Font files are only fetched for the chosen font, and only the parts a page needs. */
export async function applyFont(font: FontChoice): Promise<void> {
  if (font === 'serif') await import('@fontsource/noto-serif-sc/500.css');
  // TikTok Sans has no Chinese glyphs, so Noto Sans SC draws those.
  if (font === 'sans') {
    await Promise.all([
      import('@fontsource-variable/tiktok-sans/wdth.css'), import('@fontsource/noto-sans-sc/400.css'),
    ]);
  }
  document.documentElement.dataset.font = font;
}

export async function chooseFont(font: FontChoice): Promise<void> {
  await applyFont(font);
  try { globalThis.localStorage?.setItem(KEY, font); } catch { /* Kept until reload. */ }
}
