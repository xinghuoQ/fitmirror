import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Cpu,
  Eye,
  Film,
  Layers,
  Loader2,
  Move,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  SunMedium,
  Trash2,
  UserPlus,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import { computeEditorialZIndex } from '@/core/outfitEngine';
import type { AvatarMorphScales } from '@/core/sizeEngine';
import {
  CATEGORIES,
  DEFAULT_FIT_TRANSFORM,
  type FitTransform,
  type GarmentCategory,
  type GarmentItem,
  type ModelPreset,
  type OutfitState,
  type SavedLook,
  type ScenePreset,
} from '@/types/wardrobe';

type StageActionMode = 'spin360' | 'action' | 'still' | 'layer';

interface EditorialMirrorProps {
  model: ModelPreset;
  scene: ScenePreset;
  outfit: OutfitState;
  wornItems: Partial<Record<GarmentCategory, GarmentItem | null>>;
  morphs: AvatarMorphScales;
  palette: string[];
  studioTheme: 'obsidian' | 'ivory';
  matchedPhotorealisticLook: SavedLook | null;
  curatedLooks: SavedLook[];
  selectedCategory: GarmentCategory | null;
  onSelectCategory: (cat: GarmentCategory | null) => void;
  onUpdateFit: (cat: GarmentCategory, patch: Partial<FitTransform>) => void;
  onResetFit: (cat: GarmentCategory) => void;
  onRemoveSlot: (cat: GarmentCategory) => void;
  onToggleTuckTop: () => void;
  onApplyLook: (look: SavedLook) => void;
  models: readonly ModelPreset[];
  scenes: readonly ScenePreset[];
  onChangeModel: (id: ModelPreset['id']) => void;
  onChangeScene: (id: ScenePreset['id']) => void;
  onOpenCustomModelUpload: () => void;
  colabConnected: boolean;
  aiTryOnResultUrl: string | null;
  aiProcessingLabel: string | null;
  onRunColabTryOn: () => void;
  onRunColab3DGS: () => void;
  onClearAiTryOn: () => void;
}

export function EditorialMirror({
  model,
  scene,
  outfit,
  wornItems,
  morphs,
  palette,
  studioTheme,
  matchedPhotorealisticLook,
  curatedLooks,
  selectedCategory,
  onSelectCategory,
  onUpdateFit,
  onResetFit,
  onRemoveSlot,
  onToggleTuckTop,
  onApplyLook,
  models,
  scenes,
  onChangeModel,
  onChangeScene,
  onOpenCustomModelUpload,
  colabConnected,
  aiTryOnResultUrl,
  aiProcessingLabel,
  onRunColabTryOn,
  onRunColab3DGS,
  onClearAiTryOn,
}: EditorialMirrorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const spinVideoRef = useRef<HTMLVideoElement | null>(null);

  const [peekBase, setPeekBase] = useState(false);
  const [stageMode, setStageMode] = useState<StageActionMode>('spin360');
  const [spinPlaying, setSpinPlaying] = useState(false);
  const [spinAngleDeg, setSpinAngleDeg] = useState(0);
  const [loupeEnabled, setLoupeEnabled] = useState(false);
  const [loupePos, setLoupePos] = useState({
    x: 0,
    y: 0,
    pctX: 50,
    pctY: 50,
    visible: false,
  });
  const [parallax, setParallax] = useState({ rx: 0, ry: 0 });
  const [scanTick, setScanTick] = useState(0);

  const scrubRef = useRef<{ startX: number; startTime: number } | null>(null);
  const dragStateRef = useRef<{
    cat: GarmentCategory;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const spinUrl = aiTryOnResultUrl ? null : matchedPhotorealisticLook?.motionVideos?.spin360 ?? null;
  const actionUrl = aiTryOnResultUrl ? null : matchedPhotorealisticLook?.motionVideos?.action ?? null;
  const actionLabel =
    matchedPhotorealisticLook?.motionVideos?.actionLabel ?? 'T台走秀';
  const photorealUrl = aiTryOnResultUrl ?? matchedPhotorealisticLook?.photorealisticUrl ?? null;

  // Find closest curated AI look when user is in Free-Mix Layer mode so they can snap back in 1 click
  const closestCuratedLook = useMemo(() => {
    const candidates = curatedLooks.filter((l) => Boolean(l.photorealisticUrl));
    if (candidates.length === 0) return null;
    let best = candidates[0]!;
    let bestScore = -1;
    for (const look of candidates) {
      let score = look.modelId === model.id ? 2 : 0;
      for (const cat of CATEGORIES) {
        if (outfit.slots[cat.id] && look.outfit.slots[cat.id] === outfit.slots[cat.id]) {
          score += 3;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = look;
      }
    }
    return best;
  }, [curatedLooks, outfit.slots, model.id]);

  // Pick richest available mode automatically when switching curated looks
  useEffect(() => {
    if (!photorealUrl) {
      setStageMode('layer');
      setSpinPlaying(false);
      return;
    }
    setScanTick((n) => n + 1);
    setSpinAngleDeg(0);
    setSpinPlaying(Boolean(spinUrl));
    setStageMode(spinUrl ? 'spin360' : 'still');
  }, [matchedPhotorealisticLook?.id, photorealUrl, spinUrl]);

  // Sync video playback state for 360° interactive spin video
  useEffect(() => {
    const vid = spinVideoRef.current;
    if (!vid || stageMode !== 'spin360') return;
    if (spinPlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [spinPlaying, stageMode, spinUrl]);

  const effectiveMode: StageActionMode =
    !photorealUrl
      ? 'layer'
      : stageMode === 'spin360' && !spinUrl
        ? 'still'
        : stageMode === 'action' && !actionUrl
          ? 'still'
          : stageMode;

  const isPhotorealFrame = effectiveMode !== 'layer';
  const isDarkStage =
    studioTheme === 'obsidian' || (Boolean(scene.darkUi) && !isPhotorealFrame);
  const pillClass = isDarkStage ? 'glass-pill-dark' : 'glass-pill-light';

  const selectedItem = selectedCategory ? wornItems[selectedCategory] ?? null : null;
  const selectedFit = selectedCategory
    ? outfit.fits[selectedCategory] ?? DEFAULT_FIT_TRANSFORM
    : DEFAULT_FIT_TRANSFORM;

  // Dynamic ambient color aura synced to outfit dominant palette
  const auraPrimary = palette[0] ?? '#D6B485';
  const auraSecondary = palette[1] ?? '#C4654A';

  // ---- Interactive 360° Video Scrubbing ----
  const handleSpinPointerDown = (e: React.PointerEvent) => {
    if (effectiveMode !== 'spin360') return;
    const vid = spinVideoRef.current;
    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;
    setSpinPlaying(false);
    vid.pause();
    scrubRef.current = { startX: e.clientX, startTime: vid.currentTime };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const stage = stageRef.current;

    // Subtle 2.5D depth parallax in Free-Mix Layer mode
    if (stage && !isPhotorealFrame && !dragStateRef.current) {
      const rect = stage.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
      setParallax({
        rx: Math.max(-2.6, Math.min(2.6, -ny * 2.2)),
        ry: Math.max(-3.2, Math.min(3.2, nx * 2.8)),
      });
    }

    // 2.5x Fabric Inspection Loupe in Still mode
    if (stage && effectiveMode === 'still' && loupeEnabled && !peekBase) {
      const rect = stage.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const inside = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height;
      setLoupePos({
        x,
        y,
        pctX: (x / Math.max(rect.width, 1)) * 100,
        pctY: (y / Math.max(rect.height, 1)) * 100,
        visible: inside,
      });
    }

    // Horizontal 360° drag-scrubbing
    const scrub = scrubRef.current;
    const vid = spinVideoRef.current;
    if (!scrub || !vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;

    const dx = e.clientX - scrub.startX;
    const fullTurnPx = Math.max(260, (stage?.clientWidth ?? 420) * 0.85);
    const deltaFrac = dx / fullTurnPx;
    const rawTime = scrub.startTime + deltaFrac * vid.duration;
    const wrapped = ((rawTime % vid.duration) + vid.duration) % vid.duration;
    vid.currentTime = wrapped;
    setSpinAngleDeg(Math.round((wrapped / vid.duration) * 360) % 360);
  };

  const handleSpinPointerUp = () => {
    scrubRef.current = null;
  };

  // ---- Free-Layer Garment Dragging ----
  const handleGarmentPointerDown = (e: React.PointerEvent, cat: GarmentCategory) => {
    e.stopPropagation();
    onSelectCategory(cat);
    const fit = outfit.fits[cat] ?? DEFAULT_FIT_TRANSFORM;
    dragStateRef.current = {
      cat,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: fit.offsetX,
      origOffsetY: fit.offsetY,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleGarmentPointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    onUpdateFit(drag.cat, {
      offsetX: Math.round((drag.origOffsetX + dxPct) * 10) / 10,
      offsetY: Math.round((drag.origOffsetY + dyPct) * 10) / 10,
    });
  };

  const handleGarmentPointerUp = () => {
    dragStateRef.current = null;
  };

  const modelWidthScale = 0.86 + morphs.shoulderScale * 0.14;

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background: isPhotorealFrame
          ? studioTheme === 'obsidian'
            ? 'radial-gradient(ellipse at 50% 42%, #24211D 0%, #0E0D0C 82%)'
            : 'linear-gradient(180deg, #F3EFE8 0%, #E5DDD0 100%)'
          : scene.gradient,
      }}
      onClick={() => onSelectCategory(null)}
    >
      {/* Dynamic Outfit-Synced Ambient Color Aura */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          background:
            studioTheme === 'obsidian'
              ? `radial-gradient(circle at 46% 42%, ${auraPrimary}30 0%, transparent 52%), radial-gradient(circle at 58% 58%, ${auraSecondary}24 0%, transparent 55%)`
              : `radial-gradient(circle at 46% 42%, ${auraPrimary}26 0%, transparent 52%), radial-gradient(circle at 58% 58%, ${auraSecondary}1C 0%, transparent 55%)`,
        }}
      />

      {/* Editorial Scene Backdrop (Live Free-Mix Layer Mode) */}
      {!isPhotorealFrame && scene.imageUrl && (
        <img
          src={scene.imageUrl}
          alt={scene.name}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-95 transition-opacity duration-500"
        />
      )}

      {/* Subtle Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDarkStage
            ? 'radial-gradient(ellipse at 50% 45%, transparent 32%, rgba(8,7,6,0.68) 100%)'
            : 'radial-gradient(ellipse at 50% 45%, transparent 48%, rgba(24,22,20,0.08) 100%)',
        }}
      />

      {/* Single-Row Architectural Top Controls */}
      <div
        className="absolute top-3.5 right-4 left-4 z-40 flex flex-wrap items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        {photorealUrl ? (
          <div className={`flex flex-wrap items-center gap-0.5 rounded-full p-1 shadow-lg ${pillClass}`}>
            {spinUrl && (
              <button
                type="button"
                onClick={() => {
                  setStageMode('spin360');
                  setLoupeEnabled(false);
                }}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  effectiveMode === 'spin360'
                    ? 'bg-[#D6B485] text-[#121110]'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5" />
                360° 拖拽旋转
              </button>
            )}

            {actionUrl && (
              <button
                type="button"
                onClick={() => {
                  setStageMode('action');
                  setSpinPlaying(false);
                  setLoupeEnabled(false);
                }}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  effectiveMode === 'action'
                    ? 'bg-[#C4654A] text-white'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Film className="h-3.5 w-3.5" />
                {actionLabel}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setStageMode('still');
                setSpinPlaying(false);
                setLoupeEnabled((v) => (effectiveMode === 'still' ? !v : true));
              }}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                effectiveMode === 'still'
                  ? 'bg-[#D6B485] text-[#121110]'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
              2.5× 织物微距
            </button>

            <button
              type="button"
              onClick={() => {
                if (aiTryOnResultUrl) onClearAiTryOn();
                setStageMode('layer');
                setSpinPlaying(false);
              }}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                effectiveMode === 'layer'
                  ? 'bg-[#D6B485] text-[#121110]'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              自由叠穿层
            </button>

            <button
              type="button"
              disabled={Boolean(aiProcessingLabel)}
              onClick={onRunColab3DGS}
              title="将当前实穿图发送至 Colab T4 生成实时 3DGS 高斯模型"
              className="flex items-center gap-1 rounded-full bg-[#C4654A]/18 px-3 py-1 text-xs font-semibold text-[#F08C6E] transition hover:bg-[#C4654A] hover:text-white disabled:opacity-45"
            >
              <Box className="h-3.5 w-3.5" />
              转 3DGS
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <div className={`flex items-center gap-0.5 rounded-full p-1 shadow-md ${pillClass}`}>
              {models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeModel(m.id)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    model.id === m.id
                      ? 'bg-[#D6B485] text-[#121110] font-semibold'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {m.name}
                </button>
              ))}
              <button
                type="button"
                title="上传本人或品牌专属全身模特照"
                onClick={onOpenCustomModelUpload}
                className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#D6B485] transition hover:bg-white/10"
              >
                <UserPlus className="h-3 w-3" />
                上传模特
              </button>
            </div>

            <button
              type="button"
              disabled={Boolean(aiProcessingLabel)}
              onClick={onRunColabTryOn}
              className="flex items-center gap-1.5 rounded-full bg-[#C4654A] px-3 py-1.5 text-[11px] font-bold text-white shadow-md transition hover:bg-[#D87458] disabled:opacity-50"
            >
              <Cpu className="h-3.5 w-3.5" />
              {colabConnected ? 'CatVTON 真人实穿' : '接 Colab T4 真试穿'}
            </button>

            {closestCuratedLook && (
              <button
                type="button"
                onClick={() => onApplyLook(closestCuratedLook)}
                className="glass-pill-dark flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#D6B485] shadow-md transition hover:bg-[#D6B485] hover:text-[#121110]"
              >
                <Sparkles className="h-3 w-3" />
                切回 360° 实拍
              </button>
            )}
          </div>
        )}

        {/* Right Top Controls */}
        <div className="flex items-center gap-1.5">
          {effectiveMode === 'spin360' && spinUrl && (
            <button
              type="button"
              onClick={() => setSpinPlaying((v) => !v)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md transition ${
                spinPlaying
                  ? 'bg-[#C4654A] text-white'
                  : `${pillClass} hover:opacity-100`
              }`}
            >
              {spinPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  暂停旋转
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  自动 360°
                </>
              )}
            </button>
          )}

          {isPhotorealFrame && (
            <button
              type="button"
              onPointerDown={() => setPeekBase(true)}
              onPointerUp={() => setPeekBase(false)}
              onPointerLeave={() => setPeekBase(false)}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition ${pillClass}`}
            >
              <Eye className="h-3.5 w-3.5" />
              对比素模
            </button>
          )}

          {!isPhotorealFrame && (
            <div className={`hidden items-center gap-0.5 rounded-full p-1 shadow-md sm:flex ${pillClass}`}>
              {scenes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeScene(s.id)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    scene.id === s.id
                      ? 'bg-[#D6B485] text-[#121110] font-semibold'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Central Full-Length Flagship Mirror Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleSpinPointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleSpinPointerUp}
        onPointerLeave={() => {
          scrubRef.current = null;
          setParallax({ rx: 0, ry: 0 });
          setLoupePos((p) => ({ ...p, visible: false }));
        }}
        style={
          !isPhotorealFrame
            ? {
                transform: `perspective(1200px) rotateX(${parallax.rx}deg) rotateY(${parallax.ry}deg)`,
                transition: 'transform 220ms ease-out',
              }
            : undefined
        }
        className={`relative ${
          effectiveMode === 'spin360' || effectiveMode === 'action'
            ? 'aspect-[9/16] h-[78%] max-h-[820px] max-w-[92%]'
            : 'aspect-[3/4] h-[78%] max-h-[820px] max-w-[92%]'
        } ${
          isPhotorealFrame
            ? `overflow-hidden rounded-[28px] bg-[#EFEBE3] shadow-[0_28px_72px_rgba(0,0,0,0.42)] ring-1 ${
                studioTheme === 'obsidian' ? 'ring-[#D6B485]/30' : 'ring-black/10'
              } ${effectiveMode === 'spin360' ? 'cursor-ew-resize' : ''}`
            : 'animate-breathe'
        }`}
      >
        {effectiveMode === 'spin360' && spinUrl && !peekBase ? (
          <>
            <video
              ref={spinVideoRef}
              key={spinUrl}
              src={spinUrl}
              poster={photorealUrl ?? undefined}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setSpinAngleDeg(Math.round((v.currentTime / v.duration) * 360) % 360);
                }
              }}
              className="pointer-events-none h-full w-full object-cover object-center"
            />

            {/* Live Interactive 360° Compass HUD */}
            <div className="glass-pill-dark pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium">
              <RotateCw className="h-3 w-3 text-[#D6B485]" />
              <span className="font-mono font-bold text-[#D6B485]">{spinAngleDeg}°</span>
              <span className="opacity-85">左右拖拽模特实时 360° 旋转</span>
            </div>
          </>
        ) : effectiveMode === 'action' && actionUrl && !peekBase ? (
          <>
            <video
              key={actionUrl}
              src={actionUrl}
              poster={photorealUrl ?? undefined}
              autoPlay
              muted
              loop
              playsInline
              className="pointer-events-none h-full w-full object-cover object-center"
            />
            <div className="glass-pill-dark pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#C4654A]" />
              <span>真实动态演播 · {actionLabel}</span>
            </div>
          </>
        ) : isPhotorealFrame && photorealUrl ? (
          <>
            <img
              src={peekBase ? model.imageUrl : photorealUrl}
              alt={matchedPhotorealisticLook?.name ?? 'AI 实景试穿'}
              draggable={false}
              className={`h-full w-full transition-all duration-300 ${
                peekBase ? 'bg-white object-contain' : 'object-cover object-center'
              }`}
            />

            {scanTick > 0 && !peekBase && (
              <div
                key={scanTick}
                className="animate-ai-scan pointer-events-none absolute right-0 left-0 z-20 h-1 bg-gradient-to-r from-transparent via-[#D6B485] to-transparent shadow-[0_0_24px_4px_rgba(214,180,133,0.75)]"
              />
            )}

            {/* 2.5x Luxury Fabric Loupe */}
            {effectiveMode === 'still' && loupeEnabled && loupePos.visible && !peekBase && (
              <div
                className="pointer-events-none absolute z-30 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#D6B485] shadow-[0_14px_36px_rgba(0,0,0,0.45)] ring-4 ring-white/35"
                style={{
                  left: loupePos.x,
                  top: loupePos.y,
                  backgroundImage: `url(${photorealUrl})`,
                  backgroundRepeat: 'no-repeat',
                  backgroundSize: '250% 250%',
                  backgroundPosition: `${loupePos.pctX}% ${loupePos.pctY}%`,
                }}
              >
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#121110]/85 px-2 py-0.5 font-mono text-[9px] text-[#D6B485]">
                  2.5× 织物细节
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute right-3.5 bottom-3.5 rounded-full bg-black/50 px-3 py-1 text-[10px] font-medium tracking-wider text-white/90 backdrop-blur-md">
              {peekBase
                ? '素模原貌参考'
                : loupeEnabled
                  ? '移动鼠标查看 2.5× 织物微距'
                  : matchedPhotorealisticLook?.name}
            </div>
          </>
        ) : (
          <>
            {/* Live Free-Mix Layered Mode with Studio Lighting Cohesion */}
            <div
              className="pointer-events-none absolute bottom-[4.5%] left-1/2 h-[3.4%] w-[46%] -translate-x-1/2 rounded-full blur-md"
              style={{
                background: isDarkStage ? 'rgba(0,0,0,0.72)' : 'rgba(24,22,20,0.24)',
              }}
            />

            <img
              src={model.imageUrl}
              alt={model.name}
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_16px_26px_rgba(12,10,9,0.22)] transition-transform duration-300"
              style={{ transform: `scaleX(${modelWidthScale.toFixed(3)})` }}
            />

            {!peekBase &&
              CATEGORIES.map((cat) => {
                const item = wornItems[cat.id];
                if (!item) return null;
                const anchor = model.anchors[cat.id];
                const fit = outfit.fits[cat.id] ?? DEFAULT_FIT_TRANSFORM;
                const zIndex = computeEditorialZIndex(cat.id, outfit.tuckTop);
                const isSelected = selectedCategory === cat.id;

                return (
                  <div
                    key={cat.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`微调 ${item.name}`}
                    onPointerDown={(e) => handleGarmentPointerDown(e, cat.id)}
                    onPointerMove={handleGarmentPointerMove}
                    onPointerUp={handleGarmentPointerUp}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectCategory(cat.id);
                    }}
                    style={{
                      left: `${anchor.cx + fit.offsetX}%`,
                      top: `${anchor.cy + fit.offsetY}%`,
                      width: `${anchor.width}%`,
                      height: `${anchor.height}%`,
                      zIndex,
                      transform: `translate(-50%, -50%) scale(${fit.scale}) rotate(${fit.rotation}deg)`,
                    }}
                    className={`group absolute flex cursor-grab items-center justify-center active:cursor-grabbing ${
                      isSelected
                        ? 'rounded-xl ring-2 ring-[#C4654A] ring-offset-2 ring-offset-transparent'
                        : 'hover:rounded-xl hover:ring-1 hover:ring-[#D6B485]/60'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain transition-[filter] duration-150"
                      style={{
                        filter: `brightness(${(fit.brightness * (isDarkStage ? 0.94 : 1)).toFixed(2)}) contrast(1.03) drop-shadow(0px 10px 14px rgba(12,10,9,${(fit.shadow * 0.42).toFixed(2)}))`,
                      }}
                    />
                    {isSelected && (
                      <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#121110] px-2.5 py-0.5 text-[10px] font-medium text-[#D6B485] shadow-md">
                        {item.name} · 拖拽微调
                      </span>
                    )}
                  </div>
                );
              })}

            {/* Subtle Directional Studio Light Cohesion Overlay */}
            <div
              className="pointer-events-none absolute inset-0 z-[70] mix-blend-soft-light"
              style={{
                background:
                  'linear-gradient(125deg, rgba(255,248,236,0.16) 0%, transparent 45%, rgba(18,16,14,0.22) 100%)',
              }}
            />
          </>
        )}
        {/* Colab T4 Neural Inference Progress Overlay */}
        {aiProcessingLabel && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center rounded-[28px] bg-[#121110]/82 text-[#F4EFE6] backdrop-blur-sm">
            <Loader2 className="h-8 w-8 animate-spin text-[#D6B485]" />
            <p className="mt-3 text-xs font-semibold tracking-wider text-[#D6B485]">
              {aiProcessingLabel}
            </p>
            <p className="mt-1 text-[10px] text-[#A49B90]">
              Colab T4 FP16 开源推理中，请稍候约 10–15 秒...
            </p>
          </div>
        )}
      </div>

      {/* Bottom Curated Look Switcher (All 6 Looks Visible Cleanly at 1440px) */}
      <div
        className="pointer-events-none absolute right-3 bottom-3.5 left-3 z-40 flex items-center justify-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`atelier-scroll pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 shadow-xl ${pillClass}`}>
          <span className="hidden shrink-0 pr-0.5 pl-2 text-[9.5px] font-semibold tracking-[0.14em] text-[#D6B485] uppercase 2xl:inline">
            LOOKS
          </span>
          {curatedLooks
            .filter((l) => Boolean(l.photorealisticUrl))
            .map((look) => {
              const active = matchedPhotorealisticLook?.id === look.id && isPhotorealFrame;
              return (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => onApplyLook(look)}
                  className={`flex shrink-0 items-center gap-1 rounded-full py-0.5 pr-2 pl-1 text-[10.5px] font-semibold transition ${
                    active
                      ? 'bg-[#D6B485] text-[#121110] shadow-xs'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  {look.photorealisticUrl && (
                    <img
                      src={look.photorealisticUrl}
                      alt=""
                      className="h-4.5 w-4.5 rounded-full object-cover object-top ring-1 ring-black/20"
                    />
                  )}
                  <span>{look.name.split(' · ')[0]}</span>
                  {look.motionVideos?.spin360 && (
                    <span
                      className={`rounded px-1 text-[8px] font-bold ${
                        active
                          ? 'bg-[#121110]/20 text-[#121110]'
                          : 'bg-[#D6B485]/20 text-[#D6B485]'
                      }`}
                    >
                      360°
                    </span>
                  )}
                </button>
              );
            })}
        </div>

        {!isPhotorealFrame && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleTuckTop}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition ${
                outfit.tuckTop ? 'bg-[#C4654A] text-white' : pillClass
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {outfit.tuckTop ? '已塞衣角' : '自然垂坠'}
            </button>

            <button
              type="button"
              onPointerDown={() => setPeekBase(true)}
              onPointerUp={() => setPeekBase(false)}
              onPointerLeave={() => setPeekBase(false)}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition ${pillClass}`}
            >
              <Eye className="h-3.5 w-3.5" />
              对比素模
            </button>

            <span className={`hidden items-center gap-1 rounded-full px-3 py-1.5 text-[11px] opacity-80 2xl:flex ${pillClass}`}>
              <Move className="h-3 w-3" />
              拖拽微调
            </span>
          </div>
        )}
      </div>

      {/* Floating Fit Inspector Drawer (Live Layer Mode) */}
      {!isPhotorealFrame && selectedCategory && selectedItem && (
        <div
          className="glass-pill-dark absolute right-4 bottom-16 z-50 w-72 rounded-2xl p-4 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 rounded-full border border-white/25"
                style={{ backgroundColor: selectedItem.dominantColor }}
              />
              <div>
                <p className="text-xs font-semibold leading-tight text-[#F4EFE6]">
                  {selectedItem.name}
                </p>
                <p className="text-[10px] text-[#A49B90]">版型贴合微调 · Fit Inspector</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="重置位置"
                onClick={() => onResetFit(selectedCategory)}
                className="rounded-lg p-1.5 text-[#A49B90] hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="脱下该单品"
                onClick={() => {
                  onRemoveSlot(selectedCategory);
                  onSelectCategory(null);
                }}
                className="rounded-lg p-1.5 text-[#A49B90] hover:bg-red-500/20 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="关闭"
                onClick={() => onSelectCategory(null)}
                className="rounded-lg p-1.5 text-[#A49B90] hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block">
              <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
                <span>缩放比例</span>
                <span className="font-mono text-[#D6B485]">
                  {Math.round(selectedFit.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.55}
                max={1.65}
                step={0.02}
                value={selectedFit.scale}
                onChange={(e) =>
                  onUpdateFit(selectedCategory, { scale: Number(e.target.value) })
                }
                className="atelier-range w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
                <span>倾角旋转</span>
                <span className="font-mono text-[#D6B485]">{selectedFit.rotation}°</span>
              </div>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={selectedFit.rotation}
                onChange={(e) =>
                  onUpdateFit(selectedCategory, { rotation: Number(e.target.value) })
                }
                className="atelier-range w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#C8C0B4]">
                  <span className="flex items-center gap-1">
                    <SunMedium className="h-3 w-3" /> 光感
                  </span>
                  <span className="font-mono text-[#D6B485]">
                    {Math.round(selectedFit.brightness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.25}
                  step={0.02}
                  value={selectedFit.brightness}
                  onChange={(e) =>
                    onUpdateFit(selectedCategory, { brightness: Number(e.target.value) })
                  }
                  className="atelier-range w-full"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#C8C0B4]">
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> 投影
                  </span>
                  <span className="font-mono text-[#D6B485]">
                    {Math.round(selectedFit.shadow * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedFit.shadow}
                  onChange={(e) =>
                    onUpdateFit(selectedCategory, { shadow: Number(e.target.value) })
                  }
                  className="atelier-range w-full"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
