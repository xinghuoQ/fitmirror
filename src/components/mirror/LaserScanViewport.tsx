import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Flame,
  Loader2,
  RotateCw,
  Ruler,
  Sparkles,
  Sun,
  Video,
} from 'lucide-react';
import {
  recommendGarmentSize,
  type ApparelSize,
  type AvatarMorphScales,
  type BodyProfile,
  type ZoneFitStatus,
} from '@/core/sizeEngine';
import {
  RiggedStudioScene,
  type MeasurementCallout2D,
  type SculptFinishId,
  type Studio3DActionId,
  type Studio3DCameraId,
  type Studio3DVisualOptions,
} from '@/engine3d/RiggedStudioScene';
import type { LightingPresetId } from '@/types/wardrobe';
import type { ViewportSnapshotHandle } from './GaussianSplatViewport';

interface LaserScanViewportProps {
  morphs: AvatarMorphScales;
  bodyProfile: BodyProfile;
  lighting: LightingPresetId;
  tabSwitcher: React.ReactNode;
  onChangeLighting: (lighting: LightingPresetId) => void;
  onNotify?: (msg: string) => void;
}

const SIZE_LIST: readonly ApparelSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const SCAN_CAMERAS: { id: Studio3DCameraId; label: string }[] = [
  { id: 'full', label: '全身' },
  { id: 'upper', label: '上身' },
  { id: 'lower', label: '下装' },
  { id: 'back', label: '背面' },
];

const ACTION_BUTTONS: { id: Studio3DActionId; label: string }[] = [
  { id: 'idle', label: '自然待机' },
  { id: 'walk', label: 'T台漫步' },
  { id: 'agree', label: '优雅致意' },
  { id: 'headShake', label: '环顾检视' },
];

const FINISH_OPTIONS: { id: SculptFinishId; label: string; dot: string }[] = [
  { id: 'porcelain', label: '白瓷', dot: '#E2DBD0' },
  { id: 'obsidian', label: '黑曜', dot: '#242220' },
  { id: 'champagne', label: '香槟金', dot: '#C4AA88' },
];

const LIGHTING_BUTTONS: { id: LightingPresetId; label: string }[] = [
  { id: 'spotlight', label: '暗夜秀场' },
  { id: 'daylight', label: '自然白棚' },
  { id: 'golden', label: '暖调沙龙' },
  { id: 'editorial', label: '冷调影棚' },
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

export const LaserScanViewport = forwardRef<
  ViewportSnapshotHandle,
  LaserScanViewportProps
>(function LaserScanViewport(
  { morphs, bodyProfile, lighting, tabSwitcher, onChangeLighting, onNotify },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<RiggedStudioScene | null>(null);

  const topRec = useMemo(() => recommendGarmentSize(bodyProfile, 'top'), [bodyProfile]);
  const recSize = (SIZE_LIST.includes(topRec.size as ApparelSize)
    ? topRec.size
    : 'M') as ApparelSize;

  const [action, setAction] = useState<Studio3DActionId>('walk');
  const [sculptFinish, setSculptFinish] = useState<SculptFinishId>('porcelain');
  const [testedSize, setTestedSize] = useState<ApparelSize>(recSize);
  const [activeCam, setActiveCam] = useState<Studio3DCameraId>('full');
  const [autoSpin, setAutoSpin] = useState(false);
  const [showLaserGuides, setShowLaserGuides] = useState(true);
  const [loading, setLoading] = useState(true);
  const [lightMenuOpen, setLightMenuOpen] = useState(false);
  const [callouts, setCallouts] = useState<MeasurementCallout2D[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(5);

  useEffect(() => {
    setTestedSize(recSize);
  }, [recSize]);

  const zoneStatus = useMemo(
    () => computeSimulatedZoneStatus(recSize, testedSize),
    [recSize, testedSize]
  );

  const options: Studio3DVisualOptions = useMemo(
    () => ({
      action,
      lighting,
      sculptFinish,
      autoSpin,
      showLaserGuides,
      zoneStatus,
    }),
    [action, lighting, sculptFinish, autoSpin, showLaserGuides, zoneStatus]
  );

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => sceneRef.current?.captureSnapshot() ?? null,
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setLoading(true);
    let lastEmit = 0;

    const instance = new RiggedStudioScene(container, morphs, options, {
      onLoaded: () => setLoading(false),
      onCalloutsUpdate: (next) => {
        const now = performance.now();
        if (now - lastEmit > 45) {
          lastEmit = now;
          setCallouts(next);
        }
      },
    });
    sceneRef.current = instance;
    return () => {
      instance.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.applyMorphs(morphs);
  }, [morphs]);

  useEffect(() => {
    sceneRef.current?.updateOptions(options);
  }, [options]);

  const handleRecord = async () => {
    if (recording || !sceneRef.current) return;
    setRecording(true);
    setRecordSec(5);
    const timer = window.setInterval(() => setRecordSec((s) => Math.max(1, s - 1)), 1000);
    try {
      const blob = await sceneRef.current.recordRunwayClip(5000);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fitmirror-laserscan-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.('5 秒激光量体演示视频 (.webm) 已导出！');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : '录制失败');
    } finally {
      window.clearInterval(timer);
      setRecording(false);
    }
  };

  const isDark = lighting === 'spotlight' || lighting === 'editorial';
  const pillClass = isDark ? 'glass-pill-dark' : 'glass-pill-light';

  const statusBadge =
    testedSize === recSize
      ? { label: '黄金贴合', cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-400/30' }
      : SIZE_LIST.indexOf(testedSize) < SIZE_LIST.indexOf(recSize)
        ? { label: '偏紧 · 建议升码', cls: 'bg-[#E0603E]/20 text-[#FF8C6B] border-[#E0603E]/35' }
        : { label: '宽松余量', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/35' };

  const cmMap: Record<MeasurementCallout2D['id'], number> = {
    chest: bodyProfile.chestCm,
    waist: bodyProfile.waistCm,
    hip: bodyProfile.hipCm,
  };

  const statusText: Record<ZoneFitStatus, { text: string; dot: string }> = {
    ideal: { text: '贴合', dot: 'bg-emerald-400' },
    snug: { text: '偏紧', dot: 'bg-[#E0603E]' },
    roomy: { text: '宽松', dot: 'bg-sky-400' },
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {loading && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#11100F]/80 text-[#F4EFE6] backdrop-blur-xs">
          <Loader2 className="h-7 w-7 animate-spin text-[#D6B485]" />
          <p className="mt-2.5 text-xs font-medium tracking-widest uppercase">
            LOADING 3D LASER BODY SCANNER
          </p>
        </div>
      )}

      {!loading &&
        showLaserGuides &&
        callouts.map((c) =>
          c.visible ? (
            <div
              key={c.id}
              style={{
                transform: `translate(${Math.round(c.x + 14)}px, ${Math.round(c.y - 12)}px)`,
              }}
              className="pointer-events-none absolute top-0 left-0 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#11100F]/85 px-2.5 py-1 text-[10px] font-medium text-[#F4EFE6] shadow-lg backdrop-blur-md"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusText[c.status].dot}`} />
              <span className="opacity-75">{c.label}</span>
              <span className="font-mono font-bold text-[#D6B485]">{cmMap[c.id]}cm</span>
              <span className="opacity-80">· {statusText[c.status].text}</span>
            </div>
          ) : null
        )}

      {/* Top Bar */}
      <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          {tabSwitcher}

          <div className={`hidden items-center gap-0.5 rounded-full p-1 shadow-md 2xl:flex ${pillClass}`}>
            <Camera className="mr-0.5 ml-2 h-3.5 w-3.5 opacity-60" />
            {SCAN_CAMERAS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => {
                  setActiveCam(cam.id);
                  sceneRef.current?.setCameraPreset(cam.id);
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  activeCam === cam.id
                    ? isDark
                      ? 'bg-[#F4EFE6] text-[#11100F]'
                      : 'bg-[#181614] text-[#F4EFE6]'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pointer-events-auto relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLightMenuOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition ${pillClass}`}
          >
            <Sun className="h-3.5 w-3.5 text-[#D6B485]" />
            <span>布光材质</span>
          </button>

          {lightMenuOpen && (
            <div className="glass-pill-dark absolute top-11 right-0 z-40 w-56 rounded-2xl p-3.5 text-[#F4EFE6] shadow-2xl">
              <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#D6B485] uppercase">
                影棚布光
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {LIGHTING_BUTTONS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onChangeLighting(l.id)}
                    className={`rounded-xl py-1.5 text-[11px] font-medium transition ${
                      lighting === l.id
                        ? 'bg-[#D6B485] text-[#11100F]'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="mt-3 mb-1.5 text-[10px] font-semibold tracking-wider text-[#D6B485] uppercase">
                量体雕塑材质
              </p>
              <div className="grid grid-cols-3 gap-1">
                {FINISH_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSculptFinish(f.id)}
                    className={`flex items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                      sculptFinish === f.id
                        ? 'bg-[#F4EFE6] text-[#11100F]'
                        : 'bg-white/8 text-white/80 hover:bg-white/15'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/30"
                      style={{ backgroundColor: f.dot }}
                    />
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={recording}
            onClick={handleRecord}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md transition ${
              recording
                ? 'bg-red-600 text-white'
                : 'glass-pill-dark text-[#F4EFE6] hover:bg-[#C4654A]'
            }`}
          >
            {recording ? (
              <>
                <span className="h-2 w-2 animate-ping rounded-full bg-white" />
                REC 00:0{recordSec}
              </>
            ) : (
              <>
                <Video className="h-3.5 w-3.5 text-[#D6B485]" />
                录制视频
              </>
            )}
          </button>
        </div>
      </div>

      {/* Bottom Dock */}
      <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-end justify-between gap-2">
        <div className={`pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-lg ${pillClass}`}>
          <span className="flex items-center gap-1 px-2 text-[11px] font-semibold opacity-75">
            <Sparkles className="h-3.5 w-3.5 text-[#D6B485]" />
            骨骼动作
          </span>
          {ACTION_BUTTONS.map((act) => (
            <button
              key={act.id}
              type="button"
              onClick={() => setAction(act.id)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                action === act.id
                  ? isDark
                    ? 'bg-[#F4EFE6] text-[#11100F]'
                    : 'bg-[#181614] text-[#F4EFE6]'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 shadow-lg ${pillClass}`}>
            <Flame className="h-3.5 w-3.5 text-[#C4654A]" />
            {SIZE_LIST.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setTestedSize(sz)}
                className={`relative rounded-md px-2 py-0.5 font-mono text-[11px] font-bold transition ${
                  testedSize === sz ? 'bg-[#C4654A] text-white' : 'opacity-70 hover:opacity-100'
                }`}
              >
                {sz}
                {sz === recSize && (
                  <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            ))}
            <span className={`ml-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>

          <div className={`flex items-center gap-1 rounded-full p-1 shadow-lg ${pillClass}`}>
            <button
              type="button"
              onClick={() => setShowLaserGuides((v) => !v)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                showLaserGuides ? 'bg-[#B08A5A] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Ruler className="h-3 w-3" />
              围度标注
            </button>
            <button
              type="button"
              onClick={() => setAutoSpin((v) => !v)}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                autoSpin
                  ? isDark
                    ? 'bg-[#F4EFE6] text-[#11100F]'
                    : 'bg-[#181614] text-[#F4EFE6]'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <RotateCw className="h-3 w-3" />
              360° 巡展
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
