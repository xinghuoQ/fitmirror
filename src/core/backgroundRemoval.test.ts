import { describe, expect, it } from 'vitest';
import {
  applyBrushMask,
  computeOpaqueBounds,
  removeBackgroundFloodFill,
  sampleBorderColor,
} from './backgroundRemoval';

function makeTestImage(
  width: number,
  height: number,
  bg: [number, number, number],
  fg: [number, number, number],
  fgBox: { x: number; y: number; w: number; h: number }
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const inFg =
        x >= fgBox.x &&
        x < fgBox.x + fgBox.w &&
        y >= fgBox.y &&
        y < fgBox.y + fgBox.h;
      const [r, g, b] = inFg ? fg : bg;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return data;
}

describe('backgroundRemoval', () => {
  it('samples border background color accurately', () => {
    const img = makeTestImage(10, 10, [252, 250, 248], [40, 60, 120], {
      x: 3,
      y: 3,
      w: 4,
      h: 4,
    });
    const bg = sampleBorderColor(img, 10, 10);
    expect(bg).toEqual({ r: 252, g: 250, b: 248 });
  });

  it('removes outer white background without touching enclosed white interior or mutating input', () => {
    const width = 12;
    const height = 12;
    const img = makeTestImage(width, height, [255, 255, 255], [30, 50, 100], {
      x: 2,
      y: 2,
      w: 8,
      h: 8,
    });
    // Put an enclosed white logo inside the navy shirt at (5,5)-(6,6)
    for (let y = 5; y <= 6; y++) {
      for (let x = 5; x <= 6; x++) {
        const idx = (y * width + x) * 4;
        img[idx] = 255;
        img[idx + 1] = 255;
        img[idx + 2] = 255;
      }
    }

    const snapshot = new Uint8ClampedArray(img);
    const out = removeBackgroundFloodFill(img, width, height, {
      tolerance: 18,
      feather: 6,
    });

    // Immutability check
    expect(img).toEqual(snapshot);
    // Corner pixel removed
    expect(out[3]).toBe(0);
    // Garment pixel preserved
    const shirtIdx = (3 * width + 3) * 4;
    expect(out[shirtIdx + 3]).toBe(255);
    // Enclosed white logo preserved because flood fill only enters from exterior
    const logoIdx = (5 * width + 5) * 4;
    expect(out[logoIdx + 3]).toBe(255);
  });

  it('supports magic-wand seed points to remove interior holes', () => {
    const width = 10;
    const height = 10;
    const img = makeTestImage(width, height, [255, 255, 255], [30, 50, 100], {
      x: 1,
      y: 1,
      w: 8,
      h: 8,
    });
    // Enclosed white gap between legs at (4,4)-(5,5)
    for (let y = 4; y <= 5; y++) {
      for (let x = 4; x <= 5; x++) {
        const idx = (y * width + x) * 4;
        img[idx] = 255;
        img[idx + 1] = 255;
        img[idx + 2] = 255;
      }
    }

    const out = removeBackgroundFloodFill(img, width, height, {
      tolerance: 15,
      feather: 0,
      seedPoints: [{ x: 4, y: 4 }],
    });

    expect(out[(4 * width + 4) * 4 + 3]).toBe(0);
    expect(out[(2 * width + 2) * 4 + 3]).toBe(255);
  });

  it('applies erase and restore circular brushes immutably', () => {
    const img = makeTestImage(10, 10, [200, 100, 50], [200, 100, 50], {
      x: 0,
      y: 0,
      w: 10,
      h: 10,
    });
    const origAlpha = new Uint8ClampedArray(100).fill(255);

    const erased = applyBrushMask(img, 10, 10, 5, 5, 2, 'erase');
    expect(img[(5 * 10 + 5) * 4 + 3]).toBe(255); // original untouched
    expect(erased[(5 * 10 + 5) * 4 + 3]).toBe(0);
    expect(erased[3]).toBe(255); // far corner untouched

    const restored = applyBrushMask(erased, 10, 10, 5, 5, 2, 'restore', origAlpha);
    expect(restored[(5 * 10 + 5) * 4 + 3]).toBe(255);
  });

  it('computes tight opaque bounding box with optional padding', () => {
    const img = makeTestImage(20, 20, [255, 255, 255], [20, 20, 20], {
      x: 6,
      y: 4,
      w: 8,
      h: 10,
    });
    const cutout = removeBackgroundFloodFill(img, 20, 20, {
      tolerance: 15,
      feather: 0,
    });
    const bounds = computeOpaqueBounds(cutout, 20, 20, 20, 1);
    expect(bounds).toEqual({ x: 5, y: 3, width: 10, height: 12 });

    const fullyTransparent = new Uint8ClampedArray(4 * 4 * 4);
    expect(computeOpaqueBounds(fullyTransparent, 4, 4)).toBeNull();
  });
});
