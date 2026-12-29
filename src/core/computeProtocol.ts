/**
 * FitMirror Atelier — Open-Core Compute Protocol v1
 *
 * Public standard contract decoupling the open-source frontend workspace from any
 * specific inference backend (free Google Colab T4, local workstation GPU, or an
 * external self-hosted / private gateway implementing `fitmirror.compute.v1`).
 *
 * Security & privacy guarantees:
 * - Endpoint URLs are restricted strictly to http(s) schemes.
 * - Optional Bearer auth tokens live in runtime memory only and are NEVER written
 *   to localStorage or exported in JSON workspace backups.
 */

export const COMPUTE_PROTOCOL_VERSION = 'fitmirror.compute.v1' as const;

export type ComputeProviderKind =
  | 'local'
  | 'colab-open'
  | 'standard-http-v1'
  | 'custom';

export type VtonGarmentSlot = 'upper' | 'lower' | 'overall';

export interface ComputeCapabilities {
  tryon: boolean;
  reconstruct3dgs: boolean;
  segment: boolean;
  video360: boolean;
}

export interface ComputeEngineManifest {
  segmentation: string;
  vton: string;
  reconstruct3dgs: string;
  video360?: string;
}

export interface ComputeHealthReport {
  ok: boolean;
  protocolVersion: string;
  providerId: string;
  providerName: string;
  gpuName: string;
  vramTotalGb: number;
  vramFreeGb: number;
  capabilities: ComputeCapabilities;
  engines: ComputeEngineManifest;
  latencyMs: number;
}

export interface ComputeConnectionConfig {
  providerId: string;
  endpoint: string;
  /** Session-only Bearer token; never persisted to disk/localStorage/backups */
  authToken?: string;
  timeoutMs?: number;
}

export interface TryOnRequest {
  personImageBase64: string;
  garmentImageBase64: string;
  category: VtonGarmentSlot;
  steps?: number;
  guidance?: number;
}

export interface TryOnResult {
  resultImageDataUrl: string;
  elapsedMs: number;
  engine: string;
}

export interface Reconstruct3DGSRequest {
  imageBase64: string;
  format?: 'splat' | 'ply';
}

export interface Reconstruct3DGSResult {
  splatBuffer: ArrayBuffer;
  filename: string;
  elapsedMs: number;
  engine: string;
}

export interface SegmentRequest {
  imageBase64: string;
}

export interface SegmentResult {
  cutoutImageDataUrl: string;
  elapsedMs: number;
  engine: string;
}

export interface ComputeProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly kind: ComputeProviderKind;
  readonly protocolVersion: string;
  readonly description: string;
  readonly supportsAuth: boolean;
  checkHealth(
    config: ComputeConnectionConfig,
    signal?: AbortSignal
  ): Promise<ComputeHealthReport>;
  runTryOn(
    config: ComputeConnectionConfig,
    request: TryOnRequest,
    signal?: AbortSignal
  ): Promise<TryOnResult>;
  runReconstruct3DGS(
    config: ComputeConnectionConfig,
    request: Reconstruct3DGSRequest,
    signal?: AbortSignal
  ): Promise<Reconstruct3DGSResult>;
  runSegment?(
    config: ComputeConnectionConfig,
    request: SegmentRequest,
    signal?: AbortSignal
  ): Promise<SegmentResult>;
}

export interface SavedComputeProfile {
  providerId: string;
  endpoint: string;
}

const ENDPOINT_STORAGE_KEY = 'fitmirror_colab_endpoint_v1';
const PROFILE_STORAGE_KEY = 'fitmirror_compute_profile_v1';

const DEFAULT_CAPABILITIES: ComputeCapabilities = {
  tryon: true,
  reconstruct3dgs: true,
  segment: true,
  video360: false,
};

export function normalizeEndpointUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  // Reject dangerous or unsupported explicit schemes (javascript:, file:, data:, etc.)
  const explicitScheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(trimmed);
  const colonScheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (explicitScheme) {
    const scheme = explicitScheme[1]!.toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      throw new Error('仅支持 http:// 或 https:// 协议的算力节点地址');
    }
    return trimmed;
  }
  if (colonScheme) {
    const prefix = colonScheme[1]!.toLowerCase();
    // Allow host:port such as localhost:8000, reject schemes like javascript:alert(1)
    const afterColon = trimmed.slice(prefix.length + 1);
    if (!/^\d+(\/.*)?$/.test(afterColon)) {
      throw new Error('仅支持 http:// 或 https:// 协议的算力节点地址');
    }
    const defaultScheme =
      prefix === 'localhost' || prefix === '127' ? 'http' : 'https';
    return `${defaultScheme}://${trimmed}`;
  }

  return `https://${trimmed}`;
}

export function buildAuthHeaders(
  authToken?: string,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const cleaned = authToken?.trim();
  if (cleaned) {
    headers.Authorization = `Bearer ${cleaned}`;
  }
  return headers;
}

export function loadSavedComputeProfile(): SavedComputeProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedComputeProfile>;
      const endpoint = parsed.endpoint ? normalizeEndpointUrl(parsed.endpoint) : '';
      return {
        providerId:
          typeof parsed.providerId === 'string' && parsed.providerId.trim()
            ? parsed.providerId.trim()
            : 'colab-t4-open',
        endpoint,
      };
    }
    const legacy = window.localStorage.getItem(ENDPOINT_STORAGE_KEY) ?? '';
    return {
      providerId: 'colab-t4-open',
      endpoint: legacy ? normalizeEndpointUrl(legacy) : '',
    };
  } catch {
    return { providerId: 'colab-t4-open', endpoint: '' };
  }
}

export function saveComputeProfile(profile: SavedComputeProfile): SavedComputeProfile {
  const normalizedEndpoint = profile.endpoint ? normalizeEndpointUrl(profile.endpoint) : '';
  const safeProfile: SavedComputeProfile = {
    providerId: profile.providerId.trim() || 'colab-t4-open',
    endpoint: normalizedEndpoint,
  };
  try {
    if (safeProfile.endpoint) {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(safeProfile));
      window.localStorage.setItem(ENDPOINT_STORAGE_KEY, safeProfile.endpoint);
    } else {
      window.localStorage.removeItem(PROFILE_STORAGE_KEY);
      window.localStorage.removeItem(ENDPOINT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or SSR errors
  }
  return safeProfile;
}

interface RawHealthPayload {
  protocol_version?: string;
  provider_name?: string;
  gpu_name?: string;
  vram_total_gb?: number;
  vram_free_gb?: number;
  capabilities?: Partial<Record<keyof ComputeCapabilities, boolean>>;
  engines?: {
    segmentation?: string;
    vton?: string;
    reconstruct_3dgs?: string;
    video_360?: string;
  };
}

export function parseCapabilitiesPayload(
  raw: RawHealthPayload,
  meta: { providerId: string; providerName: string; latencyMs: number }
): ComputeHealthReport {
  const engines: ComputeEngineManifest = {
    segmentation: raw.engines?.segmentation ?? 'BiRefNet',
    vton: raw.engines?.vton ?? 'CatVTON-FP16',
    reconstruct3dgs: raw.engines?.reconstruct_3dgs ?? 'LGM-3DGS',
    ...(raw.engines?.video_360 ? { video360: raw.engines.video_360 } : {}),
  };

  const capabilities: ComputeCapabilities = {
    tryon: raw.capabilities?.tryon ?? DEFAULT_CAPABILITIES.tryon,
    reconstruct3dgs:
      raw.capabilities?.reconstruct3dgs ?? DEFAULT_CAPABILITIES.reconstruct3dgs,
    segment: raw.capabilities?.segment ?? DEFAULT_CAPABILITIES.segment,
    video360: raw.capabilities?.video360 ?? Boolean(raw.engines?.video_360),
  };

  return {
    ok: true,
    protocolVersion: raw.protocol_version ?? COMPUTE_PROTOCOL_VERSION,
    providerId: meta.providerId,
    providerName: raw.provider_name ?? meta.providerName,
    gpuName: raw.gpu_name ?? 'Tesla T4 (16GB)',
    vramTotalGb: Number(raw.vram_total_gb ?? 15.0),
    vramFreeGb: Number(raw.vram_free_gb ?? 12.0),
    capabilities,
    engines,
    latencyMs: Math.max(0, Math.round(meta.latencyMs)),
  };
}

function combineSignalWithTimeout(
  signal?: AbortSignal,
  timeoutMs?: number
): { signal?: AbortSignal; cleanup: () => void } {
  if (!timeoutMs || timeoutMs <= 0) {
    return { signal, cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  return {
    signal: controller.signal,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
  };
}

async function probeEndpointHealth(
  config: ComputeConnectionConfig,
  meta: { providerId: string; providerName: string; tryV1First: boolean },
  signal?: AbortSignal
): Promise<ComputeHealthReport> {
  const base = normalizeEndpointUrl(config.endpoint);
  if (!base) {
    throw new Error('请先输入算力节点地址');
  }

  const headers = buildAuthHeaders(config.authToken, { Accept: 'application/json' });
  const { signal: effectiveSignal, cleanup } = combineSignalWithTimeout(
    signal,
    config.timeoutMs
  );

  try {
    const t0 = performance.now();
    let resp: Response;
    if (meta.tryV1First) {
      const capResp = await fetch(`${base}/v1/capabilities`, {
        method: 'GET',
        headers,
        signal: effectiveSignal,
      });
      if (capResp.status === 404) {
        resp = await fetch(`${base}/health`, {
          method: 'GET',
          headers,
          signal: effectiveSignal,
        });
      } else {
        resp = capResp;
      }
    } else {
      resp = await fetch(`${base}/health`, {
        method: 'GET',
        headers,
        signal: effectiveSignal,
      });
    }

    if (!resp.ok) {
      throw new Error(`算力节点响应异常 (HTTP ${resp.status})`);
    }

    const data = (await resp.json()) as RawHealthPayload;
    return parseCapabilitiesPayload(data, {
      providerId: meta.providerId,
      providerName: meta.providerName,
      latencyMs: performance.now() - t0,
    });
  } finally {
    cleanup();
  }
}

async function postTryOn(
  config: ComputeConnectionConfig,
  request: TryOnRequest,
  signal?: AbortSignal
): Promise<TryOnResult> {
  const base = normalizeEndpointUrl(config.endpoint);
  if (!base) {
    throw new Error('请先输入算力节点地址');
  }

  const { signal: effectiveSignal, cleanup } = combineSignalWithTimeout(
    signal,
    config.timeoutMs
  );

  try {
    const resp = await fetch(`${base}/api/v1/tryon`, {
      method: 'POST',
      headers: buildAuthHeaders(config.authToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        person_image: request.personImageBase64,
        garment_image: request.garmentImageBase64,
        category: request.category,
        steps: request.steps ?? 28,
        guidance: request.guidance ?? 2.5,
      }),
      signal: effectiveSignal,
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`试穿推理失败 (HTTP ${resp.status}) ${errText.slice(0, 120)}`);
    }
    const data = (await resp.json()) as {
      result_image: string;
      elapsed_ms?: number;
      engine?: string;
    };
    const dataUrl = data.result_image.startsWith('data:')
      ? data.result_image
      : `data:image/jpeg;base64,${data.result_image}`;
    return {
      resultImageDataUrl: dataUrl,
      elapsedMs: Number(data.elapsed_ms ?? 0),
      engine: data.engine ?? 'CatVTON-FP16',
    };
  } finally {
    cleanup();
  }
}

async function postReconstruct3DGS(
  config: ComputeConnectionConfig,
  request: Reconstruct3DGSRequest,
  signal?: AbortSignal
): Promise<Reconstruct3DGSResult> {
  const base = normalizeEndpointUrl(config.endpoint);
  if (!base) {
    throw new Error('请先输入算力节点地址');
  }

  const { signal: effectiveSignal, cleanup } = combineSignalWithTimeout(
    signal,
    config.timeoutMs
  );

  try {
    const t0 = performance.now();
    const resp = await fetch(`${base}/api/v1/reconstruct-3dgs`, {
      method: 'POST',
      headers: buildAuthHeaders(config.authToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        image: request.imageBase64,
        ...(request.format ? { format: request.format } : {}),
      }),
      signal: effectiveSignal,
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`3DGS 重建失败 (HTTP ${resp.status}) ${errText.slice(0, 120)}`);
    }
    const contentType = resp.headers.get('content-type') ?? '';
    if (contentType.includes('application/octet-stream')) {
      const buf = await resp.arrayBuffer();
      return {
        splatBuffer: buf,
        filename: 'tryon-3dgs.splat',
        elapsedMs: Math.round(performance.now() - t0),
        engine: resp.headers.get('x-engine') ?? 'LGM-3DGS',
      };
    }
    const json = (await resp.json()) as {
      splat_base64: string;
      filename?: string;
      elapsed_ms?: number;
      engine?: string;
    };
    const binaryStr = atob(json.splat_base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return {
      splatBuffer: bytes.buffer,
      filename: json.filename ?? 'tryon-3dgs.splat',
      elapsedMs: Number(json.elapsed_ms ?? Math.round(performance.now() - t0)),
      engine: json.engine ?? 'LGM-3DGS',
    };
  } finally {
    cleanup();
  }
}

async function postSegment(
  config: ComputeConnectionConfig,
  request: SegmentRequest,
  signal?: AbortSignal
): Promise<SegmentResult> {
  const base = normalizeEndpointUrl(config.endpoint);
  if (!base) {
    throw new Error('请先输入算力节点地址');
  }

  const { signal: effectiveSignal, cleanup } = combineSignalWithTimeout(
    signal,
    config.timeoutMs
  );

  try {
    const resp = await fetch(`${base}/api/v1/segment`, {
      method: 'POST',
      headers: buildAuthHeaders(config.authToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({ image: request.imageBase64 }),
      signal: effectiveSignal,
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`云端抠图失败 (HTTP ${resp.status}) ${errText.slice(0, 120)}`);
    }
    const data = (await resp.json()) as {
      result_image: string;
      elapsed_ms?: number;
      engine?: string;
    };
    const dataUrl = data.result_image.startsWith('data:')
      ? data.result_image
      : `data:image/png;base64,${data.result_image}`;
    return {
      cutoutImageDataUrl: dataUrl,
      elapsedMs: Number(data.elapsed_ms ?? 0),
      engine: data.engine ?? 'BiRefNet',
    };
  } finally {
    cleanup();
  }
}

export function createColabOpenAdapter(): ComputeProviderAdapter {
  const id = 'colab-t4-open';
  const name = 'Google Colab T4 开源节点';
  return {
    id,
    name,
    kind: 'colab-open',
    protocolVersion: COMPUTE_PROTOCOL_VERSION,
    description:
      '对接 colab/server.py 开源推理后端（BiRefNet + CatVTON FP16 + LGM 3DGS），云端 T4 免费运行。',
    supportsAuth: false,
    checkHealth: (config, signal) =>
      probeEndpointHealth(
        config,
        { providerId: id, providerName: name, tryV1First: false },
        signal
      ),
    runTryOn: (config, request, signal) => postTryOn(config, request, signal),
    runReconstruct3DGS: (config, request, signal) =>
      postReconstruct3DGS(config, request, signal),
  };
}

export function createStandardHttpAdapter(): ComputeProviderAdapter {
  const id = 'standard-http-v1';
  const name = 'Open-Core 标准 HTTP v1 网关';
  return {
    id,
    name,
    kind: 'standard-http-v1',
    protocolVersion: COMPUTE_PROTOCOL_VERSION,
    description:
      '对接任意实现 fitmirror.compute.v1 协议的自托管 GPU 节点、局域网工作站或私有扩展推理网关，支持会话级 Bearer Token。',
    supportsAuth: true,
    checkHealth: (config, signal) =>
      probeEndpointHealth(
        config,
        { providerId: id, providerName: name, tryV1First: true },
        signal
      ),
    runTryOn: (config, request, signal) => postTryOn(config, request, signal),
    runReconstruct3DGS: (config, request, signal) =>
      postReconstruct3DGS(config, request, signal),
    runSegment: (config, request, signal) => postSegment(config, request, signal),
  };
}
