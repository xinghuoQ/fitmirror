/**
 * FitMirror Atelier — Open-Core Extension Registry & Showcase Slot Contracts
 *
 * Immutable registry holding built-in open-source adapters and standardized
 * extension points so external / private repositories can extend FitMirror Atelier
 * cleanly without forking the open-source core UI.
 */

import {
  COMPUTE_PROTOCOL_VERSION,
  createColabOpenAdapter,
  createStandardHttpAdapter,
  type ComputeProviderAdapter,
} from './computeProtocol';
import {
  CATALOG_MANIFEST_SCHEMA,
  createStandardCatalogAdapter,
  type CatalogFeedAdapter,
} from './catalogAdapter';
import type { GarmentCategory, MirrorMode } from '@/types/wardrobe';

export type ExtensionSlotId =
  | 'compute-provider'
  | 'catalog-feed'
  | '3dgs-pipeline'
  | 'embed-telemetry';

export type ExtensionBoundary = 'open-core' | 'extension-contract';

export type ExtensionSlotStatus = 'active' | 'ready' | 'extensible';

export interface ExtensionSlotDescriptor {
  readonly id: ExtensionSlotId;
  readonly title: string;
  readonly subtitle: string;
  readonly protocol: string;
  readonly boundary: ExtensionBoundary;
  readonly status: ExtensionSlotStatus;
  readonly summary: string;
  readonly publicCapabilities: readonly string[];
  readonly privateExtensionExamples: readonly string[];
  readonly docAnchor: string;
}

export type FitMirrorTelemetryEvent =
  | { type: 'tryon_garment'; category: GarmentCategory; garmentId: string; timestamp: number }
  | { type: 'switch_mode'; mode: MirrorMode; timestamp: number }
  | { type: 'compute_connected'; providerId: string; latencyMs: number; timestamp: number }
  | { type: 'catalog_imported'; sourceName: string; count: number; timestamp: number }
  | { type: 'export_poster'; timestamp: number };

export interface TelemetrySink {
  readonly id: string;
  readonly name: string;
  onEvent(event: FitMirrorTelemetryEvent): void;
}

export interface ExtensionRegistry {
  readonly computeProviders: readonly ComputeProviderAdapter[];
  readonly catalogAdapters: readonly CatalogFeedAdapter[];
  readonly slots: readonly ExtensionSlotDescriptor[];
  readonly telemetrySinks: readonly TelemetrySink[];
}

export const DEFAULT_EXTENSION_SLOTS: readonly ExtensionSlotDescriptor[] = [
  {
    id: 'compute-provider',
    title: 'Compute Provider 推理算力槽',
    subtitle: '写实试穿 · 单图 3DGS 重建 · 云端高精分割',
    protocol: COMPUTE_PROTOCOL_VERSION,
    boundary: 'extension-contract',
    status: 'active',
    summary:
      '通过统一能力探测（/v1/capabilities）与标准推理契约解耦前端与后端模型，内置 Colab T4 开源适配器与通用 HTTP v1 网关。',
    publicCapabilities: [
      'Colab T4 开源后端（BiRefNet + CatVTON FP16 + LGM）',
      '标准 HTTP v1 网关接入（支持会话级 Bearer Token 与超时中止）',
    ],
    privateExtensionExamples: [
      '自研多视角写实试穿管线与私有微调权重',
      '高并发 GPU 推理集群与队列调度中台',
    ],
    docAnchor: 'docs/OPEN_CORE_EXTENSIONS.md#compute-protocol-v1',
  },
  {
    id: 'catalog-feed',
    title: 'Catalog Feed 目录清单槽',
    subtitle: '无侵入导入品牌款式、面料档案与胶囊衣橱',
    protocol: CATALOG_MANIFEST_SCHEMA,
    boundary: 'extension-contract',
    status: 'ready',
    summary:
      '定义带运行时安全校验的 JSON 目录协议，支持本地文件、粘贴清单或 CORS HTTPS 接口，一键映射进工作台试衣架。',
    publicCapabilities: [
      'fitmirror.catalog.v1 Schema 严格校验与安全 URL 过滤',
      '端侧一键导入、自动去重并挂入今日试衣架',
    ],
    privateExtensionExamples: [
      '品牌 ERP / 商品中台 SKU 双向同步桥接器',
      '季前企划选款与门店库存联动适配器',
    ],
    docAnchor: 'docs/OPEN_CORE_EXTENSIONS.md#catalog-manifest-v1',
  },
  {
    id: '3dgs-pipeline',
    title: '3DGS Asset 空间资产槽',
    subtitle: '浏览器端 60fps EWA 高斯泼溅与资产流转',
    protocol: 'inria-ply / antimatter15-splat-32b',
    boundary: 'open-core',
    status: 'active',
    summary:
      '完整开放 WebGL 2D 协方差投影、4096 桶实时排序与 .ply ↔ .splat 双向编解码，兼容任意上游 3DGS 训练管线输出。',
    publicCapabilities: [
      '拖放本地 .ply / .splat 即时渲染与 5 秒 WebM 录屏',
      '360° 视频 → Colab gsplat 开源训练 Notebook',
    ],
    privateExtensionExamples: [
      '私有摄影棚多机位自动化 3DGS 资产生产流水线',
      '企业级数字资产 CDN 分发与水印加密管线',
    ],
    docAnchor: 'docs/OPEN_CORE_EXTENSIONS.md#3dgs-asset-pipeline',
  },
  {
    id: 'embed-telemetry',
    title: 'Telemetry & Embed 集成扩展槽',
    subtitle: '标准化事件回调与独立镜像工作台嵌入边界',
    protocol: 'fitmirror.telemetry.v1',
    boundary: 'extension-contract',
    status: 'extensible',
    summary:
      '公开仓仅提供通用展示工作台与标准事件契约；宿主应用可通过注册只读 TelemetrySink 观察试穿交互，核心默认零外传。',
    publicCapabilities: [
      '本地离线优先，默认无第三方埋点与云端上报',
      '标准化 TypeScript ExtensionRegistry 与 TelemetrySink 接口',
    ],
    privateExtensionExamples: [
      '私有化部署鉴权、租户主题定制与多端 SDK 封装',
      '门店大屏硬件 / RFID 传感事件联动适配器',
    ],
    docAnchor: 'docs/OPEN_CORE_EXTENSIONS.md#telemetry-and-embed',
  },
] as const;

export function createDefaultExtensionRegistry(): ExtensionRegistry {
  return {
    computeProviders: [createColabOpenAdapter(), createStandardHttpAdapter()],
    catalogAdapters: [createStandardCatalogAdapter()],
    slots: DEFAULT_EXTENSION_SLOTS,
    telemetrySinks: [],
  };
}

export function registerComputeProvider(
  registry: ExtensionRegistry,
  provider: ComputeProviderAdapter
): ExtensionRegistry {
  const withoutExisting = registry.computeProviders.filter((p) => p.id !== provider.id);
  return {
    ...registry,
    computeProviders: [...withoutExisting, provider],
  };
}

export function registerCatalogAdapter(
  registry: ExtensionRegistry,
  adapter: CatalogFeedAdapter
): ExtensionRegistry {
  const withoutExisting = registry.catalogAdapters.filter((a) => a.id !== adapter.id);
  return {
    ...registry,
    catalogAdapters: [...withoutExisting, adapter],
  };
}

export function registerTelemetrySink(
  registry: ExtensionRegistry,
  sink: TelemetrySink
): ExtensionRegistry {
  const withoutExisting = registry.telemetrySinks.filter((s) => s.id !== sink.id);
  return {
    ...registry,
    telemetrySinks: [...withoutExisting, sink],
  };
}

export function getComputeProvider(
  registry: ExtensionRegistry,
  providerId: string
): ComputeProviderAdapter {
  return (
    registry.computeProviders.find((p) => p.id === providerId) ??
    registry.computeProviders[0]!
  );
}

export function emitTelemetryEvent(
  registry: ExtensionRegistry,
  event: FitMirrorTelemetryEvent
): void {
  for (const sink of registry.telemetrySinks) {
    try {
      sink.onEvent(event);
    } catch {
      // Never allow an external telemetry sink to break the core try-on experience
    }
  }
}

export const defaultExtensionRegistry: ExtensionRegistry =
  createDefaultExtensionRegistry();
