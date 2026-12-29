import { useCallback, useRef, useState } from 'react';
import {
  Check,
  FolderUp,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeOpaqueBounds,
  removeBackgroundFloodFill,
} from '@/core/backgroundRemoval';
import { inferCategoryFromFilename } from '@/core/batchOutfitEngine';
import { extractDominantColors } from '@/core/colorHarmony';
import {
  CATEGORIES,
  type GarmentCategory,
  type GarmentItem,
  type GarmentSilhouette,
} from '@/types/wardrobe';

interface BatchDraftItem {
  tempId: string;
  file: File;
  name: string;
  category: GarmentCategory;
  silhouette: GarmentSilhouette;
  previewUrl: string;
  dominantColor: string;
  secondaryColors: string[];
  status: 'processing' | 'ready';
}

interface BatchUploadModalProps {
  open: boolean;
  onClose: () => void;
  onImportBatch: (items: GarmentItem[], openMatrixAfter: boolean) => void;
}

const MAX_DIM = 520;

async function processSingleFile(
  file: File,
  tolerance: number
): Promise<{ previewUrl: string; dominantColor: string; secondaryColors: string[] }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });

    const scale = Math.min(MAX_DIM / img.width, MAX_DIM / img.height, 1);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.drawImage(img, 0, 0, w, h);
    const raw = ctx.getImageData(0, 0, w, h).data;
    const cutout = removeBackgroundFloodFill(raw, w, h, {
      tolerance,
      feather: 7,
    });

    const bounds = computeOpaqueBounds(cutout, w, h, 24, 6) ?? {
      x: 0,
      y: 0,
      width: w,
      height: h,
    };

    ctx.putImageData(new ImageData(new Uint8ClampedArray(cutout), w, h), 0, 0);

    const trimmed = document.createElement('canvas');
    trimmed.width = bounds.width;
    trimmed.height = bounds.height;
    trimmed
      .getContext('2d')
      ?.drawImage(
        off,
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        0,
        0,
        bounds.width,
        bounds.height
      );

    const palette = extractDominantColors(cutout, w, h, 3);
    return {
      previewUrl: trimmed.toDataURL('image/png'),
      dominantColor: palette[0] ?? '#847D74',
      secondaryColors: palette.slice(1),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function BatchUploadModal({
  open,
  onClose,
  onImportBatch,
}: BatchUploadModalProps) {
  const [drafts, setDrafts] = useState<BatchDraftItem[]>([]);
  const [tolerance, setTolerance] = useState(18);
  const [processingCount, setProcessingCount] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const enqueueFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const images = [...fileList].filter((f) => f.type.startsWith('image/'));
      if (images.length === 0) return;

      const placeholders: BatchDraftItem[] = images.map((file, i) => {
        const inferred = inferCategoryFromFilename(file.name);
        return {
          tempId: `batch-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          file,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 20) || `我的单品 ${i + 1}`,
          category: inferred.category,
          silhouette: inferred.silhouette,
          previewUrl: '',
          dominantColor: '#847D74',
          secondaryColors: [],
          status: 'processing',
        };
      });

      setDrafts((prev) => [...placeholders, ...prev]);
      setProcessingCount((c) => c + placeholders.length);

      for (const draft of placeholders) {
        try {
          const result = await processSingleFile(draft.file, tolerance);
          setDrafts((prev) =>
            prev.map((d) =>
              d.tempId === draft.tempId
                ? { ...d, ...result, status: 'ready' }
                : d
            )
          );
        } catch {
          setDrafts((prev) => prev.filter((d) => d.tempId !== draft.tempId));
        } finally {
          setProcessingCount((c) => Math.max(0, c - 1));
        }
      }
    },
    [tolerance]
  );

  const handleRecutAll = async () => {
    const readyList = [...drafts];
    if (readyList.length === 0) return;
    setProcessingCount(readyList.length);
    for (const draft of readyList) {
      setDrafts((prev) =>
        prev.map((d) =>
          d.tempId === draft.tempId ? { ...d, status: 'processing' } : d
        )
      );
      try {
        const result = await processSingleFile(draft.file, tolerance);
        setDrafts((prev) =>
          prev.map((d) =>
            d.tempId === draft.tempId ? { ...d, ...result, status: 'ready' } : d
          )
        );
      } finally {
        setProcessingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const commitAll = (openMatrixAfter: boolean) => {
    const ready = drafts.filter((d) => d.status === 'ready' && d.previewUrl);
    if (ready.length === 0) return;

    const now = Date.now();
    const created: GarmentItem[] = ready.map((d, idx) => ({
      id: `usr-batch-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      name: d.name.trim() || '我的单品',
      category: d.category,
      silhouette: d.silhouette,
      imageUrl: d.previewUrl,
      dominantColor: d.dominantColor,
      secondaryColors: d.secondaryColors,
      tags: ['极简'],
      season: '四季',
      isBuiltin: false,
      createdAt: now + idx,
      sku: `MY-${d.category.slice(0, 2).toUpperCase()}-${String(now + idx).slice(-4)}`,
      brand: '我的私人衣橱',
    }));

    setDrafts([]);
    onImportBatch(created, openMatrixAfter);
  };

  if (!open) return null;

  const readyCount = drafts.filter((d) => d.status === 'ready').length;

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
              <FolderUp className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#181614]">
                海量衣橱批量导入与全自动抠图中心 · Batch Closet Studio
              </h2>
              <p className="text-[11px] text-[#847D74]">
                一次拖入 10–50 张衣服照片 → 自动识别品类 → 批量去背裁切取色 → 一键穿戴与自动组套
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#847D74] hover:bg-[#F3EFE8] hover:text-[#181614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="atelier-scroll flex-1 space-y-4 overflow-y-auto p-6">
          {/* Multi-file Drop Zone + Global Cutout Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-[#D6CEC2] bg-white p-5 transition hover:border-[#C4654A]"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void enqueueFiles(e.dataTransfer.files);
            }}
          >
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex items-center gap-2 rounded-xl bg-[#181614] px-4 py-2.5 text-xs font-semibold text-[#F7F4EF] transition hover:bg-[#C4654A]"
              >
                <FolderUp className="h-4 w-4" />
                批量选择多张衣服照片
              </button>
              <div className="text-xs text-[#5C564F]">
                <p className="font-semibold text-[#181614]">
                  支持整文件夹图片拖拽（PNG / JPG / WebP）
                </p>
                <p className="text-[11px] text-[#847D74]">
                  文件名含「风衣/牛仔裤/卫衣/裙/靴/帽」将自动归类并匹配 3D 版型
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className="w-40 text-[11px]">
                <div className="mb-1 flex justify-between text-[#5C564F]">
                  <span>批量去背容差</span>
                  <span className="font-mono font-semibold">{tolerance}</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={42}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="atelier-range w-full"
                />
              </label>

              {drafts.length > 0 && (
                <button
                  type="button"
                  disabled={processingCount > 0}
                  onClick={() => void handleRecutAll()}
                  className="flex items-center gap-1 rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-3 py-2 text-xs font-medium text-[#181614] hover:bg-[#EFEAE1] disabled:opacity-40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新批量去背
                </button>
              )}
            </div>

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void enqueueFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {/* Processed Drafts Grid */}
          {drafts.length === 0 ? (
            <div className="rounded-2xl border border-[#EAE4DA] bg-white/70 py-14 text-center">
              <Layers className="mx-auto h-9 w-9 text-[#C4BCB0]" />
              <p className="mt-3 text-sm font-medium text-[#5C564F]">
                把你相册或电商商品库里的几十件衣服一次性拖到这里
              </p>
              <p className="mt-1 text-xs text-[#847D74]">
                纯浏览器离线并发处理 · 自动抠图去背 · 入库后即可自动组套让模特连穿展示
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {drafts.map((item) => (
                <div
                  key={item.tempId}
                  className="relative flex flex-col rounded-2xl border border-[#EAE4DA] bg-white p-3 shadow-2xs"
                >
                  <button
                    type="button"
                    title="移除"
                    onClick={() =>
                      setDrafts((prev) => prev.filter((d) => d.tempId !== item.tempId))
                    }
                    className="absolute top-2 right-2 z-10 rounded-full bg-white/90 p-1 text-[#9C948A] hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <div className="checkerboard-bg flex aspect-square items-center justify-center overflow-hidden rounded-xl p-2">
                    {item.status === 'processing' ? (
                      <div className="flex flex-col items-center gap-1 text-[10px] text-[#5C564F]">
                        <Loader2 className="h-5 w-5 animate-spin text-[#C4654A]" />
                        智能抠图中...
                      </div>
                    ) : (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    )}
                  </div>

                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((d) =>
                          d.tempId === item.tempId ? { ...d, name: e.target.value } : d
                        )
                      )
                    }
                    className="mt-2 w-full rounded-lg border border-[#EAE4DA] bg-[#FAF8F4] px-2 py-1 text-xs font-medium text-[#181614]"
                  />

                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: item.dominantColor }}
                    />
                    <select
                      value={item.category}
                      onChange={(e) => {
                        const nextCat = e.target.value as GarmentCategory;
                        const meta = CATEGORIES.find((c) => c.id === nextCat);
                        setDrafts((prev) =>
                          prev.map((d) =>
                            d.tempId === item.tempId
                              ? {
                                  ...d,
                                  category: nextCat,
                                  silhouette: meta?.silhouettes[0]?.id ?? d.silhouette,
                                }
                              : d
                          )
                        );
                      }}
                      className="flex-1 rounded-lg border border-[#EAE4DA] bg-[#FAF8F4] px-1.5 py-1 text-[11px]"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE4DA] bg-white px-6 py-4">
          <div className="text-xs text-[#5C564F]">
            已就绪 <strong className="text-[#181614]">{readyCount}</strong> 件单品
            {processingCount > 0 && `（正在抠图 ${processingCount} 件...）`}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={readyCount === 0 || processingCount > 0}
              onClick={() => commitAll(false)}
              className="flex items-center gap-1.5 rounded-xl border border-[#E6E0D6] bg-white px-4 py-2.5 text-xs font-semibold text-[#181614] hover:bg-[#F3EFE8] disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              全部存入衣橱
            </button>
            <button
              type="button"
              disabled={readyCount === 0 || processingCount > 0}
              onClick={() => commitAll(true)}
              className="flex items-center gap-1.5 rounded-xl bg-[#181614] px-5 py-2.5 text-xs font-semibold text-[#F7F4EF] shadow-sm transition hover:bg-[#C4654A] disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              入库并一键生成搭配矩阵
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
