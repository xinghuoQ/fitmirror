import {
  ArrowLeftRight,
  BarChart3,
  Box,
  Camera,
  Cpu,
  Eraser,
  HelpCircle,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  Redo2,
  Sparkles,
  Square,
  Sun,
  Undo2,
} from 'lucide-react';
import type { MirrorMode } from '@/types/wardrobe';
import type { StudioThemeMode } from '@/hooks/useWardrobeWorkspace';

interface StudioHeaderProps {
  focusMode: boolean;
  mirrorMode: MirrorMode;
  studioTheme: StudioThemeMode;
  colabConnected: boolean;
  pitchActive: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSwitchMode: (mode: MirrorMode) => void;
  onToggleFocus: () => void;
  onToggleTheme: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearOutfit: () => void;
  onOpenCompute: () => void;
  onOpenMatrix: () => void;
  onOpenExecutive: () => void;
  onTogglePitch: () => void;
  onOpenPoster: () => void;
  onOpenShortcuts: () => void;
}

const MODE_TABS: { id: MirrorMode; label: string; icon: typeof Sparkles }[] = [
  { id: 'editorial', label: 'AI 360° 试衣镜', icon: Sparkles },
  { id: 'fit3d', label: '3DGS & 量体', icon: Box },
  { id: 'compare', label: 'AB 对比镜', icon: ArrowLeftRight },
  { id: 'flatlay', label: 'OOTD 展板', icon: LayoutGrid },
];

export function StudioHeader({
  focusMode,
  mirrorMode,
  studioTheme,
  colabConnected,
  pitchActive,
  canUndo,
  canRedo,
  onSwitchMode,
  onToggleFocus,
  onToggleTheme,
  onUndo,
  onRedo,
  onClearOutfit,
  onOpenCompute,
  onOpenMatrix,
  onOpenExecutive,
  onTogglePitch,
  onOpenPoster,
  onOpenShortcuts,
}: StudioHeaderProps) {
  if (focusMode) {
    return (
      <header className="studio-header z-30 flex h-11 shrink-0 items-center justify-between gap-2 border-b px-4">
        <div className="flex shrink-0 items-center gap-2">
          <span className="whitespace-nowrap font-serif text-sm font-bold tracking-[0.18em] text-[#D6B485]">
            FITMIRROR ATELIER
          </span>
          <span className="studio-text-muted hidden whitespace-nowrap text-[10px] tracking-widest uppercase sm:inline">
            · CINEMA PROJECTION MODE
          </span>
        </div>

        <div className="studio-soft studio-border flex shrink-0 items-center gap-0.5 rounded-full border p-0.5">
          {MODE_TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mirrorMode === id}
              onClick={() => onSwitchMode(id)}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                mirrorMode === id
                  ? 'bg-[#D6B485] text-[#121110]'
                  : 'bg-transparent studio-text-muted hover:opacity-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={studioTheme === 'obsidian' ? '切换至高定象牙主题' : '切换至暗夜画廊主题'}
            className="studio-card studio-text rounded-full border p-1.5 transition hover:border-[#D6B485]"
          >
            {studioTheme === 'obsidian' ? (
              <Sun className="h-3.5 w-3.5 text-[#D6B485]" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleFocus}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#C4654A] px-3 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
          >
            <Minimize2 className="h-3 w-3" />
            退出大屏 (Esc)
          </button>
        </div>
      </header>
    );
  }

  return (
    <header className="studio-header z-30 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-4">
      {/* Brand Identity */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D6B485]/40 bg-[#121110] text-[#D6B485] shadow-xs">
          <span className="font-serif text-sm font-bold tracking-wider">FM</span>
        </div>
        <div className="flex items-baseline gap-2">
          <h1 className="studio-text whitespace-nowrap font-serif text-base font-semibold tracking-wide xl:text-lg">
            FitMirror Atelier
          </h1>
          <span className="hidden whitespace-nowrap rounded-full border border-[#D6B485]/35 bg-[#D6B485]/12 px-2 py-0.5 text-[9px] font-semibold tracking-[0.16em] text-[#D6B485] uppercase xl:inline-block">
            V7 · 3DGS
          </span>
        </div>
      </div>

      {/* Center 4-Mode Mirror Switcher */}
      <nav
        aria-label="试衣镜视图切换"
        className="studio-soft studio-border flex shrink-0 items-center gap-0.5 rounded-full border p-0.5"
      >
        {MODE_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mirrorMode === id}
            onClick={() => onSwitchMode(id)}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors xl:px-3 ${
              mirrorMode === id
                ? 'studio-btn-primary shadow-xs'
                : 'bg-transparent studio-text-muted hover:opacity-100'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">{label}</span>
          </button>
        ))}
      </nav>

      {/* Right Action Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="studio-soft studio-border hidden items-center gap-0.5 rounded-full border p-0.5 2xl:flex">
          <button
            type="button"
            title="撤销 (Ctrl+Z)"
            disabled={!canUndo}
            onClick={onUndo}
            className="studio-text-muted rounded-full p-1.5 hover:opacity-100 disabled:opacity-25"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="重做 (Ctrl+Shift+Z)"
            disabled={!canRedo}
            onClick={onRedo}
            className="studio-text-muted rounded-full p-1.5 hover:opacity-100 disabled:opacity-25"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="清空当前穿搭"
            onClick={onClearOutfit}
            className="studio-text-muted rounded-full p-1.5 hover:text-red-500"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCompute}
          title="零成本 Colab T4 算力接入"
          className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold transition xl:px-3 ${
            colabConnected
              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
              : 'border-[#D6B485]/40 bg-[#D6B485]/12 text-[#D6B485] hover:bg-[#D6B485] hover:text-[#121110]'
          }`}
        >
          <Cpu className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden xl:inline">
            {colabConnected ? 'T4 已连接' : 'Colab 算力'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenMatrix}
          className="studio-card studio-text hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:border-[#D6B485] lg:flex"
        >
          <Layers className="h-3.5 w-3.5 text-[#C4654A]" />
          批量组套
        </button>

        <button
          type="button"
          onClick={onOpenExecutive}
          title="平台能力概览与实时遥测"
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#D6B485]/40 bg-[#D6B485]/12 px-2.5 py-1.5 text-xs font-semibold text-[#D6B485] transition hover:bg-[#D6B485] hover:text-[#121110] xl:px-3"
        >
          <BarChart3 className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden xl:inline">能力概览</span>
        </button>

        <button
          type="button"
          onClick={onTogglePitch}
          className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition lg:flex ${
            pitchActive
              ? 'bg-[#C4654A] text-white'
              : 'studio-card studio-text border hover:border-[#D6B485]'
          }`}
        >
          {pitchActive ? (
            <>
              <Square className="h-3 w-3 fill-current" />
              停止导览
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current text-[#C4654A]" />
              自动导览
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenPoster}
          title="导出高清 OOTD 提案海报"
          className="studio-btn-primary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:px-3"
        >
          <Camera className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden xl:inline">导出海报</span>
        </button>

        <button
          type="button"
          title="大屏投影演示模式 (快捷键 F)"
          onClick={onToggleFocus}
          className="studio-card studio-text hidden shrink-0 items-center rounded-full border p-1.5 transition hover:border-[#D6B485] md:inline-flex"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          title={studioTheme === 'obsidian' ? '切换至高定象牙主题' : '切换至暗夜画廊主题'}
          onClick={onToggleTheme}
          className="studio-card studio-text shrink-0 rounded-full border p-1.5 transition hover:border-[#D6B485]"
        >
          {studioTheme === 'obsidian' ? (
            <Sun className="h-3.5 w-3.5 text-[#D6B485]" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          title="键盘快捷键 (?)"
          onClick={onOpenShortcuts}
          className="studio-text-muted hidden shrink-0 rounded-full p-1.5 hover:opacity-100 xl:inline-flex"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
