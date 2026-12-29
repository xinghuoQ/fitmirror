import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  Paintbrush,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyBrushMask,
  computeOpaqueBounds,
  removeBackgroundFloodFill,
} from '@/core/backgroundRemoval';
import { extractDominantColors } from '@/core/colorHarmony';
import {
  CATEGORIES,
  STYLE_TAGS,
  type GarmentCategory,
  type GarmentItem,
  type GarmentSilhouette,
  type SeasonTag,
  type StyleTag,
} from '@/types/wardrobe';

type ToolMode = 'wand' | 'erase' | 'restore';

interface GarmentUploadModalProps {
  open: boolean;
  initialCategory: GarmentCategory;
  onClose: () => void;
  onConfirm: (item: GarmentItem) => void;
}

const MAX_WORK_SIZE = 560;

export function GarmentUploadModal({
  open,
  initialCategory,
  onClose,
  onConfirm,
}: GarmentUploadModalProps) {
  const [category, setCategory] = useState<GarmentCategory>(initialCategory);
  const [silhouette, setSilhouette] = useState<GarmentSilhouette>('tee');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('399');
  const [fabric, setFabric] = useState('100% 纯棉');
  const [season, setSeason] = useState<SeasonTag>('四季');
  const [selectedTags, setSelectedTags] = useState<StyleTag[]>(['极简']);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [rotation, setRotation] = useState(0);
  const [autoCutout, setAutoCutout] = useState(true);
  const [tolerance, setTolerance] = useState(18);
  const [feather, setFeather] = useState(8);
  const [tool, setTool] = useState<ToolMode>('wand');
  const [brushSize, setBrushSize] = useState(20);
  const [dominantColor, setDominantColor] = useState('#5B7AA0');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const originalPixelsRef = useRef<Uint8ClampedArray | null>(null);
  const currentPixelsRef = useRef<Uint8ClampedArray | null>(null);
  const dimsRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const paintingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setCategory(initialCategory);
      const catMeta = CATEGORIES.find((c) => c.id === initialCategory);
      if (catMeta?.silhouettes[0]) {
        setSilhouette(catMeta.silhouettes[0].id);
      }
    }
  }, [open, initialCategory]);

  const paintBufferToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const pixels = currentPixelsRef.current;
    const { w, h } = dimsRef.current;
    if (!canvas || !pixels || w === 0 || h === 0) return;

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = new ImageData(new Uint8ClampedArray(pixels), w, h);
    ctx.putImageData(imgData, 0, 0);

    const colors = extractDominantColors(pixels, w, h, 2);
    if (colors[0]) {
      setDominantColor(colors[0]);
    }
  }, []);

  const rebuildFromSource = useCallback(() => {
    if (!sourceImg) return;
    const scale = Math.min(
      MAX_WORK_SIZE / sourceImg.width,
      MAX_WORK_SIZE / sourceImg.height,
      1
    );
    const rad = (rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const sw = Math.round(sourceImg.width * scale);
    const sh = Math.round(sourceImg.height * scale);
    const w = Math.max(1, Math.round(sw * cos + sh * sin));
    const h = Math.max(1, Math.round(sw * sin + sh * cos));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.drawImage(sourceImg, -sw / 2, -sh / 2, sw, sh);

    const raw = ctx.getImageData(0, 0, w, h).data;
    originalPixelsRef.current = new Uint8ClampedArray(raw);
    dimsRef.current = { w, h };

    currentPixelsRef.current = autoCutout
      ? removeBackgroundFloodFill(raw, w, h, { tolerance, feather })
      : new Uint8ClampedArray(raw);

    paintBufferToCanvas();
  }, [sourceImg, rotation, autoCutout, tolerance, feather, paintBufferToCanvas]);

  useEffect(() => {
    rebuildFromSource();
  }, [rebuildFromSource]);

  const loadFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setSourceImg(img);
      setRotation(0);
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 22);
      setName((prev) => prev || cleanName || '我的单品');
    };
    img.src = url;
  }, []);

  // Support Ctrl+V clipboard image paste while modal is open
  useEffect(() => {
    if (!open) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) loadFile(file);
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [open, loadFile]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const applyToolAt = (x: number, y: number) => {
    const pixels = currentPixelsRef.current;
    const orig = originalPixelsRef.current;
    const { w, h } = dimsRef.current;
    if (!pixels || !orig || w === 0 || h === 0) return;

    if (tool === 'wand') {
      currentPixelsRef.current = removeBackgroundFloodFill(pixels, w, h, {
        tolerance,
        feather,
        seedPoints: [{ x, y }],
      });
    } else if (tool === 'erase') {
      currentPixelsRef.current = applyBrushMask(pixels, w, h, x, y, brushSize, 'erase');
    } else {
      const origAlpha = new Uint8ClampedArray(w * h);
      for (let i = 0; i < w * h; i++) origAlpha[i] = orig[i * 4 + 3] ?? 255;
      currentPixelsRef.current = applyBrushMask(
        pixels,
        w,
        h,
        x,
        y,
        brushSize,
        'restore',
        origAlpha
      );
    }
    paintBufferToCanvas();
  };

  const handleConfirm = () => {
    const pixels = currentPixelsRef.current;
    const { w, h } = dimsRef.current;
    if (!pixels || w === 0 || h === 0) return;

    const bounds = computeOpaqueBounds(pixels, w, h, 24, 6) ?? {
      x: 0,
      y: 0,
      width: w,
      height: h,
    };

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = w;
    fullCanvas.height = h;
    fullCanvas
      .getContext('2d')
      ?.putImageData(new ImageData(new Uint8ClampedArray(pixels), w, h), 0, 0);

    const trimmed = document.createElement('canvas');
    trimmed.width = bounds.width;
    trimmed.height = bounds.height;
    trimmed
      .getContext('2d')
      ?.drawImage(
        fullCanvas,
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        0,
        0,
        bounds.width,
        bounds.height
      );

    const imageUrl = trimmed.toDataURL('image/png');
    const palette = extractDominantColors(pixels, w, h, 3);
    const catMeta = CATEGORIES.find((c) => c.id === category)!;

    const newItem: GarmentItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim() || `自定义${catMeta.label}`,
      category,
      silhouette,
      imageUrl,
      dominantColor: palette[0] ?? dominantColor,
      secondaryColors: palette.slice(1),
      tags: selectedTags.length > 0 ? selectedTags : ['极简'],
      season,
      isBuiltin: false,
      createdAt: Date.now(),
      sku: `USR-${category.slice(0, 2).toUpperCase()}-${String(Date.now()).slice(-4)}`,
      brand: '我的私人衣橱',
      priceCny: Number(price) > 0 ? Number(price) : undefined,
      fabric: fabric.trim() || undefined,
    };

    setSourceImg(null);
    setName('');
    onConfirm(newItem);
  };

  if (!open) return null;

  const activeCatMeta = CATEGORIES.find((c) => c.id === category)!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#FAF8F4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE4DA] bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#181614] text-[#D6B485]">
              <Scissors className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#181614]">
                智能抠图入库工作台 · Smart Cutout Studio
              </h2>
              <p className="text-[11px] text-[#847D74]">
                纯前端 CIE-Lab 边缘去背 · 支持魔棒去洞、画笔精修、自动紧致裁切与色卡提取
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
        <div className="atelier-scroll grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 md:grid-cols-12">
          {/* Left 7 cols: Interactive Cutout Canvas */}
          <div className="flex flex-col gap-3 md:col-span-7">
            {!sourceImg ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files[0];
                  if (file && file.type.startsWith('image/')) loadFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D6CEC2] bg-white p-8 text-center transition hover:border-[#C4654A] hover:bg-[#FFFDF9]"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3EFE8] text-[#181614]">
                  <Upload className="h-6 w-6" />
                </span>
                <p className="mt-4 text-sm font-semibold text-[#181614]">
                  点击上传、拖拽衣服照片或直接 Ctrl+V 粘贴
                </p>
                <p className="mt-1.5 max-w-xs text-xs text-[#847D74]">
                  建议使用浅色/纯色背景平铺照或电商白底图，系统将自动进行透明通道抠图
                </p>
              </div>
            ) : (
              <>
                <div className="checkerboard-bg relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-[#DFD8CC]">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={(e) => {
                      const pt = getCanvasPoint(e);
                      if (!pt) return;
                      paintingRef.current = tool !== 'wand';
                      applyToolAt(pt.x, pt.y);
                    }}
                    onPointerMove={(e) => {
                      if (!paintingRef.current) return;
                      const pt = getCanvasPoint(e);
                      if (pt) applyToolAt(pt.x, pt.y);
                    }}
                    onPointerUp={() => {
                      paintingRef.current = false;
                    }}
                    onPointerLeave={() => {
                      paintingRef.current = false;
                    }}
                    className="max-h-full max-w-full cursor-crosshair object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="glass-pill absolute top-3 right-3 rounded-full px-3 py-1 text-[11px] font-medium text-[#181614]"
                  >
                    更换图片
                  </button>
                </div>

                {/* Cutout Tool Controls */}
                <div className="rounded-2xl border border-[#EAE4DA] bg-white p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {[
                        { id: 'wand' as const, label: '魔棒去洞', icon: Wand2 },
                        { id: 'erase' as const, label: '橡皮擦', icon: Eraser },
                        { id: 'restore' as const, label: '画笔恢复', icon: Paintbrush },
                      ].map(({ id, label, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setTool(id)}
                          className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
                            tool === id
                              ? 'bg-[#181614] text-[#F7F4EF]'
                              : 'bg-[#F3EFE8] text-[#5C564F] hover:bg-[#E7E0D5]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setRotation((r) => (r - 15) % 360)}
                        className="rounded-lg border border-[#E6E0D6] p-1.5 text-[#5C564F] hover:bg-[#F3EFE8]"
                        title="左转 15°"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotation((r) => (r + 15) % 360)}
                        className="rounded-lg border border-[#E6E0D6] p-1.5 text-[#5C564F] hover:bg-[#F3EFE8]"
                        title="右转 15°"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#181614]">
                        <input
                          type="checkbox"
                          checked={autoCutout}
                          onChange={(e) => setAutoCutout(e.target.checked)}
                          className="accent-[#C4654A]"
                        />
                        自动去背
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-[11px]">
                    <label>
                      <div className="mb-1 flex justify-between text-[#5C564F]">
                        <span>色差容差</span>
                        <span className="font-mono">{tolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={48}
                        value={tolerance}
                        onChange={(e) => setTolerance(Number(e.target.value))}
                        className="atelier-range w-full"
                      />
                    </label>
                    <label>
                      <div className="mb-1 flex justify-between text-[#5C564F]">
                        <span>边缘羽化</span>
                        <span className="font-mono">{feather}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={20}
                        value={feather}
                        onChange={(e) => setFeather(Number(e.target.value))}
                        className="atelier-range w-full"
                      />
                    </label>
                    <label>
                      <div className="mb-1 flex justify-between text-[#5C564F]">
                        <span>画笔大小</span>
                        <span className="font-mono">{brushSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={48}
                        value={brushSize}
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        className="atelier-range w-full"
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) loadFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {/* Right 5 cols: Garment Metadata & Commercial Attributes */}
          <div className="flex flex-col justify-between gap-4 md:col-span-5">
            <div className="space-y-3.5 rounded-2xl border border-[#EAE4DA] bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#181614]">
                  单品属性与 3D 版型映射
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-[#F3EFE8] px-2.5 py-0.5 text-[10px] font-mono">
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: dominantColor }}
                  />
                  {dominantColor}
                </span>
              </div>

              <label className="block text-xs">
                <span className="text-[11px] text-[#847D74]">单品名称</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：米白廓形针织开衫"
                  className="mt-1 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-3 py-2 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="block">
                  <span className="text-[11px] text-[#847D74]">所属品类</span>
                  <select
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value as GarmentCategory;
                      setCategory(nextCat);
                      const m = CATEGORIES.find((c) => c.id === nextCat);
                      if (m?.silhouettes[0]) setSilhouette(m.silhouettes[0].id);
                    }}
                    className="mt-1 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-2.5 py-2 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} ({c.enLabel})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-[#847D74]">3D 立体版型</span>
                  <select
                    value={silhouette}
                    onChange={(e) => setSilhouette(e.target.value as GarmentSilhouette)}
                    className="mt-1 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-2.5 py-2 text-xs"
                  >
                    {activeCatMeta.silhouettes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="block">
                  <span className="text-[11px] text-[#847D74]">参考售价 (¥)</span>
                  <input
                    type="number"
                    min={0}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-3 py-2 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-[#847D74]">适用季节</span>
                  <select
                    value={season}
                    onChange={(e) => setSeason(e.target.value as SeasonTag)}
                    className="mt-1 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-2.5 py-2 text-xs"
                  >
                    <option value="四季">四季百搭</option>
                    <option value="春夏">春夏轻薄</option>
                    <option value="秋冬">秋冬叠穿</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs">
                <span className="text-[11px] text-[#847D74]">面料材质说明</span>
                <input
                  type="text"
                  value={fabric}
                  onChange={(e) => setFabric(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-3 py-2 text-xs"
                />
              </label>

              <div>
                <span className="text-[11px] text-[#847D74]">风格标签</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {STYLE_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setSelectedTags((prev) =>
                            prev.includes(tag)
                              ? prev.filter((t) => t !== tag)
                              : [...prev, tag]
                          )
                        }
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-[#181614] text-[#F7F4EF]'
                            : 'bg-[#F3EFE8] text-[#5C564F] hover:bg-[#E5DEC9]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E6E0D6] bg-white px-4 py-2.5 text-xs font-medium text-[#5C564F] hover:bg-[#F3EFE8]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!sourceImg}
                onClick={handleConfirm}
                className="flex items-center gap-1.5 rounded-xl bg-[#181614] px-5 py-2.5 text-xs font-semibold text-[#F7F4EF] shadow-sm transition hover:bg-[#C4654A] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <Check className="h-3.5 w-3.5" />
                保存并立即上身试穿
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
