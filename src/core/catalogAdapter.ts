/**
 * FitMirror Atelier — Open-Core Catalog Feed Adapter (fitmirror.catalog.v1)
 *
 * Allows brands, personal DAMs, or external headless CMS / private bridge modules
 * to feed standardized, price-free garment manifests into FitMirror Atelier without
 * modifying core UI or wardrobe logic.
 */

import {
  CATEGORIES,
  STYLE_TAGS,
  type GarmentCategory,
  type GarmentItem,
  type GarmentSilhouette,
  type SeasonTag,
  type StyleTag,
} from '@/types/wardrobe';
import { buildAuthHeaders, normalizeEndpointUrl } from './computeProtocol';

export const CATALOG_MANIFEST_SCHEMA = 'fitmirror.catalog.v1' as const;

export interface CatalogManifestItemInput {
  id: string;
  name: string;
  category: GarmentCategory;
  silhouette?: GarmentSilhouette;
  imageUrl: string;
  dominantColor?: string;
  secondaryColors?: string[];
  tags?: StyleTag[];
  season?: SeasonTag;
  brand?: string;
  sku?: string;
  fabric?: string;
}

export interface CatalogManifestV1 {
  schemaVersion: typeof CATALOG_MANIFEST_SCHEMA;
  sourceName: string;
  updatedAt?: string;
  items: CatalogManifestItemInput[];
}

export interface ParsedCatalogResult {
  sourceName: string;
  items: GarmentItem[];
  warnings: string[];
}

export interface CatalogFeedAdapter {
  readonly id: string;
  readonly name: string;
  readonly schemaVersion: string;
  readonly description: string;
  loadFromText(rawJson: string): ParsedCatalogResult;
  loadFromUrl(
    url: string,
    authToken?: string,
    signal?: AbortSignal
  ): Promise<ParsedCatalogResult>;
}

const VALID_CATEGORIES = new Set<GarmentCategory>(CATEGORIES.map((c) => c.id));
const VALID_SILHOUETTES = new Map<GarmentCategory, Set<GarmentSilhouette>>(
  CATEGORIES.map((c) => [c.id, new Set(c.silhouettes.map((s) => s.id))])
);
const DEFAULT_SILHOUETTE: Record<GarmentCategory, GarmentSilhouette> = {
  hat: 'cap',
  outerwear: 'trench',
  top: 'tee',
  bottom: 'jeans',
  shoes: 'sneakers',
  accessory: 'bag',
};
const VALID_SEASONS = new Set<SeasonTag>(['四季', '春夏', '秋冬']);
const VALID_TAGS = new Set<StyleTag>(STYLE_TAGS);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isSafeAssetUrl(raw: string): boolean {
  const url = raw.trim();
  if (!url) return false;
  if (url.startsWith('./') || url.startsWith('../') || url.startsWith('/')) {
    return !url.startsWith('//');
  }
  if (/^https?:\/\//i.test(url)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|avif|gif);base64,/i.test(url)) return true;
  return false;
}

function sanitizeTags(raw: unknown): StyleTag[] {
  if (!Array.isArray(raw)) return ['极简'];
  const filtered = raw.filter(
    (t): t is StyleTag => typeof t === 'string' && VALID_TAGS.has(t as StyleTag)
  );
  return filtered.length > 0 ? filtered.slice(0, 4) : ['极简'];
}

function sanitizeColor(raw: unknown): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim().toUpperCase();
  }
  return '#CFC6B8';
}

export function parseCatalogManifest(rawInput: string | unknown): ParsedCatalogResult {
  let obj: unknown = rawInput;
  if (typeof rawInput === 'string') {
    try {
      obj = JSON.parse(rawInput);
    } catch {
      throw new Error('清单 JSON 解析失败，请检查语法格式');
    }
  }

  if (!obj || typeof obj !== 'object') {
    throw new Error('清单根节点必须是 JSON 对象');
  }

  const record = obj as Record<string, unknown>;
  if (record.schemaVersion !== CATALOG_MANIFEST_SCHEMA) {
    throw new Error(
      `不支持的清单协议版本，请使用 "${CATALOG_MANIFEST_SCHEMA}"`
    );
  }

  const sourceName =
    typeof record.sourceName === 'string' && record.sourceName.trim()
      ? record.sourceName.trim().slice(0, 60)
      : '外部目录清单';

  if (!Array.isArray(record.items) || record.items.length === 0) {
    throw new Error('清单中缺少有效的 items 单品数组');
  }

  const warnings: string[] = [];
  const items: GarmentItem[] = [];
  const seenIds = new Set<string>();
  const now = Date.now();

  record.items.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      warnings.push(`第 ${idx + 1} 项不是合法对象，已跳过`);
      return;
    }
    const rawItem = entry as Record<string, unknown>;
    const rawId = typeof rawItem.id === 'string' ? rawItem.id.trim() : '';
    const rawName = typeof rawItem.name === 'string' ? rawItem.name.trim() : '';
    const rawCat = rawItem.category as GarmentCategory;
    const rawUrl = typeof rawItem.imageUrl === 'string' ? rawItem.imageUrl.trim() : '';

    if (!rawId || !rawName) {
      warnings.push(`第 ${idx + 1} 项缺少 id 或 name，已跳过`);
      return;
    }
    if (seenIds.has(rawId)) {
      warnings.push(`重复单品 ID "${rawId}"，已自动去重`);
      return;
    }
    if (!VALID_CATEGORIES.has(rawCat)) {
      warnings.push(`单品 "${rawName}" 品类 "${String(rawCat)}" 无效，已跳过`);
      return;
    }
    if (!isSafeAssetUrl(rawUrl)) {
      warnings.push(`单品 "${rawName}" 的图片地址未通过安全协议校验，已跳过`);
      return;
    }

    const allowedSilhouettes = VALID_SILHOUETTES.get(rawCat);
    const rawSilhouette = rawItem.silhouette as GarmentSilhouette | undefined;
    const silhouette =
      rawSilhouette && allowedSilhouettes?.has(rawSilhouette)
        ? rawSilhouette
        : DEFAULT_SILHOUETTE[rawCat];

    const rawSeason = rawItem.season as SeasonTag | undefined;
    const season: SeasonTag =
      rawSeason && VALID_SEASONS.has(rawSeason) ? rawSeason : '四季';

    const secondaryColors = Array.isArray(rawItem.secondaryColors)
      ? rawItem.secondaryColors
          .filter((c): c is string => typeof c === 'string' && HEX_COLOR_RE.test(c.trim()))
          .map((c) => c.trim().toUpperCase())
          .slice(0, 4)
      : undefined;

    seenIds.add(rawId);

    // Note: Intentionally omits any price fields so Open-Core public UI stays strictly price-free.
    items.push({
      id: rawId.slice(0, 80),
      name: rawName.slice(0, 60),
      category: rawCat,
      silhouette,
      imageUrl: rawUrl,
      dominantColor: sanitizeColor(rawItem.dominantColor),
      ...(secondaryColors && secondaryColors.length > 0 ? { secondaryColors } : {}),
      tags: sanitizeTags(rawItem.tags),
      season,
      isBuiltin: false,
      createdAt: now + idx,
      ...(typeof rawItem.brand === 'string' && rawItem.brand.trim()
        ? { brand: rawItem.brand.trim().slice(0, 40) }
        : {}),
      ...(typeof rawItem.sku === 'string' && rawItem.sku.trim()
        ? { sku: rawItem.sku.trim().slice(0, 40) }
        : {}),
      ...(typeof rawItem.fabric === 'string' && rawItem.fabric.trim()
        ? { fabric: rawItem.fabric.trim().slice(0, 80) }
        : {}),
    });
  });

  if (items.length === 0) {
    throw new Error('清单内没有通过校验的有效单品');
  }

  return { sourceName, items, warnings };
}

export async function fetchCatalogManifest(
  rawUrl: string,
  authToken?: string,
  signal?: AbortSignal
): Promise<ParsedCatalogResult> {
  const url = normalizeEndpointUrl(rawUrl);
  if (!url) {
    throw new Error('请输入有效的 Catalog 清单地址');
  }

  const resp = await fetch(url, {
    method: 'GET',
    headers: buildAuthHeaders(authToken, { Accept: 'application/json' }),
    signal,
  });
  if (!resp.ok) {
    throw new Error(`拉取目录清单失败 (HTTP ${resp.status})`);
  }
  const text = await resp.text();
  return parseCatalogManifest(text);
}

export function createSampleCatalogManifest(): CatalogManifestV1 {
  return {
    schemaVersion: CATALOG_MANIFEST_SCHEMA,
    sourceName: 'Atelier Capsule Demo Feed',
    updatedAt: '2026-12-29T00:00:00Z',
    items: [
      {
        id: 'ext-capsule-trench-01',
        name: '沙丘廓形防风长风衣',
        category: 'outerwear',
        silhouette: 'trench',
        imageUrl: './assets/garments/outer-trench-khaki.png',
        dominantColor: '#C5B091',
        tags: ['法式', '通勤'],
        season: '秋冬',
        brand: 'Open-Core Feed',
        sku: 'FM-EXT-001',
        fabric: '高密斜纹防泼水棉混纺',
      },
      {
        id: 'ext-capsule-knit-02',
        name: '海魂条纹针织长袖',
        category: 'top',
        silhouette: 'longsleeve',
        imageUrl: './assets/garments/top-stripe-mariniere.png',
        dominantColor: '#ECE7DE',
        secondaryColors: ['#222D40'],
        tags: ['法式', '极简'],
        season: '四季',
        brand: 'Open-Core Feed',
        sku: 'FM-EXT-002',
        fabric: '精梳长绒棉针织',
      },
    ],
  };
}

export function createStandardCatalogAdapter(): CatalogFeedAdapter {
  return {
    id: 'standard-catalog-v1',
    name: 'Open-Core 目录清单适配器 v1',
    schemaVersion: CATALOG_MANIFEST_SCHEMA,
    description:
      '解析并安全校验标准 fitmirror.catalog.v1 JSON 清单（支持本地粘贴/文件导入或远程 HTTPS 目录流）。',
    loadFromText: (rawJson) => parseCatalogManifest(rawJson),
    loadFromUrl: (url, authToken, signal) =>
      fetchCatalogManifest(url, authToken, signal),
  };
}
