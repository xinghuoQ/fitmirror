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
  studioTheme: 'obsidian' | 'ivory';
  outfitA: OutfitState;
  outfitB: OutfitState;
  photoUrlA?: string | null;
  photoUrlB?: string | null;
  labelA?: string;
  labelB?: string;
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

function RenderComparisonVisual({
  model,
  outfit,
  photoUrl,
  wardrobeMap,
  isDark,
}: {
  model: ModelPreset;
  outfit: OutfitState;
  photoUrl?: string | null;
  wardrobeMap: Map<string, GarmentItem>;
  isDark: boolean;
}) {
  const frameClass = `relative aspect-[3/4] h-[82%] max-h-[780px] max-w-[90%] overflow-hidden rounded-[28px] shadow-[0_26px_64px_rgba(0,0,0,0.34)] ring-1 ${
    isDark ? 'ring-[#D6B485]/28' : 'ring-black/10'
  }`;

  if (photoUrl) {
    return (
      <div className={`${frameClass} bg-[#EFEBE3]`}>
        <img
          src={photoUrl}
          alt="对比造型"
          draggable={false}
          className="h-full w-full object-cover object-center"
        />
      </div>
    );
  }

  return (
    <div className={`${frameClass} bg-gradient-to-b from-[#F4F0E9] to-[#E6DFD3]`}>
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
  studioTheme,
  outfitA,
  outfitB,
  photoUrlA,
  photoUrlB,
  labelA = '方案 A · 基准造型',
  labelB = '方案 B · 当前搭配',
  wardrobeMap,
  onLockCurrentAsA,
  onAdoptA,
}: CompareMirrorProps) {
  const [splitPct, setSplitPct] = useState(50);

  const itemsA = resolveItems(outfitA, wardrobeMap);
  const itemsB = resolveItems(outfitB, wardrobeMap);
  const harmonyA = analyzeOutfitHarmony(itemsA);
  const harmonyB = analyzeOutfitHarmony(itemsB);
  const isDark = studioTheme === 'obsidian';

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden select-none"
      style={{
        background: isDark
          ? 'radial-gradient(ellipse at 50% 42%, #24211D 0%, #0E0D0C 82%)'
          : !photoUrlA && !photoUrlB
            ? scene.gradient
            : 'linear-gradient(180deg, #F3EFE8 0%, #E5DDD0 100%)',
      }}
    >
      {/* Top Compare Header */}
      <div className="relative z-30 flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <div className="glass-pill flex items-center gap-3 rounded-full px-3.5 py-1.5 text-xs shadow-md">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-[#D6B485]" />
            {labelA}
          </span>
          <span className="studio-text-muted">
            美学 {harmonyA.score} 分 · {itemsA.length} 件
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLockCurrentAsA}
            className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow-sm transition hover:border-[#D6B485]"
          >
            <BookmarkCheck className="h-3.5 w-3.5 text-[#C4654A]" />
            将当前 B 设为基准 A
          </button>
          <button
            type="button"
            onClick={onAdoptA}
            className="rounded-full bg-[#D6B485] px-3.5 py-1.5 text-xs font-semibold text-[#121110] transition hover:bg-[#C4654A] hover:text-white"
          >
            采用方案 A
          </button>
        </div>

        <div className="glass-pill flex items-center gap-3 rounded-full px-3.5 py-1.5 text-xs shadow-md">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-[#C4654A]" />
            {labelB}
          </span>
          <span className="studio-text-muted">
            美学 {harmonyB.score} 分 · {itemsB.length} 件
          </span>
        </div>
      </div>

      {/* Interactive Split Curtain Mirror */}
      <div className="relative flex-1 overflow-hidden">
        <div
          className="isolate absolute inset-0 z-10 flex items-center justify-center"
          style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
        >
          <RenderComparisonVisual
            model={model}
            outfit={outfitB}
            photoUrl={photoUrlB}
            wardrobeMap={wardrobeMap}
            isDark={isDark}
          />
        </div>

        <div
          className="isolate absolute inset-0 z-10 flex items-center justify-center"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          <RenderComparisonVisual
            model={model}
            outfit={outfitA}
            photoUrl={photoUrlA}
            wardrobeMap={wardrobeMap}
            isDark={isDark}
          />
        </div>

        {/* Divider line + handle */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-[#D6B485] shadow-[0_0_16px_rgba(214,180,133,0.75)]"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#D6B485] bg-[#121110] text-[#D6B485] shadow-xl">
            <ArrowLeftRight className="h-4 w-4" />
          </div>
        </div>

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
      <div className="glass-pill relative z-30 mx-4 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs">
        <div className="studio-text-sub flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#D6B485]" />
          <span>
            左右拖动中轴滑帘实拍对比两套方案；点击右侧「造型本」或左侧衣橱可即时替换对比方案。
          </span>
        </div>
        <div className="font-semibold text-[#D6B485]">
          {harmonyB.score > harmonyA.score
            ? `方案 B 美学分领先 +${harmonyB.score - harmonyA.score} 分`
            : harmonyA.score > harmonyB.score
              ? `方案 A 美学分领先 +${harmonyA.score - harmonyB.score} 分`
              : '两套方案美学评分旗鼓相当'}
        </div>
      </div>
    </div>
  );
}
