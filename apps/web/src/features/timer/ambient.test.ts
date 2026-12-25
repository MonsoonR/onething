import { expect, it } from 'vitest';
import { between, mixGain, noiseLoop, readAmbience, SCENES, sceneAt, sceneName, wordFor } from './ambient';

it('reads a saved mix, including one sound from the first version', () => {
  const readAmbient = (raw: string | null) => readAmbience(raw).mix;
  expect(readAmbient('{"rain":0.3,"waves":0.8}')).toEqual({ rain: 0.3, waves: 0.8 });
  expect(readAmbient('{"kind":"rain","volume":0.3}')).toEqual({ rain: 0.3 });
  expect(readAmbient('{"kind":"off","volume":0.3}')).toEqual({});
  expect(readAmbient('{"other":1,"white":9,"brown":"loud"}')).toEqual({ white: 1 });
  expect(readAmbient(null)).toEqual({});
  expect(readAmbient('broken')).toEqual({});
});

it('selects local scenes at hour boundaries and recognises a manually changed mix', () => {
  expect([0, 5, 6, 11, 12, 17, 18, 23].map(sceneAt)).toEqual(
    ['营火夜', '营火夜', '海岸', '海岸', '窗边雨', '窗边雨', '营火夜', '营火夜']);
  for (const [label, mix] of Object.entries(SCENES)) expect(sceneName(mix)).toBe(label);
  expect(sceneName({ ...SCENES.海岸, wind: 0.45 })).toBeUndefined();
});

it('keeps mute and the master level separate from weather strength and reserves headroom', () => {
  const settings = { mix: SCENES.海岸, volume: 0.32, muted: false, automatic: true };
  expect(readAmbience(JSON.stringify(settings))).toEqual(settings);
  expect(mixGain(settings)).toBe(0.32);
  expect(mixGain({ ...settings, muted: true })).toBe(0);
  expect(mixGain({ ...settings, mix: { fire: 1, rain: 1, white: 1, waves: 1 } })).toBe(0.16);
  expect(readAmbience('{"volume":-1,"muted":"false","mix":{"rain":4}}')).toEqual({
    mix: { rain: 1 }, volume: 0.75, automatic: false, muted: false,
  });
});

it('makes noise that neither clips nor jumps where it loops', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const color of ['white', 'brown'] as const) {
    const loop = noiseLoop(8_000, color, random);
    expect(loop.reduce((max, value) => Math.max(max, Math.abs(value)), 0)).toBeLessThan(1);
    if (color === 'brown') {
      const step = loop.reduce((max, value, index) =>
        index ? Math.max(max, Math.abs(value - loop[index - 1]!)) : 0, 0);
      expect(Math.abs(loop[0]! - loop[loop.length - 1]!)).toBeLessThanOrEqual(step);
    }
  }
});

it('names how strong the weather is, and lets layers in gradually', () => {
  expect([0.05, 0.4, 0.6, 1].map((volume) => wordFor('fire', volume))).toEqual(['余烬', '小火', '旺火', '大火']);
  const grows = between(0.4, 0.8);
  expect([0, 0.4, 0.6, 0.8, 1].map(grows).map((value) => Number(value.toFixed(2)))).toEqual([0, 0, 0.5, 1, 1]);
});
