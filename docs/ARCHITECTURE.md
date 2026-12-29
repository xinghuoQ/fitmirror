# FitMirror Atelier — 系统架构与 3DGS / AI VTON 技术白皮书 (V7.0)

## 1. 路线 B 进阶全栈架构（零成本开源 GPU + WebGL 3DGS）

```mermaid
flowchart TB
    UI["Presentation Layer (React 19 + Tailwind CSS v4)<br/>Obsidian/Ivory Dual Theme · 4K Cinema Mode · WardrobeSidebar & Fitting Rack · EditorialMirror · 3DGS & Laser Scan · CompareMirror · ComputeModal"]
    DOMAIN["Core Pure-TS Engines (>=85% Unit Tested)<br/>splatParser (.ply/.splat) · colabComputeClient · outfitEngine · colorHarmony · backgroundRemoval · sizeEngine · batchOutfitEngine · posterExporter"]
    GFX["WebGL Graphics Engines (Three.js)<br/>GaussianSplatEngine (Zwicker EWA GLSL + O(N) Radix Sort) · RiggedStudioScene (Xbot Laser Body Scan)"]
    COLAB["Zero-Cost Open-Source GPU Backend (Google Colab T4 16GB + Cloudflared)<br/>BiRefNet Segmentation -> CatVTON FP16 Try-On -> LGM / gsplat 3DGS Reconstruction"]
    DATA["Local Persistence & Static Assets<br/>IndexedDB · 6x Flow 360° MP4 · 4-View Demo .splat"]

    UI --> DOMAIN
    UI --> GFX
    DOMAIN --> COLAB
    COLAB -->|".splat binary / VTON JPEG"| GFX
    DOMAIN --> DATA
```

## 2. 核心工程模块说明

| 模块路径 | 职责与核心技术要点 |
| :--- | :--- |
| `src/core/splatParser.ts` | 纯 TypeScript 3DGS 编解码器：完整解析标准 Inria/gsplat/LGM 二进制与 ASCII `.ply`（含 `f_dc` 球谐零阶、`exp(scale)`、`sigmoid(opacity)` 与四元数归一化）及 32 字节 `.splat`，支持前端一键压缩导出 `.splat` |
| `src/engine3d/GaussianSplatEngine.ts` | 零外部 WASM/SharedArrayBuffer 依赖的 Three.js 实时 3DGS 渲染器：CPU 预计算 3D 对称协方差 `Σ = R·S²·Rᵀ`，GLSL 顶点着色器执行精确 Zwicker EWA 雅可比二维投影，片段着色器计算高斯核衰减；内置 4096 桶 `O(N)` 计数深度排序与高斯/点云/深度场三种检视模式 |
| `src/engine3d/RiggedStudioScene.ts` | 纯净雕塑级 3D 激光量体场景：加载 `Xbot.glb` 骨骼动画，驱动垂直全息激光扫描平面、3D 投影 `cm` 围度标注与 `XS–XXL` 松紧状态（不含任何程序化假衣服） |
| `src/core/colabComputeClient.ts` | Colab T4 FastAPI 客户端：`/health` 显存/引擎探活、`/api/v1/tryon` CatVTON 实穿调用、`/api/v1/reconstruct-3dgs` 二进制 `.splat` 流接收与端点持久化 |
| `colab/server.py` & `colab/FitMirror_Colab_T4_Backend.ipynb` | 专为免费 Colab T4 (16GB) 设计的显存互斥调度后端：在 `CatVTON-FP16`（< 7.5GB）与 `LGM-3DGS` 间自动释放显存防 OOM，并通过免费 `cloudflared` 暴露公网 HTTPS |
| `colab/FitMirror_Video_to_3DGS_T4.ipynb` | 360° 实拍视频训练真 3DGS 流水线：均匀抽帧 → `BiRefNet` 前景去背 → 环形相机标定 → 开源 `gsplat` 3500 步 L1+Alpha 优化 → 导出标准 `.splat` |
| `src/core/backgroundRemoval.ts` & `src/core/batchOutfitEngine.ts` | 端侧 CIE-Lab 泛洪去背、自动文件名品类分类与海量衣橱 Top-N 色彩协调组合矩阵 |
| `src/core/colorHarmony.ts` & `src/core/sizeEngine.ts` | CIE-Lab 色彩和谐度诊断（0–100 分）与三维参数化尺码/部位舒适度推荐 |

## 3. 质量保障与 CI/CD

- **静态类型门禁**：`tsc --noEmit` 严格模式（`strict`, `noUnusedLocals`, `noUncheckedIndexedAccess`）。
- **自动化测试**：Vitest 覆盖所有核心引擎（含 `splatParser` 与 `colabComputeClient`），覆盖率 ≥ 85%。
- **持续部署**：`.github/workflows/deploy.yml` 自动执行类型检查 → 单元测试 → Vite 构建 → GitHub Pages 发布。
