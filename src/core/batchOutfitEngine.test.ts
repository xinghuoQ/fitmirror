import { describe, expect, it } from 'vitest';
import { generateOutfitMatrix, inferCategoryFromFilename } from './batchOutfitEngine';
import { STARTER_GARMENTS } from '@/data/starterWardrobe';
import type { GarmentItem } from '@/types/wardrobe';

describe('batchOutfitEngine', () => {
  it('infers garment category and silhouette from Chinese and English filenames', () => {
    expect(inferCategoryFromFilename('米色双排扣风衣.jpg')).toEqual({
      category: 'outerwear',
      silhouette: 'trench',
    });
    expect(inferCategoryFromFilename('vintage_jeans_01.png')).toEqual({
      category: 'bottom',
      silhouette: 'jeans',
    });
    expect(inferCategoryFromFilename('百褶半身裙.png')).toEqual({
      category: 'bottom',
      silhouette: 'skirt',
    });
    expect(inferCategoryFromFilename('切尔西短靴.jpg')).toEqual({
      category: 'shoes',
      silhouette: 'boots',
    });
    expect(inferCategoryFromFilename('羊绒格纹围巾.png')).toEqual({
      category: 'accessory',
      silhouette: 'scarf',
    });
    expect(inferCategoryFromFilename('连帽卫衣.png')).toEqual({
      category: 'top',
      silhouette: 'hoodie',
    });
    expect(inferCategoryFromFilename('IMG_2026.jpg')).toEqual({
      category: 'top',
      silhouette: 'tee',
    });
  });

  it('generates ranked diverse outfits prioritizing custom uploaded garments', () => {
    const myTop: GarmentItem = {
      id: 'usr-top-99',
      name: '我的藏青针织衫',
      category: 'top',
      silhouette: 'longsleeve',
      imageUrl: 'data:image/png;base64,',
      dominantColor: '#23344D',
      tags: ['极简'],
      season: '秋冬',
      isBuiltin: false,
      createdAt: 99999,
    };
    const myBottom: GarmentItem = {
      id: 'usr-bot-99',
      name: '我的米白阔腿裤',
      category: 'bottom',
      silhouette: 'cargo',
      imageUrl: 'data:image/png;base64,',
      dominantColor: '#EFEAE1',
      tags: ['极简'],
      season: '四季',
      isBuiltin: false,
      createdAt: 99998,
    };

    const matrix = generateOutfitMatrix([myTop, myBottom, ...STARTER_GARMENTS], {
      prioritizeCustom: true,
      maxOutfits: 8,
    });

    expect(matrix.length).toBe(8);
    expect(matrix[0]!.customItemCount).toBe(2);
    expect(matrix[0]!.harmony.score).toBeGreaterThanOrEqual(80);
  });

  it('returns empty array for empty wardrobe', () => {
    expect(generateOutfitMatrix([])).toEqual([]);
  });
});
