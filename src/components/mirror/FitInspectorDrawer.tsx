import { RotateCcw, Sparkles, SunMedium, Trash2, X } from 'lucide-react';
import type { FitTransform, GarmentCategory, GarmentItem } from '@/types/wardrobe';

interface FitInspectorDrawerProps {
  category: GarmentCategory;
  item: GarmentItem;
  fit: FitTransform;
  onUpdateFit: (cat: GarmentCategory, patch: Partial<FitTransform>) => void;
  onResetFit: (cat: GarmentCategory) => void;
  onRemoveSlot: (cat: GarmentCategory) => void;
  onClose: () => void;
}

export function FitInspectorDrawer({
  category,
  item,
  fit,
  onUpdateFit,
  onResetFit,
  onRemoveSlot,
  onClose,
}: FitInspectorDrawerProps) {
  return (
    <div
      className="glass-pill-dark absolute right-4 bottom-16 z-50 w-72 rounded-2xl p-4 shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="h-3.5 w-3.5 rounded-full border border-white/25"
            style={{ backgroundColor: item.dominantColor }}
          />
          <div>
            <p className="text-xs leading-tight font-semibold text-[#F4EFE6]">
              {item.name}
            </p>
            <p className="text-[10px] text-[#A49B90]">版型贴合微调 · Fit Inspector</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="重置位置"
            onClick={() => onResetFit(category)}
            className="rounded-lg p-1.5 text-[#A49B90] hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="脱下该单品"
            onClick={() => {
              onRemoveSlot(category);
              onClose();
            }}
            className="rounded-lg p-1.5 text-[#A49B90] hover:bg-red-500/20 hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="关闭"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A49B90] hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-2.5 text-xs">
        <label className="block">
          <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
            <span>缩放比例</span>
            <span className="font-mono text-[#D6B485]">
              {Math.round(fit.scale * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.55}
            max={1.65}
            step={0.02}
            value={fit.scale}
            onChange={(e) => onUpdateFit(category, { scale: Number(e.target.value) })}
            className="atelier-range w-full"
          />
        </label>

        <label className="block">
          <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
            <span>倾角旋转</span>
            <span className="font-mono text-[#D6B485]">{fit.rotation}°</span>
          </div>
          <input
            type="range"
            min={-30}
            max={30}
            step={1}
            value={fit.rotation}
            onChange={(e) => onUpdateFit(category, { rotation: Number(e.target.value) })}
            className="atelier-range w-full"
          />
        </label>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <label className="block">
            <div className="mb-1 flex items-center justify-between text-[11px] text-[#C8C0B4]">
              <span className="flex items-center gap-1">
                <SunMedium className="h-3 w-3" /> 光感
              </span>
              <span className="font-mono text-[#D6B485]">
                {Math.round(fit.brightness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.25}
              step={0.02}
              value={fit.brightness}
              onChange={(e) =>
                onUpdateFit(category, { brightness: Number(e.target.value) })
              }
              className="atelier-range w-full"
            />
          </label>

          <label className="block">
            <div className="mb-1 flex items-center justify-between text-[11px] text-[#C8C0B4]">
              <span className="flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> 投影
              </span>
              <span className="font-mono text-[#D6B485]">
                {Math.round(fit.shadow * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={fit.shadow}
              onChange={(e) => onUpdateFit(category, { shadow: Number(e.target.value) })}
              className="atelier-range w-full"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
