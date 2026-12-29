import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CATALOG_MANIFEST_SCHEMA,
  createSampleCatalogManifest,
  createStandardCatalogAdapter,
  fetchCatalogManifest,
  isSafeAssetUrl,
  parseCatalogManifest,
} from './catalogAdapter';

describe('catalogAdapter (fitmirror.catalog.v1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates asset URLs strictly against unsafe protocols', () => {
    expect(isSafeAssetUrl('./assets/garments/trench.png')).toBe(true);
    expect(isSafeAssetUrl('/assets/trench.png')).toBe(true);
    expect(isSafeAssetUrl('https://cdn.example.com/item.webp')).toBe(true);
    expect(isSafeAssetUrl('data:image/png;base64,iVBOR')).toBe(true);

    expect(isSafeAssetUrl('')).toBe(false);
    expect(isSafeAssetUrl('//evil.example.com/x.png')).toBe(false);
    expect(isSafeAssetUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAssetUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    expect(isSafeAssetUrl('file:///C:/secret.png')).toBe(false);
  });

  it('parses the sample manifest and strips any unintended price fields', () => {
    const sample = createSampleCatalogManifest();
    const withPriceAttempt = {
      ...sample,
      items: sample.items.map((item) => ({ ...item, priceCny: 9999 })),
    };

    const parsed = parseCatalogManifest(JSON.stringify(withPriceAttempt));
    expect(parsed.sourceName).toBe('Atelier Capsule Demo Feed');
    expect(parsed.items).toHaveLength(2);
    expect(parsed.warnings).toHaveLength(0);
    expect(parsed.items[0]?.priceCny).toBeUndefined();
    expect(parsed.items[0]?.sku).toBe('FM-EXT-001');
    expect(parsed.items[1]?.secondaryColors).toEqual(['#222D40']);
  });

  it('skips malformed or unsafe entries with warnings and deduplicates IDs', () => {
    const manifest = {
      schemaVersion: CATALOG_MANIFEST_SCHEMA,
      sourceName: 'Mixed Feed',
      items: [
        null,
        { id: '', name: 'No ID', category: 'top', imageUrl: './a.png' },
        { id: 'bad-cat', name: 'Bad Cat', category: 'furniture', imageUrl: './a.png' },
        {
          id: 'bad-url',
          name: 'XSS Item',
          category: 'top',
          imageUrl: 'javascript:alert(1)',
        },
        {
          id: 'valid-1',
          name: '极简白衬衫',
          category: 'top',
          silhouette: 'unknown-sil',
          imageUrl: 'https://cdn.example.com/shirt.png',
          dominantColor: 'not-hex',
          tags: ['不存在的风格'],
          season: '寒冬',
        },
        {
          id: 'valid-1',
          name: '重复项',
          category: 'top',
          imageUrl: './dup.png',
        },
      ],
    };

    const parsed = parseCatalogManifest(manifest);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0]?.silhouette).toBe('tee');
    expect(parsed.items[0]?.dominantColor).toBe('#CFC6B8');
    expect(parsed.items[0]?.tags).toEqual(['极简']);
    expect(parsed.items[0]?.season).toBe('四季');
    expect(parsed.warnings).toHaveLength(5);
  });

  it('rejects invalid JSON, wrong schemaVersion, or empty valid item set', () => {
    expect(() => parseCatalogManifest('{broken')).toThrow('JSON 解析失败');
    expect(() => parseCatalogManifest('null')).toThrow('JSON 对象');
    expect(() =>
      parseCatalogManifest({ schemaVersion: 'wrong.v0', items: [] })
    ).toThrow(CATALOG_MANIFEST_SCHEMA);
    expect(() =>
      parseCatalogManifest({ schemaVersion: CATALOG_MANIFEST_SCHEMA, items: [] })
    ).toThrow('缺少有效的 items');
    expect(() =>
      parseCatalogManifest({
        schemaVersion: CATALOG_MANIFEST_SCHEMA,
        items: [{ id: 'x', name: 'bad', category: 'top', imageUrl: 'javascript:void(0)' }],
      })
    ).toThrow('没有通过校验');
  });

  it('fetches and parses remote catalog manifest via adapter with auth header', async () => {
    const adapter = createStandardCatalogAdapter();
    const sampleJson = JSON.stringify(createSampleCatalogManifest());
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(sampleJson, { status: 200 }))
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }));

    const result = await adapter.loadFromUrl(
      'https://catalog.example.com/feed.json',
      'feed-token'
    );
    expect(result.items).toHaveLength(2);
    const callInit = fetchSpy.mock.calls[0]?.[1];
    expect((callInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer feed-token'
    );

    await expect(fetchCatalogManifest('   ')).rejects.toThrow('有效的 Catalog 清单地址');
    await expect(
      adapter.loadFromUrl('https://catalog.example.com/private.json')
    ).rejects.toThrow('403');
  });
});
