import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Scissors, Sparkles, Upload, UserPlus, X } from 'lucide-react';
import {
  computeOpaqueBounds,
  removeBackgroundFloodFill,
} from '@/core/backgroundRemoval';
import { MODEL_PRESETS } from '@/data/starterWardrobe';
import type { ModelPreset } from '@/types/wardrobe';

interface CustomModelModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (model: ModelPreset) => void;
}

const MAX_MODEL_HEIGHT = 960;

export function CustomModelModal({ open, onClose, onConfirm }: CustomModelModalProps) {
  const [name, setName] = useState('');
  const [proportionBase, setProportionBase] = useState<'female' | 'male'>('female');
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [autoCutout, setAutoCutout] = useState(true);
  const [tolerance, setTolerance] = useState(20);
  const [feather, setFeather] = useState(8);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const renderPreview = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImg) return;

    const scale = Math.min(MAX_MODEL_HEIGHT / sourceImg.height, 640 / sourceImg.width, 1);
    const w = Math.max(1, Math.round(sourceImg.width * scale));
    const h = Math.max(1, Math.round(sourceImg.height * scale));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;
    offCtx.drawImage(sourceImg, 0, 0, w, h);

    const imgData = offCtx.getImageData(0, 0, w, h);
    const processed = autoCutout
      ? removeBackgroundFloodFill(imgData.data, w, h, {
          tolerance,
          feather,
        })
      : imgData.data;

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), w, h), 0, 0);
  }, [sourceImg, autoCutout, tolerance, feather]);

  useEffect(() => {
    if (open && sourceImg) {
      renderPreview();
    }
  }, [open, sourceImg, renderPreview]);

  if (!open) return null;

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setSourceImg(img);
        if (!name.trim()) {
          const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, 12);
          setName(baseName || '我的专属模特');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    const bounds = computeOpaqueBounds(data, w, h, 24, 10) ?? {
      x: 0,
      y: 0,
      width: w,
      height: h,
    };

    // Normalize onto a 3:4 portrait transparent canvas so garment anchors align accurately
    const outW = 720;
    const outH = 960;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    const targetH = outH * 0.9;
    const fitScale = Math.min(targetH / bounds.height, (outW * 0.72) / bounds.width);
    const drawW = bounds.width * fitScale;
    const drawH = bounds.height * fitScale;
    const dx = (outW - drawW) / 2;
    const dy = outH * 0.95 - drawH;

    outCtx.drawImage(
      canvas,
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      dx,
      dy,
      drawW,
      drawH
    );

    const basePreset =
      MODEL_PRESETS.find((m) => m.id === proportionBase) ?? MODEL_PRESETS[0]!;

    const customModel: ModelPreset = {
      id: `custom-model-${Date.now()}`,
      name: name.trim() || '我的专属模特',
      subtitle: proportionBase === 'female' ? '自定义全身上镜模 · 女装比例' : '自定义全身上镜模 · 男装比例',
      imageUrl: outCanvas.toDataURL('image/png'),
      anchors: basePreset.anchors,
      isCustom: true,
    };

    onConfirm(customModel);
    setSourceImg(null);
    setName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#E6E0D6] bg-[#FAF8F4] text-[#181614] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAE4DA] bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#181614] text-[#D6B485]">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold">上传专属全身模特照</h2>
              <p className="text-[11px] text-[#847D74]">
                支持上传本人或品牌自有模特全身照，纯前端自动去背并持久化保存至本地衣橱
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

        <div className="grid flex-1 gap-6 overflow-y-auto p-6 md:grid-cols-2">
          {/* Left: Dropzone & Cutout Preview */}
          <div className="flex flex-col">
            {!sourceImg ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f && f.type.startsWith('image/')) handleFile(f);
                }}
                className="flex h-80 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D6CEC2] bg-white p-6 text-center transition hover:border-[#C4654A] hover:bg-[#FFFBF7]"
              >
                <Upload className="h-9 w-9 text-[#B08A5A]" />
                <p className="mt-3 text-sm font-semibold text-[#181614]">
                  点击或拖入全身正面站姿照片
                </p>
                <p className="mt-1 text-xs text-[#847D74]">
                  建议纯色浅色背景、头脚完整入镜 · JPG / PNG / WebP
                </p>
              </button>
            ) : (
              <div className="checkerboard-bg relative flex h-80 items-center justify-center overflow-hidden rounded-2xl border border-[#E6E0D6] p-3">
                <canvas
                  ref={canvasRef}
                  className="max-h-full max-w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.18)]"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute right-3 bottom-3 rounded-full bg-[#181614]/85 px-3 py-1 text-[11px] font-medium text-[#F7F4EF] backdrop-blur-sm hover:bg-[#C4654A]"
                >
                  更换照片
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
                e.target.value = '';
              }}
            />
          </div>

          {/* Right: Settings */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <label className="block">
                <span className="text-xs font-semibold text-[#2D2926]">模特档案名称</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：品牌主推女模 / 我本人"
                  className="mt-1.5 w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs focus:border-[#181614] focus:outline-none"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-[#2D2926]">骨骼锚点比例基准</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {[
                    { id: 'female' as const, label: '女装身材锚点' },
                    { id: 'male' as const, label: '男装身材锚点' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setProportionBase(opt.id)}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        proportionBase === opt.id
                          ? 'border-[#181614] bg-[#181614] text-[#F7F4EF]'
                          : 'border-[#E6E0D6] bg-white text-[#5C564F] hover:border-[#181614]/40'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Scissors className="h-3.5 w-3.5 text-[#C4654A]" />
                    自动人像背景抠除
                  </span>
                  <button
                    type="button"
                    onClick={() => setAutoCutout((v) => !v)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                      autoCutout
                        ? 'bg-[#181614] text-[#D6B485]'
                        : 'bg-[#EFEAE1] text-[#6E675E]'
                    }`}
                  >
                    {autoCutout ? '已开启' : '保留原图'}
                  </button>
                </div>

                {autoCutout && (
                  <div className="mt-3 space-y-2.5 text-xs">
                    <label className="block">
                      <div className="mb-1 flex justify-between text-[11px] text-[#5C564F]">
                        <span>色差抠除容差</span>
                        <span className="font-mono">{tolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={48}
                        value={tolerance}
                        onChange={(e) => setTolerance(Number(e.target.value))}
                        className="atelier-range w-full"
                      />
                    </label>
                    <label className="block">
                      <div className="mb-1 flex justify-between text-[11px] text-[#5C564F]">
                        <span>发丝边缘羽化</span>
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
                  </div>
                )}
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-[#FAF4EA] p-3 text-[11px] text-[#7D5B30]">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B08A5A]" />
                <span>
                  入库后会自动居中归一化至 3:4 试衣镜比例，所有内置与批量上传的衣服均可在您的照片上自由换装并拖拽微调。
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#E6E0D6] bg-white px-4 py-2 text-xs font-semibold text-[#5C564F] hover:bg-[#F3EFE8]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!sourceImg}
                onClick={handleSave}
                className="flex items-center gap-1.5 rounded-xl bg-[#181614] px-5 py-2 text-xs font-semibold text-[#F7F4EF] transition hover:bg-[#C4654A] disabled:opacity-40"
              >
                <Check className="h-3.5 w-3.5" />
                保存并启用该模特
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
