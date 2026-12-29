import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookmarkPlus,
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eraser,
  HelpCircle,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Redo2,
  Shirt,
  Sliders,
  Sparkles,
  Square,
  Sun,
  Undo2,
} from 'lucide-react';
import {
  imageUrlToBase64,
  loadSavedColabEndpoint,
  mapCategoryToVtonSlot,
  requestColab3DGS,
  requestColabTryOn,
  saveColabEndpoint,
  type ColabHealthStatus,
} from '@/core/colabComputeClient';
import { analyzeOutfitHarmony } from '@/core/colorHarmony';
import type { RankedOutfitCandidate } from '@/core/batchOutfitEngine';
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
  type MirrorMode,
  type ModelPreset,
  type ModelPresetId,
  type OutfitState,
  type SavedLook,
  type ScenePresetId,
  type StyleTag,
  type TryOnTelemetry,
} from '@/types/wardrobe';
import { WardrobeSidebar } from '@/components/wardrobe/WardrobeSidebar';
import { EditorialMirror } from '@/components/mirror/EditorialMirror';
import {
  Runway3DView,
  type ExternalSplatAsset,
  type Runway3DHandle,
} from '@/components/mirror/Runway3DView';
import { CompareMirror } from '@/components/mirror/CompareMirror';
import { FlatLayBoard } from '@/components/mirror/FlatLayBoard';
import { StylingPanel } from '@/components/inspector/StylingPanel';
import { GarmentUploadModal } from '@/components/studio/GarmentUploadModal';
import { BatchUploadModal } from '@/components/studio/BatchUploadModal';
import { CustomModelModal } from '@/components/studio/CustomModelModal';
import { ComputeModal } from '@/components/modals/ComputeModal';
import { OutfitMatrixModal } from '@/components/modals/OutfitMatrixModal';
import { PosterModal } from '@/components/modals/PosterModal';
import { ExecutiveModal } from '@/components/modals/ExecutiveModal';
import { ShortcutsModal } from '@/components/modals/ShortcutsModal';
import type { PosterPayload } from '@/core/posterExporter';

const storage = createWardrobeStorage();

type MobileSheet = 'none' | 'wardrobe' | 'inspector';
type StudioThemeMode = 'obsidian' | 'ivory';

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

function findPhotorealisticMatch(
  outfit: OutfitState,
  modelId: ModelPresetId
): SavedLook | null {
  for (const look of CURATED_LOOKS) {
    if (!look.photorealisticUrl) continue;
    if (look.modelId !== modelId) continue;
    const allMatch = CATEGORIES.every(
      (cat) => look.outfit.slots[cat.id] === outfit.slots[cat.id]
    );
    if (allMatch) return look;
  }
  return null;
}

export default function App() {
  const defaultLook = CURATED_LOOKS[0]!;
  const secondLook = CURATED_LOOKS[1]!;

  const [studioTheme, setStudioTheme] = useState<StudioThemeMode>(() => {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (q === 'ivory') return 'ivory';
    if (q === 'obsidian') return 'obsidian';
    return 'obsidian';
  });
  const [focusMode, setFocusMode] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).get('cinema') === '1';
  });

  const [customItems, setCustomItems] = useState<GarmentItem[]>([]);
  const [customModels, setCustomModels] = useState<ModelPreset[]>([]);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(
    () => new Set(['outer-trench-khaki', 'top-stripe-mariniere'])
  );
  const [rackIds, setRackIds] = useState<Set<string>>(
    () =>
      new Set([
        'outer-trench-khaki',
        'outer-blazer-black',
        'top-stripe-mariniere',
        'top-hoodie-oat',
        'bottom-jeans-vintage',
        'shoes-loafer-brown',
      ])
  );
  const [activeCategory, setActiveCategory] = useState<GarmentCategory>('outerwear');
  const [mirrorMode, setMirrorMode] = useState<MirrorMode>(() => {
    const p = new URLSearchParams(window.location.search).get('mode');
    if (p === 'fit3d' || p === 'compare' || p === 'flatlay' || p === 'editorial') {
      return p;
    }
    return 'editorial';
  });
  const [modelId, setModelId] = useState<ModelPresetId>(defaultLook.modelId);
  const [sceneId, setSceneId] = useState<ScenePresetId>(defaultLook.sceneId);
  const [avatar3D, setAvatar3D] = useState<Avatar3DConfig>(DEFAULT_AVATAR_3D);
  const [bodyProfile, setBodyProfile] = useState<BodyProfile>(DEFAULT_BODY_PROFILE);

  const [history, setHistory] = useState<OutfitHistory>(() =>
    createHistory(defaultLook.outfit)
  );
  const [compareBaseline, setCompareBaseline] = useState<{
    outfit: OutfitState;
    modelId: ModelPresetId;
    label: string;
    photoUrl?: string | null;
  }>({
    outfit: secondLook.outfit,
    modelId: secondLook.modelId,
    label: `方案 A · ${secondLook.name.split(' · ')[0]}`,
    photoUrl: secondLook.photorealisticUrl ?? null,
  });

  const [selectedFitCat, setSelectedFitCat] = useState<GarmentCategory | null>(null);
  const [telemetry, setTelemetry] = useState<TryOnTelemetry>(INITIAL_TELEMETRY);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [batchUploadOpen, setBatchUploadOpen] = useState(false);
  const [customModelOpen, setCustomModelOpen] = useState(false);
  const [computeOpen, setComputeOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);

  // Zero-Cost Open-Source Colab T4 Compute State (CatVTON + LGM 3DGS)
  const [colabEndpoint, setColabEndpoint] = useState<string>(() =>
    loadSavedColabEndpoint()
  );
  const [colabHealth, setColabHealth] = useState<ColabHealthStatus | null>(null);
  const [aiTryOnResultUrl, setAiTryOnResultUrl] = useState<string | null>(null);
  const [aiProcessingLabel, setAiProcessingLabel] = useState<string | null>(null);
  const [externalSplat, setExternalSplat] = useState<ExternalSplatAsset | null>(null);
  const [uploadCategory, setUploadCategory] = useState<GarmentCategory>('top');
  const [posterPayload, setPosterPayload] = useState<PosterPayload | null>(null);
  const [executiveOpen, setExecutiveOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>('none');
  const [toast, setToast] = useState<string | null>(null);

  // Pitch demo & Bulk Closet Auto-Runway Queue
  const [pitchActive, setPitchActive] = useState(false);
  const [pitchCaption, setPitchCaption] = useState<string | null>(null);
  const [carouselQueue, setCarouselQueue] = useState<RankedOutfitCandidate[]>([]);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [carouselPlaying, setCarouselPlaying] = useState(false);

  const runwayRef = useRef<Runway3DHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Apply root theme attribute smoothly
  useEffect(() => {
    document.documentElement.dataset.theme = studioTheme;
  }, [studioTheme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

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

  const allModels = useMemo(
    () => [...customModels, ...MODEL_PRESETS],
    [customModels]
  );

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
      CATEGORIES.map((c) => wornItems[c.id]).filter((x): x is GarmentItem =>
        Boolean(x)
      ),
    [wornItems]
  );

  const harmony = useMemo(
    () => analyzeOutfitHarmony(activeGarmentList),
    [activeGarmentList]
  );

  const morphs = useMemo(
    () => computeAvatarMorphScales(bodyProfile),
    [bodyProfile]
  );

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

  const commitOutfit = useCallback((next: OutfitState) => {
    setAiTryOnResultUrl(null);
    setHistory((prev) => pushHistory(prev, next));
  }, []);

  const handleRunColabTryOn = useCallback(async () => {
    if (!colabEndpoint || !colabHealth?.ok) {
      setComputeOpen(true);
      showToast('请先连接免费 Colab T4 开源算力节点');
      return;
    }
    const targetItem =
      wornItems.outerwear ?? wornItems.top ?? wornItems.bottom ?? activeGarmentList[0];
    if (!targetItem) {
      showToast('请先从左侧选择至少一件想试穿的单品');
      return;
    }

    setAiProcessingLabel(`BiRefNet 分割 + CatVTON 实穿生成「${targetItem.name}」...`);
    try {
      const [personB64, garmentB64] = await Promise.all([
        imageUrlToBase64(currentModel.imageUrl),
        imageUrlToBase64(targetItem.imageUrl),
      ]);
      const res = await requestColabTryOn(colabEndpoint, {
        personImageBase64: personB64,
        garmentImageBase64: garmentB64,
        category: mapCategoryToVtonSlot(targetItem.category),
      });
      setAiTryOnResultUrl(res.resultImageDataUrl);
      showToast(
        `${res.engine} 真人实穿完成（${(res.elapsedMs / 1000).toFixed(1)}s）`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Colab CatVTON 推理失败');
    } finally {
      setAiProcessingLabel(null);
    }
  }, [colabEndpoint, colabHealth, wornItems, activeGarmentList, currentModel, showToast]);

  const handleRunColab3DGS = useCallback(async () => {
    if (!colabEndpoint || !colabHealth?.ok) {
      setComputeOpen(true);
      showToast('请先连接免费 Colab T4 算力节点，或在「3DGS & 量体」直接拖入本地 .ply/.splat');
      return;
    }
    const sourceUrl =
      aiTryOnResultUrl ?? matchedPhotorealisticLook?.photorealisticUrl ?? currentModel.imageUrl;

    setAiProcessingLabel('LGM 多视角扩散 → 3DGS 高斯点云重建中...');
    try {
      const imgB64 = await imageUrlToBase64(sourceUrl);
      const res = await requestColab3DGS(colabEndpoint, imgB64);
      setExternalSplat({
        buffer: res.splatBuffer,
        label: `Colab ${res.engine} 实穿重建`,
        id: Date.now(),
      });
      setMirrorMode('fit3d');
      showToast(`3DGS 重建完成（${(res.elapsedMs / 1000).toFixed(1)}s），已载入 3DGS 空间！`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Colab 3DGS 重建失败');
    } finally {
      setAiProcessingLabel(null);
    }
  }, [
    colabEndpoint,
    colabHealth,
    aiTryOnResultUrl,
    matchedPhotorealisticLook,
    currentModel,
    showToast,
  ]);

  const handleToggleTheme = useCallback(() => {
    setStudioTheme((prev) => {
      const next: StudioThemeMode = prev === 'obsidian' ? 'ivory' : 'obsidian';
      void storage.saveMeta('studioTheme', next);
      return next;
    });
  }, []);

  const handleToggleWear = useCallback(
    (item: GarmentItem) => {
      const next = toggleGarmentInOutfit(outfit, item);
      commitOutfit(next);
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

  const handleRemoveSlot = useCallback(
    (cat: GarmentCategory) => {
      const item = wornItems[cat];
      if (!item) return;
      commitOutfit(toggleGarmentInOutfit(outfit, item));
    },
    [wornItems, outfit, commitOutfit]
  );

  const handleUpdateFit = useCallback(
    (cat: GarmentCategory, patch: Partial<FitTransform>) => {
      setHistory((prev) => ({
        ...prev,
        present: updateSlotFit(prev.present, cat, patch),
      }));
    },
    []
  );

  const handleResetFit = useCallback(
    (cat: GarmentCategory) => {
      const item = wornItems[cat];
      commitOutfit(resetSlotFit(outfit, cat, item?.defaultFit));
      showToast('已重置该单品版型位置');
    },
    [wornItems, outfit, commitOutfit, showToast]
  );

  const handleToggleTuckTop = useCallback(() => {
    commitOutfit(toggleTuckTop(outfit));
  }, [outfit, commitOutfit]);

  const handleSwitchMode = useCallback((mode: MirrorMode) => {
    setMirrorMode(mode);
    setSelectedFitCat(null);
    setTelemetry((prev) => ({ ...prev, modeSwitches: prev.modeSwitches + 1 }));
  }, []);

  const handleGenerateStyle = useCallback(
    (theme: StyleTag | 'random') => {
      const next = generateStyledOutfit(allGarments, theme);
      commitOutfit(next);
      setTelemetry((prev) => ({ ...prev, tryOnEvents: prev.tryOnEvents + 4 }));
      showToast(theme === 'random' ? '已生成随机混搭造型' : `已生成「${theme}风」搭配`);
    },
    [allGarments, commitOutfit, showToast]
  );

  const handleToggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      void storage.saveMeta('favorites', [...next]);
      return next;
    });
  }, []);

  const handleToggleRack = useCallback(
    (id: string) => {
      setRackIds((prev) => {
        const next = new Set(prev);
        const adding = !next.has(id);
        if (adding) next.add(id);
        else next.delete(id);
        void storage.saveMeta('rackIds', [...next]);
        showToast(adding ? '已挂入「今日试衣架」' : '已移出试衣架');
        return next;
      });
    },
    [showToast]
  );

  const handleClearRack = useCallback(() => {
    setRackIds(new Set());
    void storage.saveMeta('rackIds', []);
    showToast('已清空今日试衣架');
  }, [showToast]);

  const handleShuffleFromRack = useCallback(() => {
    const rackItems = allGarments.filter((g) => rackIds.has(g.id));
    if (rackItems.length < 2) {
      showToast('请在试衣架内至少挂入 2 件不同品类单品');
      return;
    }
    const next = generateStyledOutfit(rackItems, 'random');
    commitOutfit(next);
    showToast('已从试衣架中生成专属混搭造型');
  }, [allGarments, rackIds, commitOutfit, showToast]);

  const handleAddCustomModel = useCallback(
    (model: ModelPreset) => {
      setCustomModels((prev) => {
        const next = [model, ...prev];
        void storage.saveMeta('customModels', next);
        return next;
      });
      setModelId(model.id);
      setCustomModelOpen(false);
      setMirrorMode('editorial');
      showToast(`已启用专属模特「${model.name}」`);
    },
    [showToast]
  );

  const handleAddCustomItem = useCallback(
    (item: GarmentItem) => {
      setCustomItems((prev) => [item, ...prev]);
      void storage.saveCustomItem(item);
      setActiveCategory(item.category);
      commitOutfit(toggleGarmentInOutfit(outfit, item));
      setUploadOpen(false);
      setTelemetry((prev) => ({
        ...prev,
        customUploads: prev.customUploads + 1,
        tryOnEvents: prev.tryOnEvents + 1,
      }));
      showToast(`已抠图入库并穿戴「${item.name}」`);
    },
    [outfit, commitOutfit, showToast]
  );

  const handleImportBatch = useCallback(
    (items: GarmentItem[], openMatrixAfter: boolean) => {
      setCustomItems((prev) => [...items, ...prev]);
      for (const item of items) {
        void storage.saveCustomItem(item);
      }
      // Automatically add newly batch-uploaded items onto today's Fitting Rack!
      setRackIds((prev) => {
        const next = new Set(prev);
        for (const item of items) next.add(item.id);
        void storage.saveMeta('rackIds', [...next]);
        return next;
      });
      setBatchUploadOpen(false);
      setTelemetry((prev) => ({
        ...prev,
        customUploads: prev.customUploads + items.length,
      }));
      if (items[0]) {
        setActiveCategory(items[0].category);
      }
      showToast(`成功批量抠图入库 ${items.length} 件单品，并已挂入试衣架！`);
      if (openMatrixAfter) {
        setMatrixOpen(true);
      }
    },
    [showToast]
  );

  const handleDeleteCustomItem = useCallback(
    (id: string) => {
      setCustomItems((prev) => prev.filter((item) => item.id !== id));
      void storage.deleteCustomItem(id);
      showToast('已删除自定义单品');
    },
    [showToast]
  );

  const handleSaveLook = useCallback(
    (name: string, occasion: string, customOutfit?: OutfitState) => {
      const targetOutfit = customOutfit ?? outfit;
      const newLook: SavedLook = {
        id: `look-${Date.now()}`,
        name,
        occasion,
        outfit: targetOutfit,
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
      showToast(`造型「${name}」已保存至造型本`);
    },
    [outfit, modelId, sceneId, matchedPhotorealisticLook, showToast]
  );

  const handleApplyLook = useCallback(
    (look: SavedLook) => {
      commitOutfit(look.outfit);
      setModelId(look.modelId);
      setSceneId(look.sceneId);
      setTelemetry((prev) => ({ ...prev, tryOnEvents: prev.tryOnEvents + 4 }));
      showToast(`已切换至「${look.name}」`);
    },
    [commitOutfit, showToast]
  );

  const handleDeleteLook = useCallback(
    (id: string) => {
      setSavedLooks((prev) => prev.filter((l) => l.id !== id));
      void storage.deleteLook(id);
      showToast('已删除该保存造型');
    },
    [showToast]
  );

  const handleChangeBodyProfile = useCallback((patch: Partial<BodyProfile>) => {
    setBodyProfile((prev) => {
      const next = { ...prev, ...patch };
      void storage.saveMeta('bodyProfile', next);
      return next;
    });
  }, []);

  const handleOpenPoster = useCallback(() => {
    const customStageDataUrl =
      mirrorMode === 'fit3d'
        ? runwayRef.current?.captureSnapshot() ?? null
        : matchedPhotorealisticLook?.photorealisticUrl ?? null;

    setPosterPayload({
      model: currentModel,
      scene: currentScene,
      outfit,
      wornItems,
      harmony,
      bodyProfile,
      customStageDataUrl,
    });
    setTelemetry((prev) => ({
      ...prev,
      postersExported: prev.postersExported + 1,
    }));
  }, [
    mirrorMode,
    matchedPhotorealisticLook,
    currentModel,
    currentScene,
    outfit,
    wornItems,
    harmony,
    bodyProfile,
  ]);

  const handleExportBackup = useCallback(() => {
    const json = serializeBackup({
      customItems,
      savedLooks,
      currentOutfit: outfit,
      avatar3D,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fitmirror-wardrobe-backup-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('已导出衣橱与造型备份 JSON');
  }, [customItems, savedLooks, outfit, avatar3D, showToast]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const bundle = parseBackup(text);
        for (const item of bundle.customItems) {
          await storage.saveCustomItem(item);
        }
        for (const look of bundle.savedLooks) {
          await storage.saveLook(look);
        }
        setCustomItems(bundle.customItems);
        setSavedLooks(bundle.savedLooks);
        commitOutfit(bundle.currentOutfit);
        setAvatar3D(bundle.avatar3D);
        showToast(
          `成功恢复 ${bundle.customItems.length} 件自传单品与 ${bundle.savedLooks.length} 套造型`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '导入失败，请检查文件格式');
      }
    },
    [commitOutfit, showToast]
  );

  // Bulk Closet Auto-Runway Carousel Timer
  useEffect(() => {
    if (!carouselPlaying || carouselQueue.length === 0) return;
    const timer = window.setInterval(() => {
      setCarouselIdx((prev) => {
        const nextIdx = (prev + 1) % carouselQueue.length;
        const cand = carouselQueue[nextIdx];
        if (cand) commitOutfit(cand.outfit);
        return nextIdx;
      });
    }, 3200);
    return () => window.clearInterval(timer);
  }, [carouselPlaying, carouselQueue, commitOutfit]);

  const handleStartCarousel = useCallback(
    (candidates: RankedOutfitCandidate[]) => {
      if (candidates.length === 0) return;
      setPitchActive(false);
      setCarouselQueue(candidates);
      setCarouselIdx(0);
      setCarouselPlaying(true);
      commitOutfit(candidates[0]!.outfit);
      showToast(`已开启 ${candidates.length} 套组合自动连穿走秀`);
    },
    [commitOutfit, showToast]
  );

  // Automated Executive Pitch Tour
  useEffect(() => {
    if (!pitchActive) {
      setPitchCaption(null);
      return;
    }

    const steps: Array<{ caption: string; run: () => void }> = [
      {
        caption: '① AI 360° 动态试衣镜 · 6/6 全系列支持左右拖拽丝滑环视 + 真实走秀动作',
        run: () => {
          const look = CURATED_LOOKS[0]!;
          setMirrorMode('editorial');
          setModelId(look.modelId);
          setSceneId(look.sceneId);
          commitOutfit(look.outfit);
        },
      },
      {
        caption: '② 同模特无缝换装 · 男装经典风衣 360° 实拍环视演播',
        run: () => {
          const look = CURATED_LOOKS[5]!;
          setMirrorMode('editorial');
          setModelId(look.modelId);
          setSceneId(look.sceneId);
          commitOutfit(look.outfit);
        },
      },
      {
        caption: '③ 3D 真人骨骼着装秀场 · 实时联动衣橱穿搭、T台漫步、激光量体与 5s 视频录制',
        run: () => {
          setMirrorMode('fit3d');
        },
      },
      {
        caption: '④ AB 实拍分屏对比镜 · 同模特两套造型中轴滑帘直观决策',
        run: () => {
          const lookA = CURATED_LOOKS[1]!;
          const lookB = CURATED_LOOKS[0]!;
          setCompareBaseline({
            outfit: lookA.outfit,
            modelId: lookA.modelId,
            label: `方案 A · ${lookA.name.split(' · ')[0]}`,
            photoUrl: lookA.photorealisticUrl ?? null,
          });
          setModelId(lookB.modelId);
          commitOutfit(lookB.outfit);
          setMirrorMode('compare');
        },
      },
      {
        caption: '⑤ OOTD 平铺展板 · 自动色卡诊断、面料档案与三维尺码匹配清单',
        run: () => {
          setMirrorMode('flatlay');
        },
      },
    ];

    let index = 0;
    steps[0]!.run();
    setPitchCaption(steps[0]!.caption);

    const timer = window.setInterval(() => {
      index = (index + 1) % steps.length;
      const step = steps[index]!;
      step.run();
      setPitchCaption(step.caption);
    }, 4500);

    return () => window.clearInterval(timer);
  }, [pitchActive, commitOutfit]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setHistory((prev) => (e.shiftKey ? redoHistory(prev) : undoHistory(prev)));
        return;
      }

      const catMatch = CATEGORIES.find((c) => c.shortcut === e.key);
      if (catMatch) {
        setActiveCategory(catMatch.id);
        return;
      }

      if (e.key.toLowerCase() === 'r') {
        handleGenerateStyle('random');
      } else if (e.key.toLowerCase() === 't') {
        handleToggleTuckTop();
      } else if (e.key.toLowerCase() === 'f') {
        setFocusMode((v) => !v);
      } else if (e.key === '?') {
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setFocusMode(false);
        setPitchActive(false);
        setCarouselPlaying(false);
        setCarouselQueue([]);
        setSelectedFitCat(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGenerateStyle, handleToggleTuckTop]);

  const modeTabs: { id: MirrorMode; label: string; icon: typeof Sparkles }[] = [
    { id: 'editorial', label: 'AI 360° 试衣镜', icon: Sparkles },
    { id: 'fit3d', label: '3DGS & 量体', icon: Box },
    { id: 'compare', label: 'AB 对比镜', icon: ArrowLeftRight },
    { id: 'flatlay', label: 'OOTD 展板', icon: LayoutGrid },
  ];

  const activeCarouselItem =
    carouselQueue.length > 0 ? carouselQueue[carouselIdx] ?? null : null;

  return (
    <div className="studio-shell flex h-full w-full flex-col overflow-hidden">
      {/* Architectural 52px Luxury Atelier Header OR Slim 42px Fullscreen Cinema Ribbon */}
      {focusMode ? (
        <header className="studio-header z-30 flex h-11 shrink-0 items-center justify-between gap-2 border-b px-4">
          <div className="flex items-center gap-2">
            <span className="font-serif text-sm font-bold tracking-[0.18em] text-[#D6B485]">
              FITMIRROR ATELIER
            </span>
            <span className="studio-text-muted hidden text-[10px] tracking-widest uppercase sm:inline">
              · CINEMA PROJECTION MODE
            </span>
          </div>

          <div className="studio-soft studio-border flex items-center gap-0.5 rounded-full border p-0.5">
            {modeTabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSwitchMode(id)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  mirrorMode === id
                    ? 'bg-[#D6B485] text-[#121110]'
                    : 'studio-text-muted hover:opacity-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              title={studioTheme === 'obsidian' ? '切换至高定象牙主题' : '切换至暗夜画廊主题'}
              className="studio-card studio-text rounded-full border p-1.5 transition hover:border-[#D6B485]"
            >
              {studioTheme === 'obsidian' ? (
                <Sun className="h-3.5 w-3.5 text-[#D6B485]" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="flex items-center gap-1.5 rounded-full bg-[#C4654A] px-3 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
            >
              <Minimize2 className="h-3 w-3" />
              退出大屏 (Esc)
            </button>
          </div>
        </header>
      ) : (
        <header className="studio-header z-30 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-4">
          {/* Brand Identity */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D6B485]/40 bg-[#121110] text-[#D6B485] shadow-xs">
              <span className="font-serif text-sm font-bold tracking-wider">FM</span>
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="studio-text whitespace-nowrap font-serif text-base font-semibold tracking-wide xl:text-lg">
                FitMirror Atelier
              </h1>
              <span className="hidden whitespace-nowrap rounded-full border border-[#D6B485]/35 bg-[#D6B485]/12 px-2 py-0.5 text-[9px] font-semibold tracking-[0.16em] text-[#D6B485] uppercase xl:inline-block">
                V7 · 3DGS
              </span>
            </div>
          </div>

          {/* Center 4-Mode Mirror Switcher */}
          <nav
            aria-label="试衣镜视图切换"
            className="studio-soft studio-border flex shrink-0 items-center gap-0.5 rounded-full border p-0.5"
          >
            {modeTabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={mirrorMode === id}
                onClick={() => handleSwitchMode(id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors xl:px-3 ${
                  mirrorMode === id
                    ? 'studio-btn-primary shadow-xs'
                    : 'bg-transparent studio-text-muted hover:opacity-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{label}</span>
              </button>
            ))}
          </nav>

          {/* Right Action Controls (Refined & Uncluttered) */}
          <div className="flex items-center gap-1.5">
            <div className="studio-soft studio-border hidden items-center gap-0.5 rounded-full border p-0.5 2xl:flex">
              <button
                type="button"
                title="撤销 (Ctrl+Z)"
                disabled={history.past.length === 0}
                onClick={() => setHistory((prev) => undoHistory(prev))}
                className="studio-text-muted rounded-full p-1.5 hover:opacity-100 disabled:opacity-25"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="重做 (Ctrl+Shift+Z)"
                disabled={history.future.length === 0}
                onClick={() => setHistory((prev) => redoHistory(prev))}
                className="studio-text-muted rounded-full p-1.5 hover:opacity-100 disabled:opacity-25"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="清空当前穿搭"
                onClick={() => {
                  commitOutfit(clearOutfit());
                  showToast('已恢复默认素模状态');
                }}
                className="studio-text-muted rounded-full p-1.5 hover:text-red-500"
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setComputeOpen(true)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                colabHealth?.ok
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                  : 'border-[#D6B485]/40 bg-[#D6B485]/12 text-[#D6B485] hover:bg-[#D6B485] hover:text-[#121110]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">
                {colabHealth?.ok ? 'T4 已连接' : 'Colab 算力'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMatrixOpen(true)}
              className="studio-card studio-text hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:border-[#D6B485] md:flex"
            >
              <Layers className="h-3.5 w-3.5 text-[#C4654A]" />
              批量组套
            </button>

            <button
              type="button"
              onClick={() => setExecutiveOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-[#D6B485]/40 bg-[#D6B485]/12 px-3 py-1.5 text-xs font-semibold text-[#D6B485] transition hover:bg-[#D6B485] hover:text-[#121110]"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">商业演示舱</span>
            </button>

            <button
              type="button"
              onClick={() => setPitchActive((v) => !v)}
              className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition lg:flex ${
                pitchActive
                  ? 'bg-[#C4654A] text-white'
                  : 'studio-card studio-text border hover:border-[#D6B485]'
              }`}
            >
              {pitchActive ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  停止路演
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current text-[#C4654A]" />
                  一键路演
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenPoster}
              className="studio-btn-primary flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">导出海报</span>
            </button>

            {/* Fullscreen Smart-Mirror / 4K Bidding Projection Toggle */}
            <button
              type="button"
              title="大屏投影演示模式 (快捷键 F)"
              onClick={() => setFocusMode(true)}
              className="studio-card studio-text hidden items-center gap-1 rounded-full border p-1.5 transition hover:border-[#D6B485] md:inline-flex"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            {/* Obsidian / Ivory Luxury Studio Theme Toggle */}
            <button
              type="button"
              title={studioTheme === 'obsidian' ? '切换至高定象牙主题' : '切换至暗夜画廊主题'}
              onClick={handleToggleTheme}
              className="studio-card studio-text rounded-full border p-1.5 transition hover:border-[#D6B485]"
            >
              {studioTheme === 'obsidian' ? (
                <Sun className="h-3.5 w-3.5 text-[#D6B485]" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              title="键盘快捷键 (?)"
              onClick={() => setShortcutsOpen(true)}
              className="studio-text-muted hidden rounded-full p-1.5 hover:opacity-100 xl:inline-flex"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Main Studio Workbench */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Wardrobe & Fitting Rack Panel */}
        {!focusMode && (
          <div className="hidden h-full w-72 shrink-0 lg:block xl:w-80">
            <WardrobeSidebar
              items={allGarments}
              activeCategory={activeCategory}
              outfitSlots={outfit.slots}
              favorites={favorites}
              rackIds={rackIds}
              onSelectCategory={setActiveCategory}
              onToggleWear={handleToggleWear}
              onToggleFavorite={handleToggleFavorite}
              onToggleRack={handleToggleRack}
              onClearRack={handleClearRack}
              onShuffleFromRack={handleShuffleFromRack}
              onDeleteCustomItem={handleDeleteCustomItem}
              onOpenUpload={(cat) => {
                setUploadCategory(cat);
                setUploadOpen(true);
              }}
              onOpenBatchUpload={() => setBatchUploadOpen(true)}
              onOpenMatrix={() => setMatrixOpen(true)}
            />
          </div>
        )}

        {/* Center Flagship Fitting Mirror Stage */}
        <section className="relative h-full min-w-0 flex-1 overflow-hidden">
          {mirrorMode === 'editorial' && (
            <EditorialMirror
              model={currentModel}
              scene={currentScene}
              outfit={outfit}
              wornItems={wornItems}
              morphs={morphs}
              palette={harmony.palette}
              studioTheme={studioTheme}
              matchedPhotorealisticLook={matchedPhotorealisticLook}
              curatedLooks={CURATED_LOOKS}
              selectedCategory={selectedFitCat}
              onSelectCategory={setSelectedFitCat}
              onUpdateFit={handleUpdateFit}
              onResetFit={handleResetFit}
              onRemoveSlot={handleRemoveSlot}
              onToggleTuckTop={handleToggleTuckTop}
              onApplyLook={handleApplyLook}
              models={allModels}
              scenes={SCENE_PRESETS}
              onChangeModel={setModelId}
              onChangeScene={setSceneId}
              onOpenCustomModelUpload={() => setCustomModelOpen(true)}
              colabConnected={Boolean(colabHealth?.ok)}
              aiTryOnResultUrl={aiTryOnResultUrl}
              aiProcessingLabel={aiProcessingLabel}
              onRunColabTryOn={handleRunColabTryOn}
              onRunColab3DGS={handleRunColab3DGS}
              onClearAiTryOn={() => setAiTryOnResultUrl(null)}
            />
          )}

          {mirrorMode === 'fit3d' && (
            <Runway3DView
              ref={runwayRef}
              morphs={morphs}
              bodyProfile={bodyProfile}
              lighting={avatar3D.lighting}
              studioTheme={studioTheme}
              externalSplat={externalSplat}
              onChangeLighting={(lighting) =>
                setAvatar3D((prev) => ({ ...prev, lighting }))
              }
              onOpenCompute={() => setComputeOpen(true)}
              onNotify={showToast}
            />
          )}

          {mirrorMode === 'compare' && (
            <CompareMirror
              model={currentModel}
              scene={currentScene}
              studioTheme={studioTheme}
              outfitA={compareBaseline.outfit}
              outfitB={outfit}
              photoUrlA={compareBaseline.photoUrl}
              photoUrlB={matchedPhotorealisticLook?.photorealisticUrl ?? null}
              labelA={compareBaseline.label}
              labelB={
                matchedPhotorealisticLook
                  ? `方案 B · ${matchedPhotorealisticLook.name.split(' · ')[0]}`
                  : '方案 B · 当前自由搭配'
              }
              wardrobeMap={wardrobeMap}
              onLockCurrentAsA={() => {
                setCompareBaseline({
                  outfit,
                  modelId,
                  label: matchedPhotorealisticLook
                    ? `方案 A · ${matchedPhotorealisticLook.name.split(' · ')[0]}`
                    : '方案 A · 已锁定搭配',
                  photoUrl: matchedPhotorealisticLook?.photorealisticUrl ?? null,
                });
                showToast('已将当前方案锁定为「基准 A」');
              }}
              onAdoptA={() => {
                commitOutfit(compareBaseline.outfit);
                setModelId(compareBaseline.modelId);
                showToast('已切换采用「方案 A」');
              }}
            />
          )}

          {mirrorMode === 'flatlay' && (
            <FlatLayBoard
              wornItems={wornItems}
              harmony={harmony}
              bodyProfile={bodyProfile}
              onRemoveSlot={handleRemoveSlot}
              onOpenPoster={handleOpenPoster}
            />
          )}

          {/* Auto-Closet Runway Carousel Floating Bar */}
          {activeCarouselItem && (
            <div className="absolute top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#D6B485]/45 bg-[#121110]/92 px-3.5 py-2 text-xs text-[#F4EFE6] shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  const prevIdx =
                    (carouselIdx - 1 + carouselQueue.length) % carouselQueue.length;
                  setCarouselIdx(prevIdx);
                  commitOutfit(carouselQueue[prevIdx]!.outfit);
                }}
                className="rounded-full p-1 hover:bg-white/15"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCarouselPlaying((v) => !v)}
                className="rounded-full bg-[#C4654A] p-1 text-white"
              >
                {carouselPlaying ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3 fill-current" />
                )}
              </button>
              <span className="max-w-44 truncate font-semibold">
                {carouselIdx + 1}/{carouselQueue.length} · {activeCarouselItem.title}
              </span>
              <span className="font-mono text-[10px] text-[#D6B485]">
                {activeCarouselItem.harmony.score}分
              </span>
              <button
                type="button"
                title="收藏该套组合"
                onClick={() =>
                  handleSaveLook(
                    activeCarouselItem.title,
                    '批量组套严选',
                    activeCarouselItem.outfit
                  )
                }
                className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] hover:bg-[#D6B485] hover:text-[#121110]"
              >
                <BookmarkPlus className="mr-0.5 inline h-3 w-3" />
                收藏
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (carouselIdx + 1) % carouselQueue.length;
                  setCarouselIdx(nextIdx);
                  commitOutfit(carouselQueue[nextIdx]!.outfit);
                }}
                className="rounded-full p-1 hover:bg-white/15"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCarouselPlaying(false);
                  setCarouselQueue([]);
                }}
                className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] hover:bg-white/25"
              >
                结束
              </button>
            </div>
          )}

          {/* Automated Pitch Tour Floating Caption */}
          {pitchActive && pitchCaption && (
            <div className="absolute top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#D6B485]/45 bg-[#121110]/92 px-5 py-2.5 text-xs font-medium text-[#F4EFE6] shadow-2xl backdrop-blur-md">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#C4654A]" />
              <span>{pitchCaption}</span>
              <button
                type="button"
                onClick={() => setPitchActive(false)}
                className="ml-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] hover:bg-white/25"
              >
                退出
              </button>
            </div>
          )}

          {/* Toast Notification */}
          {toast && (
            <div className="pointer-events-none absolute bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#D6B485]/30 bg-[#121110]/92 px-4 py-2 text-xs font-medium text-[#F4EFE6] shadow-2xl backdrop-blur-md">
              {toast}
            </div>
          )}
        </section>

        {/* Right Styling, Sizing & Lookbook Panel */}
        {!focusMode && (
          <div className="hidden h-full w-72 shrink-0 lg:block xl:w-80">
            <StylingPanel
              harmony={harmony}
              wornItems={wornItems}
              bodyProfile={bodyProfile}
              savedLooks={savedLooks}
              curatedLooks={CURATED_LOOKS}
              onChangeBodyProfile={handleChangeBodyProfile}
              onGenerateStyle={handleGenerateStyle}
              onSaveCurrentLook={(name, occ) => handleSaveLook(name, occ)}
              onApplyLook={handleApplyLook}
              onDeleteLook={handleDeleteLook}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onOpenPoster={handleOpenPoster}
              onOpenMatrix={() => setMatrixOpen(true)}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {!focusMode && (
        <div className="studio-panel studio-border z-30 flex shrink-0 items-center justify-around border-t px-3 py-2 lg:hidden">
          <button
            type="button"
            onClick={() =>
              setMobileSheet((prev) => (prev === 'wardrobe' ? 'none' : 'wardrobe'))
            }
            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              mobileSheet === 'wardrobe'
                ? 'studio-btn-primary'
                : 'studio-soft studio-text'
            }`}
          >
            <Shirt className="h-3.5 w-3.5" />
            衣橱 ({allGarments.length})
          </button>

          <button
            type="button"
            onClick={() => setMatrixOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-[#C4654A] px-4 py-2 text-xs font-semibold text-white"
          >
            <Layers className="h-3.5 w-3.5" />
            批量组套
          </button>

          <button
            type="button"
            onClick={() =>
              setMobileSheet((prev) => (prev === 'inspector' ? 'none' : 'inspector'))
            }
            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
              mobileSheet === 'inspector'
                ? 'studio-btn-primary'
                : 'studio-soft studio-text'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            诊断 & 尺码
          </button>
        </div>
      )}

      {/* Mobile Overlay Sheet */}
      {mobileSheet !== 'none' && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/55 lg:hidden"
          onClick={() => setMobileSheet('none')}
        >
          <div
            className="studio-panel h-[72vh] w-full overflow-hidden rounded-t-3xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {mobileSheet === 'wardrobe' ? (
              <WardrobeSidebar
                items={allGarments}
                activeCategory={activeCategory}
                outfitSlots={outfit.slots}
                favorites={favorites}
                rackIds={rackIds}
                onSelectCategory={setActiveCategory}
                onToggleWear={handleToggleWear}
                onToggleFavorite={handleToggleFavorite}
                onToggleRack={handleToggleRack}
                onClearRack={handleClearRack}
                onShuffleFromRack={handleShuffleFromRack}
                onDeleteCustomItem={handleDeleteCustomItem}
                onOpenUpload={(cat) => {
                  setMobileSheet('none');
                  setUploadCategory(cat);
                  setUploadOpen(true);
                }}
                onOpenBatchUpload={() => {
                  setMobileSheet('none');
                  setBatchUploadOpen(true);
                }}
                onOpenMatrix={() => {
                  setMobileSheet('none');
                  setMatrixOpen(true);
                }}
              />
            ) : (
              <StylingPanel
                harmony={harmony}
                wornItems={wornItems}
                bodyProfile={bodyProfile}
                savedLooks={savedLooks}
                curatedLooks={CURATED_LOOKS}
                onChangeBodyProfile={handleChangeBodyProfile}
                onGenerateStyle={handleGenerateStyle}
                onSaveCurrentLook={(name, occ) => handleSaveLook(name, occ)}
                onApplyLook={(look) => {
                  handleApplyLook(look);
                  setMobileSheet('none');
                }}
                onDeleteLook={handleDeleteLook}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onOpenPoster={() => {
                  setMobileSheet('none');
                  handleOpenPoster();
                }}
                onOpenMatrix={() => {
                  setMobileSheet('none');
                  setMatrixOpen(true);
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <GarmentUploadModal
        open={uploadOpen}
        initialCategory={uploadCategory}
        onClose={() => setUploadOpen(false)}
        onConfirm={handleAddCustomItem}
      />

      <BatchUploadModal
        open={batchUploadOpen}
        onClose={() => setBatchUploadOpen(false)}
        onImportBatch={handleImportBatch}
      />

      <CustomModelModal
        open={customModelOpen}
        onClose={() => setCustomModelOpen(false)}
        onConfirm={handleAddCustomModel}
      />

      <ComputeModal
        open={computeOpen}
        endpoint={colabEndpoint}
        health={colabHealth}
        onClose={() => setComputeOpen(false)}
        onConnected={(url, status) => {
          const saved = saveColabEndpoint(url);
          setColabEndpoint(saved);
          setColabHealth(status);
          setComputeOpen(false);
          showToast(`已成功连接 ${status.gpuName}（CatVTON + 3DGS 就绪）`);
        }}
        onDisconnect={() => {
          saveColabEndpoint('');
          setColabEndpoint('');
          setColabHealth(null);
          showToast('已断开 Colab T4 节点，切回本地演示模式');
        }}
      />

      <OutfitMatrixModal
        open={matrixOpen}
        wardrobe={allGarments}
        onClose={() => setMatrixOpen(false)}
        onApplyCandidate={(cand) => {
          commitOutfit(cand.outfit);
          showToast(`已试穿「${cand.title}」`);
        }}
        onSaveCandidate={(cand) =>
          handleSaveLook(cand.title, '批量组套严选', cand.outfit)
        }
        onStartCarousel={handleStartCarousel}
      />

      <PosterModal
        open={Boolean(posterPayload)}
        payload={posterPayload}
        onClose={() => setPosterPayload(null)}
      />

      <ExecutiveModal
        open={executiveOpen}
        telemetry={telemetry}
        totalGarments={allGarments.length}
        savedLooksCount={savedLooks.length + CURATED_LOOKS.length}
        avgSizeConfidence={avgSizeConfidence}
        onClose={() => setExecutiveOpen(false)}
        onStartPitchTour={() => setPitchActive(true)}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
