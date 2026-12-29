import { useCallback, useMemo, useRef, useState } from 'react';
import {
  imageUrlToBase64,
  mapCategoryToVtonSlot,
} from '@/core/colabComputeClient';
import {
  loadSavedComputeProfile,
  saveComputeProfile,
  type ComputeHealthReport,
} from '@/core/computeProtocol';
import {
  defaultExtensionRegistry,
  emitTelemetryEvent,
  getComputeProvider,
} from '@/core/extensionRegistry';
import type { ExternalSplatAsset } from '@/components/mirror/GaussianSplatViewport';
import type { GarmentItem } from '@/types/wardrobe';

interface UseComputeRuntimeOptions {
  onNotify: (msg: string) => void;
  onOpenModal: () => void;
  onReconstructed3DGS: () => void;
}

export interface ConnectProviderPayload {
  providerId: string;
  endpoint: string;
  authToken?: string;
  health: ComputeHealthReport;
}

export function useComputeRuntime({
  onNotify,
  onOpenModal,
  onReconstructed3DGS,
}: UseComputeRuntimeOptions) {
  const initialProfile = useMemo(() => loadSavedComputeProfile(), []);
  const [providerId, setProviderId] = useState<string>(initialProfile.providerId);
  const [endpoint, setEndpoint] = useState<string>(initialProfile.endpoint);
  // Session-only Bearer token kept strictly in memory (never written to storage/backups)
  const [authToken, setAuthToken] = useState<string>('');
  const [health, setHealth] = useState<ComputeHealthReport | null>(null);
  const [aiTryOnResultUrl, setAiTryOnResultUrl] = useState<string | null>(null);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [externalSplat, setExternalSplat] = useState<ExternalSplatAsset | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const activeProvider = useMemo(
    () => getComputeProvider(defaultExtensionRegistry, providerId),
    [providerId]
  );

  const connect = useCallback(
    ({ providerId: nextProviderId, endpoint: nextUrl, authToken: nextToken, health: status }: ConnectProviderPayload) => {
      const saved = saveComputeProfile({
        providerId: nextProviderId,
        endpoint: nextUrl,
      });
      setProviderId(saved.providerId);
      setEndpoint(saved.endpoint);
      setAuthToken(nextToken?.trim() ?? '');
      setHealth(status);
      emitTelemetryEvent(defaultExtensionRegistry, {
        type: 'compute_connected',
        providerId: saved.providerId,
        latencyMs: status.latencyMs,
        timestamp: Date.now(),
      });
      onNotify(
        `已连接「${status.providerName}」· ${status.gpuName}（${status.engines.vton}）`
      );
    },
    [onNotify]
  );

  const disconnect = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    saveComputeProfile({ providerId: 'colab-t4-open', endpoint: '' });
    setProviderId('colab-t4-open');
    setEndpoint('');
    setAuthToken('');
    setHealth(null);
    setProcessingLabel(null);
    onNotify('已断开外部算力节点，切回本地演示模式');
  }, [onNotify]);

  const cancelActiveTask = useCallback(() => {
    if (!abortRef.current) return;
    abortRef.current.abort();
    abortRef.current = null;
    setProcessingLabel(null);
    onNotify('已中止当前推理请求');
  }, [onNotify]);

  const clearAiTryOn = useCallback(() => {
    setAiTryOnResultUrl(null);
  }, []);

  const runTryOn = useCallback(
    async (personImageUrl: string, targetItem: GarmentItem | null | undefined) => {
      if (!endpoint || !health?.ok) {
        onOpenModal();
        onNotify('请先在「算力扩展」中连接 Colab T4 或标准 HTTP v1 推理节点');
        return;
      }
      if (!health.capabilities.tryon) {
        onNotify(`当前节点「${health.providerName}」未开启实穿推理能力`);
        return;
      }
      if (!targetItem) {
        onNotify('请先从左侧选择至少一件想试穿的单品');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setProcessingLabel(
        `${health.engines.vton} 实穿生成「${targetItem.name}」...`
      );
      try {
        const [personB64, garmentB64] = await Promise.all([
          imageUrlToBase64(personImageUrl),
          imageUrlToBase64(targetItem.imageUrl),
        ]);
        const res = await activeProvider.runTryOn(
          { providerId: activeProvider.id, endpoint, authToken },
          {
            personImageBase64: personB64,
            garmentImageBase64: garmentB64,
            category: mapCategoryToVtonSlot(targetItem.category),
          },
          controller.signal
        );
        setAiTryOnResultUrl(res.resultImageDataUrl);
        onNotify(`${res.engine} 真人实穿完成（${(res.elapsedMs / 1000).toFixed(1)}s）`);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        onNotify(err instanceof Error ? err.message : '推理节点试穿请求失败');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setProcessingLabel(null);
        }
      }
    },
    [endpoint, authToken, health, activeProvider, onOpenModal, onNotify]
  );

  const runReconstruct3DGS = useCallback(
    async (sourceImageUrl: string) => {
      if (!endpoint || !health?.ok) {
        onOpenModal();
        onNotify(
          '请先连接开源 Colab T4 或 Open-Core 算力节点，或在「3DGS & 量体」拖入本地 .ply/.splat'
        );
        return;
      }
      if (!health.capabilities.reconstruct3dgs) {
        onNotify(`当前节点「${health.providerName}」未开启 3DGS 重建能力`);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setProcessingLabel(`${health.engines.reconstruct3dgs} → 3DGS 高斯点云重建中...`);
      try {
        const imgB64 = await imageUrlToBase64(sourceImageUrl);
        const res = await activeProvider.runReconstruct3DGS(
          { providerId: activeProvider.id, endpoint, authToken },
          { imageBase64: imgB64, format: 'splat' },
          controller.signal
        );
        setExternalSplat({
          buffer: res.splatBuffer,
          label: `${res.engine} 实穿重建`,
          id: Date.now(),
        });
        onReconstructed3DGS();
        onNotify(
          `3DGS 重建完成（${(res.elapsedMs / 1000).toFixed(1)}s），已载入 3DGS 空间`
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        onNotify(err instanceof Error ? err.message : '推理节点 3DGS 重建失败');
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setProcessingLabel(null);
        }
      }
    },
    [endpoint, authToken, health, activeProvider, onOpenModal, onReconstructed3DGS, onNotify]
  );

  return {
    providerId,
    activeProvider,
    providers: defaultExtensionRegistry.computeProviders,
    slots: defaultExtensionRegistry.slots,
    endpoint,
    authToken,
    health,
    connected: Boolean(health?.ok),
    aiTryOnResultUrl,
    processingLabel,
    externalSplat,
    connect,
    disconnect,
    cancelActiveTask,
    clearAiTryOn,
    runTryOn,
    runReconstruct3DGS,
  };
}

/** Backward-compatible alias */
export const useColabCompute = useComputeRuntime;
