import { deltaE, rgbToLab, type RgbColor } from './colorHarmony';

export interface FloodFillOptions {
  /** Perceptual Lab Delta-E tolerance (0-80, default 18) */
  tolerance: number;
  /** Soft edge feathering range beyond tolerance (0-30, default 8) */
  feather: number;
  /** Optional interior seed points (for magic-wand click removal) */
  seedPoints?: Array<{ x: number; y: number }>;
  /** Override background reference color */
  targetColor?: RgbColor;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted[mid] ?? 255;
}

export function sampleBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): RgbColor {
  const coords: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  for (const [cx, cy] of coords) {
    const x = Math.max(0, Math.min(width - 1, cx));
    const y = Math.max(0, Math.min(height - 1, cy));
    const idx = (y * width + x) * 4;
    rs.push(data[idx] ?? 255);
    gs.push(data[idx + 1] ?? 255);
    bs.push(data[idx + 2] ?? 255);
  }

  return { r: median(rs), g: median(gs), b: median(bs) };
}

export function removeBackgroundFloodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: FloodFillOptions
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(data);
  const total = width * height;
  if (total === 0) return output;

  const tolerance = Math.max(0, Math.min(85, options.tolerance));
  const feather = Math.max(0, Math.min(35, options.feather));
  const maxDist = tolerance + feather;

  const bgColor =
    options.targetColor ??
    (options.seedPoints && options.seedPoints.length > 0
      ? (() => {
          const seed = options.seedPoints[0]!;
          const sx = Math.max(0, Math.min(width - 1, Math.round(seed.x)));
          const sy = Math.max(0, Math.min(height - 1, Math.round(seed.y)));
          const idx = (sy * width + sx) * 4;
          return {
            r: data[idx] ?? 255,
            g: data[idx + 1] ?? 255,
            b: data[idx + 2] ?? 255,
          };
        })()
      : sampleBorderColor(data, width, height));

  const bgLab = rgbToLab(bgColor);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const pos = y * width + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  if (options.seedPoints && options.seedPoints.length > 0) {
    for (const pt of options.seedPoints) {
      enqueue(Math.round(pt.x), Math.round(pt.y));
    }
  } else {
    for (let x = 0; x < width; x++) {
      enqueue(x, 0);
      enqueue(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      enqueue(0, y);
      enqueue(width - 1, y);
    }
  }

  while (head < tail) {
    const pos = queue[head++]!;
    const idx = pos * 4;
    const alpha = output[idx + 3] ?? 0;

    if (alpha === 0) {
      const x = pos % width;
      const y = (pos - x) / width;
      enqueue(x + 1, y);
      enqueue(x - 1, y);
      enqueue(x, y + 1);
      enqueue(x, y - 1);
      continue;
    }

    const pixLab = rgbToLab({
      r: output[idx] ?? 0,
      g: output[idx + 1] ?? 0,
      b: output[idx + 2] ?? 0,
    });
    const dist = deltaE(pixLab, bgLab);

    if (dist <= tolerance) {
      output[idx + 3] = 0;
      const x = pos % width;
      const y = (pos - x) / width;
      enqueue(x + 1, y);
      enqueue(x - 1, y);
      enqueue(x, y + 1);
      enqueue(x, y - 1);
    } else if (feather > 0 && dist < maxDist) {
      const factor = (dist - tolerance) / feather;
      const nextAlpha = Math.round(alpha * factor * factor);
      output[idx + 3] = Math.min(alpha, nextAlpha);
    }
  }

  return output;
}

export function applyBrushMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  radius: number,
  mode: 'erase' | 'restore',
  originalAlpha?: Uint8ClampedArray
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(data);
  const r = Math.max(1, radius);
  const rSq = r * r;
  const minX = Math.max(0, Math.floor(centerX - r));
  const maxX = Math.min(width - 1, Math.ceil(centerX + r));
  const minY = Math.max(0, Math.floor(centerY - r));
  const maxY = Math.min(height - 1, Math.ceil(centerY + r));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - centerX;
      const dy = y - centerY;
      const distSq = dx * dx + dy * dy;
      if (distSq > rSq) continue;

      const pos = y * width + x;
      const idx = pos * 4;
      const normDist = Math.sqrt(distSq) / r;
      const strength = normDist < 0.7 ? 1 : (1 - normDist) / 0.3;

      if (mode === 'erase') {
        const current = output[idx + 3] ?? 0;
        output[idx + 3] = Math.round(current * (1 - strength));
      } else {
        const target = originalAlpha ? (originalAlpha[pos] ?? 255) : 255;
        const current = output[idx + 3] ?? 0;
        output[idx + 3] = Math.round(current + (target - current) * strength);
      }
    }
  }

  return output;
}

export function computeOpaqueBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 20,
  padding = 0
): BoundingBox | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3] ?? 0;
      if (alpha >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const x = Math.max(0, minX - padding);
  const y = Math.max(0, minY - padding);
  const right = Math.min(width - 1, maxX + padding);
  const bottom = Math.min(height - 1, maxY + padding);

  return {
    x,
    y,
    width: right - x + 1,
    height: bottom - y + 1,
  };
}
