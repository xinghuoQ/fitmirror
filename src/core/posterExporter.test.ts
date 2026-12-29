import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateOotdPoster } from './posterExporter';
import { analyzeOutfitHarmony } from './colorHarmony';
import { createInitialOutfit } from './outfitEngine';
import { DEFAULT_BODY_PROFILE } from './sizeEngine';
import { MODEL_PRESETS, SCENE_PRESETS, STARTER_GARMENTS } from '@/data/starterWardrobe';

function createMockCtx() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
  };
}

describe('posterExporter', () => {
  const origImage = globalThis.Image;
  let mockCtx: ReturnType<typeof createMockCtx>;

  beforeEach(() => {
    mockCtx = createMockCtx();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => mockCtx) as unknown as typeof HTMLCanvasElement.prototype.getContext
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,MOCK_POSTER'
    );

    class FakeImage {
      width = 600;
      height = 800;
      crossOrigin = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = FakeImage as unknown as typeof Image;
  });

  afterEach(() => {
    globalThis.Image = origImage;
    vi.restoreAllMocks();
  });

  it('composes a full 2D editorial OOTD poster with model, scene, garments and SKU summary', async () => {
    const top = STARTER_GARMENTS.find((g) => g.category === 'top')!;
    const bottom = STARTER_GARMENTS.find((g) => g.category === 'bottom')!;
    const outfit = createInitialOutfit({ top: top.id, bottom: bottom.id }, true);
    const harmony = analyzeOutfitHarmony([top, bottom]);

    const url = await generateOotdPoster({
      model: MODEL_PRESETS[0]!,
      scene: SCENE_PRESETS[0]!,
      outfit,
      wornItems: { top, bottom },
      harmony,
      bodyProfile: DEFAULT_BODY_PROFILE,
      title: '秋季法式立项方案',
    });

    expect(url).toBe('data:image/png;base64,MOCK_POSTER');
    expect(mockCtx.drawImage).toHaveBeenCalled();
    expect(mockCtx.fillText).toHaveBeenCalledWith('秋季法式立项方案', 68, 142);
  });

  it('uses customStageDataUrl directly when exporting from 3D Runway view', async () => {
    const top = STARTER_GARMENTS.find((g) => g.category === 'top')!;
    const url = await generateOotdPoster({
      model: MODEL_PRESETS[0]!,
      scene: SCENE_PRESETS[2]!,
      outfit: createInitialOutfit({ top: top.id }),
      wornItems: { top },
      harmony: analyzeOutfitHarmony([top]),
      bodyProfile: DEFAULT_BODY_PROFILE,
      customStageDataUrl: 'data:image/png;base64,3D_SNAP',
    });

    expect(url).toBe('data:image/png;base64,MOCK_POSTER');
    expect(mockCtx.drawImage).toHaveBeenCalled();
  });

  it('throws cleanly when canvas 2d context is unavailable', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(
      generateOotdPoster({
        model: MODEL_PRESETS[0]!,
        scene: SCENE_PRESETS[0]!,
        outfit: createInitialOutfit(),
        wornItems: {},
        harmony: analyzeOutfitHarmony([]),
        bodyProfile: DEFAULT_BODY_PROFILE,
      })
    ).rejects.toThrow();
  });
});
