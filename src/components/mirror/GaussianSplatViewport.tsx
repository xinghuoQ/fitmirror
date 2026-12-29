import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Download,
  FlipVertical,
  FolderUp,
  Layers,
  Loader2,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Video,
} from 'lucide-react';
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

export interface ExternalSplatAsset {
  buffer: ArrayBuffer;
  label: string;
  id: number;
}

export interface ViewportSnapshotHandle {
  captureSnapshot: () => string | null;
}

interface GaussianSplatViewportProps {
  studioTheme: 'obsidian' | 'ivory';
  externalSplat?: ExternalSplatAsset | null;
  tabSwitcher: React.ReactNode;
  onOpenCompute: () => void;
  onNotify?: (msg: string) => void;
}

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

export const GaussianSplatViewport = forwardRef<
  ViewportSnapshotHandle,
  GaussianSplatViewportProps
>(function GaussianSplatViewport(
  { studioTheme, externalSplat, tabSwitcher, onOpenCompute, onNotify },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GaussianSplatEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedCloudRef = useRef<SplatCloudData | null>(null);
  const loadedExternalIdRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [renderMode, setRenderMode] = useState<SplatRenderMode>('splat');
  const [splatScale, setSplatScale] = useState(1.0);
  const [alphaCutoff, setAlphaCutoff] = useState(0.05);
  const [flipY, setFlipY] = useState(false);
  const [autoSpin, setAutoSpin] = useState(true);
  const [activeCam, setActiveCam] = useState<SplatCameraPreset>('front');
  const [telemetry, setTelemetry] = useState<SplatTelemetry | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [dragHover, setDragHover] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(5);

  const options: GaussianSplatOptions = useMemo(
    () => ({
      renderMode,
      splatScale,
      alphaCutoff,
      flipY,
      autoSpin,
      backgroundHex: studioTheme === 'obsidian' ? 0x100f0e : 0xf0ebe3,
    }),
    [renderMode, splatScale, alphaCutoff, flipY, autoSpin, studioTheme]
  );

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => engineRef.current?.captureSnapshot() ?? null,
  }));

  const loadBuffer = (buffer: ArrayBuffer, label: string) => {
    try {
      const cloud = parseAnyGaussianBuffer(buffer, label);
      loadedCloudRef.current = cloud;
      setFlipY(cloud.sourceFormat === 'ply-3dgs');
      engineRef.current?.loadCloud(cloud, label);
      setLoading(false);
    } catch (err) {
      setLoading(false);
      onNotify?.(err instanceof Error ? err.message : '解析 3DGS 文件失败');
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setLoading(true);
    const engine = new GaussianSplatEngine(container, options, setTelemetry);
    engineRef.current = engine;

    let cancelled = false;
    if (externalSplat) {
      loadedExternalIdRef.current = externalSplat.id;
      loadBuffer(externalSplat.buffer, externalSplat.label);
    } else {
      fetch('./assets/3d/demo-parisian.splat')
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        .then((buf) => {
          if (!cancelled) loadBuffer(buf, '法式风衣 4视角 3DGS 样例');
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      externalSplat &&
      engineRef.current &&
      loadedExternalIdRef.current !== externalSplat.id
    ) {
      loadedExternalIdRef.current = externalSplat.id;
      loadBuffer(externalSplat.buffer, externalSplat.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSplat?.id]);

  useEffect(() => {
    engineRef.current?.updateOptions(options);
  }, [options]);

  const handleFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.ply') && !lower.endsWith('.splat')) {
      onNotify?.('请拖入标准 3DGS .ply 或 .splat 文件');
      return;
    }
    setLoading(true);
    try {
      const buf = await file.arrayBuffer();
      loadBuffer(buf, file.name);
      onNotify?.(`已加载本地 3DGS 模型「${file.name}」`);
    } catch {
      setLoading(false);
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

  const handleRecord = async () => {
    if (recording || !engineRef.current) return;
    setRecording(true);
    setRecordSec(5);
    const timer = window.setInterval(() => setRecordSec((s) => Math.max(1, s - 1)), 1000);
    try {
      const blob = await engineRef.current.recordClip(5000);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fitmirror-3dgs-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.('5 秒高清 3DGS 演示视频 (.webm) 已导出！');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : '录制失败');
    } finally {
      window.clearInterval(timer);
      setRecording(false);
    }
  };

  const pillClass = studioTheme === 'obsidian' ? 'glass-pill-dark' : 'glass-pill-light';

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
        if (f) void handleFile(f);
      }}
    >
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {dragHover && (
        <div className="pointer-events-none absolute inset-4 z-40 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#D6B485] bg-[#121110]/85 text-[#F4EFE6] backdrop-blur-sm">
          <Box className="h-10 w-10 text-[#D6B485]" />
          <p className="mt-2 font-serif text-lg font-bold">松手立即渲染本地 3DGS 模型</p>
          <p className="mt-1 text-xs text-[#A49B90]">
            支持标准 Inria / gsplat / Nerfstudio / LGM .ply 及 .splat 文件
          </p>
        </div>
      )}

      {loading && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#11100F]/80 text-[#F4EFE6] backdrop-blur-xs">
          <Loader2 className="h-7 w-7 animate-spin text-[#D6B485]" />
          <p className="mt-2.5 text-xs font-medium tracking-widest uppercase">
            INITIALIZING WEBGL 3D GAUSSIAN SPLATTING
          </p>
        </div>
      )}

      {/* Top Bar */}
      <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          {tabSwitcher}

          <div className={`hidden items-center gap-0.5 rounded-full p-1 shadow-md 2xl:flex ${pillClass}`}>
            <Camera className="mr-0.5 ml-2 h-3.5 w-3.5 opacity-60" />
            {SPLAT_CAMERAS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => {
                  setActiveCam(cam.id);
                  engineRef.current?.setCameraPreset(cam.id);
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  activeCam === cam.id
                    ? 'bg-[#F4EFE6] text-[#11100F]'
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
              if (f) void handleFile(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition ${pillClass}`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#D6B485]" />
            <span>参数</span>
          </button>

          {inspectorOpen && (
            <div className="glass-pill-dark absolute top-11 right-0 z-40 w-64 space-y-3 rounded-2xl p-4 text-xs shadow-2xl">
              <label className="block">
                <div className="mb-1 flex justify-between text-[11px] text-[#C8C0B4]">
                  <span>高斯核缩放 (Splat Scale)</span>
                  <span className="font-mono text-[#D6B485]">{splatScale.toFixed(2)}×</span>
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
                  <span className="font-mono text-[#D6B485]">{alphaCutoff.toFixed(2)}</span>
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
                  setInspectorOpen(false);
                  onOpenCompute();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C4654A]/20 py-2 text-[11px] font-semibold text-[#F08C6E] hover:bg-[#C4654A] hover:text-white"
              >
                <Sparkles className="h-3 w-3" />
                算力与 Open-Core 3DGS 扩展
              </button>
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
        <div className={`pointer-events-auto flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-[11px] shadow-lg ${pillClass}`}>
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="max-w-44 truncate font-semibold">
            {telemetry?.label ?? '3DGS Studio'}
          </span>
          {telemetry && (
            <>
              <span className="font-mono text-[#D6B485]">
                {telemetry.splatCount.toLocaleString()} Splats
              </span>
              <span className="hidden font-mono opacity-75 md:inline">
                {telemetry.fps} FPS · Sort {telemetry.sortMs}ms
              </span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className={`flex items-center gap-0.5 rounded-full p-1 shadow-lg ${pillClass}`}>
            <Layers className="mr-1 ml-2 h-3.5 w-3.5 text-[#D6B485]" />
            {SPLAT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setRenderMode(m.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  renderMode === m.id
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
            onClick={() => setAutoSpin((v) => !v)}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold shadow-lg transition ${
              autoSpin
                ? 'bg-[#F4EFE6] text-[#11100F]'
                : `${pillClass} opacity-85 hover:opacity-100`
            }`}
          >
            <RotateCw className="h-3 w-3" />
            360° 巡展
          </button>
        </div>
      </div>
    </div>
  );
});
