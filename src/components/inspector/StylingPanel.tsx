import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Download,
  Palette,
  Ruler,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type { HarmonyReport } from '@/core/colorHarmony';
import {
  recommendGarmentSize,
  type BodyGenderFrame,
  type BodyProfile,
  type FitPreference,
} from '@/core/sizeEngine';
import {
  CATEGORIES,
  STYLE_TAGS,
  type GarmentCategory,
  type GarmentItem,
  type SavedLook,
  type StyleTag,
} from '@/types/wardrobe';

type InspectorTab = 'style' | 'sizing' | 'lookbook';

interface StylingPanelProps {
  harmony: HarmonyReport;
  wornItems: Partial<Record<GarmentCategory, GarmentItem | null>>;
  bodyProfile: BodyProfile;
  savedLooks: SavedLook[];
  curatedLooks: SavedLook[];
  onChangeBodyProfile: (patch: Partial<BodyProfile>) => void;
  onGenerateStyle: (theme: StyleTag | 'random') => void;
  onSaveCurrentLook: (name: string, occasion: string) => void;
  onApplyLook: (look: SavedLook) => void;
  onDeleteLook: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenPoster: () => void;
  onOpenMatrix: () => void;
}

const FIT_PREFS: { id: FitPreference; label: string }[] = [
  { id: 'slim', label: '修身利落' },
  { id: 'regular', label: '标准合身' },
  { id: 'relaxed', label: '松弛廓形' },
];

const GENDER_FRAMES: { id: BodyGenderFrame; label: string }[] = [
  { id: 'female', label: '女装版型' },
  { id: 'male', label: '男装版型' },
  { id: 'neutral', label: '无性别' },
];

export function StylingPanel({
  harmony,
  wornItems,
  bodyProfile,
  savedLooks,
  curatedLooks,
  onChangeBodyProfile,
  onGenerateStyle,
  onSaveCurrentLook,
  onApplyLook,
  onDeleteLook,
  onExportBackup,
  onImportBackup,
  onOpenPoster,
  onOpenMatrix,
}: StylingPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('style');
  const [lookName, setLookName] = useState('');
  const [lookOccasion, setLookOccasion] = useState('日常通勤');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const activeItems = CATEGORIES.map((c) => wornItems[c.id]).filter(
    (x): x is GarmentItem => Boolean(x)
  );

  const scoreCircumference = 2 * Math.PI * 26;
  const scoreOffset = scoreCircumference * (1 - harmony.score / 100);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed =
      lookName.trim() ||
      `灵感造型 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
    onSaveCurrentLook(trimmed, lookOccasion);
    setLookName('');
  };

  return (
    <aside className="studio-panel flex h-full w-full flex-col border-l">
      {/* Tab Switcher */}
      <div className="studio-border grid grid-cols-3 gap-1 border-b p-2.5">
        {[
          { id: 'style' as const, label: '色彩诊断', icon: Palette },
          { id: 'sizing' as const, label: '量体尺码', icon: Ruler },
          { id: 'lookbook' as const, label: '造型本', icon: Shirt },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition ${
              activeTab === id
                ? 'studio-btn-primary shadow-xs'
                : 'studio-text-muted hover:opacity-100'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Tab Content */}
      <div className="atelier-scroll flex-1 space-y-3.5 overflow-y-auto p-3.5">
        {activeTab === 'style' && (
          <>
            {/* Color Harmony Gauge Card */}
            <div className="studio-card rounded-2xl border p-4 shadow-2xs">
              <div className="flex items-center gap-3.5">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="currentColor"
                      className="opacity-12"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke={harmony.score >= 85 ? '#C4654A' : '#D6B485'}
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={scoreCircumference}
                      strokeDashoffset={scoreOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <span className="studio-text absolute font-serif text-xl font-bold">
                    {harmony.score}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-[#D6B485]/18 px-2.5 py-0.5 text-[10px] font-semibold text-[#C5A06C]">
                    {harmony.ruleLabel}
                  </span>
                  <p className="studio-text-sub mt-1.5 text-xs leading-relaxed">
                    {harmony.summary}
                  </p>
                </div>
              </div>

              {harmony.palette.length > 0 && (
                <div className="studio-border mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
                  <span className="studio-text-muted text-[10px] font-medium">色卡</span>
                  {harmony.palette.map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="h-5 w-5 rounded-full border border-white/20 shadow-2xs ring-1 ring-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}

              <ul className="studio-text-muted mt-2.5 space-y-1 text-[11px]">
                {harmony.tips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#C4654A]" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Smart One-Click Outfit Generator */}
            <div className="studio-card rounded-2xl border p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="studio-text flex items-center gap-1.5 text-xs font-semibold">
                  <Wand2 className="h-3.5 w-3.5 text-[#C4654A]" />
                  一键灵感搭配
                </h3>
                <span className="studio-text-muted text-[10px]">快捷键 R</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {STYLE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onGenerateStyle(tag)}
                    className="studio-soft studio-text rounded-xl border border-transparent px-2 py-1.5 text-xs font-medium transition hover:border-[#D6B485]/60 hover:bg-[#D6B485]/15"
                  >
                    {tag}风
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onGenerateStyle('random')}
                className="studio-soft studio-text mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition hover:bg-[#D6B485]/20"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D6B485]" />
                随机惊喜混搭
              </button>
            </div>

            {/* Bulk Closet Matrix & Proposal Poster Card */}
            <div className="rounded-2xl border border-[#D6B485]/28 bg-gradient-to-br from-[#1B1917] to-[#2B2520] p-4 text-[#F4EFE6]">
              <div className="flex items-center justify-between text-[11px] text-[#D6B485]">
                <span className="font-semibold tracking-wide">海量衣橱智能拓展</span>
                <span>当前穿戴 {activeItems.length} 件</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#F4EFE6]/78">
                上传几十件自有衣服后，可一键运算 Top 12 协调穿搭矩阵并自动连穿走秀展示。
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenMatrix}
                  className="rounded-xl bg-[#C4654A] py-2 text-[11px] font-semibold text-white transition hover:bg-[#D57458]"
                >
                  批量组套矩阵
                </button>
                <button
                  type="button"
                  onClick={onOpenPoster}
                  className="rounded-xl bg-[#F4EFE6] py-2 text-[11px] font-semibold text-[#121110] transition hover:bg-[#D6B485]"
                >
                  导出方案海报
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'sizing' && (
          <>
            {/* Body Measurements Lab */}
            <div className="studio-card rounded-2xl border p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="studio-text text-xs font-semibold">
                  三维量体参数（实时驱动 3D 体型）
                </h3>
              </div>

              <div className="mb-3 grid grid-cols-3 gap-1">
                {GENDER_FRAMES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onChangeBodyProfile({ gender: g.id })}
                    className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                      bodyProfile.gender === g.id
                        ? 'studio-btn-primary'
                        : 'studio-soft studio-text-sub hover:opacity-100'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 text-xs">
                {[
                  { key: 'heightCm' as const, label: '身高', min: 150, max: 195, unit: 'cm' },
                  { key: 'weightKg' as const, label: '体重', min: 40, max: 105, unit: 'kg' },
                  { key: 'chestCm' as const, label: '胸围', min: 74, max: 116, unit: 'cm' },
                  { key: 'waistCm' as const, label: '腰围', min: 56, max: 102, unit: 'cm' },
                  { key: 'hipCm' as const, label: '臀围', min: 80, max: 116, unit: 'cm' },
                ].map((field) => (
                  <label key={field.key} className="block">
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="studio-text-sub">{field.label}</span>
                      <span className="font-mono font-semibold text-[#D6B485]">
                        {bodyProfile[field.key]} {field.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={field.min}
                      max={field.max}
                      value={bodyProfile[field.key]}
                      onChange={(e) =>
                        onChangeBodyProfile({ [field.key]: Number(e.target.value) })
                      }
                      className="atelier-range w-full"
                    />
                  </label>
                ))}
              </div>

              <div className="studio-border mt-3.5 border-t pt-3">
                <p className="studio-text-muted mb-1.5 text-[11px]">穿着松紧偏好</p>
                <div className="grid grid-cols-3 gap-1">
                  {FIT_PREFS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeBodyProfile({ fitPreference: p.id })}
                      className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                        bodyProfile.fitPreference === p.id
                          ? 'bg-[#C4654A] text-white'
                          : 'studio-soft studio-text-sub hover:opacity-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Real-Time Per-Garment Size Recommendations */}
            <div className="space-y-2.5">
              <p className="studio-text-muted text-[11px] font-semibold tracking-wider uppercase">
                当前穿搭智能尺码报告
              </p>
              {activeItems.length === 0 ? (
                <div className="studio-border studio-text-muted rounded-2xl border border-dashed p-4 text-center text-xs">
                  穿戴单品后自动生成精准尺码与部位贴合度报告
                </div>
              ) : (
                activeItems.map((item) => {
                  const rec = recommendGarmentSize(bodyProfile, item.category);
                  return (
                    <div
                      key={item.id}
                      className="studio-card rounded-2xl border p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="studio-text truncate text-xs font-semibold">
                          {item.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-[#D6B485]/20 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#D6B485]">
                          {rec.size}
                        </span>
                      </div>
                      <p className="studio-text-muted mt-1 text-[10px]">
                        置信度 {rec.confidence}% · {rec.fitLabel}
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {rec.zones.map((z) => (
                          <div key={z.label} className="text-[10px]">
                            <div className="flex justify-between">
                              <span className="studio-text-sub">{z.label}</span>
                              <span
                                className={
                                  z.status === 'ideal'
                                    ? 'font-medium text-emerald-500'
                                    : 'font-medium text-[#C4654A]'
                                }
                              >
                                {z.statusLabel}
                              </span>
                            </div>
                            <div className="studio-soft mt-0.5 h-1.5 w-full overflow-hidden rounded-full">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  z.status === 'ideal' ? 'bg-emerald-500' : 'bg-[#C4654A]'
                                }`}
                                style={{ width: `${z.meter}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {activeTab === 'lookbook' && (
          <>
            {/* Save Current Look Form */}
            <form
              onSubmit={handleSave}
              className="studio-card rounded-2xl border p-3.5"
            >
              <p className="studio-text mb-2 flex items-center gap-1.5 text-xs font-semibold">
                <BookmarkPlus className="h-3.5 w-3.5 text-[#C4654A]" />
                保存当前造型至个人造型本
              </p>
              <input
                type="text"
                value={lookName}
                onChange={(e) => setLookName(e.target.value)}
                placeholder="造型名称（如：秋日法式约会）"
                className="studio-input w-full rounded-xl border px-3 py-1.5 text-xs focus:border-[#D6B485] focus:outline-none"
              />
              <div className="mt-2 flex gap-2">
                <select
                  value={lookOccasion}
                  onChange={(e) => setLookOccasion(e.target.value)}
                  className="studio-input flex-1 rounded-xl border px-2.5 py-1.5 text-xs"
                >
                  <option value="日常通勤">日常通勤</option>
                  <option value="咖啡探店">咖啡探店</option>
                  <option value="周末出游">周末出游</option>
                  <option value="晚宴派对">晚宴派对</option>
                  <option value="客户提案">客户提案</option>
                </select>
                <button
                  type="submit"
                  className="studio-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold transition"
                >
                  收藏造型
                </button>
              </div>
            </form>

            {/* User Saved Looks */}
            {savedLooks.length > 0 && (
              <div className="space-y-2">
                <p className="studio-text-muted text-[11px] font-semibold tracking-wider uppercase">
                  我的造型本 ({savedLooks.length})
                </p>
                {savedLooks.map((look) => (
                  <div
                    key={look.id}
                    className="studio-card flex items-center justify-between gap-2 rounded-2xl border p-3 transition hover:border-[#D6B485]/60"
                  >
                    <button
                      type="button"
                      onClick={() => onApplyLook(look)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="studio-text truncate text-xs font-semibold">
                        {look.name}
                      </p>
                      <p className="studio-text-muted mt-0.5 text-[10px]">
                        {look.occasion} · 点击一键换装
                      </p>
                    </button>
                    <button
                      type="button"
                      title="删除造型"
                      onClick={() => onDeleteLook(look.id)}
                      className="studio-text-muted rounded-lg p-1.5 hover:bg-red-500/15 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Curated Editorial Presets */}
            <div className="space-y-2">
              <p className="studio-text-muted text-[11px] font-semibold tracking-wider uppercase">
                AI 360° 精选 Lookbook ({curatedLooks.length})
              </p>
              {curatedLooks.map((look) => (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => onApplyLook(look)}
                  className="studio-card flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition hover:-translate-y-0.5 hover:border-[#D6B485] hover:shadow-xs"
                >
                  {look.photorealisticUrl && (
                    <img
                      src={look.photorealisticUrl}
                      alt={look.name}
                      className="h-14 w-11 shrink-0 rounded-xl object-cover object-top ring-1 ring-black/15"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="studio-text truncate text-xs font-semibold">
                      {look.name}
                    </p>
                    <p className="studio-text-muted mt-0.5 truncate text-[10px]">
                      {look.occasion}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#D6B485]/18 px-2.5 py-1 text-[10px] font-semibold text-[#C5A06C]">
                    360° 实拍
                  </span>
                </button>
              ))}
            </div>

            {/* Backup Export / Import */}
            <div className="studio-soft studio-border rounded-2xl border p-3.5">
              <p className="studio-text text-[11px] font-semibold">离线衣橱数据备份</p>
              <p className="studio-text-muted mt-0.5 text-[10px]">
                所有自传衣服、模特照与造型存于浏览器 IndexedDB，可随时打包迁移。
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="studio-card studio-text flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-medium shadow-2xs transition hover:border-[#D6B485]"
                >
                  <Download className="h-3 w-3" />
                  导出 JSON
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="studio-card studio-text flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-medium shadow-2xs transition hover:border-[#D6B485]"
                >
                  <Upload className="h-3 w-3" />
                  导入恢复
                </button>
              </div>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
