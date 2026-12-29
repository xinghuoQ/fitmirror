import { ExternalLink, Keyboard, Star, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: '1 – 6', desc: '快速切换衣橱 6 大品类（帽子 / 外套 / 上衣 / 下装 / 鞋履 / 配饰）' },
  { key: 'F', desc: '开启 / 退出「大屏投影演示模式」（隐藏侧栏全屏聚焦试衣镜）' },
  { key: 'R', desc: '一键随机灵感搭配整套造型' },
  { key: 'Ctrl / ⌘ + Z', desc: '撤销上一步穿搭调整' },
  { key: 'Ctrl / ⌘ + Shift + Z', desc: '重做穿搭调整' },
  { key: 'T', desc: '一键切换「塞衣角 / 自然垂坠」叠穿层级' },
  { key: 'Esc', desc: '退出大屏模式 / 自动导览 / 连穿走秀' },
  { key: '?', desc: '打开或关闭本快捷键说明' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#FAF8F4] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#C4654A]" />
            <h2 className="text-sm font-bold text-[#181614]">键盘快捷键一览</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-[#847D74] hover:bg-[#EFEAE1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {SHORTCUTS.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#EAE4DA] bg-white px-3.5 py-2.5 text-xs"
            >
              <span className="text-[#46413B]">{s.desc}</span>
              <kbd className="shrink-0 rounded-lg border border-[#DCD4C8] bg-[#F3EFE8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#181614]">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EAE4DA] pt-3.5 text-[11px] text-[#78716A]">
          <span>FitMirror Atelier · PolyForm Noncommercial 1.0.0</span>
          <a
            href="https://github.com/xinghuoQ/fitmirror"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-[#DCD4C8] bg-white px-2.5 py-1 font-semibold text-[#181614] transition hover:border-[#C4654A] hover:text-[#C4654A]"
          >
            <Star className="h-3 w-3 text-[#C4654A]" />
            GitHub
            <ExternalLink className="h-2.5 w-2.5 opacity-60" />
          </a>
        </div>
      </div>
    </div>
  );
}
