import { useMemo, useState } from 'react';
import {
  Check,
  FolderUp,
  Heart,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  STYLE_TAGS,
  type GarmentCategory,
  type GarmentItem,
  type OutfitSlots,
  type StyleTag,
} from '@/types/wardrobe';

type SourceFilter = 'all' | 'custom' | 'builtin';

interface WardrobeSidebarProps {
  items: GarmentItem[];
  activeCategory: GarmentCategory;
  outfitSlots: OutfitSlots;
  favorites: Set<string>;
  onSelectCategory: (cat: GarmentCategory) => void;
  onToggleWear: (item: GarmentItem) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteCustomItem: (id: string) => void;
  onOpenUpload: (category: GarmentCategory) => void;
  onOpenBatchUpload: () => void;
  onOpenMatrix: () => void;
}

export function WardrobeSidebar({
  items,
  activeCategory,
  outfitSlots,
  favorites,
  onSelectCategory,
  onToggleWear,
  onToggleFavorite,
  onDeleteCustomItem,
  onOpenUpload,
  onOpenBatchUpload,
  onOpenMatrix,
}: WardrobeSidebarProps) {
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<StyleTag | 'all' | 'fav'>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const customTotal = useMemo(
    () => items.filter((it) => !it.isBuiltin).length,
    [items]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<GarmentCategory, number> = {
      hat: 0,
      outerwear: 0,
      top: 0,
      bottom: 0,
      shoes: 0,
      accessory: 0,
    };
    for (const item of items) {
      if (sourceFilter === 'custom' && item.isBuiltin) continue;
      if (sourceFilter === 'builtin' && !item.isBuiltin) continue;
      counts[item.category] += 1;
    }
    return counts;
  }, [items, sourceFilter]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (item.category !== activeCategory) return false;
      if (sourceFilter === 'custom' && item.isBuiltin) return false;
      if (sourceFilter === 'builtin' && !item.isBuiltin) return false;
      if (tagFilter === 'fav' && !favorites.has(item.id)) return false;
      if (tagFilter !== 'all' && tagFilter !== 'fav' && !item.tags.includes(tagFilter)) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.sku ?? ''} ${item.tags.join(' ')} ${item.fabric ?? ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [items, activeCategory, query, tagFilter, sourceFilter, favorites]);

  const activeMeta = CATEGORIES.find((c) => c.id === activeCategory)!;

  return (
    <aside className="flex h-full w-full flex-col border-r border-[#E6E0D6] bg-[#FAF8F4]">
      {/* Source Tabs + Category Grid */}
      <div className="border-b border-[#EAE4DA] p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-full bg-[#EFEAE1] p-0.5 text-[10px] font-semibold">
            {[
              { id: 'all' as const, label: `全部 (${items.length})` },
              { id: 'custom' as const, label: `我的衣橱 (${customTotal})` },
              { id: 'builtin' as const, label: '样衣库' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id)}
                className={`rounded-full px-2 py-0.5 transition ${
                  sourceFilter === tab.id
                    ? 'bg-[#181614] text-[#F7F4EF]'
                    : 'text-[#6E675E] hover:text-[#181614]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenMatrix}
            title="海量衣橱一键组套矩阵"
            className="flex items-center gap-1 rounded-full bg-[#FAF0E6] px-2 py-0.5 text-[10px] font-semibold text-[#C4654A] hover:bg-[#C4654A] hover:text-white transition"
          >
            <Layers className="h-2.5 w-2.5" />
            智能组套
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {CATEGORIES.map((cat) => {
            const isActive = cat.id === activeCategory;
            const isWorn = Boolean(outfitSlots[cat.id]);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`relative flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition ${
                  isActive
                    ? 'border-[#181614] bg-[#181614] text-[#F7F4EF] shadow-xs'
                    : 'border-[#E6E0D6] bg-white text-[#2D2926] hover:border-[#181614]/35'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xs font-semibold">{cat.label}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      isActive ? 'text-[#D6B485]' : 'text-[#9C948A]'
                    }`}
                  >
                    {categoryCounts[cat.id]}
                  </span>
                </div>
                <span
                  className={`mt-0.5 text-[9px] tracking-wide uppercase ${
                    isActive ? 'text-[#F7F4EF]/65' : 'text-[#9C948A]'
                  }`}
                >
                  {cat.enLabel}
                </span>
                {isWorn && (
                  <span
                    className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#C4654A]"
                    title="已上身"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Search + Style Filter Pills */}
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9C948A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`搜索${activeMeta.label}名称、款号或面料...`}
            className="w-full rounded-xl border border-[#E6E0D6] bg-white py-1.5 pr-7 pl-8 text-xs text-[#181614] placeholder:text-[#A49C92] focus:border-[#181614] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#9C948A] hover:text-[#181614]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="atelier-scroll mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setTagFilter('all')}
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
              tagFilter === 'all'
                ? 'bg-[#181614] text-[#F7F4EF]'
                : 'bg-[#EFEAE1] text-[#5C564F] hover:bg-[#E5DEC9]'
            }`}
          >
            全部
          </button>
          <button
            type="button"
            onClick={() => setTagFilter('fav')}
            className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
              tagFilter === 'fav'
                ? 'bg-[#C4654A] text-white'
                : 'bg-[#EFEAE1] text-[#5C564F] hover:bg-[#E5DEC9]'
            }`}
          >
            <Heart className="h-2.5 w-2.5" />
            收藏
          </button>
          {STYLE_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setTagFilter(tag)}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                tagFilter === tag
                  ? 'bg-[#181614] text-[#F7F4EF]'
                  : 'bg-[#EFEAE1] text-[#5C564F] hover:bg-[#E5DEC9]'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Garment Cards Grid (Zero prices displayed) */}
      <div className="atelier-scroll flex-1 overflow-y-auto p-3.5">
        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#DFD8CC] px-4 py-10 text-center">
            <Sparkles className="h-6 w-6 text-[#B7AFA3]" />
            <p className="mt-2 text-xs font-medium text-[#5C564F]">
              {sourceFilter === 'custom'
                ? `「我的衣橱」中还没有${activeMeta.label}`
                : `没有匹配的${activeMeta.label}单品`}
            </p>
            {sourceFilter === 'custom' ? (
              <button
                type="button"
                onClick={onOpenBatchUpload}
                className="mt-2.5 rounded-full bg-[#181614] px-3.5 py-1.5 text-[11px] font-semibold text-[#F7F4EF] hover:bg-[#C4654A]"
              >
                批量导入我的衣服
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setTagFilter('all');
                  setSourceFilter('all');
                }}
                className="mt-2 text-[11px] font-medium text-[#C4654A] underline-offset-2 hover:underline"
              >
                重置筛选条件
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredItems.map((item) => {
              const isWorn = outfitSlots[item.category] === item.id;
              const isFav = favorites.has(item.id);
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onToggleWear(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onToggleWear(item);
                    }
                  }}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white p-2 transition duration-200 ${
                    isWorn
                      ? 'border-[#C4654A] ring-2 ring-[#C4654A]/20 shadow-sm'
                      : 'border-[#EAE4DA] hover:-translate-y-0.5 hover:border-[#181614]/30 hover:shadow-sm'
                  }`}
                >
                  <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={isFav ? '取消收藏' : '收藏单品'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      className={`rounded-full p-1 transition ${
                        isFav
                          ? 'bg-[#C4654A]/15 text-[#C4654A]'
                          : 'bg-white/80 text-[#9C948A] opacity-0 group-hover:opacity-100 hover:text-[#C4654A]'
                      }`}
                    >
                      <Heart className={`h-3 w-3 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    {!item.isBuiltin && (
                      <button
                        type="button"
                        aria-label="删除自定义单品"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomItem(item.id);
                        }}
                        className="rounded-full bg-white/85 p-1 text-[#9C948A] opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {isWorn && (
                    <span className="absolute top-2 left-2 z-10 flex items-center gap-0.5 rounded-full bg-[#C4654A] px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
                      <Check className="h-2.5 w-2.5" />
                      在穿
                    </span>
                  )}

                  <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-gradient-to-b from-[#FAF8F4] to-[#F1ECE3] p-2">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain drop-shadow-[0_6px_8px_rgba(24,22,20,0.12)] transition duration-200 group-hover:scale-105"
                    />
                  </div>

                  <div className="mt-2 px-0.5">
                    <p className="truncate text-xs font-semibold text-[#181614]">
                      {item.name}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-[#847D74]">
                      <span className="flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: item.dominantColor }}
                        />
                        {item.tags[0] ?? '单品'}
                      </span>
                      <span className="text-[9px] text-[#9C948A]">
                        {item.isBuiltin ? item.season : '自传'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dual Upload Footer: Batch Upload + Precision Single Cutout */}
      <div className="space-y-1.5 border-t border-[#EAE4DA] bg-white/85 p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenBatchUpload}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#181614] px-2.5 py-2.5 text-[11px] font-semibold text-[#F7F4EF] shadow-xs transition hover:bg-[#C4654A]"
          >
            <FolderUp className="h-3.5 w-3.5" />
            批量导入多件
          </button>
          <button
            type="button"
            onClick={() => onOpenUpload(activeCategory)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#181614] bg-white px-2.5 py-2.5 text-[11px] font-semibold text-[#181614] transition hover:bg-[#F3EFE8]"
          >
            <Plus className="h-3.5 w-3.5" />
            单件精抠入库
          </button>
        </div>
        <p className="text-center text-[10px] text-[#9C948A]">
          海量自有衣物一次拖入自动去背 · 离线永久保存
        </p>
      </div>
    </aside>
  );
}
