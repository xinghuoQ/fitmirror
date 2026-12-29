import {
  Activity,
  Award,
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
}

export function ExecutiveModal({
  open,
  telemetry,
  totalGarments,
  savedLooksCount,
  avgSizeConfidence,
  onClose,
  onStartPitchTour,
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
              FitMirror Atelier Enterprise · 立项与招标商业演示舱
            </p>
            <h2 className="mt-0.5 font-serif text-xl font-semibold">
              智慧虚拟试衣间平台 — 商业价值、实时遥测与演进架构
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
              启动一键路演自动演示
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
                四大可交付技术壁垒（直接对齐招标评分项）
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
                    title: 'AB 实拍分屏决策 + 1080p 提案海报',
                    desc: '同一模特与影棚内滑帘对比两套实拍造型，支持一键导出高清穿搭方案书 PNG。',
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

          {/* 3-Phase Commercial Roadmap for Bidding Presentation */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#D6B485] uppercase">
              <Award className="h-4 w-4" />
              立项交付与商业化三阶段演进路线（详文档见 docs/PROPOSAL.md & docs/RFP_TECH_SPEC.md）
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                {
                  phase: 'Phase 1 · 当前可运行原型 (已达成)',
                  status: 'LIVE',
                  items: [
                    '四重旗舰视图（AI 360° 试衣镜 / WebGL 3DGS & 激光量体 / AB 对比 / 平铺）',
                    '6/6 全系列 360° 环视与走秀视频 + 58k 4 视角 3DGS 实时样例',
                    '零成本开源 Colab T4 后端（BiRefNet + CatVTON + LGM / gsplat）',
                    '海量衣橱批量去背 + 今日试衣架 + 专属模特上传 + 4K 大屏投影',
                  ],
                },
                {
                  phase: 'Phase 2 · 品牌 SaaS 与 AI 扩散融合',
                  status: '8–12 周',
                  items: [
                    '对接品牌 ERP / 商品中台 SKU 实时同步',
                    '可选云端 Diffusion 真实布料光影重绘 API',
                    '微信小程序 / 品牌官网无侵入 SDK 嵌入',
                    '埋点漏斗分析（试穿 → 收藏 → 加购 → 成交）',
                  ],
                },
                {
                  phase: 'Phase 3 · 线下门店智慧试衣镜 IoT',
                  status: '16–24 周',
                  items: [
                    '4K 竖屏门店大屏 + RFID 拿衣自动识别上身',
                    'AI 导购语音交互 + 跨店调货 / 扫码购闭环',
                    '企业私有化部署与会员数字资产沉淀',
                    '全渠道个性化搭配推荐与季前爆款测款',
                  ],
                },
              ].map((stage, idx) => (
                <div
                  key={stage.phase}
                  className={`rounded-2xl border p-4 ${
                    idx === 0
                      ? 'border-[#C4654A]/60 bg-[#C4654A]/10'
                      : 'border-white/10 bg-black/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F7F4EF]">{stage.phase}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        idx === 0
                          ? 'bg-[#C4654A] text-white'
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
