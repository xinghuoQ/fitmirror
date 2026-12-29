import { useEffect, useState } from 'react';
import {
  Blocks,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  Server,
  ShieldCheck,
  Sparkles,
  Unplug,
  X,
} from 'lucide-react';
import {
  COMPUTE_PROTOCOL_VERSION,
  normalizeEndpointUrl,
  type ComputeCapabilities,
  type ComputeHealthReport,
  type ComputeProviderAdapter,
} from '@/core/computeProtocol';
import type { ExtensionSlotDescriptor } from '@/core/extensionRegistry';
import type { ConnectProviderPayload } from '@/hooks/useColabCompute';
import type { GarmentItem } from '@/types/wardrobe';
import { CatalogFeedImporter } from './CatalogFeedImporter';

type HubTab = 'colab' | 'standard-http' | 'extensions';

interface ComputeModalProps {
  open: boolean;
  providerId: string;
  endpoint: string;
  authToken: string;
  health: ComputeHealthReport | null;
  providers: readonly ComputeProviderAdapter[];
  slots: readonly ExtensionSlotDescriptor[];
  onClose: () => void;
  onConnected: (payload: ConnectProviderPayload) => void;
  onDisconnect: () => void;
  onImportCatalog: (items: GarmentItem[], sourceName: string) => void;
}

const COLAB_BACKEND_URL =
  'https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Colab_T4_Backend.ipynb';
const COLAB_3DGS_TRAIN_URL =
  'https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Video_to_3DGS_T4.ipynb';
const OPEN_CORE_DOCS_URL =
  'https://github.com/xinghuoQ/fitmirror/blob/main/docs/OPEN_CORE_EXTENSIONS.md';

const CAPABILITY_BADGES: { key: keyof ComputeCapabilities; label: string }[] = [
  { key: 'tryon', label: 'VTON 试穿' },
  { key: 'reconstruct3dgs', label: '3DGS 重建' },
  { key: 'segment', label: '高精分割' },
  { key: 'video360', label: '360° 视频' },
];

export function ComputeModal({
  open,
  providerId,
  endpoint,
  authToken,
  health,
  providers,
  slots,
  onClose,
  onConnected,
  onDisconnect,
  onImportCatalog,
}: ComputeModalProps) {
  const [activeTab, setActiveTab] = useState<HubTab>(() =>
    providerId === 'standard-http-v1' ? 'standard-http' : 'colab'
  );
  const [inputUrl, setInputUrl] = useState(endpoint);
  const [tokenInput, setTokenInput] = useState(authToken);
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setInputUrl(endpoint);
    setTokenInput(authToken);
    setError(null);
  }, [open, endpoint, authToken]);

  if (!open) return null;

  const targetProviderId =
    activeTab === 'standard-http' ? 'standard-http-v1' : 'colab-t4-open';
  const targetProvider =
    providers.find((p) => p.id === targetProviderId) ?? providers[0]!;

  const handleTestAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    let cleaned = '';
    try {
      cleaned = normalizeEndpointUrl(inputUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : '地址格式不合法');
      return;
    }

    if (!cleaned) {
      setError(
        activeTab === 'colab'
          ? '请粘贴 Colab 输出的 https://xxxx.trycloudflare.com 地址'
          : '请输入实现 fitmirror.compute.v1 协议的推理服务地址'
      );
      return;
    }

    setTesting(true);
    setError(null);
    try {
      const effectiveToken = targetProvider.supportsAuth ? tokenInput.trim() : '';
      const status = await targetProvider.checkHealth({
        providerId: targetProvider.id,
        endpoint: cleaned,
        authToken: effectiveToken || undefined,
        timeoutMs: 12000,
      });
      onConnected({
        providerId: targetProvider.id,
        endpoint: cleaned,
        authToken: effectiveToken || undefined,
        health: status,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message}（请确认目标服务正在运行、允许 CORS 且地址未过期）`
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
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#D6B485]/25 bg-[#161412] text-[#F4EFE6] shadow-2xl"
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
                算力与 Open-Core 扩展接入舱
              </h2>
              <p className="text-[11px] text-[#A49B90]">
                协议 {COMPUTE_PROTOCOL_VERSION} · 支持开源 Colab T4、自托管 HTTP v1 网关与目录扩展槽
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

        {/* 3-Tab Switcher */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-white/10 bg-[#12100E] px-6 py-2.5 text-xs">
          {[
            { id: 'colab' as const, label: '开源 Colab T4', icon: Sparkles },
            { id: 'standard-http' as const, label: '标准协议接入 (v1)', icon: Server },
            { id: 'extensions' as const, label: '开放扩展位', icon: Blocks },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-semibold transition ${
                activeTab === id
                  ? 'bg-[#D6B485] text-[#121110] shadow-xs'
                  : 'text-[#A49B90] hover:bg-white/6 hover:text-[#F4EFE6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="atelier-scroll space-y-5 overflow-y-auto p-6">
          {/* Active Connected Banner */}
          {health?.ok && (
            <div className="space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <p className="text-xs font-bold text-emerald-300">
                      已连接「{health.providerName}」· {health.gpuName} · {health.latencyMs}ms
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
                    setTokenInput('');
                  }}
                  className="flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-3 py-1 text-[11px] font-medium text-white/85 hover:bg-red-500/20 hover:text-red-300"
                >
                  <Unplug className="h-3 w-3" />
                  断开节点
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {CAPABILITY_BADGES.map(({ key, label }) => {
                  const enabled = health.capabilities[key];
                  return (
                    <span
                      key={key}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        enabled
                          ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/35'
                          : 'bg-white/6 text-white/40'
                      }`}
                    >
                      {enabled ? '✓ ' : '· '}
                      {label}
                    </span>
                  );
                })}
                <span className="ml-auto font-mono text-[10px] text-emerald-200/70">
                  {health.protocolVersion}
                </span>
              </div>
            </div>
          )}

          {/* TAB 1: Free Open-Source Colab T4 */}
          {activeTab === 'colab' && (
            <>
              {!health?.ok && (
                <div className="rounded-2xl border border-[#D6B485]/25 bg-[#D6B485]/8 p-4 text-xs leading-relaxed text-[#E7DEC8]">
                  <p className="flex items-center gap-1.5 font-semibold text-[#D6B485]">
                    <Sparkles className="h-3.5 w-3.5" />
                    云端权重下载 · 节省本机带宽说明
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#C8C0B4]">
                    开源模型权重（CatVTON、BiRefNet、LGM、gsplat）全部在{' '}
                    <strong className="text-[#F4EFE6]">Google Colab 云端机房拉取</strong>
                    ，本机浏览器仅传输输入图片与压缩 `.splat`。离线状态下也可直接将本地{' '}
                    <code className="rounded bg-white/10 px-1 py-0.5 text-[#D6B485]">.ply</code> /{' '}
                    <code className="rounded bg-white/10 px-1 py-0.5 text-[#D6B485]">.splat</code>{' '}
                    拖进「3DGS & 量体」60fps 渲染。
                  </p>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                  Step 1 · 在 Google Colab (免费 T4) 一键启动开源节点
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
                        运行完成后自动生成 Cloudflare HTTPS 临时地址，兼容 Open-Core 试穿与单图重建接口。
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
                        360° 视频 → gsplat 3DGS 训练
                      </p>
                      <p className="mt-1 text-[11px] text-[#A49B90]">
                        上传 360° 实拍视频，T4 上约 2.5 分钟训练约 35,000 高斯球并导出压缩 `.splat`。
                      </p>
                    </div>
                    <span className="mt-3 text-[11px] font-semibold text-[#D6B485]">
                      打开 FitMirror_Video_to_3DGS_T4.ipynb →
                    </span>
                  </a>
                </div>
              </div>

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
            </>
          )}

          {/* TAB 2: Open-Core Standard HTTP v1 Gateway */}
          {activeTab === 'standard-http' && (
            <>
              <div className="rounded-2xl border border-white/12 bg-[#1D1A17] p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold text-[#D6B485]">
                    <Server className="h-4 w-4" />
                    Open-Core 通用算力协议 ({COMPUTE_PROTOCOL_VERSION})
                  </p>
                  <a
                    href={OPEN_CORE_DOCS_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D6B485] hover:underline"
                  >
                    协议规范文档
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#C8C0B4]">
                  用于对接本地 GPU 工作站、Docker 自托管推理服务或独立私有扩展网关。连接时优先探测{' '}
                  <code className="rounded bg-white/10 px-1 text-[#D6B485]">GET /v1/capabilities</code>
                  （自动兼容回退 <code className="rounded bg-white/10 px-1 text-[#D6B485]">GET /health</code>
                  ），按能力位动态启用试穿、3DGS 重建与云端分割。
                </p>
                <div className="mt-3 grid grid-cols-2 gap-1.5 font-mono text-[10px] text-[#E7DEC8] sm:grid-cols-4">
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5">GET /v1/capabilities</div>
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5">POST /api/v1/tryon</div>
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5">POST /api/v1/reconstruct-3dgs</div>
                  <div className="rounded-lg bg-black/35 px-2.5 py-1.5">POST /api/v1/segment</div>
                </div>
              </div>

              <form onSubmit={handleTestAndConnect} className="space-y-3.5">
                <label className="block">
                  <span className="text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                    推理网关基础地址 (Base Endpoint)
                  </span>
                  <div className="relative mt-1.5">
                    <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B8378]" />
                    <input
                      type="text"
                      value={inputUrl}
                      onChange={(e) => setInputUrl(e.target.value)}
                      placeholder="https://inference.yourdomain.com 或 http://localhost:8000"
                      className="w-full rounded-xl border border-white/15 bg-[#0F0E0D] py-2.5 pr-3 pl-9 font-mono text-xs text-[#F4EFE6] placeholder:text-[#6E675E] focus:border-[#D6B485] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                      Bearer 鉴权令牌（可选）
                    </span>
                    <span className="flex items-center gap-1 text-[10px] text-emerald-300/85">
                      <ShieldCheck className="h-3 w-3" />
                      仅存本次会话内存，不写入本地存储与备份
                    </span>
                  </div>
                  <div className="relative mt-1.5">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B8378]" />
                    <input
                      type={showToken ? 'text' : 'password'}
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      autoComplete="off"
                      placeholder="留空则不发送 Authorization 头"
                      className="w-full rounded-xl border border-white/15 bg-[#0F0E0D] py-2.5 pr-10 pl-9 font-mono text-xs text-[#F4EFE6] placeholder:text-[#6E675E] focus:border-[#D6B485] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowToken((v) => !v)}
                      title={showToken ? '隐藏令牌' : '显示令牌'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[#8B8378] hover:text-white"
                    >
                      {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </label>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="submit"
                    disabled={testing}
                    className="flex items-center gap-1.5 rounded-xl bg-[#D6B485] px-5 py-2.5 text-xs font-bold text-[#121110] transition hover:bg-[#C4654A] hover:text-white disabled:opacity-50"
                  >
                    {testing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        能力探测中...
                      </>
                    ) : (
                      <>
                        <PlugZap className="h-3.5 w-3.5" />
                        探测能力并连接
                      </>
                    )}
                  </button>
                </div>

                {error && (
                  <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                    {error}
                  </p>
                )}
              </form>
            </>
          )}

          {/* TAB 3: Open-Core Extension Slots & Live Catalog Feed Importer */}
          {activeTab === 'extensions' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#1D1A17] p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            slot.boundary === 'open-core'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-[#D6B485]/18 text-[#D6B485]'
                          }`}
                        >
                          {slot.boundary === 'open-core' ? '开源核心能力' : '标准扩展契约'}
                        </span>
                        <span className="font-mono text-[10px] text-[#A49B90]">
                          {slot.protocol}
                        </span>
                      </div>

                      <h3 className="mt-2 text-xs font-bold text-[#F4EFE6]">
                        {slot.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#C8C0B4]">{slot.summary}</p>
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-white/8 pt-2.5 text-[10.5px]">
                      <p className="font-semibold text-emerald-300/90">公开仓内置：</p>
                      <ul className="space-y-0.5 text-[#C8C0B4]">
                        {slot.publicCapabilities.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                      <p className="pt-1 font-semibold text-[#D6B485]/90">
                        私有 / 独立扩展位示例：
                      </p>
                      <ul className="space-y-0.5 text-[#9C9489]">
                        {slot.privateExtensionExamples.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>

              <CatalogFeedImporter
                onImportCatalog={(items, sourceName) => {
                  onImportCatalog(items, sourceName);
                  onClose();
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-[11px] text-[#A49B90]">
                <span>
                  Open-Core 边界：本公开仓遵循{' '}
                  <strong className="text-[#F4EFE6]">PolyForm Noncommercial 1.0.0</strong>
                  ，仅承载通用展示工作台与标准扩展契约；私有推理管线、专属权重与商业中台均通过上述接口在独立扩展仓对接。
                </span>
                <a
                  href={OPEN_CORE_DOCS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#D6B485] hover:underline"
                >
                  查看扩展开发文档
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
