import { describe, expect, it } from 'vitest';
import { createMemoryStorage, createWardrobeStorage } from './storage';
import { createInitialOutfit } from './outfitEngine';
import { DEFAULT_AVATAR_3D, type GarmentItem, type SavedLook } from '@/types/wardrobe';

const customTop: GarmentItem = {
  id: 'custom-top-1',
  name: '我的白衬衫',
  category: 'top',
  silhouette: 'longsleeve',
  imageUrl: 'data:image/png;base64,AAAA',
  dominantColor: '#FFFFFF',
  tags: ['通勤'],
  season: '四季',
  createdAt: 100,
};

const savedLook: SavedLook = {
  id: 'look-1',
  name: '周一通勤',
  occasion: '办公室',
  outfit: createInitialOutfit({ top: 'custom-top-1' }),
  modelId: 'female',
  sceneId: 'atelier',
  createdAt: 200,
};

describe('storage', () => {
  it('persists custom items, saved looks, favorites and preferences', async () => {
    const storage = createMemoryStorage();

    await storage.saveCustomItem(customTop);
    const items = await storage.loadCustomItems();
    expect(items).toEqual([customTop]);

    await storage.saveLook(savedLook);
    const looks = await storage.loadSavedLooks();
    expect(looks).toEqual([savedLook]);

    await storage.saveMeta('prefs', {
      modelId: 'male',
      sceneId: 'street',
      avatar3D: DEFAULT_AVATAR_3D,
    });
    const prefs = await storage.loadMeta<{ modelId: string }>('prefs');
    expect(prefs?.modelId).toBe('male');

    await storage.deleteCustomItem('custom-top-1');
    expect(await storage.loadCustomItems()).toEqual([]);

    await storage.deleteLook('look-1');
    expect(await storage.loadSavedLooks()).toEqual([]);
  });

  it('gracefully falls back when indexedDB is unavailable', async () => {
    const storage = createWardrobeStorage();
    await storage.saveCustomItem(customTop);
    expect(await storage.loadCustomItems()).toHaveLength(1);
    await storage.deleteCustomItem(customTop.id);
    expect(await storage.loadCustomItems()).toEqual([]);
  });
});
