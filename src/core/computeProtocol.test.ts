import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COMPUTE_PROTOCOL_VERSION,
  buildAuthHeaders,
  createColabOpenAdapter,
  createStandardHttpAdapter,
  loadSavedComputeProfile,
  normalizeEndpointUrl,
  parseCapabilitiesPayload,
  saveComputeProfile,
} from './computeProtocol';

describe('computeProtocol (Open-Core v1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('normalizes valid http(s) endpoints and blocks unsafe URL schemes', () => {
    expect(normalizeEndpointUrl('api.example.com///')).toBe('https://api.example.com');
    expect(normalizeEndpointUrl('http://localhost:8000/')).toBe('http://localhost:8000');
    expect(normalizeEndpointUrl('localhost:8000')).toBe('http://localhost:8000');
    expect(normalizeEndpointUrl('gateway.local:8443')).toBe('https://gateway.local:8443');
    expect(normalizeEndpointUrl('   ')).toBe('');

    expect(() => normalizeEndpointUrl('javascript:alert(1)')).toThrow('http:// 或 https://');
    expect(() => normalizeEndpointUrl('file:///etc/passwd')).toThrow('http:// 或 https://');
    expect(() => normalizeEndpointUrl('ftp://example.com')).toThrow('http:// 或 https://');
  });

  it('builds immutable auth headers only when token is present', () => {
    const base = { Accept: 'application/json' };
    const noToken = buildAuthHeaders('   ', base);
    expect(noToken).toEqual({ Accept: 'application/json' });
    expect(noToken).not.toBe(base);

    const withToken = buildAuthHeaders('  secret-token-123  ', base);
    expect(withToken).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer secret-token-123',
    });
    expect(base).toEqual({ Accept: 'application/json' });
  });

  it('persists providerId and endpoint without ever storing auth tokens', () => {
    saveComputeProfile({
      providerId: 'standard-http-v1',
      endpoint: 'gpu.example.com/',
    });
    expect(loadSavedComputeProfile()).toEqual({
      providerId: 'standard-http-v1',
      endpoint: 'https://gpu.example.com',
    });

    // Clearing removes both v1 and legacy keys
    saveComputeProfile({ providerId: 'standard-http-v1', endpoint: '' });
    expect(loadSavedComputeProfile()).toEqual({
      providerId: 'colab-t4-open',
      endpoint: '',
    });

    // Legacy key migration fallback
    window.localStorage.setItem('fitmirror_colab_endpoint_v1', 'legacy.trycloudflare.com');
    expect(loadSavedComputeProfile()).toEqual({
      providerId: 'colab-t4-open',
      endpoint: 'https://legacy.trycloudflare.com',
    });
  });

  it('parses both Open-Core /v1/capabilities and legacy /health payloads', () => {
    const full = parseCapabilitiesPayload(
      {
        protocol_version: COMPUTE_PROTOCOL_VERSION,
        provider_name: 'Private Studio GPU',
        gpu_name: 'RTX 4090',
        vram_total_gb: 24,
        vram_free_gb: 19.5,
        capabilities: {
          tryon: true,
          reconstruct3dgs: false,
          segment: true,
          video360: true,
        },
        engines: {
          segmentation: 'BiRefNet-HD',
          vton: 'StudioVTON-v2',
          reconstruct_3dgs: 'gsplat-lite',
          video_360: 'SpinNet-360',
        },
      },
      { providerId: 'standard-http-v1', providerName: 'Fallback', latencyMs: 42.6 }
    );

    expect(full.ok).toBe(true);
    expect(full.providerName).toBe('Private Studio GPU');
    expect(full.gpuName).toBe('RTX 4090');
    expect(full.capabilities).toEqual({
      tryon: true,
      reconstruct3dgs: false,
      segment: true,
      video360: true,
    });
    expect(full.engines.video360).toBe('SpinNet-360');
    expect(full.latencyMs).toBe(43);

    const minimal = parseCapabilitiesPayload(
      {},
      { providerId: 'colab-t4-open', providerName: 'Colab T4', latencyMs: -5 }
    );
    expect(minimal.capabilities.tryon).toBe(true);
    expect(minimal.capabilities.video360).toBe(false);
    expect(minimal.latencyMs).toBe(0);
  });

  it('negotiates /v1/capabilities with fallback to /health and forwards Bearer token', async () => {
    const adapter = createStandardHttpAdapter();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('not found', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            gpu_name: 'A10G',
            vram_total_gb: 24,
            vram_free_gb: 20,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            result_image: 'CUTOUT_B64',
            elapsed_ms: 480,
            engine: 'BiRefNet-HD',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const health = await adapter.checkHealth({
      providerId: adapter.id,
      endpoint: 'https://gpu.internal.example',
      authToken: 'tok-abc',
      timeoutMs: 5000,
    });
    expect(health.gpuName).toBe('A10G');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const firstCallInit = fetchSpy.mock.calls[0]?.[1];
    expect((firstCallInit?.headers as Record<string, string>).Authorization).toBe(
      'Bearer tok-abc'
    );

    const seg = await adapter.runSegment!(
      {
        providerId: adapter.id,
        endpoint: 'https://gpu.internal.example',
        authToken: 'tok-abc',
      },
      { imageBase64: 'IMG' }
    );
    expect(seg.cutoutImageDataUrl).toBe('data:image/png;base64,CUTOUT_B64');
    expect(seg.engine).toBe('BiRefNet-HD');
  });

  it('handles segment error and empty endpoint cleanly across adapters', async () => {
    const std = createStandardHttpAdapter();
    const colab = createColabOpenAdapter();

    await expect(
      colab.runTryOn(
        { providerId: colab.id, endpoint: '' },
        { personImageBase64: 'A', garmentImageBase64: 'B', category: 'upper' }
      )
    ).rejects.toThrow('请先输入');

    await expect(
      colab.runReconstruct3DGS({ providerId: colab.id, endpoint: '' }, { imageBase64: 'A' })
    ).rejects.toThrow('请先输入');

    await expect(
      std.runSegment!({ providerId: std.id, endpoint: '' }, { imageBase64: 'A' })
    ).rejects.toThrow('请先输入');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('unauthorized', { status: 401 })
    );
    await expect(
      std.runSegment!(
        { providerId: std.id, endpoint: 'https://gpu.example.com' },
        { imageBase64: 'A' }
      )
    ).rejects.toThrow('401');
  });
});
