import { describe, expect, it, vi } from 'vitest';
import {
  checkColabHealth,
  imageUrlToBase64,
  loadSavedColabEndpoint,
  mapCategoryToVtonSlot,
  normalizeColabEndpoint,
  requestColab3DGS,
  requestColabTryOn,
  saveColabEndpoint,
} from './colabComputeClient';

describe('colabComputeClient', () => {
  it('normalizes trailing slashes, missing protocol, and persists endpoint in localStorage', () => {
    expect(normalizeColabEndpoint('demo.trycloudflare.com///')).toBe(
      'https://demo.trycloudflare.com'
    );
    expect(normalizeColabEndpoint('http://localhost:8000/')).toBe('http://localhost:8000');
    expect(normalizeColabEndpoint('   ')).toBe('');

    expect(saveColabEndpoint('abc.trycloudflare.com/')).toBe('https://abc.trycloudflare.com');
    expect(loadSavedColabEndpoint()).toBe('https://abc.trycloudflare.com');
    expect(saveColabEndpoint('')).toBe('');
    expect(loadSavedColabEndpoint()).toBe('');
  });

  it('maps wardrobe categories to VTON garment slots accurately', () => {
    expect(mapCategoryToVtonSlot('top')).toBe('upper');
    expect(mapCategoryToVtonSlot('hat')).toBe('upper');
    expect(mapCategoryToVtonSlot('bottom')).toBe('lower');
    expect(mapCategoryToVtonSlot('outerwear')).toBe('overall');
  });

  it('extracts base64 directly from data URLs and rejects failed remote fetches', async () => {
    expect(await imageUrlToBase64('data:image/png;base64,QUJD')).toBe('QUJD');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('not found', { status: 404 }));
    await expect(imageUrlToBase64('https://example.com/missing.png')).rejects.toThrow('404');
    fetchSpy.mockRestore();
  });

  it('parses /health response and handles empty/error responses', async () => {
    await expect(checkColabHealth('   ')).rejects.toThrow('请先输入');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            gpu_name: 'Tesla T4',
            vram_total_gb: 15.0,
            vram_free_gb: 11.2,
            engines: {
              segmentation: 'BiRefNet',
              vton: 'CatVTON-FP16',
              reconstruct_3dgs: 'LGM-3DGS',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));

    const status = await checkColabHealth('https://test.trycloudflare.com/');
    expect(status.ok).toBe(true);
    expect(status.gpuName).toBe('Tesla T4');
    expect(status.engines.vton).toBe('CatVTON-FP16');

    const fallbackStatus = await checkColabHealth('https://test.trycloudflare.com');
    expect(fallbackStatus.gpuName).toContain('Tesla T4');

    await expect(checkColabHealth('https://test.trycloudflare.com')).rejects.toThrow('502');
    fetchSpy.mockRestore();
  });

  it('handles try-on and both binary & base64 JSON 3DGS responses plus errors', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            result_image: 'AAAA',
            elapsed_ms: 9200,
            engine: 'CatVTON-FP16',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ result_image: 'data:image/png;base64,BBBB' }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response('OOM', { status: 500 }))
      .mockResolvedValueOnce(
        new Response(new Uint8Array(64), {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Engine': 'LGM-3DGS',
          },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            splat_base64: btoa('12345678901234567890123456789012'),
            filename: 'demo.splat',
            elapsed_ms: 12000,
            engine: 'LGM-3DGS',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response('err', { status: 500 }));

    const tryon1 = await requestColabTryOn('https://test.trycloudflare.com', {
      personImageBase64: 'PPP',
      garmentImageBase64: 'GGG',
      category: 'upper',
    });
    expect(tryon1.resultImageDataUrl).toBe('data:image/jpeg;base64,AAAA');

    const tryon2 = await requestColabTryOn('https://test.trycloudflare.com', {
      personImageBase64: 'PPP',
      garmentImageBase64: 'GGG',
      category: 'lower',
    });
    expect(tryon2.resultImageDataUrl).toBe('data:image/png;base64,BBBB');

    await expect(
      requestColabTryOn('https://test.trycloudflare.com', {
        personImageBase64: 'P',
        garmentImageBase64: 'G',
        category: 'overall',
      })
    ).rejects.toThrow('500');

    const reconBin = await requestColab3DGS('https://test.trycloudflare.com', 'AAAA');
    expect(reconBin.splatBuffer.byteLength).toBe(64);

    const reconJson = await requestColab3DGS('https://test.trycloudflare.com', 'AAAA');
    expect(reconJson.splatBuffer.byteLength).toBe(32);
    expect(reconJson.filename).toBe('demo.splat');

    await expect(requestColab3DGS('https://test.trycloudflare.com', 'AAAA')).rejects.toThrow('500');
    fetchSpy.mockRestore();
  });
});
