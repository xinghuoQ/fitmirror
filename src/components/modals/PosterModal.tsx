import { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2, Sparkles, X } from 'lucide-react';
import { generateOotdPoster, type PosterPayload } from '@/core/posterExporter';

interface PosterModalProps {
  open: boolean;
  payload: PosterPayload | null;
  onClose: () => void;
}

export function PosterModal({ open, payload, onClose }: PosterModalProps) {
  const [title, setTitle] = useState('今日高定穿搭方案书');
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !payload) return;
    let active = true;
    setLoading(true);
    generateOotdPoster({ ...payload, title })
      .then((url) => {
        if (active) setPosterUrl(url);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, payload, title]);

  if (!open || !payload) return null;

  const handleDownload = () => {
    if (!posterUrl) return;
    const link = document.createElement('a');
    link.href = posterUrl;
    link.download = `FitMirror-OOTD-${Date.now()}.png`;
    link.click();
  };

  const handleCopy = async () => {
    if (!posterUrl || !navigator.clipboard) return;
    try {
      const res = await fetch(posterUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      handleDownload();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-[#FAF8F4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EAE4DA] bg-white px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#C4654A]" />
            <h2 className="text-sm font-bold text-[#181614]">
              OOTD 商业提案海报导出 (1080 × 1440 高清 PNG)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#847D74] hover:bg-[#F3EFE8] hover:text-[#181614]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 md:grid-cols-12">
          <div className="flex items-center justify-center rounded-2xl bg-[#EAE4DA] p-4 md:col-span-7">
            {loading || !posterUrl ? (
              <div className="flex flex-col items-center gap-2 py-24 text-xs text-[#6E675E]">
                <Loader2 className="h-6 w-6 animate-spin text-[#C4654A]" />
                正在合成 1080×1440 高清杂志海报...
              </div>
            ) : (
              <img
                src={posterUrl}
                alt="OOTD 海报预览"
                className="max-h-[64vh] w-auto rounded-xl shadow-xl"
              />
            )}
          </div>

          <div className="flex flex-col justify-between gap-4 md:col-span-5">
            <div className="space-y-4">
              <label className="block text-xs">
                <span className="text-[11px] font-semibold text-[#5C564F]">
                  海报标题（支持自定义汇报主题）
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={18}
                  className="mt-1.5 w-full rounded-xl border border-[#E6E0D6] bg-white px-3 py-2 text-xs text-[#181614] focus:border-[#181614] focus:outline-none"
                />
              </label>

              <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4 text-xs text-[#5C564F] space-y-2">
                <p className="font-semibold text-[#181614]">海报自动包含内容</p>
                <ul className="space-y-1 text-[11px]">
                  <li>• 当前试衣镜高分辨率视觉合成图</li>
                  <li>• 色彩和谐度评分与主色卡提取圆点</li>
                  <li>• 每件单品缩略图、风格标签与推荐尺码</li>
                  <li>• 身高体重三维参数与穿搭美学点评</li>
                </ul>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={!posterUrl}
                onClick={handleDownload}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#181614] py-3 text-xs font-semibold text-[#F7F4EF] transition hover:bg-[#C4654A] disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                下载高清 PNG 海报
              </button>
              <button
                type="button"
                disabled={!posterUrl}
                onClick={handleCopy}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E6E0D6] bg-white py-2.5 text-xs font-semibold text-[#181614] transition hover:bg-[#F3EFE8] disabled:opacity-40"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? '已复制到剪贴板！' : '复制图片到剪贴板'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
