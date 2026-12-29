/**
 * Client for connecting FitMirror Atelier directly to a zero-cost open-source
 * Google Colab T4 FastAPI backend (exposed via free Cloudflare Quick Tunnel).
 */

export interface ColabHealthStatus {
  ok: boolean;
  gpuName: string;
  vramTotalGb: number;
  vramFreeGb: number;
  engines: {
    segmentation: string;
    vton: string;
    reconstruct3dgs: string;
  };
  latencyMs: number;
}

export interface ColabTryOnRequest {
  personImageBase64: string;
  garmentImageBase64: string;
  category: 'upper' | 'lower' | 'overall';
  steps?: number;
  guidance?: number;
}

export interface ColabTryOnResponse {
  resultImageDataUrl: string;
  elapsedMs: number;
  engine: string;
}

export interface Colab3DGSResponse {
  splatBuffer: ArrayBuffer;
  filename: string;
  elapsedMs: number;
  engine: string;
}

const STORAGE_KEY = 'fitmirror_colab_endpoint_v1';

export function normalizeColabEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function loadSavedColabEndpoint(): string {
  try {
    return normalizeColabEndpoint(window.localStorage.getItem(STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

export function saveColabEndpoint(url: string): string {
  const normalized = normalizeColabEndpoint(url);
  try {
    if (normalized) window.localStorage.setItem(STORAGE_KEY, normalized);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage quota / SSR errors
  }
  return normalized;
}

export function mapCategoryToVtonSlot(
  cat: 'hat' | 'outerwear' | 'top' | 'bottom' | 'shoes' | 'accessory'
): 'upper' | 'lower' | 'overall' {
  if (cat === 'bottom') return 'lower';
  if (cat === 'outerwear') return 'overall';
  return 'upper';
}

export async function imageUrlToBase64(url: string): Promise<string> {
  if (url.startsWith('data:')) {
    const commaIdx = url.indexOf(',');
    return commaIdx >= 0 ? url.slice(commaIdx + 1) : url;
  }
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`无法读取图像资源 (${resp.status})`);
  }
  const blob = await resp.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('图像 Base64 编码失败'));
    reader.readAsDataURL(blob);
  });
}

export async function checkColabHealth(endpoint: string): Promise<ColabHealthStatus> {
  const base = normalizeColabEndpoint(endpoint);
  if (!base) {
    throw new Error('请先输入 Colab T4 公网隧道地址');
  }
  const t0 = performance.now();
  const resp = await fetch(`${base}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error(`算力节点响应异常 (HTTP ${resp.status})`);
  }
  const data = (await resp.json()) as {
    gpu_name?: string;
    vram_total_gb?: number;
    vram_free_gb?: number;
    engines?: {
      segmentation?: string;
      vton?: string;
      reconstruct_3dgs?: string;
    };
  };
  return {
    ok: true,
    gpuName: data.gpu_name ?? 'Tesla T4 (16GB)',
    vramTotalGb: Number(data.vram_total_gb ?? 15.0),
    vramFreeGb: Number(data.vram_free_gb ?? 12.0),
    engines: {
      segmentation: data.engines?.segmentation ?? 'BiRefNet',
      vton: data.engines?.vton ?? 'CatVTON-FP16',
      reconstruct3dgs: data.engines?.reconstruct_3dgs ?? 'LGM-3DGS',
    },
    latencyMs: Math.round(performance.now() - t0),
  };
}

export async function requestColabTryOn(
  endpoint: string,
  payload: ColabTryOnRequest
): Promise<ColabTryOnResponse> {
  const base = normalizeColabEndpoint(endpoint);
  const resp = await fetch(`${base}/api/v1/tryon`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      person_image: payload.personImageBase64,
      garment_image: payload.garmentImageBase64,
      category: payload.category,
      steps: payload.steps ?? 28,
      guidance: payload.guidance ?? 2.5,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`CatVTON 推理失败 (HTTP ${resp.status}) ${errText.slice(0, 120)}`);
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
}

export async function requestColab3DGS(
  endpoint: string,
  imageBase64: string
): Promise<Colab3DGSResponse> {
  const base = normalizeColabEndpoint(endpoint);
  const t0 = performance.now();
  const resp = await fetch(`${base}/api/v1/reconstruct-3dgs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageBase64 }),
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
      filename: 'colab-tryon-3dgs.splat',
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
    filename: json.filename ?? 'colab-tryon-3dgs.splat',
    elapsedMs: Number(json.elapsed_ms ?? Math.round(performance.now() - t0)),
    engine: json.engine ?? 'LGM-3DGS',
  };
}
