import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Film,
  Layers,
  Move,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  SunMedium,
  Trash2,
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
}

export function EditorialMirror({
  model,
  scene,
  outfit,
  wornItems,
  morphs,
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
  const [scanTick, setScanTick] = useState(0);

  const scrubRef = useRef<{ startX: number; startTime: number } | null>(null);
  const dragStateRef = useRef<{
    cat: GarmentCategory;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const spinUrl = matchedPhotorealisticLook?.motionVideos?.spin360 ?? null;
  const actionUrl = matchedPhotorealisticLook?.motionVideos?.action ?? null;
  const actionLabel =
    matchedPhotorealisticLook?.motionVideos?.actionLabel ?? 'T台走秀';
  const photorealUrl = matchedPhotorealisticLook?.photorealisticUrl ?? null;

  // Pick the richest available mode automatically when switching looks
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
  const isDark = Boolean(scene.darkUi) && !isPhotorealFrame;
  const pillClass = isDark
    ? 'glass-pill-dark text-[#F7F4EF]'
    : 'glass-pill text-[#181614]';

  const selectedItem = selectedCategory ? wornItems[selectedCategory] ?? null : null;
  const selectedFit = selectedCategory
    ? outfit.fits[selectedCategory] ?? DEFAULT_FIT_TRANSFORM
    : DEFAULT_FIT_TRANSFORM;

  // ---- Interactive 360° Video Scrubbing (Drag anywhere left/right!) ----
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
          ? 'linear-gradient(180deg, #F3EFE8 0%, #E7E0D5 100%)'
          : scene.gradient,
      }}
      onClick={() => onSelectCategory(null)}
    >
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
          background: isDark
            ? 'radial-gradient(ellipse at 50% 45%, transparent 32%, rgba(12,10,9,0.65) 100%)'
            : 'radial-gradient(ellipse at 50% 45%, transparent 48%, rgba(24,22,20,0.09) 100%)',
        }}
      />

      {/* Top Controls: Model Action Bar (Unified 360° Spin + Catwalk + Loupe + Free Layer) */}
      <div
        className="absolute top-3.5 right-4 left-4 z-40 flex flex-wrap items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        {photorealUrl ? (
          <div className="glass-pill flex flex-wrap items-center gap-1 rounded-full p-1 shadow-md">
            {spinUrl && (
              <button
                type="button"
                onClick={() => {
                  setStageMode('spin360');
                  setLoupeEnabled(false);
                }}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  effectiveMode === 'spin360'
                    ? 'bg-[#181614] text-[#F7F4EF]'
                    : 'text-[#5C564F] hover:text-[#181614]'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5 text-[#D6B485]" />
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
                    : 'text-[#5C564F] hover:text-[#181614]'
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
                  ? 'bg-[#181614] text-[#F7F4EF]'
                  : 'text-[#5C564F] hover:text-[#181614]'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
              2.5× 织物微距
            </button>

            <button
              type="button"
              onClick={() => {
                setStageMode('layer');
                setSpinPlaying(false);
              }}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                effectiveMode === 'layer'
                  ? 'bg-[#181614] text-[#F7F4EF]'
                  : 'text-[#5C564F] hover:text-[#181614]'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              自由叠穿层
            </button>
          </div>
        ) : (
          <div className={`flex items-center gap-1 rounded-full p-1 shadow-sm ${pillClass}`}>
            {models.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeModel(m.id)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  model.id === m.id
                    ? isDark
                      ? 'bg-[#F7F4EF] text-[#181614]'
                      : 'bg-[#181614] text-[#F7F4EF]'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>
        )}

        {/* Right Top Controls */}
        <div className="flex items-center gap-1.5">
          {effectiveMode === 'spin360' && spinUrl && (
            <button
              type="button"
              onClick={() => setSpinPlaying((v) => !v)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition ${
                spinPlaying
                  ? 'bg-[#C4654A] text-white'
                  : 'glass-pill text-[#181614] hover:bg-white'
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
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-sm transition ${pillClass}`}
            >
              <Eye className="h-3.5 w-3.5" />
              对比素模
            </button>
          )}

          {!isPhotorealFrame && (
            <div className={`flex items-center gap-1 rounded-full p-1 shadow-sm ${pillClass}`}>
              {scenes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onChangeScene(s.id)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    scene.id === s.id
                      ? isDark
                        ? 'bg-[#F7F4EF] text-[#181614]'
                        : 'bg-[#181614] text-[#F7F4EF]'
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

      {/* Central Full-Length Mirror Stage */}
      <div
        ref={stageRef}
        onPointerDown={handleSpinPointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleSpinPointerUp}
        onPointerLeave={() => {
          scrubRef.current = null;
          setLoupePos((p) => ({ ...p, visible: false }));
        }}
        className={`relative ${
          effectiveMode === 'spin360' || effectiveMode === 'action'
            ? 'aspect-[9/16] h-[75%] max-h-[780px] max-w-[92%]'
            : 'aspect-[3/4] h-[75%] max-h-[780px] max-w-[92%]'
        } ${
          isPhotorealFrame
            ? `overflow-hidden rounded-3xl bg-[#F2EDE5] shadow-[0_24px_60px_rgba(24,22,20,0.16)] ring-1 ring-black/8 ${
                effectiveMode === 'spin360' ? 'cursor-ew-resize' : ''
              }`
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

            {/* Live Interactive 360° Compass Pill */}
            <div className="glass-pill-dark pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium text-[#F7F4EF]">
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
            <div className="glass-pill-dark pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium text-[#F7F4EF]">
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
                className="pointer-events-none absolute z-30 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#D6B485] shadow-[0_14px_36px_rgba(0,0,0,0.35)] ring-4 ring-white/40"
                style={{
                  left: loupePos.x,
                  top: loupePos.y,
                  backgroundImage: `url(${photorealUrl})`,
                  backgroundRepeat: 'no-repeat',
                  backgroundSize: '250% 250%',
                  backgroundPosition: `${loupePos.pctX}% ${loupePos.pctY}%`,
                }}
              >
                <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#181614]/80 px-2 py-0.5 font-mono text-[9px] text-[#D6B485]">
                  2.5× 织物细节
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute right-3.5 bottom-3.5 rounded-full bg-black/45 px-3 py-1 text-[10px] font-medium tracking-wider text-white/90 backdrop-blur-md">
              {peekBase
                ? '素模原貌参考'
                : loupeEnabled
                  ? '移动鼠标查看 2.5× 织物微距'
                  : matchedPhotorealisticLook?.name}
            </div>
          </>
        ) : (
          <>
            {/* Live Free-Mix Layered Mode (for user bulk-uploaded clothes & arbitrary combos) */}
            <div
              className="pointer-events-none absolute bottom-[4.5%] left-1/2 h-[3.2%] w-[44%] -translate-x-1/2 rounded-full blur-md"
              style={{
                background: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(24,22,20,0.22)',
              }}
            />

            <img
              src={model.imageUrl}
              alt={model.name}
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_14px_24px_rgba(24,22,20,0.16)] transition-transform duration-300"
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
                        : 'hover:rounded-xl hover:ring-1 hover:ring-[#181614]/25'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain transition-[filter] duration-150"
                      style={{
                        filter: `brightness(${fit.brightness}) drop-shadow(0px 8px 12px rgba(24,22,20,${(fit.shadow * 0.34).toFixed(2)}))`,
                      }}
                    />
                    {isSelected && (
                      <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#181614] px-2.5 py-0.5 text-[10px] font-medium text-[#F7F4EF] shadow">
                        {item.name} · 拖拽微调
                      </span>
                    )}
                  </div>
                );
              })}
          </>
        )}
      </div>

      {/* Bottom Curated Look Switcher (Clean single-line centered bar) */}
      <div
        className="pointer-events-none absolute right-4 bottom-3.5 left-4 z-40 flex items-center justify-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="atelier-scroll glass-pill pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full p-1 shadow-md">
          <span className="shrink-0 pr-1 pl-2.5 text-[10px] font-semibold tracking-wider text-[#B08A5A] uppercase">
            AI 实拍造型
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
                  className={`flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-[#181614] text-[#F7F4EF] shadow-xs'
                      : 'text-[#46413B] hover:bg-black/5'
                  }`}
                >
                  {look.photorealisticUrl && (
                    <img
                      src={look.photorealisticUrl}
                      alt=""
                      className="h-5 w-5 rounded-full object-cover object-top ring-1 ring-black/15"
                    />
                  )}
                  <span>{look.name.split(' · ')[0]}</span>
                  {look.motionVideos?.spin360 && (
                    <span className="rounded bg-[#D6B485]/25 px-1 text-[8px] font-bold text-[#B08A5A]">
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
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-sm transition ${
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
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-sm transition ${pillClass}`}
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
          className="glass-pill absolute right-4 bottom-16 z-50 w-72 rounded-2xl p-4 text-[#181614] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: selectedItem.dominantColor }}
              />
              <div>
                <p className="text-xs font-semibold leading-tight">{selectedItem.name}</p>
                <p className="text-[10px] text-[#847D74]">版型贴合微调 · Fit Inspector</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="重置位置"
                onClick={() => onResetFit(selectedCategory)}
                className="rounded-lg p-1.5 text-[#847D74] hover:bg-black/5 hover:text-[#181614]"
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
                className="rounded-lg p-1.5 text-[#847D74] hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="关闭"
                onClick={() => onSelectCategory(null)}
                className="rounded-lg p-1.5 text-[#847D74] hover:bg-black/5 hover:text-[#181614]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block">
              <div className="mb-1 flex justify-between text-[11px] text-[#5C564F]">
                <span>缩放比例</span>
                <span className="font-mono">{Math.round(selectedFit.scale * 100)}%</span>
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
              <div className="mb-1 flex justify-between text-[11px] text-[#5C564F]">
                <span>倾角旋转</span>
                <span className="font-mono">{selectedFit.rotation}°</span>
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
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#5C564F]">
                  <span className="flex items-center gap-1">
                    <SunMedium className="h-3 w-3" /> 光感
                  </span>
                  <span className="font-mono">{Math.round(selectedFit.brightness * 100)}%</span>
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
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#5C564F]">
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> 投影
                  </span>
                  <span className="font-mono">{Math.round(selectedFit.shadow * 100)}%</span>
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
