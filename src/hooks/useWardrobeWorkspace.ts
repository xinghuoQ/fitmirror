import { useCallback, useEffect, useMemo, useState } from 'react';
import { analyzeOutfitHarmony } from '@/core/colorHarmony';
import {
  clearOutfit,
  createHistory,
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
  type OutfitHistory,
} from '@/core/outfitEngine';
import {
  DEFAULT_BODY_PROFILE,
  computeAvatarMorphScales,
  recommendGarmentSize,
  type BodyProfile,
} from '@/core/sizeEngine';
import { createWardrobeStorage } from '@/core/storage';
import {
  defaultExtensionRegistry,
  emitTelemetryEvent,
} from '@/core/extensionRegistry';
import {
  CURATED_LOOKS,
  MODEL_PRESETS,
  SCENE_PRESETS,
  STARTER_GARMENTS,
} from '@/data/starterWardrobe';
import {
  CATEGORIES,
  DEFAULT_AVATAR_3D,
  type Avatar3DConfig,
  type FitTransform,
  type GarmentCategory,
  type GarmentItem,
  type ModelPreset,
  type ModelPresetId,
  type OutfitState,
  type SavedLook,
  type ScenePresetId,
  type StyleTag,
  type TryOnTelemetry,
} from '@/types/wardrobe';

export type StudioThemeMode = 'obsidian' | 'ivory';

const storage = createWardrobeStorage();

const INITIAL_TELEMETRY: TryOnTelemetry = {
  tryOnEvents: 1,
  modeSwitches: 0,
  looksSaved: 0,
  postersExported: 0,
  customUploads: 0,
  categoryHits: {
    hat: 1,
    outerwear: 1,
    top: 1,
    bottom: 1,
    shoes: 1,
    accessory: 1,
  },
  sessionStartedAt: Date.now(),
};

const INITIAL_RACK = [
  'outer-trench-khaki',
  'outer-blazer-black',
  'top-stripe-mariniere',
  'top-hoodie-oat',
  'bottom-jeans-vintage',
  'shoes-loafer-brown',
];

function findPhotorealisticMatch(
  outfit: OutfitState,
  modelId: ModelPresetId
): SavedLook | null {
  for (const look of CURATED_LOOKS) {
    if (!look.photorealisticUrl || look.modelId !== modelId) continue;
    const allMatch = CATEGORIES.every(
      (cat) => look.outfit.slots[cat.id] === outfit.slots[cat.id]
    );
    if (allMatch) return look;
  }
  return null;
}

export function useWardrobeWorkspace(
  onNotify: (msg: string) => void,
  onOutfitMutated?: () => void
) {
  const defaultLook = CURATED_LOOKS[0]!;

  const [studioTheme, setStudioTheme] = useState<StudioThemeMode>(() => {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (q === 'ivory') return 'ivory';
    if (q === 'obsidian') return 'obsidian';
    return 'obsidian';
  });

  const [customItems, setCustomItems] = useState<GarmentItem[]>([]);
  const [customModels, setCustomModels] = useState<ModelPreset[]>([]);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(
    () => new Set(['outer-trench-khaki', 'top-stripe-mariniere'])
  );
  const [rackIds, setRackIds] = useState<Set<string>>(() => new Set(INITIAL_RACK));
  const [activeCategory, setActiveCategory] = useState<GarmentCategory>('outerwear');
  const [modelId, setModelId] = useState<ModelPresetId>(defaultLook.modelId);
  const [sceneId, setSceneId] = useState<ScenePresetId>(defaultLook.sceneId);
  const [avatar3D, setAvatar3D] = useState<Avatar3DConfig>(DEFAULT_AVATAR_3D);
  const [bodyProfile, setBodyProfile] = useState<BodyProfile>(DEFAULT_BODY_PROFILE);
  const [history, setHistory] = useState<OutfitHistory>(() =>
    createHistory(defaultLook.outfit)
  );
  const [telemetry, setTelemetry] = useState<TryOnTelemetry>(INITIAL_TELEMETRY);

  useEffect(() => {
    document.documentElement.dataset.theme = studioTheme;
  }, [studioTheme]);

  useEffect(() => {
    let mounted = true;
    const urlTheme = new URLSearchParams(window.location.search).get('theme');
    Promise.all([
      storage.loadCustomItems(),
      storage.loadSavedLooks(),
      storage.loadMeta<string[]>('favorites'),
      storage.loadMeta<string[]>('rackIds'),
      storage.loadMeta<ModelPreset[]>('customModels'),
      storage.loadMeta<BodyProfile>('bodyProfile'),
      storage.loadMeta<StudioThemeMode>('studioTheme'),
    ]).then(([items, looks, favs, rack, models, profile, savedTheme]) => {
      if (!mounted) return;
      if (items.length > 0) setCustomItems(items);
      if (looks.length > 0) setSavedLooks(looks);
      if (favs && favs.length > 0) setFavorites(new Set(favs));
      if (rack) setRackIds(new Set(rack));
      if (models && models.length > 0) setCustomModels(models);
      if (profile) setBodyProfile(profile);
      if (!urlTheme && (savedTheme === 'ivory' || savedTheme === 'obsidian')) {
        setStudioTheme(savedTheme);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const allModels = useMemo(() => [...customModels, ...MODEL_PRESETS], [customModels]);
  const allGarments = useMemo(
    () => [...customItems, ...STARTER_GARMENTS],
    [customItems]
  );

  const wardrobeMap = useMemo(() => {
    const map = new Map<string, GarmentItem>();
    for (const g of allGarments) map.set(g.id, g);
    return map;
  }, [allGarments]);

  const outfit = history.present;

  const matchedPhotorealisticLook = useMemo(
    () => findPhotorealisticMatch(outfit, modelId),
    [outfit, modelId]
  );

  const wornItems = useMemo(() => {
    const result: Partial<Record<GarmentCategory, GarmentItem | null>> = {};
    for (const cat of CATEGORIES) {
      const id = outfit.slots[cat.id];
      result[cat.id] = id ? wardrobeMap.get(id) ?? null : null;
    }
    return result;
  }, [outfit.slots, wardrobeMap]);

  const activeGarmentList = useMemo(
    () =>
      CATEGORIES.map((c) => wornItems[c.id]).filter((x): x is GarmentItem => Boolean(x)),
    [wornItems]
  );

  const harmony = useMemo(
    () => analyzeOutfitHarmony(activeGarmentList),
    [activeGarmentList]
  );

  const morphs = useMemo(() => computeAvatarMorphScales(bodyProfile), [bodyProfile]);

  const avgSizeConfidence = useMemo(() => {
    if (activeGarmentList.length === 0) return 91;
    const sum = activeGarmentList.reduce(
      (acc, item) => acc + recommendGarmentSize(bodyProfile, item.category).confidence,
      0
    );
    return Math.round(sum / activeGarmentList.length);
  }, [activeGarmentList, bodyProfile]);

  const currentModel = useMemo(
    () => allModels.find((m) => m.id === modelId) ?? MODEL_PRESETS[0]!,
    [allModels, modelId]
  );

  const currentScene = useMemo(
    () => SCENE_PRESETS.find((s) => s.id === sceneId) ?? SCENE_PRESETS[0]!,
    [sceneId]
  );

  const commitOutfit = useCallback(
    (next: OutfitState) => {
      onOutfitMutated?.();
      setHistory((prev) => pushHistory(prev, next));
    },
    [onOutfitMutated]
  );

  const toggleTheme = useCallback(() => {
    const next: StudioThemeMode = studioTheme === 'obsidian' ? 'ivory' : 'obsidian';
    setStudioTheme(next);
    void storage.saveMeta('studioTheme', next);
  }, [studioTheme]);

  const toggleWear = useCallback(
    (item: GarmentItem) => {
      commitOutfit(toggleGarmentInOutfit(outfit, item));
      setTelemetry((prev) => ({
        ...prev,
        tryOnEvents: prev.tryOnEvents + 1,
        categoryHits: {
          ...prev.categoryHits,
          [item.category]: prev.categoryHits[item.category] + 1,
        },
      }));
    },
    [outfit, commitOutfit]
  );

  const removeSlot = useCallback(
    (cat: GarmentCategory) => {
      const item = wornItems[cat];
      if (!item) return;
      commitOutfit(toggleGarmentInOutfit(outfit, item));
    },
    [wornItems, outfit, commitOutfit]
  );

  const updateFit = useCallback((cat: GarmentCategory, patch: Partial<FitTransform>) => {
    setHistory((prev) => ({
      ...prev,
      present: updateSlotFit(prev.present, cat, patch),
    }));
  }, []);

  const resetFit = useCallback(
    (cat: GarmentCategory) => {
      const item = wornItems[cat];
      commitOutfit(resetSlotFit(outfit, cat, item?.defaultFit));
      onNotify('已重置该单品版型位置');
    },
    [wornItems, outfit, commitOutfit, onNotify]
  );

  const toggleTuck = useCallback(() => {
    commitOutfit(toggleTuckTop(outfit));
  }, [outfit, commitOutfit]);

  const clearCurrentOutfit = useCallback(() => {
    commitOutfit(clearOutfit());
    onNotify('已恢复默认素模状态');
  }, [commitOutfit, onNotify]);

  const undo = useCallback(() => setHistory((prev) => undoHistory(prev)), []);
  const redo = useCallback(() => setHistory((prev) => redoHistory(prev)), []);

  const generateStyle = useCallback(
    (theme: StyleTag | 'random') => {
      commitOutfit(generateStyledOutfit(allGarments, theme));
      setTelemetry((prev) => ({ ...prev, tryOnEvents: prev.tryOnEvents + 4 }));
      onNotify(theme === 'random' ? '已生成随机混搭造型' : `已生成「${theme}风」搭配`);
    },
    [allGarments, commitOutfit, onNotify]
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      const next = new Set(favorites);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setFavorites(next);
      void storage.saveMeta('favorites', [...next]);
    },
    [favorites]
  );

  const toggleRack = useCallback(
    (id: string) => {
      const next = new Set(rackIds);
      const adding = !next.has(id);
      if (adding) next.add(id);
      else next.delete(id);
      setRackIds(next);
      void storage.saveMeta('rackIds', [...next]);
      onNotify(adding ? '已挂入「今日试衣架」' : '已移出试衣架');
    },
    [rackIds, onNotify]
  );

  const clearRack = useCallback(() => {
    setRackIds(new Set());
    void storage.saveMeta('rackIds', []);
    onNotify('已清空今日试衣架');
  }, [onNotify]);

  const shuffleFromRack = useCallback(() => {
    const rackItems = allGarments.filter((g) => rackIds.has(g.id));
    if (rackItems.length < 2) {
      onNotify('请在试衣架内至少挂入 2 件不同品类单品');
      return;
    }
    commitOutfit(generateStyledOutfit(rackItems, 'random'));
    onNotify('已从试衣架中生成专属混搭造型');
  }, [allGarments, rackIds, commitOutfit, onNotify]);

  const addCustomModel = useCallback(
    (model: ModelPreset) => {
      const next = [model, ...customModels];
      setCustomModels(next);
      void storage.saveMeta('customModels', next);
      setModelId(model.id);
      onNotify(`已启用专属模特「${model.name}」`);
    },
    [customModels, onNotify]
  );

  const addCustomItem = useCallback(
    (item: GarmentItem) => {
      setCustomItems((prev) => [item, ...prev]);
      void storage.saveCustomItem(item);
      setActiveCategory(item.category);
      commitOutfit(toggleGarmentInOutfit(outfit, item));
      setTelemetry((prev) => ({
        ...prev,
        customUploads: prev.customUploads + 1,
        tryOnEvents: prev.tryOnEvents + 1,
      }));
      onNotify(`已抠图入库并穿戴「${item.name}」`);
    },
    [outfit, commitOutfit, onNotify]
  );

  const importBatchItems = useCallback(
    (items: GarmentItem[]) => {
      setCustomItems((prev) => [...items, ...prev]);
      void Promise.all(items.map((item) => storage.saveCustomItem(item)));
      setRackIds((prev) => {
        const next = new Set(prev);
        for (const item of items) next.add(item.id);
        void storage.saveMeta('rackIds', [...next]);
        return next;
      });
      setTelemetry((prev) => ({
        ...prev,
        customUploads: prev.customUploads + items.length,
      }));
      if (items[0]) setActiveCategory(items[0].category);
      onNotify(`成功批量抠图入库 ${items.length} 件单品，并已挂入试衣架！`);
    },
    [onNotify]
  );

  const importCatalogItems = useCallback(
    (items: GarmentItem[], sourceName: string) => {
      if (items.length === 0) return;
      const incomingIds = new Set(items.map((item) => item.id));
      setCustomItems((prev) => [
        ...items,
        ...prev.filter((existing) => !incomingIds.has(existing.id)),
      ]);
      void Promise.all(items.map((item) => storage.saveCustomItem(item)));
      setRackIds((prev) => {
        const next = new Set(prev);
        for (const item of items) next.add(item.id);
        void storage.saveMeta('rackIds', [...next]);
        return next;
      });
      setTelemetry((prev) => ({
        ...prev,
        customUploads: prev.customUploads + items.length,
      }));
      emitTelemetryEvent(defaultExtensionRegistry, {
        type: 'catalog_imported',
        sourceName,
        count: items.length,
        timestamp: Date.now(),
      });
      if (items[0]) setActiveCategory(items[0].category);
      onNotify(`已从「${sourceName}」导入 ${items.length} 件目录单品并挂入试衣架`);
    },
    [onNotify]
  );

  const deleteCustomItem = useCallback(
    (id: string) => {
      const target = customItems.find((item) => item.id === id);
      setCustomItems((prev) => prev.filter((item) => item.id !== id));
      void storage.deleteCustomItem(id);

      if (rackIds.has(id)) {
        const nextRack = new Set(rackIds);
        nextRack.delete(id);
        setRackIds(nextRack);
        void storage.saveMeta('rackIds', [...nextRack]);
      }
      if (favorites.has(id)) {
        const nextFavs = new Set(favorites);
        nextFavs.delete(id);
        setFavorites(nextFavs);
        void storage.saveMeta('favorites', [...nextFavs]);
      }
      if (target && outfit.slots[target.category] === id) {
        commitOutfit(toggleGarmentInOutfit(outfit, target));
      }
      onNotify('已删除自定义单品');
    },
    [customItems, rackIds, favorites, outfit, commitOutfit, onNotify]
  );

  const saveLook = useCallback(
    (name: string, occasion: string, customOutfit?: OutfitState) => {
      const newLook: SavedLook = {
        id: `look-${Date.now()}`,
        name,
        occasion,
        outfit: customOutfit ?? outfit,
        modelId,
        sceneId,
        photorealisticUrl: !customOutfit
          ? matchedPhotorealisticLook?.photorealisticUrl
          : undefined,
        createdAt: Date.now(),
      };
      setSavedLooks((prev) => [newLook, ...prev]);
      void storage.saveLook(newLook);
      setTelemetry((prev) => ({ ...prev, looksSaved: prev.looksSaved + 1 }));
      onNotify(`造型「${name}」已保存至造型本`);
    },
    [outfit, modelId, sceneId, matchedPhotorealisticLook, onNotify]
  );

  const applyLook = useCallback(
    (look: SavedLook) => {
      commitOutfit(look.outfit);
      setModelId(look.modelId);
      setSceneId(look.sceneId);
      setTelemetry((prev) => ({ ...prev, tryOnEvents: prev.tryOnEvents + 4 }));
      onNotify(`已切换至「${look.name}」`);
    },
    [commitOutfit, onNotify]
  );

  const deleteLook = useCallback(
    (id: string) => {
      setSavedLooks((prev) => prev.filter((l) => l.id !== id));
      void storage.deleteLook(id);
      onNotify('已删除该保存造型');
    },
    [onNotify]
  );

  const changeBodyProfile = useCallback(
    (patch: Partial<BodyProfile>) => {
      const next = { ...bodyProfile, ...patch };
      setBodyProfile(next);
      void storage.saveMeta('bodyProfile', next);
    },
    [bodyProfile]
  );

  const exportBackup = useCallback(() => {
    const json = serializeBackup({
      customItems,
      savedLooks,
      currentOutfit: outfit,
      avatar3D,
      customModels,
      rackIds: [...rackIds],
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fitmirror-wardrobe-backup-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('已导出完整衣橱、专属模特与试衣架备份 JSON');
  }, [customItems, savedLooks, outfit, avatar3D, customModels, rackIds, onNotify]);

  const importBackup = useCallback(
    async (file: File) => {
      try {
        const bundle = parseBackup(await file.text());
        await Promise.all([
          ...bundle.customItems.map((item) => storage.saveCustomItem(item)),
          ...bundle.savedLooks.map((look) => storage.saveLook(look)),
        ]);
        setCustomItems(bundle.customItems);
        setSavedLooks(bundle.savedLooks);
        commitOutfit(bundle.currentOutfit);
        setAvatar3D(bundle.avatar3D);
        if (bundle.customModels) {
          setCustomModels(bundle.customModels);
          void storage.saveMeta('customModels', bundle.customModels);
        }
        if (bundle.rackIds) {
          setRackIds(new Set(bundle.rackIds));
          void storage.saveMeta('rackIds', bundle.rackIds);
        }
        onNotify(
          `成功恢复 ${bundle.customItems.length} 件单品、${bundle.savedLooks.length} 套造型`
        );
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '导入失败，请检查文件格式');
      }
    },
    [commitOutfit, onNotify]
  );

  const recordModeSwitch = useCallback(() => {
    setTelemetry((prev) => ({ ...prev, modeSwitches: prev.modeSwitches + 1 }));
  }, []);

  const recordPosterExport = useCallback(() => {
    setTelemetry((prev) => ({ ...prev, postersExported: prev.postersExported + 1 }));
  }, []);

  return {
    studioTheme,
    toggleTheme,
    allModels,
    allGarments,
    wardrobeMap,
    savedLooks,
    favorites,
    rackIds,
    activeCategory,
    setActiveCategory,
    modelId,
    setModelId,
    sceneId,
    setSceneId,
    avatar3D,
    setAvatar3D,
    bodyProfile,
    changeBodyProfile,
    outfit,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo,
    redo,
    commitOutfit,
    matchedPhotorealisticLook,
    wornItems,
    activeGarmentList,
    harmony,
    morphs,
    avgSizeConfidence,
    currentModel,
    currentScene,
    telemetry,
    toggleWear,
    removeSlot,
    updateFit,
    resetFit,
    toggleTuck,
    clearCurrentOutfit,
    generateStyle,
    toggleFavorite,
    toggleRack,
    clearRack,
    shuffleFromRack,
    addCustomModel,
    addCustomItem,
    importBatchItems,
    importCatalogItems,
    deleteCustomItem,
    saveLook,
    applyLook,
    deleteLook,
    exportBackup,
    importBackup,
    recordModeSwitch,
    recordPosterExport,
  };
}
