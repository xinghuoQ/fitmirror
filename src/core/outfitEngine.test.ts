import { describe, expect, it } from 'vitest';
import {
  clearOutfit,
  computeEditorialZIndex,
  createHistory,
  createInitialOutfit,
  generateStyledOutfit,
  parseBackup,
  pushHistory,
  redoHistory,
  resetSlotFit,
  serializeBackup,
  toggleGarmentInOutfit,
  toggleTuckTop,
  undoHistory,
  updateSlotFit,
} from './outfitEngine';
import { DEFAULT_AVATAR_3D, DEFAULT_FIT_TRANSFORM, type GarmentItem } from '@/types/wardrobe';

const sampleWardrobe: GarmentItem[] = [
  {
    id: 'hat-1',
    name: '贝雷帽',
    category: 'hat',
    silhouette: 'beret',
    imageUrl: 'hat.png',
    dominantColor: '#B58458',
    tags: ['法式', '复古'],
    season: '秋冬',
    createdAt: 1,
  },
  {
    id: 'outer-1',
    name: '卡其风衣',
    category: 'outerwear',
    silhouette: 'trench',
    imageUrl: 'trench.png',
    dominantColor: '#C5AC88',
    tags: ['法式', '通勤'],
    season: '秋冬',
    createdAt: 2,
  },
  {
    id: 'top-1',
    name: '海魂条纹衫',
    category: 'top',
    silhouette: 'longsleeve',
    imageUrl: 'stripe.png',
    dominantColor: '#F4F2ED',
    tags: ['法式', '极简'],
    season: '四季',
    createdAt: 3,
    defaultFit: { scale: 1.05, offsetY: -1 },
  },
  {
    id: 'bottom-1',
    name: '复古直筒牛仔裤',
    category: 'bottom',
    silhouette: 'jeans',
    imageUrl: 'jeans.png',
    dominantColor: '#5B7AA0',
    tags: ['法式', '复古'],
    season: '四季',
    createdAt: 4,
  },
  {
    id: 'shoes-1',
    name: '复古乐福鞋',
    category: 'shoes',
    silhouette: 'loafers',
    imageUrl: 'loafer.png',
    dominantColor: '#5C3A28',
    tags: ['法式', '学院'],
    season: '四季',
    createdAt: 5,
  },
  {
    id: 'acc-1',
    name: '腋下包',
    category: 'accessory',
    silhouette: 'bag',
    imageUrl: 'bag.png',
    dominantColor: '#9C5E3B',
    tags: ['法式', '通勤'],
    season: '四季',
    createdAt: 6,
  },
];

describe('outfitEngine', () => {
  it('toggles garments immutably and applies defaultFit when equipped', () => {
    const initial = createInitialOutfit();
    const top = sampleWardrobe[2]!;

    const worn = toggleGarmentInOutfit(initial, top);
    expect(initial.slots.top).toBeNull();
    expect(worn.slots.top).toBe('top-1');
    expect(worn.fits.top?.scale).toBe(1.05);
    expect(worn.fits.top?.offsetY).toBe(-1);

    const removed = toggleGarmentInOutfit(worn, top);
    expect(removed.slots.top).toBeNull();
  });

  it('clamps fit transforms safely and resets them cleanly', () => {
    const initial = createInitialOutfit({ top: 'top-1' });
    const updated = updateSlotFit(initial, 'top', {
      scale: 99,
      offsetX: -120,
      rotation: 200,
      brightness: 0.1,
      shadow: 5,
    });

    expect(updated.fits.top).toEqual({
      offsetX: -30,
      offsetY: 0,
      scale: 2,
      rotation: 45,
      brightness: 0.7,
      shadow: 1,
    });

    const reset = resetSlotFit(updated, 'top');
    expect(reset.fits.top).toEqual(DEFAULT_FIT_TRANSFORM);
  });

  it('computes editorial z-index correctly for tucked vs untucked tops', () => {
    expect(computeEditorialZIndex('top', false)).toBeGreaterThan(
      computeEditorialZIndex('bottom', false)
    );
    expect(computeEditorialZIndex('bottom', true)).toBeGreaterThan(
      computeEditorialZIndex('top', true)
    );
    expect(computeEditorialZIndex('outerwear', true)).toBeGreaterThan(
      computeEditorialZIndex('bottom', true)
    );

    const tucked = toggleTuckTop(createInitialOutfit());
    expect(tucked.tuckTop).toBe(true);
    expect(clearOutfit().slots.top).toBeNull();
  });

  it('supports bounded undo/redo history cleanly', () => {
    const s0 = createInitialOutfit();
    const s1 = createInitialOutfit({ top: 'top-1' });
    const s2 = createInitialOutfit({ top: 'top-1', bottom: 'bottom-1' });

    let history = createHistory(s0);
    history = pushHistory(history, s1);
    history = pushHistory(history, s2);

    expect(history.present.slots.bottom).toBe('bottom-1');
    expect(history.past.length).toBe(2);

    const undone = undoHistory(history);
    expect(undone.present.slots.bottom).toBeNull();
    expect(undone.present.slots.top).toBe('top-1');
    expect(undone.future.length).toBe(1);

    const redone = redoHistory(undone);
    expect(redone.present.slots.bottom).toBe('bottom-1');
  });

  it('generates themed outfits with top, bottom and shoes guaranteed', () => {
    const outfit = generateStyledOutfit(sampleWardrobe, '法式', () => 0.2);
    expect(outfit.slots.top).toBe('top-1');
    expect(outfit.slots.bottom).toBe('bottom-1');
    expect(outfit.slots.shoes).toBe('shoes-1');
  });

  it('serializes and validates wardrobe backup bundles safely', () => {
    const json = serializeBackup({
      customItems: [sampleWardrobe[0]!],
      savedLooks: [],
      currentOutfit: createInitialOutfit({ top: 'top-1' }),
      avatar3D: DEFAULT_AVATAR_3D,
    });
    const parsed = parseBackup(json);
    expect(parsed.version).toBe(1);
    expect(parsed.customItems).toHaveLength(1);
    expect(parsed.currentOutfit.slots.top).toBe('top-1');
    expect(parsed.customModels).toBeUndefined();
    expect(parsed.rackIds).toBeUndefined();

    expect(() => parseBackup('not-json')).toThrow();
    expect(() => parseBackup(JSON.stringify({ version: 999 }))).toThrow();
  });

  it('preserves customModels and rackIds in backup round-trips and filters malformed entries', () => {
    const customModel = {
      id: 'custom-model-1',
      name: '品牌专属女模',
      subtitle: '自传全身照',
      imageUrl: 'data:image/png;base64,AAAA',
      anchors: {
        hat: { cx: 50, cy: 10, width: 18, height: 12 },
        outerwear: { cx: 50, cy: 40, width: 40, height: 42 },
        top: { cx: 50, cy: 36, width: 32, height: 28 },
        bottom: { cx: 50, cy: 64, width: 34, height: 40 },
        shoes: { cx: 50, cy: 89, width: 22, height: 10 },
        accessory: { cx: 64, cy: 48, width: 16, height: 18 },
      },
    };
    const json = serializeBackup({
      customItems: [sampleWardrobe[0]!],
      savedLooks: [],
      currentOutfit: createInitialOutfit({ hat: 'hat-1' }),
      avatar3D: DEFAULT_AVATAR_3D,
      customModels: [customModel],
      rackIds: ['hat-1', 'top-1'],
    });
    const parsed = parseBackup(json);
    expect(parsed.customModels).toHaveLength(1);
    expect(parsed.customModels?.[0]?.id).toBe('custom-model-1');
    expect(parsed.rackIds).toEqual(['hat-1', 'top-1']);

    // Malformed entries in optional arrays should be dropped cleanly
    const mutated = JSON.parse(json) as Record<string, unknown>;
    mutated.customModels = [customModel, { bad: true }, null];
    mutated.rackIds = ['hat-1', 123, null];
    const sanitized = parseBackup(JSON.stringify(mutated));
    expect(sanitized.customModels).toHaveLength(1);
    expect(sanitized.rackIds).toEqual(['hat-1']);
  });
});
