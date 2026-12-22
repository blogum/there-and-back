import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/routes/catalog';
import { cardColors, getScene, SCENE_CHOICES, sceneOf, type SceneId } from '../src/ui/scenes';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const mix = (top: number[], under: number[], alpha: number) => top.map((v, i) => v * alpha + under[i]! * (1 - alpha));
const white = [255, 255, 255];

describe('scenes', () => {
  it('gives every built-in route its own scenery', () => {
    for (const r of CATALOG) expect(sceneOf(r) === 'country', r.id).toBe(false);
  });

  it('falls back to countryside for unknown scenery', () => {
    const custom = { ...CATALOG[0]!, id: 'custom-1', category: 'custom' as const };
    expect(sceneOf(undefined)).toBe('country');
    expect(sceneOf(custom)).toBe('country');
    expect(sceneOf({ ...custom, scene: 'toString' })).toBe('country');
    expect(sceneOf({ ...custom, scene: SCENE_CHOICES[2]!.id })).toBe(SCENE_CHOICES[2]!.id);
  });

  it('keeps card text readable on every place, even over the faint skyline', () => {
    for (const [id, pair] of Object.entries(cardColors)) {
      for (const hex of pair) {
        const ground = mix(white, channels(hex), 0.05);
        expect(contrast(mix(white, ground, 0.9), ground), `${id} ${hex}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('draws without broken numbers', () => {
    for (const id of Object.keys(cardColors) as SceneId[]) {
      const s = getScene(id);
      const art = s.layers.map((l) => l.image).join('') + s.card;
      expect(art, id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});
