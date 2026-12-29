import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Eye,
  Flame,
  RotateCw,
  Ruler,
  Sun,
} from 'lucide-react';
import {
  recommendGarmentSize,
  type ApparelSize,
  type AvatarMorphScales,
  type BodyProfile,
  type ZoneFitStatus,
} from '@/core/sizeEngine';
import { RunwayScene, type CameraPresetId } from '@/engine3d/RunwayScene';
import type { FitHeatmapState } from '@/engine3d/ParametricMannequin';
import type { LightingPresetId } from '@/types/wardrobe';

export interface Runway3DHandle {
  captureSnapshot: () => string | null;
}

interface Runway3DViewProps {
  morphs: AvatarMorphScales;
  bodyProfile: BodyProfile;
  lighting: LightingPresetId;
  onChangeLighting: (lighting: LightingPresetId) => void;
}

const SIZE_LIST: readonly ApparelSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const CAMERA_BUTTONS: { id: CameraPresetId; label: string }[] = [
  { id: 'full', label: '全景' },
  { id: 'chest', label: '肩胸' },
  { id: 'waist', label: '腰臀' },
  { id: 'back', label: '背面' },
];

const LIGHTING_BUTTONS: { id: LightingPresetId; label: string; dot: string }[] = [
  { id: 'spotlight', label: '暗夜金光', dot: '#1A1715' },
  { id: 'editorial', label: '冷调实验室', dot: '#232B36' },
  { id: 'daylight', label: '自然白棚', dot: '#F4F0E8' },
  { id: 'golden', label: '暖调沙龙', dot: '#EAC49A' },
];

const FINISH_OPTIONS: { id: FitHeatmapState['finish']; label: string; dot: string }[] = [
  { id: 'porcelain', label: '哑光白瓷', dot: '#F1ECE4' },
  { id: 'obsidian', label: '黑曜雕塑', dot: '#252321' },
  { id: 'champagne', label: '香槟青铜', dot: '#CBB494' },
];

function computeSimulatedZoneStatus(
  recommended: ApparelSize,
  tested: ApparelSize
): { chest: ZoneFitStatus; waist: ZoneFitStatus; hip: ZoneFitStatus } {
  const diff = SIZE_LIST.indexOf(tested) - SIZE_LIST.indexOf(recommended);
  if (diff <= -1) return { chest: 'snug', waist: 'snug', hip: 'snug' };
  if (diff >= 1) return { chest: 'roomy', waist: 'roomy', hip: 'roomy' };
  return { chest: 'ideal', waist: 'ideal', hip: 'ideal' };
}

export const Runway3DView = forwardRef<Runway3DHandle, Runway3DViewProps>(
  function Runway3DView({ morphs, bodyProfile, lighting, onChangeLighting }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<RunwayScene | null>(null);

    const topRec = useMemo(
      () => recommendGarmentSize(bodyProfile, 'top'),
      [bodyProfile]
    );
    const recSize = (SIZE_LIST.includes(topRec.size as ApparelSize)
      ? topRec.size
      : 'M') as ApparelSize;

    const [testedSize, setTestedSize] = useState<ApparelSize>(recSize);
    const [activeCam, setActiveCam] = useState<CameraPresetId>('full');
    const [autoSpin, setAutoSpin] = useState(true);
    const [showHeatmap, setShowHeatmap] = useState(true);
    const [showLaserRings, setShowLaserRings] = useState(true);
    const [finish, setFinish] = useState<FitHeatmapState['finish']>('porcelain');

    // Sync tested size when recommendation changes
    useEffect(() => {
      setTestedSize(recSize);
    }, [recSize]);

    const zoneStatus = useMemo(
      () => computeSimulatedZoneStatus(recSize, testedSize),
      [recSize, testedSize]
    );

    const visualState: FitHeatmapState = useMemo(
      () => ({
        chest: zoneStatus.chest,
        waist: zoneStatus.waist,
        hip: zoneStatus.hip,
        showHeatmap,
        showLaserRings,
        finish,
      }),
      [zoneStatus, showHeatmap, showLaserRings, finish]
    );

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => sceneRef.current?.captureSnapshot() ?? null,
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;
      const instance = new RunwayScene(container, morphs, visualState, lighting);
      sceneRef.current = instance;
      return () => {
        instance.dispose();
        sceneRef.current = null;
      };
      // Mount once
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      sceneRef.current?.updateMorphs(morphs);
    }, [morphs]);

    useEffect(() => {
      sceneRef.current?.updateVisualState(visualState);
    }, [visualState]);

    useEffect(() => {
      sceneRef.current?.setLighting(lighting);
    }, [lighting]);

    useEffect(() => {
      sceneRef.current?.setAutoSpin(autoSpin);
    }, [autoSpin]);

    const isDark = lighting === 'spotlight' || lighting === 'editorial';
    const pillClass = isDark
      ? 'glass-pill-dark text-[#F7F4EF]'
      : 'glass-pill text-[#181614]';

    const statusBadge =
      testedSize === recSize
        ? { label: '黄金贴合推荐', cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-400/30' }
        : SIZE_LIST.indexOf(testedSize) < SIZE_LIST.indexOf(recSize)
          ? { label: '偏紧预警 · 建议升码', cls: 'bg-[#E0603E]/20 text-[#FF8C6B] border-[#E0603E]/35' }
          : { label: '松弛廓形 · 宽松余量', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/35' };

    return (
      <div className="relative h-full w-full overflow-hidden select-none">
        <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* Top Bar: Camera Presets + Lighting + Mannequin Material */}
        <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
          <div className={`pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-md ${pillClass}`}>
            <span className="flex items-center gap-1 px-2 text-[11px] opacity-70">
              <Camera className="h-3.5 w-3.5" />
              视角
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

          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <div className={`flex items-center gap-1 rounded-full p-1 shadow-md ${pillClass}`}>
              <span className="px-2 text-[10px] opacity-65">材质</span>
              {FINISH_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFinish(f.id)}
                  className={`flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition ${
                    finish === f.id
                      ? isDark
                        ? 'bg-[#F7F4EF] text-[#181614]'
                        : 'bg-[#181614] text-[#F7F4EF]'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                    style={{ backgroundColor: f.dot }}
                  />
                  {f.label}
                </button>
              ))}
            </div>

            <div className={`hidden items-center gap-1 rounded-full p-1 shadow-md xl:flex ${pillClass}`}>
              <Sun className="ml-2 h-3.5 w-3.5 opacity-65" />
              {LIGHTING_BUTTONS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onChangeLighting(l.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    lighting === l.id
                      ? isDark
                        ? 'bg-[#F7F4EF] text-[#181614]'
                        : 'bg-[#181614] text-[#F7F4EF]'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Left Floating Biometric Laser Readout HUD */}
        <div
          className={`pointer-events-none absolute top-20 left-4 z-20 hidden w-56 rounded-2xl p-4 shadow-xl sm:block ${pillClass}`}
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] uppercase opacity-70">
              <Ruler className="h-3.5 w-3.5 text-[#D6B485]" />
              3D 量体激光扫描
            </span>
            <span className="font-mono text-[10px] text-[#D6B485]">LIVE</span>
          </div>

          <div className="mt-3 space-y-2 text-xs">
            {[
              { label: '身高 Height', val: `${bodyProfile.heightCm} cm` },
              { label: '胸围 Chest', val: `${bodyProfile.chestCm} cm`, status: zoneStatus.chest },
              { label: '腰围 Waist', val: `${bodyProfile.waistCm} cm`, status: zoneStatus.waist },
              { label: '臀围 Hip', val: `${bodyProfile.hipCm} cm`, status: zoneStatus.hip },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between border-b border-current/10 pb-1.5 last:border-0 last:pb-0"
              >
                <span className="text-[11px] opacity-75">{row.label}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold">{row.val}</span>
                  {row.status && (
                    <span
                      className={`h-2 w-2 rounded-full ${
                        row.status === 'ideal'
                          ? 'bg-emerald-400'
                          : row.status === 'snug'
                            ? 'bg-[#E0603E]'
                            : 'bg-sky-400'
                      }`}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl bg-black/15 px-2.5 py-2 text-[10px] leading-relaxed opacity-85">
            在右侧「量体尺码」拖动身高/三围滑块，3D 雕塑人台与激光环实时同步形变。
          </div>
        </div>

        {/* Bottom Interactive Fit-Stress Size Simulator Bar */}
        <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-end justify-between gap-2">
          <div className={`pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl px-3.5 py-2 shadow-lg ${pillClass}`}>
            <span className="flex items-center gap-1 text-[11px] font-semibold">
              <Flame className="h-3.5 w-3.5 text-[#C4654A]" />
              尺码松紧模拟
            </span>
            <div className="flex items-center gap-1">
              {SIZE_LIST.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setTestedSize(sz)}
                  className={`relative rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition ${
                    testedSize === sz
                      ? 'bg-[#C4654A] text-white shadow'
                      : 'bg-current/10 opacity-75 hover:opacity-100'
                  }`}
                >
                  {sz}
                  {sz === recSize && (
                    <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#181614]" />
                  )}
                </button>
              ))}
            </div>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>

          <div className={`pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-lg ${pillClass}`}>
            <button
              type="button"
              onClick={() => setShowHeatmap((v) => !v)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                showHeatmap ? 'bg-[#C4654A] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Activity className="h-3 w-3" />
              热力场
            </button>
            <button
              type="button"
              onClick={() => setShowLaserRings((v) => !v)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                showLaserRings ? 'bg-[#B08A5A] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Eye className="h-3 w-3" />
              激光围度
            </button>
            <button
              type="button"
              onClick={() => setAutoSpin((v) => !v)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                autoSpin
                  ? isDark
                    ? 'bg-[#F7F4EF] text-[#181614]'
                    : 'bg-[#181614] text-[#F7F4EF]'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              <RotateCw className="h-3 w-3" />
              自动巡展
            </button>
          </div>
        </div>
      </div>
    );
  }
);
