import { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  Link2,
  Loader2,
  PlugZap,
  Sparkles,
  Unplug,
  X,
} from 'lucide-react';
import {
  checkColabHealth,
  normalizeColabEndpoint,
  type ColabHealthStatus,
} from '@/core/colabComputeClient';

interface ComputeModalProps {
  open: boolean;
  endpoint: string;
  health: ColabHealthStatus | null;
  onClose: () => void;
  onConnected: (endpoint: string, status: ColabHealthStatus) => void;
  onDisconnect: () => void;
}

const COLAB_BACKEND_URL =
  'https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Colab_T4_Backend.ipynb';
const COLAB_3DGS_TRAIN_URL =
  'https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Video_to_3DGS_T4.ipynb';

export function ComputeModal({
  open,
  endpoint,
  health,
  onClose,
  onConnected,
  onDisconnect,
}: ComputeModalProps) {
  const [inputUrl, setInputUrl] = useState(endpoint);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleTestAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeColabEndpoint(inputUrl);
    if (!cleaned) {
      setError('请粘贴 Colab 输出的 https://xxxx.trycloudflare.com 地址');
      return;
    }
    setTesting(true);
    setError(null);
    try {
      const status = await checkColabHealth(cleaned);
      onConnected(cleaned, status);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}（请确认 Colab 最后一个单元格正在运行且地址未过期）`
          : '连接失败'
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#D6B485]/25 bg-[#161412] text-[#F4EFE6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D6B485]/18 text-[#D6B485]">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold tracking-wide">
                零成本开源算力接入舱 · Colab T4
              </h2>
              <p className="text-[11px] text-[#A49B90]">
                路线 B 全开源管线：BiRefNet 分割 · CatVTON 写实试穿 · LGM / gsplat 3DGS 重建
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#A49B90] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="atelier-scroll space-y-5 overflow-y-auto p-6">
          {/* Current Status Banner */}
          {health?.ok ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-xs font-bold text-emerald-300">
                    已连接 {health.gpuName} · 延迟 {health.latencyMs}ms
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-200/80">
                    显存可用 {health.vramFreeGb} / {health.vramTotalGb} GB ·{' '}
                    {health.engines.segmentation} + {health.engines.vton} +{' '}
                    {health.engines.reconstruct3dgs}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  setInputUrl('');
                }}
                className="flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[11px] font-medium text-white/85 hover:bg-red-500/20 hover:text-red-300"
              >
                <Unplug className="h-3 w-3" />
                断开节点
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#D6B485]/25 bg-[#D6B485]/8 p-4 text-xs leading-relaxed text-[#E7DEC8]">
              <p className="flex items-center gap-1.5 font-semibold text-[#D6B485]">
                <Sparkles className="h-3.5 w-3.5" />
                零费用 · 不消耗你本机流量说明
              </p>
              <p className="mt-1.5 text-[11px] text-[#C8C0B4]">
                所有开源权重（CatVTON、BiRefNet、LGM、gsplat）均在{' '}
                <strong className="text-[#F4EFE6]">Google Colab 云端机房内网下载</strong>
                ，不消耗你手机/宽带流量。本地浏览器只收发单张图片与压缩 `.splat`。离线状态下你也可直接将任意本地{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 text-[#D6B485]">.ply</code> /{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 text-[#D6B485]">.splat</code>{' '}
                拖进「3DGS & 量体」60fps 实时预览！
              </p>
            </div>
          )}

          {/* Step 1: One-Click Colab Notebooks */}
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
              Step 1 · 在 Google Colab (免费 T4) 一键启动
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <a
                href={COLAB_BACKEND_URL}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col justify-between rounded-2xl border border-white/12 bg-[#1F1C19] p-4 transition hover:border-[#D6B485]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#C4654A]/20 px-2 py-0.5 text-[10px] font-bold text-[#F08C6E]">
                      实时后端服务
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#A49B90] group-hover:text-[#D6B485]" />
                  </div>
                  <p className="mt-2 text-xs font-bold text-[#F4EFE6]">
                    CatVTON 试穿 + LGM 3DGS API
                  </p>
                  <p className="mt-1 text-[11px] text-[#A49B90]">
                    全部运行后自动生成免费 Cloudflare 公网 HTTPS 地址，支持网页内一键真试穿与单图转 3DGS。
                  </p>
                </div>
                <span className="mt-3 text-[11px] font-semibold text-[#D6B485]">
                  打开 FitMirror_Colab_T4_Backend.ipynb →
                </span>
              </a>

              <a
                href={COLAB_3DGS_TRAIN_URL}
                target="_blank"
                rel="noreferrer"
                className="group flex flex-col justify-between rounded-2xl border border-white/12 bg-[#1F1C19] p-4 transition hover:border-[#D6B485]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#D6B485]/20 px-2 py-0.5 text-[10px] font-bold text-[#D6B485]">
                      精细 3DGS 训练
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#A49B90] group-hover:text-[#D6B485]" />
                  </div>
                  <p className="mt-2 text-xs font-bold text-[#F4EFE6]">
                    360° 视频 → gsplat 真 3DGS 训练
                  </p>
                  <p className="mt-1 text-[11px] text-[#A49B90]">
                    上传 360° 实拍视频，T4 上约 2.5 分钟训练 35,000 高斯球并导出 `.splat` 直接拖入本页面！
                  </p>
                </div>
                <span className="mt-3 text-[11px] font-semibold text-[#D6B485]">
                  打开 FitMirror_Video_to_3DGS_T4.ipynb →
                </span>
              </a>
            </div>
          </div>

          {/* Step 2: Paste Cloudflare Tunnel URL */}
          <form onSubmit={handleTestAndConnect} className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                Step 2 · 粘贴 Colab 隧道地址（或本地 FastAPI 地址）
              </span>
              <div className="mt-2 flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B8378]" />
                  <input
                    type="text"
                    value={inputUrl}
                    onChange={(e) => setInputUrl(e.target.value)}
                    placeholder="https://xxxx-xxxx.trycloudflare.com 或 http://localhost:8000"
                    className="w-full rounded-xl border border-white/15 bg-[#0F0E0D] py-2.5 pr-3 pl-9 font-mono text-xs text-[#F4EFE6] placeholder:text-[#6E675E] focus:border-[#D6B485] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={testing}
                  className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[#D6B485] px-4 py-2.5 text-xs font-bold text-[#121110] transition hover:bg-[#C4654A] hover:text-white disabled:opacity-50"
                >
                  {testing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      检测中
                    </>
                  ) : (
                    <>
                      <PlugZap className="h-3.5 w-3.5" />
                      连接节点
                    </>
                  )}
                </button>
              </div>
            </label>

            {error && (
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                {error}
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
