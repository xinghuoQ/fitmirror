import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Box,
  Camera,
  Eraser,
  HelpCircle,
  LayoutGrid,
  Play,
  Redo2,
  Shirt,
  Sliders,
  Sparkles,
  Square,
  Undo2,
} from 'lucide-react';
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
  type ModelPresetId,
  type OutfitState,
  type SavedLook,
  type ScenePresetId,
  type StyleTag,
  type TryOnTelemetry,
} from '@/types/wardrobe';
import { WardrobeSidebar } from '@/components/wardrobe/WardrobeSidebar';
import { EditorialMirror } from '@/components/mirror/EditorialMirror';
import { Runway3DView, type Runway3DHandle } from '@/components/mirror/Runway3DView';
import { CompareMirror } from '@/components/mirror/CompareMirror';
import { FlatLayBoard } from '@/components/mirror/FlatLayBoard';
import { StylingPanel } from '@/components/inspector/StylingPanel';
import { GarmentUploadModal } from '@/components/studio/GarmentUploadModal';
import { PosterModal } from '@/components/modals/PosterModal';
import { ExecutiveModal } from '@/components/modals/ExecutiveModal';
import { ShortcutsModal } from '@/components/modals/ShortcutsModal';
import type { PosterPayload } from '@/core/posterExporter';

const storage = createWardrobeStorage();

type MobileSheet = 'none' | 'wardrobe' | 'inspector';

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

export default function App() {
  const defaultLook = CURATED_LOOKS[0]!;

  const [customItems, setCustomItems] = useState<GarmentItem[]>([]);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(['outer-trench-khaki', 'top-stripe-mariniere']));
  const [activeCategory, setActiveCategory] = useState<GarmentCategory>('outerwear');
  const [mirrorMode, setMirrorMode] = useState<MirrorMode>('editorial');
  const [modelId, setModelId] = useState<ModelPresetId>(defaultLook.modelId);
  const [sceneId, setSceneId] = useState<ScenePresetId>(defaultLook.sceneId);
  const [avatar3D, setAvatar3D] = useState<Avatar3DConfig>(DEFAULT_AVATAR_3D);
  const [bodyProfile, setBodyProfile] = useState<BodyProfile>(DEFAULT_BODY_PROFILE);

  const [history, setHistory] = useState<OutfitHistory>(() =>
    createHistory(defaultLook.outfit)
  );
  const [compareBaseline, setCompareBaseline] = useState<OutfitState>(
    CURATED_LOOKS[1]!.outfit
  );
  const [selectedFitCat, setSelectedFitCat] = useState<GarmentCategory | null>(null);
  const [telemetry, setTelemetry] = useState<TryOnTelemetry>(INITIAL_TELEMETRY);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<GarmentCategory>('top');
  const [posterPayload, setPosterPayload] = useState<PosterPayload | null>(null);
  const [executiveOpen, setExecutiveOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [pitchActive, setPitchActive] = useState(false);
  const [pitchCaption, setPitchCaption] = useState<string | null>(null);

  const runwayRef = useRef<Runway3DHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Hydrate persisted custom wardrobe & looks from IndexedDB
  useEffect(() => {
    let mounted = true;
    Promise.all([
      storage.loadCustomItems(),
      storage.loadSavedLooks(),
      storage.loadMeta<string[]>('favorites'),
      storage.loadMeta<BodyProfile>('bodyProfile'),
    ]).then(([items, looks, favs, profile]) => {
      if (!mounted) return;
      if (items.length > 0) setCustomItems(items);
      if (looks.length > 0) setSavedLooks(looks);
      if (favs && favs.length > 0) setFavorites(new Set(favs));
      if (profile) setBodyProfile(profile);
    });
    return () => {
      mounted = false;
    };
  }, []);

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
    if (activeGarmentList.length === 0) return 90;
    const sum = activeGarmentList.reduce(
      (acc, item) => acc + recommendGarmentSize(bodyProfile, item.category).confidence,
      0
    );
    return Math.round(sum / activeGarmentList.length);
  }, [activeGarmentList, bodyProfile]);

  const currentModel = useMemo(
    () => MODEL_PRESETS.find((m) => m.id === modelId) ?? MODEL_PRESETS[0]!,
    [modelId]
  );

  const currentScene = useMemo(
    () => SCENE_PRESETS.find((s) => s.id === sceneId) ?? SCENE_PRESETS[0]!,
    [sceneId]
  );

  const commitOutfit = useCallback((next: OutfitState) => {
    setHistory((prev) => pushHistory(prev, next));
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
      showToast(theme === 'random' ? '已生成随机惊喜穿搭' : `已生成「${theme}风」整套搭配`);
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

  const handleDeleteCustomItem = useCallback(
    (id: string) => {
      setCustomItems((prev) => prev.filter((item) => item.id !== id));
      void storage.deleteCustomItem(id);
      showToast('已删除自定义单品');
    },
    [showToast]
  );

  const handleSaveLook = useCallback(
    (name: string, occasion: string) => {
      const newLook: SavedLook = {
        id: `look-${Date.now()}`,
        name,
        occasion,
        outfit,
        modelId,
        sceneId,
        createdAt: Date.now(),
      };
      setSavedLooks((prev) => [newLook, ...prev]);
      void storage.saveLook(newLook);
      setTelemetry((prev) => ({ ...prev, looksSaved: prev.looksSaved + 1 }));
      showToast(`造型「${name}」已保存至本地造型本`);
    },
    [outfit, modelId, sceneId, showToast]
  );

  const handleApplyLook = useCallback(
    (look: SavedLook) => {
      commitOutfit(look.outfit);
      setModelId(look.modelId);
      setSceneId(look.sceneId);
      setTelemetry((prev) => ({ ...prev, tryOnEvents: prev.tryOnEvents + 4 }));
      showToast(`已一键试穿「${look.name}」`);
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
      mirrorMode === 'runway3d' ? runwayRef.current?.captureSnapshot() ?? null : null;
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
  }, [mirrorMode, currentModel, currentScene, outfit, wornItems, harmony, bodyProfile]);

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
    showToast('已导出完整衣橱与造型备份 JSON');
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
        showToast(`成功恢复 ${bundle.customItems.length} 件自传单品与 ${bundle.savedLooks.length} 套造型`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '导入失败，请检查文件格式');
      }
    },
    [commitOutfit, showToast]
  );

  // Automated Pitch Presentation Tour for Bidding / Proposal Demos
  useEffect(() => {
    if (!pitchActive) {
      setPitchCaption(null);
      return;
    }

    const steps: Array<{ caption: string; run: () => void }> = [
      {
        caption: '① 2D 实景试衣镜 · 法式风衣多层叠穿与巴黎影棚氛围',
        run: () => {
          setMirrorMode('editorial');
          const look = CURATED_LOOKS[0]!;
          setModelId(look.modelId);
          setSceneId(look.sceneId);
          commitOutfit(look.outfit);
        },
      },
      {
        caption: '② 跨模特与街景切换 · 东京青山街头叠穿实时预览',
        run: () => {
          const look = CURATED_LOOKS[2]!;
          setModelId(look.modelId);
          setSceneId(look.sceneId);
          commitOutfit(look.outfit);
        },
      },
      {
        caption: '③ AB 双方案分屏对比镜 · 色彩美学与整套预算直观 PK',
        run: () => {
          setModelId('female');
          setSceneId('atelier');
          setCompareBaseline(CURATED_LOOKS[0]!.outfit);
          commitOutfit(CURATED_LOOKS[1]!.outfit);
          setMirrorMode('compare');
        },
      },
      {
        caption: '④ 360° 参数化 3D 秀场 · 三围量体联动形变与聚光灯巡展',
        run: () => {
          setMirrorMode('runway3d');
          setAvatar3D((prev) => ({
            ...prev,
            lighting: 'spotlight',
            pose: 'turntable',
          }));
        },
      },
      {
        caption: '⑤ OOTD 平铺展板与商业 SKU 清单 · 推荐尺码与预算一键成单',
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
    }, 4200);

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
      } else if (e.key === '?') {
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPitchActive(false);
        setSelectedFitCat(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleGenerateStyle, handleToggleTuckTop]);

  const modeTabs: { id: MirrorMode; label: string; icon: typeof Sparkles }[] = [
    { id: 'editorial', label: '实景试衣镜', icon: Sparkles },
    { id: 'runway3d', label: '360° 3D秀场', icon: Box },
    { id: 'compare', label: 'AB 对比镜', icon: ArrowLeftRight },
    { id: 'flatlay', label: 'OOTD 展板', icon: LayoutGrid },
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F7F4EF] text-[#181614]">
      {/* Luxury Atelier Top Header */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E6E0D6] bg-white/95 px-4 backdrop-blur-md">
        {/* Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#181614] text-[#D6B485] shadow-xs">
            <span className="font-serif text-base font-bold">FM</span>
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-base font-bold tracking-tight text-[#181614]">
                FitMirror Atelier
              </h1>
              <span className="hidden rounded-full bg-[#F3EFE8] px-2 py-0.5 text-[10px] font-semibold text-[#B08A5A] sm:inline-block">
                V3.0 旗舰版
              </span>
            </div>
            <p className="hidden text-[10px] text-[#847D74] md:block">
              智慧虚拟试衣间 · 2.5D 实景 / 3D 参数化人台 / 量体尺码 / 智能抠图
            </p>
          </div>
        </div>

        {/* Center Quad-View Mirror Mode Switcher */}
        <nav
          aria-label="试衣镜视图切换"
          className="flex items-center gap-1 rounded-full border border-[#E6E0D6] bg-[#F5F1EA] p-1"
        >
          {modeTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleSwitchMode(id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                mirrorMode === id
                  ? 'bg-[#181614] text-[#F7F4EF] shadow-xs'
                  : 'text-[#6E675E] hover:text-[#181614]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </nav>

        {/* Right Action Controls */}
        <div className="flex items-center gap-1.5">
          {/* Undo / Redo / Clear */}
          <div className="hidden items-center gap-0.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F4] p-0.5 lg:flex">
            <button
              type="button"
              title="撤销 (Ctrl+Z)"
              disabled={history.past.length === 0}
              onClick={() => setHistory((prev) => undoHistory(prev))}
              className="rounded-full p-1.5 text-[#5C564F] hover:bg-white hover:text-[#181614] disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="重做 (Ctrl+Shift+Z)"
              disabled={history.future.length === 0}
              onClick={() => setHistory((prev) => redoHistory(prev))}
              className="rounded-full p-1.5 text-[#5C564F] hover:bg-white hover:text-[#181614] disabled:opacity-30"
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
              className="rounded-full p-1.5 text-[#5C564F] hover:bg-white hover:text-red-600"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExecutiveOpen(true)}
            className="flex items-center gap-1.5 rounded-full border border-[#D8C5A8] bg-[#FAF4EA] px-3 py-1.5 text-xs font-semibold text-[#8A6434] transition hover:bg-[#181614] hover:text-[#D6B485] hover:border-[#181614]"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">商业演示舱</span>
          </button>

          <button
            type="button"
            onClick={() => setPitchActive((v) => !v)}
            className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition sm:flex ${
              pitchActive
                ? 'bg-[#C4654A] text-white'
                : 'border border-[#E6E0D6] bg-white text-[#181614] hover:bg-[#F3EFE8]'
            }`}
          >
            {pitchActive ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                停止演播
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
            className="flex items-center gap-1.5 rounded-full bg-[#181614] px-3.5 py-1.5 text-xs font-semibold text-[#F7F4EF] transition hover:bg-[#C4654A]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">导出海报</span>
          </button>

          <button
            type="button"
            title="键盘快捷键 (?)"
            onClick={() => setShortcutsOpen(true)}
            className="hidden rounded-full p-1.5 text-[#847D74] hover:bg-[#F3EFE8] hover:text-[#181614] md:inline-flex"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main 3-Column Studio Workbench */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Wardrobe Panel (Desktop permanent / Mobile drawer) */}
        <div className="hidden h-full w-72 shrink-0 lg:block xl:w-80">
          <WardrobeSidebar
            items={allGarments}
            activeCategory={activeCategory}
            outfitSlots={outfit.slots}
            favorites={favorites}
            onSelectCategory={setActiveCategory}
            onToggleWear={handleToggleWear}
            onToggleFavorite={handleToggleFavorite}
            onDeleteCustomItem={handleDeleteCustomItem}
            onOpenUpload={(cat) => {
              setUploadCategory(cat);
              setUploadOpen(true);
            }}
          />
        </div>

        {/* Center Fitting Mirror Stage */}
        <section className="relative flex-1 min-w-0 h-full overflow-hidden">
          {mirrorMode === 'editorial' && (
            <EditorialMirror
              model={currentModel}
              scene={currentScene}
              outfit={outfit}
              wornItems={wornItems}
              morphs={morphs}
              selectedCategory={selectedFitCat}
              onSelectCategory={setSelectedFitCat}
              onUpdateFit={handleUpdateFit}
              onResetFit={handleResetFit}
              onRemoveSlot={handleRemoveSlot}
              onToggleTuckTop={handleToggleTuckTop}
              models={MODEL_PRESETS}
              scenes={SCENE_PRESETS}
              onChangeModel={setModelId}
              onChangeScene={setSceneId}
            />
          )}

          {mirrorMode === 'runway3d' && (
            <Runway3DView
              ref={runwayRef}
              config={avatar3D}
              morphs={morphs}
              wornItems={wornItems}
              onChangeConfig={(patch) =>
                setAvatar3D((prev) => ({ ...prev, ...patch }))
              }
            />
          )}

          {mirrorMode === 'compare' && (
            <CompareMirror
              model={currentModel}
              scene={currentScene}
              outfitA={compareBaseline}
              outfitB={outfit}
              wardrobeMap={wardrobeMap}
              onLockCurrentAsA={() => {
                setCompareBaseline(outfit);
                showToast('已将当前穿搭锁定为「方案 A 基准」');
              }}
              onAdoptA={() => {
                commitOutfit(compareBaseline);
                showToast('已切换采用「方案 A」穿搭');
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

          {/* Automated Pitch Tour Floating Caption */}
          {pitchActive && pitchCaption && (
            <div className="absolute top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#181614]/90 px-5 py-2.5 text-xs font-medium text-[#F7F4EF] shadow-2xl backdrop-blur-md border border-[#D6B485]/40">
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
            <div className="pointer-events-none absolute bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#181614]/92 px-4 py-2 text-xs font-medium text-[#F7F4EF] shadow-xl">
              {toast}
            </div>
          )}
        </section>

        {/* Right Styling, Sizing & Lookbook Panel (Desktop permanent) */}
        <div className="hidden h-full w-76 shrink-0 lg:block xl:w-84">
          <StylingPanel
            harmony={harmony}
            wornItems={wornItems}
            bodyProfile={bodyProfile}
            savedLooks={savedLooks}
            curatedLooks={CURATED_LOOKS}
            onChangeBodyProfile={handleChangeBodyProfile}
            onGenerateStyle={handleGenerateStyle}
            onSaveCurrentLook={handleSaveLook}
            onApplyLook={handleApplyLook}
            onDeleteLook={handleDeleteLook}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onOpenPoster={handleOpenPoster}
          />
        </div>
      </main>

      {/* Mobile Bottom Sheet Navigation (visible < lg) */}
      <div className="z-30 flex shrink-0 items-center justify-around border-t border-[#E6E0D6] bg-white px-3 py-2 lg:hidden">
        <button
          type="button"
          onClick={() =>
            setMobileSheet((prev) => (prev === 'wardrobe' ? 'none' : 'wardrobe'))
          }
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            mobileSheet === 'wardrobe'
              ? 'bg-[#181614] text-[#F7F4EF]'
              : 'bg-[#F3EFE8] text-[#181614]'
          }`}
        >
          <Shirt className="h-3.5 w-3.5" />
          胶囊衣橱 ({allGarments.length})
        </button>

        <button
          type="button"
          onClick={() => handleGenerateStyle('random')}
          className="flex items-center gap-1.5 rounded-full bg-[#C4654A] px-4 py-2 text-xs font-semibold text-white"
        >
          <Sparkles className="h-3.5 w-3.5" />
          随机混搭
        </button>

        <button
          type="button"
          onClick={() =>
            setMobileSheet((prev) => (prev === 'inspector' ? 'none' : 'inspector'))
          }
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
            mobileSheet === 'inspector'
              ? 'bg-[#181614] text-[#F7F4EF]'
              : 'bg-[#F3EFE8] text-[#181614]'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          诊断 & 尺码
        </button>
      </div>

      {/* Mobile Overlay Sheet */}
      {mobileSheet !== 'none' && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/45 lg:hidden"
          onClick={() => setMobileSheet('none')}
        >
          <div
            className="h-[72vh] w-full overflow-hidden rounded-t-3xl bg-[#FAF8F4] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {mobileSheet === 'wardrobe' ? (
              <WardrobeSidebar
                items={allGarments}
                activeCategory={activeCategory}
                outfitSlots={outfit.slots}
                favorites={favorites}
                onSelectCategory={setActiveCategory}
                onToggleWear={handleToggleWear}
                onToggleFavorite={handleToggleFavorite}
                onDeleteCustomItem={handleDeleteCustomItem}
                onOpenUpload={(cat) => {
                  setMobileSheet('none');
                  setUploadCategory(cat);
                  setUploadOpen(true);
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
                onSaveCurrentLook={handleSaveLook}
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
