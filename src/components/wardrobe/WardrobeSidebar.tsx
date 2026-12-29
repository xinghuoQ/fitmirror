import { useMemo, useState } from 'react';
import {
  Bookmark,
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

type SourceFilter = 'all' | 'custom' | 'rack' | 'builtin';

interface WardrobeSidebarProps {
  items: GarmentItem[];
  activeCategory: GarmentCategory;
  outfitSlots: OutfitSlots;
  favorites: Set<string>;
  rackIds: Set<string>;
  onSelectCategory: (cat: GarmentCategory) => void;
  onToggleWear: (item: GarmentItem) => void;
  onToggleFavorite: (id: string) => void;
  onToggleRack: (id: string) => void;
  onClearRack: () => void;
  onShuffleFromRack: () => void;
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
  rackIds,
  onSelectCategory,
  onToggleWear,
  onToggleFavorite,
  onToggleRack,
  onClearRack,
  onShuffleFromRack,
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
      if (sourceFilter === 'rack' && !rackIds.has(item.id)) continue;
      counts[item.category] += 1;
    }
    return counts;
  }, [items, sourceFilter, rackIds]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      // In Rack mode, show ALL shortlisted categories together for ultra-fast fitting-room switching!
      if (sourceFilter !== 'rack' && item.category !== activeCategory) return false;
      if (sourceFilter === 'custom' && item.isBuiltin) return false;
      if (sourceFilter === 'builtin' && !item.isBuiltin) return false;
      if (sourceFilter === 'rack' && !rackIds.has(item.id)) return false;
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
  }, [items, activeCategory, query, tagFilter, sourceFilter, favorites, rackIds]);

  const activeMeta = CATEGORIES.find((c) => c.id === activeCategory)!;

  return (
    <aside className="studio-panel flex h-full w-full flex-col border-r">
      {/* Header Controls: Source Tabs + Fitting Rack */}
      <div className="studio-border border-b p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-1.5">
          <div className="studio-soft flex items-center gap-0.5 rounded-full p-0.5 text-[10px] font-semibold">
            {[
              { id: 'all' as const, label: `全部 ${items.length}` },
              { id: 'custom' as const, label: `自传 ${customTotal}` },
              { id: 'rack' as const, label: `试衣架 ${rackIds.size}` },
              { id: 'builtin' as const, label: '样衣' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id)}
                className={`rounded-full px-2 py-0.5 transition ${
                  sourceFilter === tab.id
                    ? 'studio-btn-primary shadow-2xs'
                    : 'studio-text-muted hover:opacity-100'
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
            className="flex shrink-0 items-center gap-1 rounded-full bg-[#C4654A]/14 px-2 py-0.5 text-[10px] font-semibold text-[#C4654A] transition hover:bg-[#C4654A] hover:text-white"
          >
            <Layers className="h-2.5 w-2.5" />
            组套
          </button>
        </div>

        {/* Fitting Rack Quick Action Banner */}
        {sourceFilter === 'rack' ? (
          <div className="mb-2.5 flex items-center justify-between rounded-xl border border-[#D6B485]/35 bg-[#D6B485]/10 px-3 py-2 text-[11px]">
            <span className="font-medium text-[#D6B485]">
              今日试衣架 ({rackIds.size} 件待试)
            </span>
            <div className="flex items-center gap-1.5">
              {rackIds.size >= 2 && (
                <button
                  type="button"
                  onClick={onShuffleFromRack}
                  className="rounded-full bg-[#D6B485] px-2.5 py-0.5 text-[10px] font-bold text-[#121110] hover:opacity-90"
                >
                  衣架混搭
                </button>
              )}
              {rackIds.size > 0 && (
                <button
                  type="button"
                  onClick={onClearRack}
                  className="studio-text-muted text-[10px] hover:text-[#C4654A]"
                >
                  清空
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {CATEGORIES.map((cat) => {
              const isActive = cat.id === activeCategory;
              const isWorn = Boolean(outfitSlots[cat.id]);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className={`relative flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition ${
                    isActive
                      ? 'border-[#D6B485]/60 bg-[#D6B485]/15 studio-text shadow-2xs'
                      : 'studio-card hover:border-[#D6B485]/40'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="flex items-center gap-1 text-xs font-semibold">
                      {cat.label}
                      {isWorn && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[#C4654A]"
                          title="已上身"
                        />
                      )}
                    </span>
                    <span
                      className={`font-mono text-[10px] ${
                        isActive ? 'text-[#D6B485]' : 'studio-text-muted'
                      }`}
                    >
                      {categoryCounts[cat.id]}
                    </span>
                  </div>
                  <span className="studio-text-muted mt-0.5 text-[8.5px] tracking-wider uppercase">
                    {cat.enLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search + Style Filter Pills */}
        <div className="relative mt-2.5">
          <Search className="studio-text-muted pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              sourceFilter === 'rack'
                ? '搜索试衣架内单品...'
                : `搜索${activeMeta.label}名称、款号或面料...`
            }
            className="studio-input w-full rounded-xl border py-1.5 pr-7 pl-8 text-xs focus:border-[#D6B485] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="studio-text-muted absolute top-1/2 right-2 -translate-y-1/2 hover:opacity-100"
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
                ? 'studio-btn-primary'
                : 'studio-soft studio-text-sub hover:opacity-100'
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
                : 'studio-soft studio-text-sub hover:opacity-100'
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
                  ? 'studio-btn-primary'
                  : 'studio-soft studio-text-sub hover:opacity-100'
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
          <div className="studio-border flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 text-center">
            <Sparkles className="h-6 w-6 text-[#B08A5A]" />
            <p className="studio-text-sub mt-2 text-xs font-medium">
              {sourceFilter === 'rack'
                ? '试衣架暂无待试单品'
                : sourceFilter === 'custom'
                  ? `「我的衣橱」中还没有${activeMeta.label}`
                  : `没有匹配的${activeMeta.label}单品`}
            </p>
            {sourceFilter === 'rack' ? (
              <p className="studio-text-muted mt-1 text-[11px]">
                点击任意单品右上角的衣架书签图标即可加入今日待试衣架
              </p>
            ) : sourceFilter === 'custom' ? (
              <button
                type="button"
                onClick={onOpenBatchUpload}
                className="studio-btn-primary mt-2.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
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
              const inRack = rackIds.has(item.id);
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
                  className={`studio-card group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border p-2 transition duration-200 ${
                    isWorn
                      ? 'border-[#C4654A] ring-2 ring-[#C4654A]/25 shadow-sm'
                      : 'hover:-translate-y-0.5 hover:border-[#D6B485]/60 hover:shadow-md'
                  }`}
                >
                  <div className="absolute top-2 right-2 z-10 flex items-center gap-0.5">
                    <button
                      type="button"
                      title={inRack ? '移出试衣架' : '加入今日试衣架'}
                      aria-label={inRack ? '移出试衣架' : '加入试衣架'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleRack(item.id);
                      }}
                      className={`rounded-full p-1 transition ${
                        inRack
                          ? 'bg-[#D6B485]/25 text-[#D6B485]'
                          : 'bg-black/25 text-white/80 opacity-0 backdrop-blur-xs group-hover:opacity-100 hover:text-[#D6B485]'
                      }`}
                    >
                      <Bookmark className={`h-2.5 w-2.5 ${inRack ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      aria-label={isFav ? '取消收藏' : '收藏单品'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      className={`rounded-full p-1 transition ${
                        isFav
                          ? 'bg-[#C4654A]/20 text-[#C4654A]'
                          : 'bg-black/25 text-white/80 opacity-0 backdrop-blur-xs group-hover:opacity-100 hover:text-[#C4654A]'
                      }`}
                    >
                      <Heart className={`h-2.5 w-2.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>

                    {!item.isBuiltin && (
                      <button
                        type="button"
                        aria-label="删除自定义单品"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomItem(item.id);
                        }}
                        className="rounded-full bg-black/35 p-1 text-white/80 opacity-0 transition group-hover:opacity-100 hover:bg-red-600 hover:text-white"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>

                  {isWorn && (
                    <span className="absolute top-2 left-2 z-10 flex items-center gap-0.5 rounded-full bg-[#C4654A] px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs">
                      <Check className="h-2.5 w-2.5" />
                      在穿
                    </span>
                  )}

                  {/* Neutral studio light pad keeps dark & light garments crisp in both themes */}
                  <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-gradient-to-b from-[#F4F0E9] to-[#E8E2D7] p-2">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain drop-shadow-[0_6px_8px_rgba(24,22,20,0.16)] transition duration-200 group-hover:scale-105"
                    />
                  </div>

                  <div className="mt-2 px-0.5">
                    <p className="studio-text truncate text-xs font-semibold">
                      {item.name}
                    </p>
                    <div className="studio-text-muted mt-1 flex items-center justify-between text-[10px]">
                      <span className="flex items-center gap-1">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: item.dominantColor }}
                        />
                        {item.tags[0] ?? '单品'}
                      </span>
                      <span className="text-[9px]">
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
      <div className="studio-border studio-panel space-y-1.5 border-t p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenBatchUpload}
            className="studio-btn-primary flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[11px] font-semibold shadow-xs transition"
          >
            <FolderUp className="h-3.5 w-3.5" />
            批量导入多件
          </button>
          <button
            type="button"
            onClick={() => onOpenUpload(activeCategory)}
            className="studio-card studio-text flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-[11px] font-semibold transition hover:border-[#D6B485]"
          >
            <Plus className="h-3.5 w-3.5" />
            单件精抠入库
          </button>
        </div>
        <p className="studio-text-muted text-center text-[10px]">
          支持海量自有衣物批量去背 · 加入试衣架极速对比
        </p>
      </div>
    </aside>
  );
}
