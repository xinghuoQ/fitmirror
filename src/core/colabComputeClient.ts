/**
 * Backward-compatible facade for connecting FitMirror Atelier to a zero-cost
 * open-source Google Colab T4 FastAPI backend.
 *
 * New integrations should build directly on the Open-Core protocol in
 * `@/core/computeProtocol` and `@/core/extensionRegistry`.
 */

import {
  createColabOpenAdapter,
  loadSavedComputeProfile,
  normalizeEndpointUrl,
  saveComputeProfile,
  type ComputeHealthReport,
  type Reconstruct3DGSResult,
  type TryOnRequest,
  type TryOnResult,
  type VtonGarmentSlot,
} from './computeProtocol';

export type ColabHealthStatus = ComputeHealthReport;
export type ColabTryOnRequest = TryOnRequest;
export type ColabTryOnResponse = TryOnResult;
export type Colab3DGSResponse = Reconstruct3DGSResult;

const colabAdapter = createColabOpenAdapter();

export function normalizeColabEndpoint(rawUrl: string): string {
  return normalizeEndpointUrl(rawUrl);
}

export function loadSavedColabEndpoint(): string {
  return loadSavedComputeProfile().endpoint;
}

export function saveColabEndpoint(url: string): string {
  return saveComputeProfile({
    providerId: 'colab-t4-open',
    endpoint: url,
  }).endpoint;
}

export function mapCategoryToVtonSlot(
  cat: 'hat' | 'outerwear' | 'top' | 'bottom' | 'shoes' | 'accessory'
): VtonGarmentSlot {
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
  return colabAdapter.checkHealth({
    providerId: colabAdapter.id,
    endpoint,
  });
}

export async function requestColabTryOn(
  endpoint: string,
  payload: ColabTryOnRequest
): Promise<ColabTryOnResponse> {
  return colabAdapter.runTryOn(
    { providerId: colabAdapter.id, endpoint },
    payload
  );
}

export async function requestColab3DGS(
  endpoint: string,
  imageBase64: string
): Promise<Colab3DGSResponse> {
  return colabAdapter.runReconstruct3DGS(
    { providerId: colabAdapter.id, endpoint },
    { imageBase64 }
  );
}
