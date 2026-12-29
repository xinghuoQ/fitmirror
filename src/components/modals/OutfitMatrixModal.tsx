import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Layers,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import {
  generateOutfitMatrix,
  type RankedOutfitCandidate,
} from '@/core/batchOutfitEngine';
import { STYLE_TAGS, type GarmentItem, type StyleTag } from '@/types/wardrobe';

interface OutfitMatrixModalProps {
  open: boolean;
  wardrobe: GarmentItem[];
  onClose: () => void;
  onApplyCandidate: (candidate: RankedOutfitCandidate) => void;
  onSaveCandidate: (candidate: RankedOutfitCandidate) => void;
  onStartCarousel: (candidates: RankedOutfitCandidate[]) => void;
}

export function OutfitMatrixModal({
  open,
  wardrobe,
  onClose,
  onApplyCandidate,
  onSaveCandidate,
  onStartCarousel,
}: OutfitMatrixModalProps) {
  const [prioritizeCustom, setPrioritizeCustom] = useState(true);
  const [includeOuterwear, setIncludeOuterwear] = useState(true);
  const [styleFilter, setStyleFilter] = useState<StyleTag | 'all'>('all');

  const customCount = useMemo(
    () => wardrobe.filter((g) => !g.isBuiltin).length,
    [wardrobe]
  );

  const candidates = useMemo(
    () =>
      generateOutfitMatrix(wardrobe, {
        prioritizeCustom,
        includeOuterwear,
        styleFilter,
        maxOutfits: 12,
      }),
    [wardrobe, prioritizeCustom, includeOuterwear, styleFilter]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-[#FAF8F4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4DA] bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#181614] text-[#D6B485]">
              <Layers className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#181614]">
                海量衣橱智能组套矩阵 · Auto Outfit Matrix
              </h2>
              <p className="text-[11px] text-[#847D74]">
                基于当前 {wardrobe.length} 件单品（含自传 {customCount} 件）自动运算 CIE-Lab 配色协调度，严选 Top {candidates.length} 套搭配方案
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={candidates.length === 0}
              onClick={() => {
                onClose();
                onStartCarousel(candidates);
              }}
              className="flex items-center gap-1.5 rounded-full bg-[#C4654A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#D57458] disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              自动连穿走秀 ({candidates.length} 套)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-[#847D74] hover:bg-[#F3EFE8] hover:text-[#181614]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4DA] bg-[#F5F1EA] px-6 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStyleFilter('all')}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                styleFilter === 'all'
                  ? 'bg-[#181614] text-[#F7F4EF]'
                  : 'bg-white text-[#5C564F] hover:bg-[#EFEAE1]'
              }`}
            >
              全风格严选
            </button>
            {STYLE_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setStyleFilter(tag)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  styleFilter === tag
                    ? 'bg-[#181614] text-[#F7F4EF]'
                    : 'bg-white text-[#5C564F] hover:bg-[#EFEAE1]'
                }`}
              >
                {tag}风
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs text-[#2D2926]">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={prioritizeCustom}
                onChange={(e) => setPrioritizeCustom(e.target.checked)}
                className="accent-[#C4654A]"
              />
              优先搭配我的自传衣服
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={includeOuterwear}
                onChange={(e) => setIncludeOuterwear(e.target.checked)}
                className="accent-[#C4654A]"
              />
              启用外套叠穿
            </label>
          </div>
        </div>

        {/* Matrix Grid */}
        <div className="atelier-scroll flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {candidates.map((cand) => (
              <div
                key={cand.id}
                className="flex flex-col justify-between rounded-2xl border border-[#EAE4DA] bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#B08A5A] hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-xs font-bold text-[#181614]">
                      {cand.title}
                    </h3>
                    <span className="shrink-0 rounded-full bg-[#181614] px-2 py-0.5 font-mono text-[10px] font-bold text-[#D6B485]">
                      {cand.harmony.score} 分
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-2 text-[10px] text-[#847D74]">
                    <span>{cand.harmony.ruleLabel}</span>
                    {cand.customItemCount > 0 && (
                      <span className="rounded-full bg-[#C4654A]/12 px-1.5 py-0.5 font-semibold text-[#C4654A]">
                        含 {cand.customItemCount} 件自传
                      </span>
                    )}
                  </div>

                  {/* Mini flat-lay strip of pieces in this combination */}
                  <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#F5F1EA] p-2">
                    {cand.items.slice(0, 6).map((piece) => (
                      <div
                        key={piece.id}
                        className="flex aspect-square items-center justify-center rounded-lg bg-white p-1.5"
                      >
                        <img
                          src={piece.imageUrl}
                          alt={piece.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#F1ECE3]">
                  <div className="flex items-center gap-1">
                    {cand.harmony.palette.slice(0, 4).map((hex) => (
                      <span
                        key={hex}
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      title="收藏进造型本"
                      onClick={() => onSaveCandidate(cand)}
                      className="rounded-lg border border-[#E6E0D6] p-1.5 text-[#5C564F] hover:bg-[#F3EFE8] hover:text-[#181614]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCandidate(cand);
                        onClose();
                      }}
                      className="flex items-center gap-1 rounded-lg bg-[#181614] px-3 py-1.5 text-[11px] font-semibold text-[#F7F4EF] transition hover:bg-[#C4654A]"
                    >
                      <Sparkles className="h-3 w-3" />
                      立即上身
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
