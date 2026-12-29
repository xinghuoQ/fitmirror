import { describe, expect, it } from 'vitest';
import {
  analyzeOutfitHarmony,
  deltaE,
  extractDominantColors,
  hexToRgb,
  isNeutralColor,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
} from './colorHarmony';
import type { GarmentItem } from '@/types/wardrobe';

function makeGarment(id: string, dominantColor: string, category: GarmentItem['category'] = 'top'): GarmentItem {
  return {
    id,
    name: id,
    category,
    silhouette: 'tee',
    imageUrl: 'data:image/png;base64,',
    dominantColor,
    tags: ['极简'],
    season: '四季',
    createdAt: 1,
  };
}

describe('colorHarmony', () => {
  it('converts hex to rgb and back accurately', () => {
    const rgb = hexToRgb('#C4654A');
    expect(rgb).toEqual({ r: 196, g: 101, b: 74 });
    expect(rgbToHex(rgb)).toBe('#C4654A');
  });

  it('handles shorthand 3-digit hex and invalid hex fallback', () => {
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('not-a-color')).toEqual({ r: 128, g: 128, b: 128 });
  });

  it('converts rgb to hsl and lab with expected perceptual distance', () => {
    const hslRed = rgbToHsl({ r: 255, g: 0, b: 0 });
    expect(hslRed.h).toBeCloseTo(0, 1);
    expect(hslRed.s).toBeCloseTo(100, 1);
    expect(hslRed.l).toBeCloseTo(50, 1);

    const whiteLab = rgbToLab({ r: 255, g: 255, b: 255 });
    const nearWhiteLab = rgbToLab({ r: 250, g: 249, b: 247 });
    const blackLab = rgbToLab({ r: 10, g: 10, b: 10 });

    expect(deltaE(whiteLab, nearWhiteLab)).toBeLessThan(5);
    expect(deltaE(whiteLab, blackLab)).toBeGreaterThan(80);
  });

  it('classifies neutral vs chromatic colors properly', () => {
    expect(isNeutralColor('#FFFFFF')).toBe(true);
    expect(isNeutralColor('#1A1A1A')).toBe(true);
    expect(isNeutralColor('#E8E1D5')).toBe(true);
    expect(isNeutralColor('#C4654A')).toBe(false);
    expect(isNeutralColor('#2B5BA8')).toBe(false);
  });

  it('extracts dominant colors while ignoring transparent pixels', () => {
    const width = 4;
    const height = 4;
    const data = new Uint8ClampedArray(width * height * 4);

    // 10 opaque terracotta pixels, 4 opaque navy pixels, 2 fully transparent bright green pixels
    for (let i = 0; i < 16; i++) {
      const idx = i * 4;
      if (i < 10) {
        data[idx] = 196; data[idx + 1] = 101; data[idx + 2] = 74; data[idx + 3] = 255;
      } else if (i < 14) {
        data[idx] = 32; data[idx + 1] = 52; data[idx + 2] = 96; data[idx + 3] = 255;
      } else {
        data[idx] = 0; data[idx + 1] = 255; data[idx + 2] = 0; data[idx + 3] = 0;
      }
    }

    const colors = extractDominantColors(data, width, height, 2);
    expect(colors.length).toBe(2);
    const firstRgb = hexToRgb(colors[0]!);
    expect(firstRgb.r).toBeGreaterThan(170);
    expect(firstRgb.b).toBeLessThan(100);
  });

  it('returns empty report when no garments are worn', () => {
    const report = analyzeOutfitHarmony([]);
    expect(report.rule).toBe('empty');
    expect(report.score).toBe(0);
    expect(report.palette).toEqual([]);
  });

  it('recognizes neutral-anchored and monochromatic harmony with high score', () => {
    const neutralLook = analyzeOutfitHarmony([
      makeGarment('top', '#F5F2EC', 'top'),
      makeGarment('bottom', '#1E1D1B', 'bottom'),
      makeGarment('outer', '#B8956A', 'outerwear'),
    ]);
    expect(neutralLook.score).toBeGreaterThanOrEqual(82);
    expect(['neutral_anchor', 'monochromatic']).toContain(neutralLook.rule);
    expect(neutralLook.tips.length).toBeGreaterThan(0);

    const monoLook = analyzeOutfitHarmony([
      makeGarment('top', '#3B6EA5', 'top'),
      makeGarment('bottom', '#204570', 'bottom'),
      makeGarment('hat', '#5A8CC2', 'hat'),
    ]);
    expect(monoLook.rule).toBe('monochromatic');
    expect(monoLook.score).toBeGreaterThanOrEqual(85);
  });

  it('recognizes complementary accent contrast', () => {
    const compLook = analyzeOutfitHarmony([
      makeGarment('top', '#2B5BA8', 'top'), // blue (~217°)
      makeGarment('acc', '#D47B3A', 'accessory'), // warm orange (~25°, ~168° apart)
      makeGarment('bottom', '#F4F1EC', 'bottom'), // neutral
    ]);
    expect(compLook.rule).toBe('complementary');
    expect(compLook.score).toBeGreaterThanOrEqual(80);
  });

  it('handles single item, pure neutral, analogous and 3-color triadic looks', () => {
    const single = analyzeOutfitHarmony([makeGarment('top', '#C4654A', 'top')]);
    expect(single.rule).toBe('single');

    const pureNeutral = analyzeOutfitHarmony([
      makeGarment('top', '#F7F4EF', 'top'),
      makeGarment('bottom', '#181614', 'bottom'),
      makeGarment('acc', '#D8D2C8', 'accessory'),
    ]);
    expect(pureNeutral.rule).toBe('neutral_anchor');
    expect(pureNeutral.score).toBeGreaterThanOrEqual(90);

    const analogous = analyzeOutfitHarmony([
      makeGarment('top', '#C4654A', 'top'),
      makeGarment('outer', '#C9963A', 'outerwear'),
    ]);
    expect(analogous.rule).toBe('analogous');

    const triadic = analyzeOutfitHarmony([
      makeGarment('top', '#C4654A', 'top'),
      makeGarment('bottom', '#2E6B5E', 'bottom'),
      makeGarment('hat', '#2F4D8A', 'hat'),
    ]);
    expect(triadic.rule).toBe('triadic');
  });

  it('flags overly cluttered eclectic palettes with constructive tips', () => {
    const chaotic = analyzeOutfitHarmony([
      makeGarment('hat', '#E63946', 'hat'),
      makeGarment('outer', '#2A9D8F', 'outerwear'),
      makeGarment('top', '#9B5DE5', 'top'),
      makeGarment('bottom', '#F4A261', 'bottom'),
      makeGarment('shoes', '#00BBF9', 'shoes'),
    ]);
    expect(chaotic.accentCount).toBeGreaterThanOrEqual(4);
    expect(chaotic.score).toBeLessThan(80);
    expect(chaotic.tips.length).toBeGreaterThan(0);
  });
});
