# FitMirror Atelier · Open-Core 扩展接口与边界规范

FitMirror Atelier 采用 **Open-Core** 架构：本公开仓库（遵循 [PolyForm Noncommercial 1.0.0](../LICENSE)）提供完整的浏览器端数字衣橱、360° 动态试衣镜、WebGL 3DGS 渲染器与零成本开源 Colab 参考后端，同时通过四组标准扩展契约与外部推理网关、目录清单及独立私有扩展模块解耦。

## 1. Open-Core 开放边界

| 层级 | 归属仓库 | 包含内容 |
| :--- | :--- | :--- |
| **Layer 1 · 开源核心层 (Core)** | 本公开仓 | 360° 试衣镜、WebGL EWA 3DGS 引擎、激光量体、端侧 CIE-Lab 去背、色彩与尺码引擎、IndexedDB 衣橱、OOTD 海报导出、`colab/` 开源参考后端 |
| **Layer 2 · 标准扩展契约层 (Contracts)** | 本公开仓 (`src/core/`) | `fitmirror.compute.v1` 算力协议、`fitmirror.catalog.v1` 目录清单协议、不可变 `ExtensionRegistry` 与只读 `TelemetrySink` 接口 |
| **Layer 3 · 独立私有扩展层 (Private Add-ons)** | 独立私有仓 | 私有微调试穿权重、高并发多机 GPU 推理中台、品牌 ERP / SKU 双向同步桥接器、多端嵌入式封装、企业私有化鉴权与硬件传感适配 |

---

<a id="compute-protocol-v1"></a>
## 2. Compute Protocol v1 (`fitmirror.compute.v1`)

定义在 [src/core/computeProtocol.ts](../src/core/computeProtocol.ts)。任何本地 GPU 工作站、Docker 容器、Colab 实例或私有推理网关，只要暴露以下 CORS 友好的 HTTP 接口，即可在网页端「算力扩展 → 标准协议接入 (v1)」中免改代码接入。

### 2.1 能力探测：`GET /v1/capabilities`（兼容回退 `GET /health`）

前端连接时优先请求 `GET /v1/capabilities`；若返回 `404`，自动回退至 `colab/server.py` 所用的 `GET /health`。

```json
{
  "protocol_version": "fitmirror.compute.v1",
  "provider_name": "Self-Hosted Studio GPU",
  "gpu_name": "NVIDIA RTX 4090",
  "vram_total_gb": 24.0,
  "vram_free_gb": 19.2,
  "capabilities": {
    "tryon": true,
    "reconstruct3dgs": true,
    "segment": true,
    "video360": false
  },
  "engines": {
    "segmentation": "BiRefNet",
    "vton": "CatVTON-FP16",
    "reconstruct_3dgs": "LGM-3DGS"
  }
}
```

### 2.2 写实试穿：`POST /api/v1/tryon`

请求体：

```json
{
  "person_image": "<base64>",
  "garment_image": "<base64>",
  "category": "upper | lower | overall",
  "steps": 28,
  "guidance": 2.5
}
```

响应体：

```json
{
  "result_image": "<base64 or data:image/...>",
  "elapsed_ms": 9400,
  "engine": "CatVTON-FP16"
}
```

### 2.3 单图重建 3DGS：`POST /api/v1/reconstruct-3dgs`

请求体：`{ "image": "<base64>", "format": "splat" }`

支持两种响应格式：
- **二进制流（推荐）**：`Content-Type: application/octet-stream`，Body 为标准 32 字节/高斯球的 `.splat` 字节流，可选响应头 `X-Engine: LGM-3DGS`。
- **JSON 封装**：`{ "splat_base64": "<base64>", "filename": "look.splat", "elapsed_ms": 12000, "engine": "LGM-3DGS" }`。

### 2.4 云端前景分割（可选）：`POST /api/v1/segment`

请求体：`{ "image": "<base64>" }`  
响应体：`{ "result_image": "<png base64 or data:image/png;base64,...>", "elapsed_ms": 520, "engine": "BiRefNet" }`

### 2.5 安全与鉴权约定

- 端点 URL 仅允许 `http://` 与 `https://` 协议，阻断 `javascript:`、`file:` 等非法协议。
- 当用户在「标准协议接入 (v1)」填入可选 Bearer Token 时，前端通过 `Authorization: Bearer <token>` 发送请求；该令牌**仅驻留在当前浏览器会话内存中，绝不写入 `localStorage`、IndexedDB 或导出的 JSON 备份文件**。
- 服务端需返回允许跨域访问的 `Access-Control-Allow-Origin`、`Access-Control-Allow-Headers: Content-Type, Authorization` 响应头。

---

<a id="catalog-manifest-v1"></a>
## 3. Catalog Manifest v1 (`fitmirror.catalog.v1`)

定义在 [src/core/catalogAdapter.ts](../src/core/catalogAdapter.ts)。支持通过粘贴 JSON、上传本地 `.json` 文件或拉取 CORS 公开 HTTPS 清单地址，将外部衣橱款式无侵入导入 FitMirror 并挂入「今日试衣架」。

### 3.1 清单示例

```json
{
  "schemaVersion": "fitmirror.catalog.v1",
  "sourceName": "Atelier Capsule Demo Feed",
  "updatedAt": "2026-12-29T00:00:00Z",
  "items": [
    {
      "id": "ext-capsule-trench-01",
      "name": "沙丘廓形防风长风衣",
      "category": "outerwear",
      "silhouette": "trench",
      "imageUrl": "https://cdn.example.com/garments/trench-01.png",
      "dominantColor": "#C5B091",
      "secondaryColors": ["#222D40"],
      "tags": ["法式", "通勤"],
      "season": "秋冬",
      "brand": "Open-Core Feed",
      "sku": "FM-EXT-001",
      "fabric": "高密斜纹防泼水棉混纺"
    }
  ]
}
```

### 3.2 校验与安全规则

- `category` 必须属于 `hat | outerwear | top | bottom | shoes | accessory`。
- `imageUrl` 仅允许相对路径（`./`、`/`）、`http(s)://` 或 `data:image/(png|jpeg|jpg|webp|avif|gif);base64,`；非法协议与协议相对 URL（`//...`）会被自动拒绝并记录告警。
- 清单解析按 `id` 自动去重，并**主动忽略任何价格字段**，确保公开工作台保持纯款式与视觉档案体验。

---

<a id="3dgs-asset-pipeline"></a>
## 4. 3DGS Asset Pipeline

- **输入格式**：标准 Inria / `gsplat` / Nerfstudio / LGM 导出的二进制或 ASCII `.ply`（含位置、SH DC 球谐颜色、对数尺度、不透明度与四元数旋转），以及标准 32 字节紧凑 `.splat`。
- **端侧流转**：[src/core/splatParser.ts](../src/core/splatParser.ts) 提供 `.ply ↔ .splat` 双向编解码，任意私有或开源多视角重建流水线的产出均可直接拖入浏览器实时渲染与录制。

---

<a id="telemetry-and-embed"></a>
## 5. ExtensionRegistry 与 TelemetrySink

定义在 [src/core/extensionRegistry.ts](../src/core/extensionRegistry.ts)。所有注册操作均为不可变函数，返回新的注册表快照：

```ts
import {
  createDefaultExtensionRegistry,
  registerComputeProvider,
  registerCatalogAdapter,
  registerTelemetrySink,
} from '@/core/extensionRegistry';

let registry = createDefaultExtensionRegistry();

registry = registerTelemetrySink(registry, {
  id: 'my-host-observer',
  name: 'Host Analytics Bridge',
  onEvent(event) {
    // tryon_garment | switch_mode | compute_connected | catalog_imported | export_poster
    console.info(event.type, event.timestamp);
  },
});
```

公开仓默认注册表中的 `telemetrySinks` 为空数组，所有数据保留在用户当前浏览器本地。
