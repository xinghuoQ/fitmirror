import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  FolderUp,
  Globe,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  CATALOG_MANIFEST_SCHEMA,
  createSampleCatalogManifest,
  fetchCatalogManifest,
  parseCatalogManifest,
  type ParsedCatalogResult,
} from '@/core/catalogAdapter';
import type { GarmentItem } from '@/types/wardrobe';

interface CatalogFeedImporterProps {
  onImportCatalog: (items: GarmentItem[], sourceName: string) => void;
}

type FeedSourceMode = 'json' | 'url';

export function CatalogFeedImporter({ onImportCatalog }: CatalogFeedImporterProps) {
  const [mode, setMode] = useState<FeedSourceMode>('json');
  const [jsonText, setJsonText] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedCatalogResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLoadSample = () => {
    const sampleStr = JSON.stringify(createSampleCatalogManifest(), null, 2);
    setMode('json');
    setJsonText(sampleStr);
    setError(null);
    setPreview(parseCatalogManifest(sampleStr));
  };

  const handleFilePicked = async (file: File) => {
    try {
      const text = await file.text();
      setMode('json');
      setJsonText(text);
      setError(null);
      setPreview(parseCatalogManifest(text));
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : '读取 JSON 清单文件失败');
    }
  };

  const handleValidate = async () => {
    setError(null);
    setPreview(null);
    if (mode === 'json') {
      try {
        setPreview(parseCatalogManifest(jsonText));
      } catch (err) {
        setError(err instanceof Error ? err.message : '清单校验失败');
      }
      return;
    }

    setLoading(true);
    try {
      const parsed = await fetchCatalogManifest(feedUrl);
      setPreview(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : '拉取远程清单失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCommitImport = () => {
    if (!preview || preview.items.length === 0) return;
    onImportCatalog(preview.items, preview.sourceName);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#D6B485]/25 bg-[#1B1815] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#F4EFE6]">
            <FileJson className="h-4 w-4 text-[#D6B485]" />
            在线验证并导入 Catalog Feed ({CATALOG_MANIFEST_SCHEMA})
          </p>
          <p className="mt-0.5 text-[11px] text-[#A49B90]">
            无侵入接入外部衣橱清单，自动校验协议安全并去重挂入「今日试衣架」（纯款式档案，零标价）。
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleLoadSample}
            className="flex items-center gap-1 rounded-full border border-[#D6B485]/35 bg-[#D6B485]/12 px-2.5 py-1 text-[11px] font-semibold text-[#D6B485] transition hover:bg-[#D6B485] hover:text-[#121110]"
          >
            <Sparkles className="h-3 w-3" />
            载入示例清单
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-medium text-[#E7DEC8] transition hover:border-[#D6B485]"
          >
            <FolderUp className="h-3 w-3" />
            本地 .json
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFilePicked(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center gap-1 rounded-xl bg-black/35 p-1 text-[11px]">
        <button
          type="button"
          onClick={() => setMode('json')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition ${
            mode === 'json'
              ? 'bg-[#D6B485] text-[#121110]'
              : 'text-[#A49B90] hover:text-[#F4EFE6]'
          }`}
        >
          <FileJson className="h-3.5 w-3.5" />
          粘贴 JSON 清单
        </button>
        <button
          type="button"
          onClick={() => setMode('url')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition ${
            mode === 'url'
              ? 'bg-[#D6B485] text-[#121110]'
              : 'text-[#A49B90] hover:text-[#F4EFE6]'
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          远程 HTTPS 清单地址
        </button>
      </div>

      {mode === 'json' ? (
        <textarea
          rows={5}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          placeholder='{"schemaVersion": "fitmirror.catalog.v1", "sourceName": "My Capsule", "items": [...]}'
          className="atelier-scroll w-full rounded-xl border border-white/12 bg-[#0F0E0D] p-3 font-mono text-[11px] text-[#E7DEC8] placeholder:text-[#6E675E] focus:border-[#D6B485] focus:outline-none"
        />
      ) : (
        <input
          type="text"
          value={feedUrl}
          onChange={(e) => setFeedUrl(e.target.value)}
          placeholder="https://example.com/fitmirror-catalog.v1.json"
          className="w-full rounded-xl border border-white/12 bg-[#0F0E0D] px-3 py-2.5 font-mono text-xs text-[#F4EFE6] placeholder:text-[#6E675E] focus:border-[#D6B485] focus:outline-none"
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={loading || (mode === 'json' ? !jsonText.trim() : !feedUrl.trim())}
          onClick={() => void handleValidate()}
          className="flex items-center gap-1.5 rounded-xl border border-[#D6B485]/40 bg-[#D6B485]/12 px-3.5 py-2 text-xs font-semibold text-[#D6B485] transition hover:bg-[#D6B485] hover:text-[#121110] disabled:opacity-40"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              拉取并校验中...
            </>
          ) : (
            '校验清单 Schema'
          )}
        </button>

        {preview && (
          <button
            type="button"
            onClick={handleCommitImport}
            className="flex items-center gap-1.5 rounded-xl bg-[#C4654A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#D87458]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            导入 {preview.items.length} 件单品至衣橱
          </button>
        )}
      </div>

      {error && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
          {error}
        </p>
      )}

      {preview && (
        <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 text-[11px]">
          <p className="font-semibold text-emerald-300">
            校验通过 · 来源「{preview.sourceName}」· 共 {preview.items.length} 件有效单品
          </p>
          <div className="flex flex-wrap gap-1.5">
            {preview.items.slice(0, 6).map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/35 px-2.5 py-0.5 text-[10px] text-[#E7DEC8]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.dominantColor }}
                />
                {item.name}
                {item.sku ? <span className="font-mono text-[#A49B90]">({item.sku})</span> : null}
              </span>
            ))}
          </div>
          {preview.warnings.length > 0 && (
            <div className="flex items-start gap-1.5 pt-1 text-[10px] text-amber-300/90">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>已自动过滤 {preview.warnings.length} 条异常字段：{preview.warnings[0]}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
