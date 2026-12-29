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
    const trimmed = lookName.trim() || `灵感造型 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
    onSaveCurrentLook(trimmed, lookOccasion);
    setLookName('');
  };

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#E6E0D6] bg-[#FAF8F4]">
      {/* Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 border-b border-[#EAE4DA] p-2.5">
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
                ? 'bg-[#181614] text-[#F7F4EF] shadow-xs'
                : 'text-[#6E675E] hover:bg-[#EFEAE1] hover:text-[#181614]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Tab Content */}
      <div className="atelier-scroll flex-1 space-y-4 overflow-y-auto p-4">
        {activeTab === 'style' && (
          <>
            {/* Color Harmony Gauge Card */}
            <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-3.5">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="#EFEAE1"
                      strokeWidth="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke={harmony.score >= 85 ? '#C4654A' : '#B08A5A'}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={scoreCircumference}
                      strokeDashoffset={scoreOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <span className="absolute font-serif text-lg font-bold text-[#181614]">
                    {harmony.score}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-full bg-[#F3EFE8] px-2 py-0.5 text-[10px] font-semibold text-[#B08A5A]">
                    {harmony.ruleLabel}
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#46413B]">
                    {harmony.summary}
                  </p>
                </div>
              </div>

              {/* Palette dots */}
              {harmony.palette.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F1ECE3] pt-3">
                  <span className="text-[10px] font-medium text-[#847D74]">色卡</span>
                  {harmony.palette.map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="h-5 w-5 rounded-full border border-black/15 shadow-2xs"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}

              {/* Styling tips */}
              <ul className="mt-2.5 space-y-1 text-[11px] text-[#6E675E]">
                {harmony.tips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[#C4654A]" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Smart One-Click Outfit Generator */}
            <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[#181614]">
                  <Wand2 className="h-3.5 w-3.5 text-[#C4654A]" />
                  一键灵感搭配
                </h3>
                <span className="text-[10px] text-[#9C948A]">快捷键 R</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {STYLE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onGenerateStyle(tag)}
                    className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-2 py-1.5 text-xs font-medium text-[#2D2926] transition hover:border-[#181614] hover:bg-[#181614] hover:text-[#F7F4EF]"
                  >
                    {tag}风
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onGenerateStyle('random')}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EFEAE1] py-2 text-xs font-semibold text-[#181614] transition hover:bg-[#E4DCCE]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#B08A5A]" />
                随机惊喜混搭
              </button>
            </div>

            {/* Bulk Closet Matrix & Proposal Poster Card (Zero prices) */}
            <div className="rounded-2xl border border-[#EAE4DA] bg-gradient-to-br from-[#181614] to-[#2C2723] p-4 text-[#F7F4EF]">
              <div className="flex items-center justify-between text-[11px] text-[#D6B485]">
                <span>海量衣橱智能拓展</span>
                <span>当前穿戴 {activeItems.length} 件</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#F7F4EF]/80">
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
                  className="rounded-xl bg-[#F7F4EF] py-2 text-[11px] font-semibold text-[#181614] transition hover:bg-[#D6B485]"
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
            <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#181614]">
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
                        ? 'bg-[#181614] text-[#F7F4EF]'
                        : 'bg-[#F3EFE8] text-[#5C564F] hover:bg-[#E7E0D5]'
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
                    <div className="mb-1 flex justify-between text-[11px] text-[#5C564F]">
                      <span>{field.label}</span>
                      <span className="font-mono font-semibold text-[#181614]">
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

              <div className="mt-3.5 border-t border-[#F1ECE3] pt-3">
                <p className="mb-1.5 text-[11px] text-[#847D74]">穿着松紧偏好</p>
                <div className="grid grid-cols-3 gap-1">
                  {FIT_PREFS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeBodyProfile({ fitPreference: p.id })}
                      className={`rounded-lg py-1.5 text-[11px] font-medium transition ${
                        bodyProfile.fitPreference === p.id
                          ? 'bg-[#C4654A] text-white'
                          : 'bg-[#F3EFE8] text-[#5C564F] hover:bg-[#E7E0D5]'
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
              <p className="text-[11px] font-semibold tracking-wider text-[#847D74] uppercase">
                当前穿搭智能尺码报告
              </p>
              {activeItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DFD8CC] p-4 text-center text-xs text-[#847D74]">
                  穿戴单品后自动生成精准尺码与部位贴合度报告
                </div>
              ) : (
                activeItems.map((item) => {
                  const rec = recommendGarmentSize(bodyProfile, item.category);
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#EAE4DA] bg-white p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#181614]">
                          {item.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-[#181614] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#D6B485]">
                          {rec.size}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-[#847D74]">
                        置信度 {rec.confidence}% · {rec.fitLabel}
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {rec.zones.map((z) => (
                          <div key={z.label} className="text-[10px]">
                            <div className="flex justify-between text-[#5C564F]">
                              <span>{z.label}</span>
                              <span
                                className={
                                  z.status === 'ideal'
                                    ? 'font-medium text-emerald-700'
                                    : 'font-medium text-[#C4654A]'
                                }
                              >
                                {z.statusLabel}
                              </span>
                            </div>
                            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAE1]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  z.status === 'ideal' ? 'bg-emerald-600' : 'bg-[#C4654A]'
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
              className="rounded-2xl border border-[#EAE4DA] bg-white p-3.5"
            >
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#181614]">
                <BookmarkPlus className="h-3.5 w-3.5 text-[#C4654A]" />
                保存当前造型至个人造型本
              </p>
              <input
                type="text"
                value={lookName}
                onChange={(e) => setLookName(e.target.value)}
                placeholder="造型名称（如：秋日法式约会）"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
              />
              <div className="mt-2 flex gap-2">
                <select
                  value={lookOccasion}
                  onChange={(e) => setLookOccasion(e.target.value)}
                  className="flex-1 rounded-xl border border-[#E6E0D6] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#2D2926]"
                >
                  <option value="日常通勤">日常通勤</option>
                  <option value="咖啡探店">咖啡探店</option>
                  <option value="周末出游">周末出游</option>
                  <option value="晚宴派对">晚宴派对</option>
                  <option value="客户提案">客户提案</option>
                </select>
                <button
                  type="submit"
                  className="rounded-xl bg-[#181614] px-3.5 py-1.5 text-xs font-semibold text-[#F7F4EF] hover:bg-[#C4654A]"
                >
                  收藏造型
                </button>
              </div>
            </form>

            {/* User Saved Looks */}
            {savedLooks.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold tracking-wider text-[#847D74] uppercase">
                  我的造型本 ({savedLooks.length})
                </p>
                {savedLooks.map((look) => (
                  <div
                    key={look.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#EAE4DA] bg-white p-3 transition hover:border-[#181614]/35"
                  >
                    <button
                      type="button"
                      onClick={() => onApplyLook(look)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-[#181614]">
                        {look.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#847D74]">
                        {look.occasion} · 点击一键换装
                      </p>
                    </button>
                    <button
                      type="button"
                      title="删除造型"
                      onClick={() => onDeleteLook(look.id)}
                      className="rounded-lg p-1.5 text-[#A49C92] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Curated Editorial Presets */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-[#847D74] uppercase">
                AI 实拍精选 Lookbook ({curatedLooks.length})
              </p>
              {curatedLooks.map((look) => (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => onApplyLook(look)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#EAE4DA] bg-white p-2.5 text-left transition hover:-translate-y-0.5 hover:border-[#B08A5A] hover:shadow-xs"
                >
                  {look.photorealisticUrl && (
                    <img
                      src={look.photorealisticUrl}
                      alt={look.name}
                      className="h-14 w-11 shrink-0 rounded-xl object-cover object-top ring-1 ring-black/8"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#181614]">{look.name}</p>
                    <p className="mt-0.5 truncate text-[10px] text-[#847D74]">{look.occasion}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F3EFE8] px-2.5 py-1 text-[10px] font-semibold text-[#B08A5A]">
                    实拍试穿
                  </span>
                </button>
              ))}
            </div>

            {/* Backup Export / Import */}
            <div className="rounded-2xl border border-[#EAE4DA] bg-[#F3EFE8] p-3.5">
              <p className="text-[11px] font-semibold text-[#2D2926]">
                离线衣橱数据备份
              </p>
              <p className="mt-0.5 text-[10px] text-[#847D74]">
                所有自传衣服与造型存于浏览器 IndexedDB，可随时打包迁移。
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="flex items-center justify-center gap-1 rounded-xl bg-white py-1.5 text-[11px] font-medium text-[#181614] shadow-2xs hover:bg-[#181614] hover:text-white"
                >
                  <Download className="h-3 w-3" />
                  导出 JSON
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="flex items-center justify-center gap-1 rounded-xl bg-white py-1.5 text-[11px] font-medium text-[#181614] shadow-2xs hover:bg-[#181614] hover:text-white"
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
