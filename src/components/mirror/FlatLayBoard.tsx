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
  })).filter((entry): entry is { cat: (typeof CATEGORIES)[number]; item: GarmentItem } =>
    Boolean(entry.item)
  );

  const totalPrice = activeEntries.reduce(
    (sum, entry) => sum + (entry.item.priceCny ?? 0),
    0
  );

  const today = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return (
    <div className="atelier-scroll h-full w-full overflow-y-auto bg-[#F3EFE8] p-5 sm:p-8">
      <div className="mx-auto max-w-4xl rounded-3xl border border-[#E5DEC9] bg-[#FAF8F4] p-6 shadow-[0_20px_50px_rgba(24,22,20,0.06)] sm:p-8">
        {/* Editorial Magazine Masthead */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E2D8] pb-5">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.26em] text-[#B08A5A] uppercase">
              FitMirror Atelier · OOTD Editorial Spec Sheet
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-[#181614] sm:text-3xl">
              今日平铺搭配展板 & 商业清单
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[11px] text-[#847D74]">{today}</p>
              <p className="text-sm font-semibold text-[#181614]">
                美学指数 {harmony.score} / 100
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPoster}
              className="flex items-center gap-1.5 rounded-full bg-[#181614] px-4 py-2 text-xs font-medium text-[#F7F4EF] transition hover:bg-[#C4654A]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              导出高清海报
            </button>
          </div>
        </div>

        {/* Palette Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F2EDE4] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#5C564F]">自动提取色卡</span>
            {harmony.palette.length === 0 ? (
              <span className="text-xs text-[#847D74]">暂无色卡</span>
            ) : (
              harmony.palette.map((hex) => (
                <span
                  key={hex}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-mono text-[#2D2926] shadow-xs"
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/10"
                    style={{ backgroundColor: hex }}
                  />
                  {hex}
                </span>
              ))
            )}
          </div>
          <span className="rounded-full bg-[#181614]/8 px-3 py-1 text-xs font-medium text-[#181614]">
            {harmony.ruleLabel}
          </span>
        </div>

        {/* Flat-Lay Collage Grid */}
        {activeEntries.length === 0 ? (
          <div className="my-14 rounded-2xl border-2 border-dashed border-[#DFD8CC] py-16 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#B7AFA3]" />
            <p className="mt-3 text-sm font-medium text-[#5C564F]">
              当前尚未穿戴任何单品
            </p>
            <p className="mt-1 text-xs text-[#847D74]">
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
                  className="group relative flex flex-col justify-between rounded-2xl border border-[#EAE4DA] bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#847D74]">
                    <span className="font-medium uppercase tracking-wider">
                      {cat.label} · {cat.enLabel}
                    </span>
                    <button
                      type="button"
                      title="移出穿搭"
                      onClick={() => onRemoveSlot(cat.id)}
                      className="rounded-md p-1 text-[#A49C92] opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="my-3 flex h-44 items-center justify-center rounded-xl bg-gradient-to-b from-[#FAF8F4] to-[#F1ECE3] p-3">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain drop-shadow-[0_10px_14px_rgba(24,22,20,0.16)]"
                    />
                  </div>

                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#181614] leading-snug">
                        {item.name}
                      </h3>
                      {item.priceCny ? (
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#C4654A]">
                          ¥{item.priceCny}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#847D74]">
                      <span className="rounded bg-[#F3EFE8] px-1.5 py-0.5 font-medium text-[#181614]">
                        推荐 {sizeRec.size}
                      </span>
                      {item.sku && <span className="font-mono">{item.sku}</span>}
                    </div>

                    {item.fabric && (
                      <p className="mt-1.5 truncate text-[11px] text-[#847D74]">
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
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E8E2D8] pt-5">
            <div className="flex items-center gap-2 text-xs text-[#5C564F]">
              <Tag className="h-4 w-4 text-[#B08A5A]" />
              <span>
                共搭配 <strong className="text-[#181614]">{activeEntries.length}</strong> 件单品 ·
                基于 {bodyProfile.heightCm}cm / {bodyProfile.weightKg}kg 智能匹配尺码
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-[#847D74]">整套参考总价</span>
              <span className="font-serif text-2xl font-semibold text-[#181614]">
                ¥{totalPrice.toLocaleString()}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
