import { ShoppingBag, Sparkles, Tag, Trash2 } from 'lucide-react';
import type { HarmonyReport } from '@/core/colorHarmony';
import {
  recommendGarmentSize,
  type BodyProfile,
} from '@/core/sizeEngine';
import {
  CATEGORIES,
  type GarmentCategory,
  type GarmentItem,
} from '@/types/wardrobe';

interface FlatLayBoardProps {
  wornItems: Partial<Record<GarmentCategory, GarmentItem | null>>;
  harmony: HarmonyReport;
  bodyProfile: BodyProfile;
  onRemoveSlot: (cat: GarmentCategory) => void;
  onOpenPoster: () => void;
}

export function FlatLayBoard({
  wornItems,
  harmony,
  bodyProfile,
  onRemoveSlot,
  onOpenPoster,
}: FlatLayBoardProps) {
  const activeEntries = CATEGORIES.map((cat) => ({
    cat,
    item: wornItems[cat.id] ?? null,
  })).filter(
    (entry): entry is { cat: (typeof CATEGORIES)[number]; item: GarmentItem } =>
      Boolean(entry.item)
  );

  const today = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return (
    <div className="studio-shell atelier-scroll h-full w-full overflow-y-auto p-5 sm:p-8">
      <div className="studio-panel studio-border mx-auto max-w-4xl rounded-[28px] border p-6 shadow-2xl sm:p-8">
        {/* Editorial Magazine Masthead */}
        <div className="studio-border flex flex-wrap items-end justify-between gap-4 border-b pb-5">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.28em] text-[#D6B485] uppercase">
              FitMirror Atelier · OOTD Editorial Spec Sheet
            </p>
            <h2 className="studio-text mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              今日平铺搭配展板 & 单品清单
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="studio-text-muted text-[11px]">{today}</p>
              <p className="studio-text text-sm font-semibold">
                美学指数 {harmony.score} / 100
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPoster}
              className="studio-btn-primary flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              导出高清海报
            </button>
          </div>
        </div>

        {/* Palette Bar */}
        <div className="studio-soft mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="studio-text-sub text-xs font-medium">自动提取色卡</span>
            {harmony.palette.length === 0 ? (
              <span className="studio-text-muted text-xs">暂无色卡</span>
            ) : (
              harmony.palette.map((hex) => (
                <span
                  key={hex}
                  className="studio-card studio-text inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] shadow-2xs"
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                  />
                  {hex}
                </span>
              ))
            )}
          </div>
          <span className="rounded-full bg-[#D6B485]/18 px-3 py-1 text-xs font-semibold text-[#C5A06C]">
            {harmony.ruleLabel}
          </span>
        </div>

        {/* Flat-Lay Collage Grid */}
        {activeEntries.length === 0 ? (
          <div className="studio-border my-14 rounded-2xl border-2 border-dashed py-16 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#B08A5A]" />
            <p className="studio-text-sub mt-3 text-sm font-medium">
              当前尚未穿戴任何单品
            </p>
            <p className="studio-text-muted mt-1 text-xs">
              从左侧衣橱点击单品，或使用右侧「一键灵感搭配」快速生成整套造型
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {activeEntries.map(({ cat, item }) => {
              const sizeRec = recommendGarmentSize(bodyProfile, cat.id);
              return (
                <div
                  key={cat.id}
                  className="studio-card group relative flex flex-col justify-between rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-[#D6B485]/60 hover:shadow-lg"
                >
                  <div className="studio-text-muted flex items-center justify-between text-[11px]">
                    <span className="font-medium tracking-wider uppercase">
                      {cat.label} · {cat.enLabel}
                    </span>
                    <button
                      type="button"
                      title="移出穿搭"
                      onClick={() => onRemoveSlot(cat.id)}
                      className="rounded-md p-1 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="my-3 flex h-44 items-center justify-center rounded-xl bg-gradient-to-b from-[#F5F1EA] to-[#EAE3D8] p-3">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain drop-shadow-[0_10px_14px_rgba(24,22,20,0.18)]"
                    />
                  </div>

                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="studio-text text-sm leading-snug font-semibold">
                        {item.name}
                      </h3>
                      <span className="studio-soft studio-text-sub shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium">
                        {item.tags[0] ?? '单品'}
                      </span>
                    </div>

                    <div className="studio-text-muted mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="rounded bg-[#D6B485]/18 px-1.5 py-0.5 font-semibold text-[#C5A06C]">
                        推荐 {sizeRec.size}
                      </span>
                      {item.sku && <span className="font-mono">{item.sku}</span>}
                    </div>

                    {item.fabric && (
                      <p className="studio-text-muted mt-1.5 truncate text-[11px]">
                        材质：{item.fabric}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Commercial Summary Footer */}
        {activeEntries.length > 0 && (
          <div className="studio-border mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
            <div className="studio-text-sub flex items-center gap-2 text-xs">
              <Tag className="h-4 w-4 text-[#D6B485]" />
              <span>
                共搭配 <strong className="studio-text">{activeEntries.length}</strong> 件单品 ·
                基于 {bodyProfile.heightCm}cm / {bodyProfile.weightKg}kg 智能匹配尺码
              </span>
            </div>
            <span className="rounded-full bg-[#D6B485]/20 px-3 py-1 text-[11px] font-semibold text-[#D6B485]">
              {harmony.ruleLabel} · {harmony.score} 分
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
