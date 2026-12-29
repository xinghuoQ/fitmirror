import { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Layers,
  Move,
  RotateCcw,
  Sparkles,
  SunMedium,
  Trash2,
  Wand2,
  X,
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
  const [peekBase, setPeekBase] = useState(false);
  const [forceLayerMode, setForceLayerMode] = useState(false);
  const [scanTick, setScanTick] = useState(0);

  const dragStateRef = useRef<{
    cat: GarmentCategory;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const photorealUrl =
    !forceLayerMode && matchedPhotorealisticLook?.photorealisticUrl
      ? matchedPhotorealisticLook.photorealisticUrl
      : null;

  // Trigger brief luxury neural drape scan line whenever the active photorealistic look changes
  useEffect(() => {
    if (photorealUrl) {
      setScanTick((n) => n + 1);
    }
  }, [photorealUrl]);

  // Reset forced layer mode when a new curated look is explicitly applied
  useEffect(() => {
    if (matchedPhotorealisticLook?.photorealisticUrl) {
      setForceLayerMode(false);
    }
  }, [matchedPhotorealisticLook?.id, matchedPhotorealisticLook?.photorealisticUrl]);

  const selectedItem = selectedCategory ? wornItems[selectedCategory] ?? null : null;
  const selectedFit = selectedCategory
    ? outfit.fits[selectedCategory] ?? DEFAULT_FIT_TRANSFORM
    : DEFAULT_FIT_TRANSFORM;

  const handleGarmentPointerDown = (
    e: React.PointerEvent,
    cat: GarmentCategory
  ) => {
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

  const isDark = Boolean(scene.darkUi) && !photorealUrl;
  const pillClass = isDark
    ? 'glass-pill-dark text-[#F7F4EF]'
    : 'glass-pill text-[#181614]';

  const modelWidthScale = 0.86 + morphs.shoulderScale * 0.14;

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background: photorealUrl
          ? 'linear-gradient(180deg, #F3EFE8 0%, #E7E0D5 100%)'
          : scene.gradient,
      }}
      onClick={() => onSelectCategory(null)}
    >
      {/* Editorial Scene Backdrop Photo (only in Live Free-Layer Mode) */}
      {!photorealUrl && scene.imageUrl && (
        <img
          src={scene.imageUrl}
          alt={scene.name}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-95 transition-opacity duration-500"
        />
      )}

      {/* Subtle Atelier Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse at 50% 45%, transparent 32%, rgba(12,10,9,0.65) 100%)'
            : 'radial-gradient(ellipse at 50% 45%, transparent 48%, rgba(24,22,20,0.09) 100%)',
        }}
      />

      {/* Top Controls: Render Engine Badge + Model / Scene Switchers */}
      <div
        className="absolute top-3.5 right-4 left-4 z-40 flex flex-wrap items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          {photorealUrl ? (
            <div className="glass-pill-dark flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-[#F7F4EF] shadow-md">
              <Sparkles className="h-3.5 w-3.5 text-[#D6B485]" />
              <span>AI 实拍光影试穿 · Vogue 级织物垂坠</span>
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
        </div>

        <div className="flex items-center gap-1.5">
          {matchedPhotorealisticLook?.photorealisticUrl && (
            <button
              type="button"
              onClick={() => {
                setForceLayerMode((v) => !v);
                onSelectCategory(null);
              }}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition ${
                photorealUrl
                  ? 'glass-pill text-[#181614] hover:bg-white'
                  : 'bg-[#C4654A] text-white'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              {photorealUrl ? '切至自由微调层' : '恢复 AI 实拍渲染'}
            </button>
          )}

          {!photorealUrl && (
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

      {/* Central Full-Length Mirror Stage (3:4 Aspect Locked) */}
      <div
        ref={stageRef}
        className={`relative aspect-[3/4] h-[76%] max-h-[780px] max-w-[92%] ${
          photorealUrl
            ? 'overflow-hidden rounded-3xl bg-[#F2EDE5] shadow-[0_24px_60px_rgba(24,22,20,0.16)] ring-1 ring-black/8'
            : 'animate-breathe'
        }`}
      >
        {photorealUrl ? (
          <>
            {/* Photorealistic Full-Body AI Try-On Photo */}
            <img
              src={peekBase ? model.imageUrl : photorealUrl}
              alt={matchedPhotorealisticLook?.name ?? 'AI 实景试穿'}
              draggable={false}
              className={`h-full w-full transition-all duration-300 ${
                peekBase ? 'object-contain bg-white' : 'object-cover object-center'
              }`}
            />

            {/* Subtle Neural Drape Scan Line on outfit transition */}
            {scanTick > 0 && !peekBase && (
              <div
                key={scanTick}
                className="animate-ai-scan pointer-events-none absolute right-0 left-0 z-20 h-1 bg-gradient-to-r from-transparent via-[#D6B485] to-transparent shadow-[0_0_24px_4px_rgba(214,180,133,0.75)]"
              />
            )}

            {/* Subtle Editorial Watermark Inside Frame */}
            <div className="pointer-events-none absolute right-3.5 bottom-3.5 rounded-full bg-black/45 px-3 py-1 text-[10px] font-medium tracking-wider text-white/90 backdrop-blur-md">
              {peekBase ? '素模原貌参考' : matchedPhotorealisticLook?.name}
            </div>
          </>
        ) : (
          <>
            {/* Live Free-Mix Layered Mode (for arbitrary combinations & user uploaded cutouts) */}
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
              style={{
                transform: `scaleX(${modelWidthScale.toFixed(3)})`,
              }}
            />

            {!peekBase &&
              CATEGORIES.map((cat) => {
                const item = wornItems[cat.id];
                if (!item) return null;
                const anchor = model.anchors[cat.id];
                const fit = outfit.fits[cat.id] ?? DEFAULT_FIT_TRANSFORM;
                const zIndex = computeEditorialZIndex(cat.id, outfit.tuckTop);
                const isSelected = selectedCategory === cat.id;

                const leftPct = anchor.cx + fit.offsetX;
                const topPct = anchor.cy + fit.offsetY;
                const dropShadowAlpha = (fit.shadow * 0.34).toFixed(2);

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
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${anchor.width}%`,
                      height: `${anchor.height}%`,
                      zIndex,
                      transform: `translate(-50%, -50%) scale(${fit.scale}) rotate(${fit.rotation}deg)`,
                    }}
                    className={`group absolute flex cursor-grab items-center justify-center active:cursor-grabbing ${
                      isSelected
                        ? 'rounded-xl ring-2 ring-[#C4654A] ring-offset-2 ring-offset-transparent'
                        : 'hover:ring-1 hover:ring-[#181614]/25 hover:rounded-xl'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      draggable={false}
                      className="pointer-events-none h-full w-full object-contain transition-[filter] duration-150"
                      style={{
                        filter: `brightness(${fit.brightness}) drop-shadow(0px 8px 12px rgba(24,22,20,${dropShadowAlpha}))`,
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

      {/* Bottom Curated Photorealistic Look Quick-Switch Strip + Actions */}
      <div
        className="absolute right-4 bottom-3.5 left-4 z-40 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Curated Photorealistic Quick Switcher */}
        <div className="atelier-scroll glass-pill pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full p-1 shadow-md">
          <span className="shrink-0 pl-2.5 pr-1 text-[10px] font-semibold tracking-wider text-[#B08A5A] uppercase">
            AI 实拍造型
          </span>
          {curatedLooks
            .filter((l) => Boolean(l.photorealisticUrl))
            .map((look) => {
              const active = matchedPhotorealisticLook?.id === look.id && !forceLayerMode;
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
                </button>
              );
            })}
        </div>

        {/* Quick Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {!photorealUrl && (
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
          )}

          <button
            type="button"
            onPointerDown={() => setPeekBase(true)}
            onPointerUp={() => setPeekBase(false)}
            onPointerLeave={() => setPeekBase(false)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-sm transition ${pillClass}`}
          >
            <Eye className="h-3.5 w-3.5" />
            按住对比素模
          </button>

          {!photorealUrl && (
            <span className={`hidden items-center gap-1 rounded-full px-3 py-1.5 text-[11px] opacity-80 2xl:flex ${pillClass}`}>
              <Move className="h-3 w-3" />
              自由混搭层 · 拖拽微调
            </span>
          )}
        </div>
      </div>

      {/* Floating Fit Inspector Drawer (Live Layer Mode) */}
      {!photorealUrl && selectedCategory && selectedItem && (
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
