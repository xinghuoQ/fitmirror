import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import {
  Camera,
  Sparkles,
  Sun,
  User,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { AvatarMorphScales } from '@/core/sizeEngine';
import { RunwayScene, type CameraPresetId } from '@/engine3d/RunwayScene';
import type {
  Avatar3DConfig,
  GarmentCategory,
  GarmentItem,
  HairStyleId,
  LightingPresetId,
  RunwayPoseId,
} from '@/types/wardrobe';

export interface Runway3DHandle {
  captureSnapshot: () => string | null;
}

interface Runway3DViewProps {
  config: Avatar3DConfig;
  morphs: AvatarMorphScales;
  wornItems: Partial<Record<GarmentCategory, GarmentItem | null>>;
  onChangeConfig: (patch: Partial<Avatar3DConfig>) => void;
}

const CAMERA_BUTTONS: { id: CameraPresetId; label: string }[] = [
  { id: 'full', label: '全身' },
  { id: 'upper', label: '半身' },
  { id: 'shoes', label: '鞋履' },
  { id: 'back', label: '背面' },
];

const LIGHTING_OPTIONS: { id: LightingPresetId; label: string; dot: string }[] = [
  { id: 'daylight', label: '自然影棚', dot: '#F4F0E8' },
  { id: 'golden', label: '落日柔光', dot: '#F1C697' },
  { id: 'spotlight', label: 'T台聚光', dot: '#1F1D1B' },
  { id: 'editorial', label: '极简冷光', dot: '#DCE3EC' },
];

const POSE_OPTIONS: { id: RunwayPoseId; label: string }[] = [
  { id: 'idle', label: '呼吸待机' },
  { id: 'chic', label: '时尚摆拍' },
  { id: 'runway', label: 'T台漫步' },
  { id: 'turntable', label: '360°巡展' },
];

const SKIN_TONES = ['#F7DCD0', '#F2CBB8', '#E2B49A', '#C99374', '#8F6249'];
const HAIR_COLORS = ['#1E1A18', '#3B281E', '#6B4935', '#B9926A', '#9A3F32'];
const HAIR_STYLES: { id: HairStyleId; label: string }[] = [
  { id: 'bob', label: '法式波波' },
  { id: 'long', label: '垂顺长发' },
  { id: 'bun', label: '高盘丸子' },
  { id: 'short', label: '利落短发' },
];

export const Runway3DView = forwardRef<Runway3DHandle, Runway3DViewProps>(
  function Runway3DView({ config, morphs, wornItems, onChangeConfig }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<RunwayScene | null>(null);
    const [activeCam, setActiveCam] = useState<CameraPresetId>('full');
    const [showCustomize, setShowCustomize] = useState(false);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => sceneRef.current?.captureSnapshot() ?? null,
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;
      const instance = new RunwayScene(container, config, morphs);
      sceneRef.current = instance;
      instance.syncOutfit(wornItems);
      return () => {
        instance.dispose();
        sceneRef.current = null;
      };
      // Mount WebGL context once; updates flow imperatively below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      sceneRef.current?.updateAvatarAppearance(config);
    }, [config]);

    useEffect(() => {
      sceneRef.current?.updateMorphs(morphs);
    }, [morphs]);

    useEffect(() => {
      sceneRef.current?.syncOutfit(wornItems);
    }, [wornItems]);

    const isDark = config.lighting === 'spotlight';
    const pillClass = isDark ? 'glass-pill-dark text-[#F7F4EF]' : 'glass-pill text-[#181614]';

    return (
      <div className="relative h-full w-full overflow-hidden select-none">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* Top-left camera presets */}
        <div className={`absolute top-4 left-4 flex items-center gap-1 rounded-full p-1 shadow-sm ${pillClass}`}>
          <span className="flex items-center gap-1 px-2 text-[11px] opacity-65">
            <Camera className="h-3.5 w-3.5" />
            机位
          </span>
          {CAMERA_BUTTONS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                setActiveCam(cam.id);
                sceneRef.current?.setCameraPreset(cam.id);
              }}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                activeCam === cam.id
                  ? isDark
                    ? 'bg-[#F7F4EF] text-[#181614]'
                    : 'bg-[#181614] text-[#F7F4EF]'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Top-right appearance customization toggle */}
        <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => setShowCustomize((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-sm transition ${pillClass}`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            3D 形象与光效
          </button>

          {showCustomize && (
            <div className="glass-pill w-64 space-y-3.5 rounded-2xl p-4 text-[#181614] shadow-xl">
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#847D74] uppercase">
                  <Sun className="h-3.5 w-3.5" />
                  影棚灯光
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {LIGHTING_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeConfig({ lighting: opt.id })}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition ${
                        config.lighting === opt.id
                          ? 'border-[#181614] bg-[#181614] text-[#F7F4EF]'
                          : 'border-[#E6E0D6] bg-white/80 hover:border-[#181614]/40'
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-black/15"
                        style={{ backgroundColor: opt.dot }}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#847D74] uppercase">
                  <User className="h-3.5 w-3.5" />
                  肤色 & 发色
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    {SKIN_TONES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`肤色 ${hex}`}
                        onClick={() => onChangeConfig({ skinTone: hex })}
                        className={`h-5 w-5 rounded-full border transition ${
                          config.skinTone === hex
                            ? 'scale-110 border-[#181614] ring-2 ring-[#C4654A]/40'
                            : 'border-black/15'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="h-4 w-px bg-[#E6E0D6]" />
                  <div className="flex gap-1.5">
                    {HAIR_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`发色 ${hex}`}
                        onClick={() => onChangeConfig({ hairColor: hex })}
                        className={`h-5 w-5 rounded-full border transition ${
                          config.hairColor === hex
                            ? 'scale-110 border-[#181614] ring-2 ring-[#C4654A]/40'
                            : 'border-black/15'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#847D74] uppercase">
                  3D 发型轮廓
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {HAIR_STYLES.map((hs) => (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => onChangeConfig({ hairStyle: hs.id })}
                      className={`rounded-xl border px-2.5 py-1.5 text-xs transition ${
                        config.hairStyle === hs.id
                          ? 'border-[#181614] bg-[#181614] text-[#F7F4EF]'
                          : 'border-[#E6E0D6] bg-white/80 hover:border-[#181614]/40'
                      }`}
                    >
                      {hs.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom pose & interaction bar */}
        <div className="absolute right-4 bottom-4 left-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className={`pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-sm ${pillClass}`}>
            <span className="flex items-center gap-1 px-2 text-[11px] opacity-65">
              <Sparkles className="h-3.5 w-3.5" />
              动态
            </span>
            {POSE_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeConfig({ pose: p.id })}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  config.pose === p.id
                    ? isDark
                      ? 'bg-[#F7F4EF] text-[#181614]'
                      : 'bg-[#181614] text-[#F7F4EF]'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] opacity-80 ${pillClass}`}>
            <RotateCw className="h-3 w-3" />
            拖拽 360° 旋转 · 滚轮缩放 · 体型与右侧量体实时联动
          </div>
        </div>
      </div>
    );
  }
);
