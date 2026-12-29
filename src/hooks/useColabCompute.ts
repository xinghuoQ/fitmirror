import { useCallback, useState } from 'react';
import {
  imageUrlToBase64,
  loadSavedColabEndpoint,
  mapCategoryToVtonSlot,
  requestColab3DGS,
  requestColabTryOn,
  saveColabEndpoint,
  type ColabHealthStatus,
} from '@/core/colabComputeClient';
import type { ExternalSplatAsset } from '@/components/mirror/GaussianSplatViewport';
import type { GarmentItem } from '@/types/wardrobe';

interface UseColabComputeOptions {
  onNotify: (msg: string) => void;
  onOpenModal: () => void;
  onReconstructed3DGS: () => void;
}

export function useColabCompute({
  onNotify,
  onOpenModal,
  onReconstructed3DGS,
}: UseColabComputeOptions) {
  const [endpoint, setEndpoint] = useState<string>(() => loadSavedColabEndpoint());
  const [health, setHealth] = useState<ColabHealthStatus | null>(null);
  const [aiTryOnResultUrl, setAiTryOnResultUrl] = useState<string | null>(null);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [externalSplat, setExternalSplat] = useState<ExternalSplatAsset | null>(null);

  const connect = useCallback(
    (url: string, status: ColabHealthStatus) => {
      const saved = saveColabEndpoint(url);
      setEndpoint(saved);
      setHealth(status);
      onNotify(`已成功连接 ${status.gpuName}（CatVTON + 3DGS 就绪）`);
    },
    [onNotify]
  );

  const disconnect = useCallback(() => {
    saveColabEndpoint('');
    setEndpoint('');
    setHealth(null);
    onNotify('已断开 Colab T4 节点，切回本地演示模式');
  }, [onNotify]);

  const clearAiTryOn = useCallback(() => {
    setAiTryOnResultUrl(null);
  }, []);

  const runTryOn = useCallback(
    async (personImageUrl: string, targetItem: GarmentItem | null | undefined) => {
      if (!endpoint || !health?.ok) {
        onOpenModal();
        onNotify('请先连接免费 Colab T4 开源算力节点');
        return;
      }
      if (!targetItem) {
        onNotify('请先从左侧选择至少一件想试穿的单品');
        return;
      }

      setProcessingLabel(`BiRefNet 分割 + CatVTON 实穿生成「${targetItem.name}」...`);
      try {
        const [personB64, garmentB64] = await Promise.all([
          imageUrlToBase64(personImageUrl),
          imageUrlToBase64(targetItem.imageUrl),
        ]);
        const res = await requestColabTryOn(endpoint, {
          personImageBase64: personB64,
          garmentImageBase64: garmentB64,
          category: mapCategoryToVtonSlot(targetItem.category),
        });
        setAiTryOnResultUrl(res.resultImageDataUrl);
        onNotify(`${res.engine} 真人实穿完成（${(res.elapsedMs / 1000).toFixed(1)}s）`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Colab CatVTON 推理失败');
      } finally {
        setProcessingLabel(null);
      }
    },
    [endpoint, health, onOpenModal, onNotify]
  );

  const runReconstruct3DGS = useCallback(
    async (sourceImageUrl: string) => {
      if (!endpoint || !health?.ok) {
        onOpenModal();
        onNotify('请先连接免费 Colab T4 算力节点，或在「3DGS & 量体」直接拖入本地 .ply/.splat');
        return;
      }

      setProcessingLabel('LGM 多视角扩散 → 3DGS 高斯点云重建中...');
      try {
        const imgB64 = await imageUrlToBase64(sourceImageUrl);
        const res = await requestColab3DGS(endpoint, imgB64);
        setExternalSplat({
          buffer: res.splatBuffer,
          label: `Colab ${res.engine} 实穿重建`,
          id: Date.now(),
        });
        onReconstructed3DGS();
        onNotify(`3DGS 重建完成（${(res.elapsedMs / 1000).toFixed(1)}s），已载入 3DGS 空间！`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Colab 3DGS 重建失败');
      } finally {
        setProcessingLabel(null);
      }
    },
    [endpoint, health, onOpenModal, onReconstructed3DGS, onNotify]
  );

  return {
    endpoint,
    health,
    connected: Boolean(health?.ok),
    aiTryOnResultUrl,
    processingLabel,
    externalSplat,
    connect,
    disconnect,
    clearAiTryOn,
    runTryOn,
    runReconstruct3DGS,
  };
}
