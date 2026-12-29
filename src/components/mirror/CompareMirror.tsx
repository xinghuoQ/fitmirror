import { useState } from 'react';
import { ArrowLeftRight, BookmarkCheck, Sparkles } from 'lucide-react';
import { analyzeOutfitHarmony } from '@/core/colorHarmony';
import { computeEditorialZIndex } from '@/core/outfitEngine';
import {
  CATEGORIES,
  DEFAULT_FIT_TRANSFORM,
  type GarmentItem,
  type ModelPreset,
  type OutfitState,
  type ScenePreset,
} from '@/types/wardrobe';

interface CompareMirrorProps {
  model: ModelPreset;
  scene: ScenePreset;
  outfitA: OutfitState;
  outfitB: OutfitState;
  wardrobeMap: Map<string, GarmentItem>;
  onLockCurrentAsA: () => void;
  onAdoptA: () => void;
}

function resolveItems(outfit: OutfitState, map: Map<string, GarmentItem>): GarmentItem[] {
  const list: GarmentItem[] = [];
  for (const cat of CATEGORIES) {
    const id = outfit.slots[cat.id];
    if (id) {
      const item = map.get(id);
      if (item) list.push(item);
    }
  }
  return list;
}

function sumPrice(items: GarmentItem[]): number {
  return items.reduce((acc, it) => acc + (it.priceCny ?? 0), 0);
}

function RenderLayeredModel({
  model,
  outfit,
  wardrobeMap,
}: {
  model: ModelPreset;
  outfit: OutfitState;
  wardrobeMap: Map<string, GarmentItem>;
}) {
  return (
    <div className="relative aspect-[3/4] h-[82%] max-h-[760px] max-w-[90%]">
      <img
        src={model.imageUrl}
        alt={model.name}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-contain drop-shadow-[0_12px_20px_rgba(24,22,20,0.16)]"
      />
      {CATEGORIES.map((cat) => {
        const id = outfit.slots[cat.id];
        if (!id) return null;
        const item = wardrobeMap.get(id);
        if (!item) return null;
        const anchor = model.anchors[cat.id];
        const fit = outfit.fits[cat.id] ?? DEFAULT_FIT_TRANSFORM;
        const zIndex = computeEditorialZIndex(cat.id, outfit.tuckTop);
        return (
          <div
            key={cat.id}
            style={{
              left: `${anchor.cx + fit.offsetX}%`,
              top: `${anchor.cy + fit.offsetY}%`,
              width: `${anchor.width}%`,
              height: `${anchor.height}%`,
              zIndex,
              transform: `translate(-50%, -50%) scale(${fit.scale}) rotate(${fit.rotation}deg)`,
            }}
            className="pointer-events-none absolute flex items-center justify-center"
          >
            <img
              src={item.imageUrl}
              alt={item.name}
              className="h-full w-full object-contain"
              style={{
                filter: `brightness(${fit.brightness}) drop-shadow(0px 6px 10px rgba(24,22,20,${(fit.shadow * 0.3).toFixed(2)}))`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

export function CompareMirror({
  model,
  scene,
  outfitA,
  outfitB,
  wardrobeMap,
  onLockCurrentAsA,
  onAdoptA,
}: CompareMirrorProps) {
  const [splitPct, setSplitPct] = useState(50);

  const itemsA = resolveItems(outfitA, wardrobeMap);
  const itemsB = resolveItems(outfitB, wardrobeMap);
  const harmonyA = analyzeOutfitHarmony(itemsA);
  const harmonyB = analyzeOutfitHarmony(itemsB);
  const priceA = sumPrice(itemsA);
  const priceB = sumPrice(itemsB);

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden select-none"
      style={{ background: scene.gradient }}
    >
      {scene.imageUrl && (
        <img
          src={scene.imageUrl}
          alt={scene.name}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85"
        />
      )}

      {/* Top Compare Header */}
      <div className="relative z-30 flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <div className="glass-pill flex items-center gap-3 rounded-full px-3.5 py-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#181614]">
            <span className="h-2 w-2 rounded-full bg-[#B08A5A]" />
            方案 A · 基准造型
          </span>
          <span className="text-[#847D74]">
            美学 {harmonyA.score} 分 · ¥{priceA.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLockCurrentAsA}
            className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#181614] hover:bg-white"
          >
            <BookmarkCheck className="h-3.5 w-3.5 text-[#C4654A]" />
            将当前 B 设为基准 A
          </button>
          <button
            type="button"
            onClick={onAdoptA}
            className="rounded-full bg-[#181614] px-3 py-1.5 text-xs font-medium text-[#F7F4EF] hover:bg-[#2D2926]"
          >
            采用方案 A
          </button>
        </div>

        <div className="glass-pill flex items-center gap-3 rounded-full px-3.5 py-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-[#181614]">
            <span className="h-2 w-2 rounded-full bg-[#C4654A]" />
            方案 B · 当前搭配
          </span>
          <span className="text-[#847D74]">
            美学 {harmonyB.score} 分 · ¥{priceB.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Interactive Split Curtain Mirror */}
      <div className="relative flex-1 overflow-hidden">
        {/* Layer B (Right half only, isolated stacking context) */}
        <div
          className="isolate absolute inset-0 z-10 flex items-center justify-center"
          style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
        >
          <RenderLayeredModel model={model} outfit={outfitB} wardrobeMap={wardrobeMap} />
        </div>

        {/* Layer A (Left half only, isolated stacking context) */}
        <div
          className="isolate absolute inset-0 z-10 flex items-center justify-center"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <RenderLayeredModel model={model} outfit={outfitA} wardrobeMap={wardrobeMap} />
        </div>

        {/* Divider line + handle */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.4)]"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#181614] text-white shadow-lg">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
        </div>

        {/* Accessible Full-Area Range Slider Overlay */}
        <input
          type="range"
          min={5}
          max={95}
          value={splitPct}
          aria-label="左右拖动对比方案 A 与方案 B"
          onChange={(e) => setSplitPct(Number(e.target.value))}
          className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>

      {/* Bottom Comparison Insight Strip */}
      <div className="relative z-30 mx-4 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/85 px-4 py-2.5 text-xs backdrop-blur-md border border-black/8">
        <div className="flex items-center gap-2 text-[#5C564F]">
          <Sparkles className="h-3.5 w-3.5 text-[#B08A5A]" />
          <span>
            拖动中轴滑帘实时对比两套穿搭；在左侧继续点击衣橱可即时更新右侧「方案 B」。
          </span>
        </div>
        <div className="font-medium text-[#181614]">
          {harmonyB.score > harmonyA.score
            ? `方案 B 色彩协调度领先 +${harmonyB.score - harmonyA.score} 分`
            : harmonyA.score > harmonyB.score
              ? `方案 A 色彩协调度领先 +${harmonyA.score - harmonyB.score} 分`
              : '两套方案色彩协调度旗鼓相当'}
        </div>
      </div>
    </div>
  );
}
