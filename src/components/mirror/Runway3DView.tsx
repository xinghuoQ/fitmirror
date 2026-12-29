import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Download,
  Flame,
  FlipVertical,
  FolderUp,
  Layers,
  Loader2,
  RotateCw,
  Ruler,
  ScanLine,
  SlidersHorizontal,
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
  parseAnyGaussianBuffer,
  serializeToSplat,
  type SplatCloudData,
} from '@/core/splatParser';
import {
  GaussianSplatEngine,
  type GaussianSplatOptions,
  type SplatCameraPreset,
  type SplatRenderMode,
  type SplatTelemetry,
} from '@/engine3d/GaussianSplatEngine';
import {
  RiggedStudioScene,
  type MeasurementCallout2D,
  type SculptFinishId,
  type Studio3DActionId,
  type Studio3DCameraId,
  type Studio3DVisualOptions,
} from '@/engine3d/RiggedStudioScene';
import type { LightingPresetId } from '@/types/wardrobe';

export interface Runway3DHandle {
  captureSnapshot: () => string | null;
}

export interface ExternalSplatAsset {
  buffer: ArrayBuffer;
  label: string;
  id: number;
}

interface Runway3DViewProps {
  morphs: AvatarMorphScales;
  bodyProfile: BodyProfile;
  lighting: LightingPresetId;
  studioTheme: 'obsidian' | 'ivory';
  externalSplat?: ExternalSplatAsset | null;
  onChangeLighting: (lighting: LightingPresetId) => void;
  onOpenCompute: () => void;
  onNotify?: (msg: string) => void;
}

type Engine3DTab = '3dgs' | 'scan';

const SIZE_LIST: readonly ApparelSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const SCAN_CAMERAS: { id: Studio3DCameraId; label: string }[] = [
  { id: 'full', label: '全身' },
  { id: 'upper', label: '上身' },
  { id: 'lower', label: '下装' },
  { id: 'back', label: '背面' },
];

const SPLAT_CAMERAS: { id: SplatCameraPreset; label: string }[] = [
  { id: 'front', label: '正面' },
  { id: 'closeup', label: '特写' },
  { id: 'side', label: '侧面' },
  { id: 'back', label: '背面' },
];

const SPLAT_MODES: { id: SplatRenderMode; label: string }[] = [
  { id: 'splat', label: '高斯渲染' },
  { id: 'points', label: '点云检视' },
  { id: 'depth', label: '深度场' },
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

export const Runway3DView = forwardRef<Runway3DHandle, Runway3DViewProps>(
  function Runway3DView(
    {
      morphs,
      bodyProfile,
      lighting,
      studioTheme,
      externalSplat,
      onChangeLighting,
      onOpenCompute,
      onNotify,
    },
    ref
  ) {
    const splatMountRef = useRef<HTMLDivElement | null>(null);
    const scanMountRef = useRef<HTMLDivElement | null>(null);
    const splatEngineRef = useRef<GaussianSplatEngine | null>(null);
    const scanSceneRef = useRef<RiggedStudioScene | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const loadedCloudRef = useRef<SplatCloudData | null>(null);

    const topRec = useMemo(
      () => recommendGarmentSize(bodyProfile, 'top'),
      [bodyProfile]
    );
    const recSize = (SIZE_LIST.includes(topRec.size as ApparelSize)
      ? topRec.size
      : 'M') as ApparelSize;

    const [activeTab, setActiveTab] = useState<Engine3DTab>(() => {
      const sv = new URLSearchParams(window.location.search).get('view3d');
      return sv === 'scan' ? 'scan' : '3dgs';
    });

    // ---- 3DGS Engine State ----
    const [splatLoading, setSplatLoading] = useState(true);
    const [splatRenderMode, setSplatRenderMode] = useState<SplatRenderMode>('splat');
    const [splatScale, setSplatScale] = useState(1.0);
    const [alphaCutoff, setAlphaCutoff] = useState(0.05);
    const [flipY, setFlipY] = useState(false);
    const [splatAutoSpin, setSplatAutoSpin] = useState(true);
    const [splatCam, setSplatCam] = useState<SplatCameraPreset>('front');
    const [splatTelemetry, setSplatTelemetry] = useState<SplatTelemetry | null>(null);
    const [splatInspectorOpen, setSplatInspectorOpen] = useState(false);
    const [dragHover, setDragHover] = useState(false);

    // ---- Laser Body-Scan State ----
    const [action, setAction] = useState<Studio3DActionId>('walk');
    const [sculptFinish, setSculptFinish] = useState<SculptFinishId>('porcelain');
    const [testedSize, setTestedSize] = useState<ApparelSize>(recSize);
    const [scanCam, setScanCam] = useState<Studio3DCameraId>('full');
    const [scanAutoSpin, setScanAutoSpin] = useState(false);
    const [showLaserGuides, setShowLaserGuides] = useState(true);
    const [scanLoading, setScanLoading] = useState(true);
    const [lightMenuOpen, setLightMenuOpen] = useState(false);
    const [callouts, setCallouts] = useState<MeasurementCallout2D[]>([]);

    // Shared 5s WebM Video Recorder
    const [recording, setRecording] = useState(false);
    const [recordSec, setRecordSec] = useState(5);

    useEffect(() => {
      setTestedSize(recSize);
    }, [recSize]);

    const zoneStatus = useMemo(
      () => computeSimulatedZoneStatus(recSize, testedSize),
      [recSize, testedSize]
    );

    const splatOptions: GaussianSplatOptions = useMemo(
      () => ({
        renderMode: splatRenderMode,
        splatScale,
        alphaCutoff,
        flipY,
        autoSpin: splatAutoSpin,
        backgroundHex: studioTheme === 'obsidian' ? 0x100f0e : 0xf0ebe3,
      }),
      [splatRenderMode, splatScale, alphaCutoff, flipY, splatAutoSpin, studioTheme]
    );

    const scanOptions: Studio3DVisualOptions = useMemo(
      () => ({
        action,
        lighting,
        sculptFinish,
        autoSpin: scanAutoSpin,
        showLaserGuides,
        zoneStatus,
      }),
      [action, lighting, sculptFinish, scanAutoSpin, showLaserGuides, zoneStatus]
    );

    useImperativeHandle(ref, () => ({
      captureSnapshot: () =>
        activeTab === '3dgs'
          ? splatEngineRef.current?.captureSnapshot() ?? null
          : scanSceneRef.current?.captureSnapshot() ?? null,
    }));

    const loadBufferInto3DGS = (buffer: ArrayBuffer, label: string) => {
      try {
        const cloud = parseAnyGaussianBuffer(buffer, label);
        loadedCloudRef.current = cloud;
        // Standard COLMAP / Inria PLY files are often Y-down; our baked demo .splat is Y-up
        const autoFlip = cloud.sourceFormat === 'ply-3dgs';
        setFlipY(autoFlip);
        splatEngineRef.current?.loadCloud(cloud, label);
        setSplatLoading(false);
      } catch (err) {
        setSplatLoading(false);
        onNotify?.(err instanceof Error ? err.message : '解析 3DGS 文件失败');
      }
    };

    // Mount 3DGS Engine when activeTab === '3dgs'
    useEffect(() => {
      if (activeTab !== '3dgs') return;
      const container = splatMountRef.current;
      if (!container) return;

      setSplatLoading(true);
      const engine = new GaussianSplatEngine(container, splatOptions, (tel) => {
        setSplatTelemetry(tel);
      });
      splatEngineRef.current = engine;

      let cancelled = false;
      if (externalSplat) {
        loadBufferInto3DGS(externalSplat.buffer, externalSplat.label);
      } else if (loadedCloudRef.current) {
        engine.loadCloud(
          loadedCloudRef.current,
          splatTelemetry?.label ?? 'demo-parisian.splat'
        );
        setSplatLoading(false);
      } else {
        fetch('./assets/3d/demo-parisian.splat')
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.arrayBuffer();
          })
          .then((buf) => {
            if (cancelled) return;
            loadBufferInto3DGS(buf, '法式风衣 4视角 3DGS 样例');
          })
          .catch(() => {
            if (!cancelled) setSplatLoading(false);
          });
      }

      return () => {
        cancelled = true;
        engine.dispose();
        splatEngineRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab]);

    // React to freshly reconstructed 3DGS from Colab T4
    useEffect(() => {
      if (!externalSplat) return;
      setActiveTab('3dgs');
      if (splatEngineRef.current) {
        loadBufferInto3DGS(externalSplat.buffer, externalSplat.label);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [externalSplat?.id]);

    useEffect(() => {
      splatEngineRef.current?.updateOptions(splatOptions);
    }, [splatOptions]);

    // Mount Clean Laser Body-Scan Scene when activeTab === 'scan'
    useEffect(() => {
      if (activeTab !== 'scan') return;
      const container = scanMountRef.current;
      if (!container) return;
      setScanLoading(true);
      let lastEmit = 0;

      const instance = new RiggedStudioScene(container, morphs, scanOptions, {
        onLoaded: () => setScanLoading(false),
        onCalloutsUpdate: (next) => {
          const now = performance.now();
          if (now - lastEmit > 45) {
            lastEmit = now;
            setCallouts(next);
          }
        },
      });
      scanSceneRef.current = instance;
      return () => {
        instance.dispose();
        scanSceneRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab]);

    useEffect(() => {
      scanSceneRef.current?.applyMorphs(morphs);
    }, [morphs]);

    useEffect(() => {
      scanSceneRef.current?.updateOptions(scanOptions);
    }, [scanOptions]);

    const handleSplatFile = async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.ply') && !lower.endsWith('.splat')) {
        onNotify?.('请拖入标准 3DGS .ply 或 .splat 文件');
        return;
      }
      setActiveTab('3dgs');
      setSplatLoading(true);
      try {
        const buf = await file.arrayBuffer();
        loadBufferInto3DGS(buf, file.name);
        onNotify?.(`已加载本地 3DGS 模型「${file.name}」`);
      } catch {
        setSplatLoading(false);
        onNotify?.('读取 3DGS 文件失败');
      }
    };

    const handleExportCompressedSplat = () => {
      const cloud = loadedCloudRef.current;
      if (!cloud) return;
      const buf = serializeToSplat(cloud);
      const blob = new Blob([buf], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fitmirror-compressed-${Date.now()}.splat`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.(`已导出压缩 .splat（${(buf.byteLength / 1024).toFixed(0)} KB）`);
    };

    const handleRecordClip = async () => {
      if (recording) return;
      setRecording(true);
      setRecordSec(5);
      const timer = window.setInterval(() => {
        setRecordSec((s) => Math.max(1, s - 1));
      }, 1000);

      try {
        const blob =
          activeTab === '3dgs'
            ? await splatEngineRef.current?.recordClip(5000)
            : await scanSceneRef.current?.recordRunwayClip(5000);
        if (!blob) throw new Error('场景未就绪');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `fitmirror-${activeTab}-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        onNotify?.('5 秒高清演示视频 (.webm) 已导出，可直接放入立项 PPT！');
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : '录制失败');
      } finally {
        window.clearInterval(timer);
        setRecording(false);
      }
    };

    const isDark =
      activeTab === '3dgs'
        ? studioTheme === 'obsidian'
        : lighting === 'spotlight' || lighting === 'editorial';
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
      <div
        className="relative h-full w-full overflow-hidden select-none"
        onDragOver={(e) => {
          e.preventDefault();
          setDragHover(true);
        }}
        onDragLeave={() => setDragHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragHover(false);
          const f = e.dataTransfer.files[0];
          if (f) void handleSplatFile(f);
        }}
      >
        {/* WebGL Mount Containers */}
        {activeTab === '3dgs' ? (
          <div ref={splatMountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        ) : (
          <div ref={scanMountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
        )}

        {/* Drag-and-Drop .ply / .splat Overlay */}
        {dragHover && (
          <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#D6B485] bg-[#121110]/85 text-[#F4EFE6] backdrop-blur-sm">
            <Box className="h-10 w-10 text-[#D6B485]" />
            <p className="mt-2 font-serif text-lg font-bold">
              松手立即渲染本地 3DGS 模型
            </p>
            <p className="mt-1 text-xs text-[#A49B90]">
              支持标准 Inria / gsplat / Nerfstudio / LGM .ply 及 .splat 文件
            </p>
          </div>
        )}

        {/* Loading Overlay */}
        {((activeTab === '3dgs' && splatLoading) ||
          (activeTab === 'scan' && scanLoading)) && (
          <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#11100F]/80 text-[#F4EFE6] backdrop-blur-xs">
            <Loader2 className="h-7 w-7 animate-spin text-[#D6B485]" />
            <p className="mt-2.5 text-xs font-medium tracking-widest uppercase">
              {activeTab === '3dgs'
                ? 'INITIALIZING WEBGL 3D GAUSSIAN SPLATTING'
                : 'LOADING 3D LASER BODY SCANNER'}
            </p>
          </div>
        )}

        {/* 3D-Projected Hairline Measurement Callouts (Scan Mode) */}
        {activeTab === 'scan' &&
          !scanLoading &&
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
            {/* Primary 3D Engine Switcher: Real 3DGS vs Clean Laser Body Scan */}
            <div className={`flex items-center gap-0.5 rounded-full p-1 shadow-lg ${pillClass}`}>
              <button
                type="button"
                onClick={() => setActiveTab('3dgs')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  activeTab === '3dgs'
                    ? 'bg-[#D6B485] text-[#11100F]'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                3DGS 空间
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('scan')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  activeTab === 'scan'
                    ? 'bg-[#D6B485] text-[#11100F]'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <ScanLine className="h-3.5 w-3.5" />
                激光量体
              </button>
            </div>

            {/* Camera Angle Presets */}
            <div className={`hidden items-center gap-0.5 rounded-full p-1 shadow-md 2xl:flex ${pillClass}`}>
              <Camera className="mr-0.5 ml-2 h-3.5 w-3.5 opacity-60" />
              {activeTab === '3dgs'
                ? SPLAT_CAMERAS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => {
                        setSplatCam(cam.id);
                        splatEngineRef.current?.setCameraPreset(cam.id);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        splatCam === cam.id
                          ? 'bg-[#F4EFE6] text-[#11100F]'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))
                : SCAN_CAMERAS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => {
                        setScanCam(cam.id);
                        scanSceneRef.current?.setCameraPreset(cam.id);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        scanCam === cam.id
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
            {activeTab === '3dgs' ? (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full bg-[#D6B485] px-3 py-1.5 text-xs font-bold text-[#11100F] shadow-md transition hover:bg-[#C4654A] hover:text-white"
                >
                  <FolderUp className="h-3.5 w-3.5" />
                  导入 .ply / .splat
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ply,.splat"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSplatFile(f);
                    e.target.value = '';
                  }}
                />

                <button
                  type="button"
                  onClick={() => setSplatInspectorOpen((v) => !v)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition ${pillClass}`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#D6B485]" />
                  <span>参数</span>
                </button>

                {splatInspectorOpen && (
                  <div className="glass-pill-dark absolute top-11 right-0 z-40 w-64 space-y-3 rounded-2xl p-4 text-xs shadow-2xl">
                    <label className="block">
                      <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
                        <span>高斯核缩放 (Splat Scale)</span>
                        <span className="font-mono text-[#D6B485]">
                          {splatScale.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.0}
                        step={0.05}
                        value={splatScale}
                        onChange={(e) => setSplatScale(Number(e.target.value))}
                        className="atelier-range w-full"
                      />
                    </label>

                    <label className="block">
                      <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
                        <span>透明度裁切 (Alpha Cutoff)</span>
                        <span className="font-mono text-[#D6B485]">
                          {alphaCutoff.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.01}
                        max={0.35}
                        step={0.01}
                        value={alphaCutoff}
                        onChange={(e) => setAlphaCutoff(Number(e.target.value))}
                        className="atelier-range w-full"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setFlipY((v) => !v)}
                        className={`flex items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                          flipY
                            ? 'bg-[#D6B485] text-[#11100F]'
                            : 'bg-white/10 text-white/85 hover:bg-white/15'
                        }`}
                      >
                        <FlipVertical className="h-3 w-3" />
                        Y 轴翻转
                      </button>
                      <button
                        type="button"
                        onClick={handleExportCompressedSplat}
                        className="flex items-center justify-center gap-1 rounded-xl bg-white/10 py-1.5 text-[11px] font-medium text-white/85 hover:bg-white/20"
                      >
                        <Download className="h-3 w-3" />
                        导出 .splat
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSplatInspectorOpen(false);
                        onOpenCompute();
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C4654A]/20 py-2 text-[11px] font-semibold text-[#F08C6E] hover:bg-[#C4654A] hover:text-white"
                    >
                      <Sparkles className="h-3 w-3" />
                      接入 Colab T4 实时训练 3DGS
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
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
              </>
            )}

            <button
              type="button"
              disabled={recording}
              onClick={handleRecordClip}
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
        {activeTab === '3dgs' ? (
          <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-end justify-between gap-2">
            {/* Live 3DGS Engine Telemetry HUD */}
            <div className={`pointer-events-auto flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-[11px] shadow-lg ${pillClass}`}>
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="max-w-44 truncate font-semibold">
                {splatTelemetry?.label ?? '3DGS Studio'}
              </span>
              {splatTelemetry && (
                <>
                  <span className="font-mono text-[#D6B485]">
                    {splatTelemetry.splatCount.toLocaleString()} Splats
                  </span>
                  <span className="hidden font-mono opacity-75 md:inline">
                    {splatTelemetry.fps} FPS · Sort {splatTelemetry.sortMs}ms
                  </span>
                </>
              )}
            </div>

            {/* Render Mode Switcher (EWA Gaussian / Point Cloud / Depth) + Turntable */}
            <div className="pointer-events-auto flex items-center gap-2">
              <div className={`flex items-center gap-0.5 rounded-full p-1 shadow-lg ${pillClass}`}>
                <Layers className="mr-1 ml-2 h-3.5 w-3.5 text-[#D6B485]" />
                {SPLAT_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSplatRenderMode(m.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      splatRenderMode === m.id
                        ? 'bg-[#D6B485] text-[#11100F]'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setSplatAutoSpin((v) => !v)}
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold shadow-lg transition ${
                  splatAutoSpin
                    ? 'bg-[#F4EFE6] text-[#11100F]'
                    : `${pillClass} opacity-85 hover:opacity-100`
                }`}
              >
                <RotateCw className="h-3 w-3" />
                360° 巡展
              </button>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex flex-wrap items-end justify-between gap-2">
            {/* Real Mixamo Skeletal Actions */}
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

            {/* Size Tension Simulator + Laser Guides */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 shadow-lg ${pillClass}`}>
                <Flame className="h-3.5 w-3.5 text-[#C4654A]" />
                {SIZE_LIST.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTestedSize(sz)}
                    className={`relative rounded-md px-2 py-0.5 font-mono text-[11px] font-bold transition ${
                      testedSize === sz
                        ? 'bg-[#C4654A] text-white'
                        : 'opacity-70 hover:opacity-100'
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
                  onClick={() => setScanAutoSpin((v) => !v)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    scanAutoSpin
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
        )}
      </div>
    );
  }
);
