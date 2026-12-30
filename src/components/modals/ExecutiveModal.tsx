import {
  Activity,
  Award,
  Blocks,
  Cpu,
  Layers,
  Play,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { estimateCommercialImpact } from '@/core/sizeEngine';
import { CATEGORIES, type TryOnTelemetry } from '@/types/wardrobe';

interface ExecutiveModalProps {
  open: boolean;
  telemetry: TryOnTelemetry;
  totalGarments: number;
  savedLooksCount: number;
  avgSizeConfidence: number;
  onClose: () => void;
  onStartPitchTour: () => void;
  onOpenCompute: () => void;
}

export function ExecutiveModal({
  open,
  telemetry,
  totalGarments,
  savedLooksCount,
  avgSizeConfidence,
  onClose,
  onStartPitchTour,
  onOpenCompute,
}: ExecutiveModalProps) {
  if (!open) return null;

  const impact = estimateCommercialImpact(
    telemetry.tryOnEvents,
    savedLooksCount,
    avgSizeConfidence
  );
  const maxCategoryHit = Math.max(
    1,
    ...CATEGORIES.map((c) => telemetry.categoryHits[c.id])
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-[#161412] text-[#F7F4EF] shadow-2xl border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.28em] text-[#D6B485] uppercase">
              FitMirror Atelier · 能力概览与架构洞察
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold">
              智能数字试衣工作室 — 实时遥测、技术能力与演进架构
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartPitchTour();
              }}
              className="flex items-center gap-1.5 rounded-full bg-[#C4654A] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-[#D57458]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              启动自动导览演示
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="atelier-scroll flex-1 space-y-6 overflow-y-auto p-6">
          {/* Top 4 Executive KPI Cards */}
          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span>预估退货率降幅</span>
                <TrendingDown className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-emerald-400">
                -{impact.estimatedReturnDropPct}%
              </p>
              <p className="mt-1 text-[10px] text-white/50">
                基于三维量体与部位松紧匹配 ({avgSizeConfidence}% 置信度)
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span>预估加购转化提升</span>
                <TrendingUp className="h-4 w-4 text-[#D6B485]" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-[#D6B485]">
                +{impact.estimatedConversionLiftPct}%
              </p>
              <p className="mt-1 text-[10px] text-white/50">
                连带搭配推荐 + AB 方案分屏对比决策提速
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span>本次会话试穿交互</span>
                <Activity className="h-4 w-4 text-[#C4654A]" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold">
                {telemetry.tryOnEvents} <span className="text-sm font-normal text-white/55">次</span>
              </p>
              <p className="mt-1 text-[10px] text-white/50">
                视图切换 {telemetry.modeSwitches} 次 · 活跃指数 {impact.engagementIndex}/100
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between text-xs text-white/60">
                <span>算力部署方案</span>
                <ShieldCheck className="h-4 w-4 text-sky-400" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-sky-400">
                100% 开源
              </p>
              <p className="mt-1 text-[10px] text-white/50">
                端侧 WebGL 3DGS + Colab T4 免费推理 · 无商业 API 锁定
              </p>
            </div>
          </div>

          {/* Middle 2-Column: Telemetry Heatmap + Core Tech Pillars */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 md:col-span-5">
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                <Layers className="h-4 w-4" />
                品类试穿实时热力分布 (SKU 总数 {totalGarments})
              </h3>
              <div className="mt-4 space-y-3">
                {CATEGORIES.map((cat) => {
                  const hits = telemetry.categoryHits[cat.id];
                  const pct = Math.round((hits / maxCategoryHit) * 100);
                  return (
                    <div key={cat.id} className="text-xs">
                      <div className="mb-1 flex justify-between text-white/80">
                        <span>
                          {cat.label} <span className="text-[10px] text-white/45">{cat.enLabel}</span>
                        </span>
                        <span className="font-mono text-[#D6B485]">{hits} 次</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#B08A5A] to-[#C4654A] transition-all duration-500"
                          style={{ width: `${Math.max(6, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 md:col-span-7">
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                <Cpu className="h-4 w-4" />
                四大核心技术能力
              </h3>
              <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {[
                  {
                    title: 'AI 动态试穿 + 360° 拖拽旋转与模特动作',
                    desc: '同模特实拍 360° 丝滑手拖旋转（高频关键帧 0 延迟），内置 T 台走秀/摆拍动态与 2.5× 织物微距镜。',
                  },
                  {
                    title: 'WebGL 3DGS 实时引擎 + 激光量体',
                    desc: '浏览器端直接拖入标准 .ply/.splat 60fps 渲染（含 EWA 高斯/点云/深度场），并配备纯净三维激光量体扫描。',
                  },
                  {
                    title: '零成本开源 Colab T4 试穿与重建管线',
                    desc: '一键拉起 BiRefNet + CatVTON FP16 真试穿与 LGM / gsplat 3DGS 重建，彻底解决海量实拍衣服零 3D 建模成本。',
                  },
                  {
                    title: 'AB 实拍分屏决策 + 1080p OOTD 海报',
                    desc: '同一模特与影棚内滑帘对比两套实拍造型，支持一键导出 1080×1440 高清穿搭清单长图 PNG。',
                  },
                ].map((pillar) => (
                  <div
                    key={pillar.title}
                    className="rounded-xl border border-white/8 bg-black/25 p-3"
                  >
                    <p className="text-xs font-semibold text-[#F7F4EF]">{pillar.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-white/60">
                      {pillar.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Open-Core 3-Layer Architecture & Extension Boundary Showcase */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
                <Award className="h-4 w-4 shrink-0" />
                <span>
                  Open-Core 三层开放架构与扩展边界（规范见{' '}
                  <code className="font-mono normal-case">docs/OPEN_CORE_EXTENSIONS.md</code>）
                </span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCompute();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D6B485]/40 bg-[#D6B485]/12 px-3 py-1 text-[11px] font-semibold text-[#D6B485] transition hover:bg-[#D6B485] hover:text-[#121110]"
              >
                <Blocks className="h-3.5 w-3.5" />
                打开算力与扩展接入舱
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                {
                  phase: 'Layer 1 · 公开核心展示层 (Open Core)',
                  status: '已开源',
                  items: [
                    '四重旗舰视图（360° 试衣镜 / WebGL 3DGS & 量体 / AB 对比 / OOTD 展板）',
                    '浏览器端 EWA 3DGS 渲染器（.ply/.splat 双向编解码与 5s 录屏）',
                    '本地 IndexedDB 衣橱、CIE-Lab 批量去背、色彩诊断与尺码引擎',
                    '零成本 Colab T4 开源推理参考实现（BiRefNet + CatVTON + LGM / gsplat）',
                  ],
                },
                {
                  phase: 'Layer 2 · 标准扩展契约层 (Contracts)',
                  status: 'v1 就绪',
                  items: [
                    'Compute Protocol v1：统一 /v1/capabilities 探测与试穿 / 3DGS / 分割接口',
                    'Catalog Manifest v1：安全校验的零标价 JSON 目录清单接入协议',
                    '不可变 ExtensionRegistry：解耦核心前端与外部算力/目录适配器',
                    'TelemetrySink 事件契约：只读交互事件钩子，默认本地零外传',
                  ],
                },
                {
                  phase: 'Layer 3 · 独立私有扩展层 (Private Add-ons)',
                  status: '按需对接',
                  items: [
                    '私有微调试穿模型权重、多视角一致性管线与高并发 GPU 集群',
                    '品牌 ERP / 商品中台 SKU 同步桥接与多端嵌入式集成封装',
                    '线下大屏外设 / RFID 传感联动与企业私有化鉴权部署',
                    '核心代码采用 PolyForm Noncommercial 1.0.0，商用扩展独立建仓接入',
                  ],
                },
              ].map((stage, idx) => (
                <div
                  key={stage.phase}
                  className={`rounded-2xl border p-4 ${
                    idx === 0
                      ? 'border-[#C4654A]/60 bg-[#C4654A]/10'
                      : idx === 1
                        ? 'border-[#D6B485]/45 bg-[#D6B485]/8'
                        : 'border-white/10 bg-black/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#F7F4EF]">{stage.phase}</span>
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        idx === 0
                          ? 'bg-[#C4654A] text-white'
                          : idx === 1
                            ? 'bg-[#D6B485] text-[#121110]'
                            : 'bg-white/10 text-[#D6B485]'
                      }`}
                    >
                      {stage.status}
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1.5 text-[11px] text-white/75">
                    {stage.items.map((line) => (
                      <li key={line}>• {line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
