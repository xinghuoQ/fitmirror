import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Pause,
  Play,
  Shirt,
  Sliders,
} from 'lucide-react';
import type { RankedOutfitCandidate } from '@/core/batchOutfitEngine';
import type { PosterPayload } from '@/core/posterExporter';
import { CURATED_LOOKS, SCENE_PRESETS } from '@/data/starterWardrobe';
import {
  CATEGORIES,
  type GarmentCategory,
  type MirrorMode,
  type ModelPresetId,
  type OutfitState,
} from '@/types/wardrobe';
import { useWardrobeWorkspace } from '@/hooks/useWardrobeWorkspace';
import { useColabCompute } from '@/hooks/useColabCompute';
import { StudioHeader } from '@/components/layout/StudioHeader';
import { StageErrorBoundary } from '@/components/common/StageErrorBoundary';
import { WardrobeSidebar } from '@/components/wardrobe/WardrobeSidebar';
import { EditorialMirror } from '@/components/mirror/EditorialMirror';
import { CompareMirror } from '@/components/mirror/CompareMirror';
import { FlatLayBoard } from '@/components/mirror/FlatLayBoard';
import { StylingPanel } from '@/components/inspector/StylingPanel';
import type { Runway3DHandle } from '@/components/mirror/Runway3DView';

// Lazy-load Three.js WebGL 3DGS/Laser stage & heavy modals to keep cold-start JS lean
const Runway3DView = lazy(() => import('@/components/mirror/Runway3DView'));
const GarmentUploadModal = lazy(() =>
  import('@/components/studio/GarmentUploadModal').then((m) => ({
    default: m.GarmentUploadModal,
  }))
);
const BatchUploadModal = lazy(() =>
  import('@/components/studio/BatchUploadModal').then((m) => ({
    default: m.BatchUploadModal,
  }))
);
const CustomModelModal = lazy(() =>
  import('@/components/studio/CustomModelModal').then((m) => ({
    default: m.CustomModelModal,
  }))
);
const ComputeModal = lazy(() =>
  import('@/components/modals/ComputeModal').then((m) => ({ default: m.ComputeModal }))
);
const OutfitMatrixModal = lazy(() =>
  import('@/components/modals/OutfitMatrixModal').then((m) => ({
    default: m.OutfitMatrixModal,
  }))
);
const PosterModal = lazy(() =>
  import('@/components/modals/PosterModal').then((m) => ({ default: m.PosterModal }))
);
const ExecutiveModal = lazy(() =>
  import('@/components/modals/ExecutiveModal').then((m) => ({
    default: m.ExecutiveModal,
  }))
);
const ShortcutsModal = lazy(() =>
  import('@/components/modals/ShortcutsModal').then((m) => ({
    default: m.ShortcutsModal,
  }))
);

type MobileSheet = 'none' | 'wardrobe' | 'inspector';

export default function App() {
  const secondLook = CURATED_LOOKS[1]!;

  const [mirrorMode, setMirrorMode] = useState<MirrorMode>(() => {
    const p = new URLSearchParams(window.location.search).get('mode');
    if (p === 'fit3d' || p === 'compare' || p === 'flatlay' || p === 'editorial') {
      return p;
    }
    return 'editorial';
  });
  const [focusMode, setFocusMode] = useState<boolean>(
    () => new URLSearchParams(window.location.search).get('cinema') === '1'
  );
  const [selectedFitCat, setSelectedFitCat] = useState<GarmentCategory | null>(null);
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

  // Modal & drawer visibility
  const [uploadOpen, setUploadOpen] = useState(false);
  const [batchUploadOpen, setBatchUploadOpen] = useState(false);
  const [customModelOpen, setCustomModelOpen] = useState(false);
  const [computeOpen, setComputeOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<GarmentCategory>('top');
  const [posterPayload, setPosterPayload] = useState<PosterPayload | null>(null);
  const [executiveOpen, setExecutiveOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheet>('none');
  const [toast, setToast] = useState<string | null>(null);

  // Automated pitch tour & bulk closet auto-runway queue
  const [pitchActive, setPitchActive] = useState(false);
  const [pitchCaption, setPitchCaption] = useState<string | null>(null);
  const [carouselQueue, setCarouselQueue] = useState<RankedOutfitCandidate[]>([]);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [carouselPlaying, setCarouselPlaying] = useState(false);

  const runwayRef = useRef<Runway3DHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const clearAiTryOnRef = useRef<() => void>(() => {});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleOutfitMutated = useCallback(() => {
    clearAiTryOnRef.current();
  }, []);

  const ws = useWardrobeWorkspace(showToast, handleOutfitMutated);

  const colab = useColabCompute({
    onNotify: showToast,
    onOpenModal: () => setComputeOpen(true),
    onReconstructed3DGS: () => setMirrorMode('fit3d'),
  });
  clearAiTryOnRef.current = colab.clearAiTryOn;

  const handleSwitchMode = useCallback(
    (mode: MirrorMode) => {
      setMirrorMode(mode);
      setSelectedFitCat(null);
      ws.recordModeSwitch();
    },
    [ws.recordModeSwitch]
  );

  const handleOpenPoster = useCallback(() => {
    const customStageDataUrl =
      mirrorMode === 'fit3d'
        ? runwayRef.current?.captureSnapshot() ?? null
        : colab.aiTryOnResultUrl ?? ws.matchedPhotorealisticLook?.photorealisticUrl ?? null;

    setPosterPayload({
      model: ws.currentModel,
      scene: ws.currentScene,
      outfit: ws.outfit,
      wornItems: ws.wornItems,
      harmony: ws.harmony,
      bodyProfile: ws.bodyProfile,
      customStageDataUrl,
    });
    ws.recordPosterExport();
  }, [
    mirrorMode,
    colab.aiTryOnResultUrl,
    ws.matchedPhotorealisticLook,
    ws.currentModel,
    ws.currentScene,
    ws.outfit,
    ws.wornItems,
    ws.harmony,
    ws.bodyProfile,
    ws.recordPosterExport,
  ]);

  // Bulk Closet Auto-Runway Carousel Timer
  useEffect(() => {
    if (!carouselPlaying || carouselQueue.length === 0) return;
    const timer = window.setInterval(() => {
      setCarouselIdx((prev) => {
        const nextIdx = (prev + 1) % carouselQueue.length;
        const cand = carouselQueue[nextIdx];
        if (cand) ws.commitOutfit(cand.outfit);
        return nextIdx;
      });
    }, 3200);
    return () => window.clearInterval(timer);
  }, [carouselPlaying, carouselQueue, ws.commitOutfit]);

  const handleStartCarousel = useCallback(
    (candidates: RankedOutfitCandidate[]) => {
      if (candidates.length === 0) return;
      setPitchActive(false);
      setCarouselQueue(candidates);
      setCarouselIdx(0);
      setCarouselPlaying(true);
      ws.commitOutfit(candidates[0]!.outfit);
      showToast(`已开启 ${candidates.length} 套组合自动连穿走秀`);
    },
    [ws.commitOutfit, showToast]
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
          ws.setModelId(look.modelId);
          ws.setSceneId(look.sceneId);
          ws.commitOutfit(look.outfit);
        },
      },
      {
        caption: '② 同模特无缝换装 · 男装经典风衣 360° 实拍环视演播',
        run: () => {
          const look = CURATED_LOOKS[5]!;
          setMirrorMode('editorial');
          ws.setModelId(look.modelId);
          ws.setSceneId(look.sceneId);
          ws.commitOutfit(look.outfit);
        },
      },
      {
        caption: '③ WebGL 3DGS 实景空间 · 58,000 高斯球 60fps 渲染，支持拖入本地 .ply/.splat',
        run: () => setMirrorMode('fit3d'),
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
          ws.setModelId(lookB.modelId);
          ws.commitOutfit(lookB.outfit);
          setMirrorMode('compare');
        },
      },
      {
        caption: '⑤ OOTD 平铺展板 · 自动色卡诊断、面料档案与三维尺码匹配清单',
        run: () => setMirrorMode('flatlay'),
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
  }, [pitchActive, ws.commitOutfit, ws.setModelId, ws.setSceneId]);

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
        if (e.shiftKey) ws.redo();
        else ws.undo();
        return;
      }

      const catMatch = CATEGORIES.find((c) => c.shortcut === e.key);
      if (catMatch) {
        ws.setActiveCategory(catMatch.id);
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'r') ws.generateStyle('random');
      else if (lower === 't') ws.toggleTuck();
      else if (lower === 'f') setFocusMode((v) => !v);
      else if (e.key === '?') setShortcutsOpen((v) => !v);
      else if (e.key === 'Escape') {
        setFocusMode(false);
        setPitchActive(false);
        setCarouselPlaying(false);
        setCarouselQueue([]);
        setSelectedFitCat(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ws.undo, ws.redo, ws.setActiveCategory, ws.generateStyle, ws.toggleTuck]);

  const activeCarouselItem =
    carouselQueue.length > 0 ? carouselQueue[carouselIdx] ?? null : null;

  const renderWardrobe = (closeMobile = false) => (
    <WardrobeSidebar
      items={ws.allGarments}
      activeCategory={ws.activeCategory}
      outfitSlots={ws.outfit.slots}
      favorites={ws.favorites}
      rackIds={ws.rackIds}
      onSelectCategory={ws.setActiveCategory}
      onToggleWear={ws.toggleWear}
      onToggleFavorite={ws.toggleFavorite}
      onToggleRack={ws.toggleRack}
      onClearRack={ws.clearRack}
      onShuffleFromRack={ws.shuffleFromRack}
      onDeleteCustomItem={ws.deleteCustomItem}
      onOpenUpload={(cat) => {
        if (closeMobile) setMobileSheet('none');
        setUploadCategory(cat);
        setUploadOpen(true);
      }}
      onOpenBatchUpload={() => {
        if (closeMobile) setMobileSheet('none');
        setBatchUploadOpen(true);
      }}
      onOpenMatrix={() => {
        if (closeMobile) setMobileSheet('none');
        setMatrixOpen(true);
      }}
    />
  );

  const renderInspector = (closeMobile = false) => (
    <StylingPanel
      harmony={ws.harmony}
      wornItems={ws.wornItems}
      bodyProfile={ws.bodyProfile}
      savedLooks={ws.savedLooks}
      curatedLooks={CURATED_LOOKS}
      onChangeBodyProfile={ws.changeBodyProfile}
      onGenerateStyle={ws.generateStyle}
      onSaveCurrentLook={(name, occ) => ws.saveLook(name, occ)}
      onApplyLook={(look) => {
        ws.applyLook(look);
        if (closeMobile) setMobileSheet('none');
      }}
      onDeleteLook={ws.deleteLook}
      onExportBackup={ws.exportBackup}
      onImportBackup={ws.importBackup}
      onOpenPoster={() => {
        if (closeMobile) setMobileSheet('none');
        handleOpenPoster();
      }}
      onOpenMatrix={() => {
        if (closeMobile) setMobileSheet('none');
        setMatrixOpen(true);
      }}
    />
  );

  return (
    <div className="studio-shell flex h-full w-full flex-col overflow-hidden">
      <StudioHeader
        focusMode={focusMode}
        mirrorMode={mirrorMode}
        studioTheme={ws.studioTheme}
        colabConnected={colab.connected}
        pitchActive={pitchActive}
        canUndo={ws.canUndo}
        canRedo={ws.canRedo}
        onSwitchMode={handleSwitchMode}
        onToggleFocus={() => setFocusMode((v) => !v)}
        onToggleTheme={ws.toggleTheme}
        onUndo={ws.undo}
        onRedo={ws.redo}
        onClearOutfit={ws.clearCurrentOutfit}
        onOpenCompute={() => setComputeOpen(true)}
        onOpenMatrix={() => setMatrixOpen(true)}
        onOpenExecutive={() => setExecutiveOpen(true)}
        onTogglePitch={() => setPitchActive((v) => !v)}
        onOpenPoster={handleOpenPoster}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {!focusMode && (
          <div className="hidden h-full w-72 shrink-0 lg:block xl:w-80">
            {renderWardrobe()}
          </div>
        )}

        <section className="relative h-full min-w-0 flex-1 overflow-hidden">
          <StageErrorBoundary resetKey={mirrorMode}>
            {mirrorMode === 'editorial' && (
              <EditorialMirror
                model={ws.currentModel}
                scene={ws.currentScene}
                outfit={ws.outfit}
                wornItems={ws.wornItems}
                morphs={ws.morphs}
                palette={ws.harmony.palette}
                studioTheme={ws.studioTheme}
                matchedPhotorealisticLook={ws.matchedPhotorealisticLook}
                curatedLooks={CURATED_LOOKS}
                selectedCategory={selectedFitCat}
                onSelectCategory={setSelectedFitCat}
                onUpdateFit={ws.updateFit}
                onResetFit={ws.resetFit}
                onRemoveSlot={ws.removeSlot}
                onToggleTuckTop={ws.toggleTuck}
                onApplyLook={ws.applyLook}
                models={ws.allModels}
                scenes={SCENE_PRESETS}
                onChangeModel={ws.setModelId}
                onChangeScene={ws.setSceneId}
                onOpenCustomModelUpload={() => setCustomModelOpen(true)}
                colabConnected={colab.connected}
                computeEngineLabel={colab.health?.engines.vton}
                aiTryOnResultUrl={colab.aiTryOnResultUrl}
                aiProcessingLabel={colab.processingLabel}
                onRunColabTryOn={() =>
                  void colab.runTryOn(
                    ws.currentModel.imageUrl,
                    ws.wornItems.outerwear ??
                      ws.wornItems.top ??
                      ws.wornItems.bottom ??
                      ws.activeGarmentList[0]
                  )
                }
                onRunColab3DGS={() =>
                  void colab.runReconstruct3DGS(
                    colab.aiTryOnResultUrl ??
                      ws.matchedPhotorealisticLook?.photorealisticUrl ??
                      ws.currentModel.imageUrl
                  )
                }
                onCancelCompute={colab.cancelActiveTask}
                onClearAiTryOn={colab.clearAiTryOn}
              />
            )}

            {mirrorMode === 'fit3d' && (
              <Suspense
                fallback={
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#11100F] text-[#F4EFE6]">
                    <Loader2 className="h-7 w-7 animate-spin text-[#D6B485]" />
                    <p className="mt-2.5 text-xs tracking-widest uppercase">
                      LOADING WEBGL 3DGS ENGINE
                    </p>
                  </div>
                }
              >
                <Runway3DView
                  ref={runwayRef}
                  morphs={ws.morphs}
                  bodyProfile={ws.bodyProfile}
                  lighting={ws.avatar3D.lighting}
                  studioTheme={ws.studioTheme}
                  externalSplat={colab.externalSplat}
                  onChangeLighting={(lighting) =>
                    ws.setAvatar3D((prev) => ({ ...prev, lighting }))
                  }
                  onOpenCompute={() => setComputeOpen(true)}
                  onNotify={showToast}
                />
              </Suspense>
            )}

            {mirrorMode === 'compare' && (
              <CompareMirror
                model={ws.currentModel}
                scene={ws.currentScene}
                studioTheme={ws.studioTheme}
                outfitA={compareBaseline.outfit}
                outfitB={ws.outfit}
                photoUrlA={compareBaseline.photoUrl}
                photoUrlB={ws.matchedPhotorealisticLook?.photorealisticUrl ?? null}
                labelA={compareBaseline.label}
                labelB={
                  ws.matchedPhotorealisticLook
                    ? `方案 B · ${ws.matchedPhotorealisticLook.name.split(' · ')[0]}`
                    : '方案 B · 当前自由搭配'
                }
                wardrobeMap={ws.wardrobeMap}
                onLockCurrentAsA={() => {
                  setCompareBaseline({
                    outfit: ws.outfit,
                    modelId: ws.modelId,
                    label: ws.matchedPhotorealisticLook
                      ? `方案 A · ${ws.matchedPhotorealisticLook.name.split(' · ')[0]}`
                      : '方案 A · 已锁定搭配',
                    photoUrl: ws.matchedPhotorealisticLook?.photorealisticUrl ?? null,
                  });
                  showToast('已将当前方案锁定为「基准 A」');
                }}
                onAdoptA={() => {
                  ws.commitOutfit(compareBaseline.outfit);
                  ws.setModelId(compareBaseline.modelId);
                  showToast('已切换采用「方案 A」');
                }}
              />
            )}

            {mirrorMode === 'flatlay' && (
              <FlatLayBoard
                wornItems={ws.wornItems}
                harmony={ws.harmony}
                bodyProfile={ws.bodyProfile}
                onRemoveSlot={ws.removeSlot}
                onOpenPoster={handleOpenPoster}
              />
            )}
          </StageErrorBoundary>

          {/* Auto-Closet Runway Carousel Floating Bar */}
          {activeCarouselItem && (
            <div className="absolute top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#D6B485]/45 bg-[#121110]/92 px-3.5 py-2 text-xs text-[#F4EFE6] shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  const prevIdx =
                    (carouselIdx - 1 + carouselQueue.length) % carouselQueue.length;
                  setCarouselIdx(prevIdx);
                  ws.commitOutfit(carouselQueue[prevIdx]!.outfit);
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
                  ws.saveLook(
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
                  ws.commitOutfit(carouselQueue[nextIdx]!.outfit);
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

          {/* Automated Pitch Tour Caption */}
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

          {toast && (
            <div className="pointer-events-none absolute bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#D6B485]/30 bg-[#121110]/92 px-4 py-2 text-xs font-medium text-[#F4EFE6] shadow-2xl backdrop-blur-md">
              {toast}
            </div>
          )}
        </section>

        {!focusMode && (
          <div className="hidden h-full w-72 shrink-0 lg:block xl:w-80">
            {renderInspector()}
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
            衣橱 ({ws.allGarments.length})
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
            {mobileSheet === 'wardrobe' ? renderWardrobe(true) : renderInspector(true)}
          </div>
        </div>
      )}

      {/* On-Demand Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {uploadOpen && (
          <GarmentUploadModal
            open={uploadOpen}
            initialCategory={uploadCategory}
            onClose={() => setUploadOpen(false)}
            onConfirm={(item) => {
              ws.addCustomItem(item);
              setUploadOpen(false);
            }}
          />
        )}

        {batchUploadOpen && (
          <BatchUploadModal
            open={batchUploadOpen}
            onClose={() => setBatchUploadOpen(false)}
            onImportBatch={(items, openMatrixAfter) => {
              ws.importBatchItems(items);
              setBatchUploadOpen(false);
              if (openMatrixAfter) setMatrixOpen(true);
            }}
          />
        )}

        {customModelOpen && (
          <CustomModelModal
            open={customModelOpen}
            onClose={() => setCustomModelOpen(false)}
            onConfirm={(model) => {
              ws.addCustomModel(model);
              setCustomModelOpen(false);
              setMirrorMode('editorial');
            }}
          />
        )}

        {computeOpen && (
          <ComputeModal
            open={computeOpen}
            providerId={colab.providerId}
            endpoint={colab.endpoint}
            authToken={colab.authToken}
            health={colab.health}
            providers={colab.providers}
            slots={colab.slots}
            onClose={() => setComputeOpen(false)}
            onConnected={(payload) => {
              colab.connect(payload);
              setComputeOpen(false);
            }}
            onDisconnect={colab.disconnect}
            onImportCatalog={ws.importCatalogItems}
          />
        )}

        {matrixOpen && (
          <OutfitMatrixModal
            open={matrixOpen}
            wardrobe={ws.allGarments}
            onClose={() => setMatrixOpen(false)}
            onApplyCandidate={(cand) => {
              ws.commitOutfit(cand.outfit);
              showToast(`已试穿「${cand.title}」`);
            }}
            onSaveCandidate={(cand) =>
              ws.saveLook(cand.title, '批量组套严选', cand.outfit)
            }
            onStartCarousel={handleStartCarousel}
          />
        )}

        {posterPayload && (
          <PosterModal
            open={Boolean(posterPayload)}
            payload={posterPayload}
            onClose={() => setPosterPayload(null)}
          />
        )}

        {executiveOpen && (
          <ExecutiveModal
            open={executiveOpen}
            telemetry={ws.telemetry}
            totalGarments={ws.allGarments.length}
            savedLooksCount={ws.savedLooks.length + CURATED_LOOKS.length}
            avgSizeConfidence={ws.avgSizeConfidence}
            onClose={() => setExecutiveOpen(false)}
            onStartPitchTour={() => setPitchActive(true)}
            onOpenCompute={() => setComputeOpen(true)}
          />
        )}

        {shortcutsOpen && (
          <ShortcutsModal
            open={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
}
