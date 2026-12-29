# FitMirror Atelier 架构说明

## 1. 整体分层

FitMirror 采用纯前端离线优先架构：日常试穿、去背、色彩与尺码计算、3DGS 与激光量体均在浏览器内运行；需要神经网络写实试穿或 3DGS 重建时，按需对接用户自建的 Colab T4 FastAPI 服务。

```mermaid
flowchart TB
    UI["视图层 (React 19 + Tailwind CSS v4)<br/>StudioHeader · WardrobeSidebar · EditorialMirror · CompareMirror · FlatLayBoard · StylingPanel"]
    LAZY["按需懒加载模块 (React.lazy)<br/>Runway3DView (GaussianSplatViewport / LaserScanViewport) · 8 个工作台弹窗"]
    HOOKS["状态编排层<br/>useWardrobeWorkspace (IndexedDB / 历史栈 / 备份) · useColabCompute"]
    CORE["纯 TypeScript 核心引擎 (src/core/)<br/>splatParser · outfitEngine · colorHarmony · sizeEngine · backgroundRemoval · batchOutfitEngine · posterExporter · colabComputeClient"]
    GFX["WebGL 图形层 (Three.js)<br/>GaussianSplatEngine (Zwicker EWA GLSL) · RiggedStudioScene (Xbot.glb) · webglUtils"]
    COLAB["可选外部算力节点 (colab/)<br/>BiRefNet · CatVTON (FP16) · LGM / gsplat + cloudflared"]

    UI --> HOOKS
    UI --> LAZY
    HOOKS --> CORE
    LAZY --> GFX
    GFX --> CORE
    HOOKS -. "按需 HTTPS 调用" .-> COLAB
```

## 2. 目录与核心模块

| 路径 | 职责说明 |
| :--- | :--- |
| `src/App.tsx` | 顶层布局装配、视图切换、快捷键、`StageErrorBoundary` 与按需懒加载编排 |
| `src/hooks/useWardrobeWorkspace.ts` | 衣橱、自传模特、造型本、试衣架、身形参数、撤销/重做与 IndexedDB 持久化 |
| `src/hooks/useColabCompute.ts` | Colab 节点探活、CatVTON 试穿请求与 3DGS 二进制流接收状态管理 |
| `src/components/mirror/EditorialMirror.tsx` | 360° 视频拖拽环视、走秀视频、2.5× 织物微距与 2.5D 自由叠穿层 |
| `src/components/mirror/GaussianSplatViewport.tsx` | 3DGS 视口：拖入 `.ply`/`.splat`、高斯/点云/深度场切换、参数调节、压缩导出与 5s 录屏 |
| `src/components/mirror/LaserScanViewport.tsx` | 3D 激光量体视口：骨骼动作切换、2D 投影围度标注与 `XS–XXL` 松紧模拟 |
| `src/core/splatParser.ts` | 标准二进制/ASCII `.ply`（SH DC、scale、opacity、quaternion）与 32 字节 `.splat` 编解码 |
| `src/engine3d/GaussianSplatEngine.ts` | CPU 预计算 3D 协方差、GLSL Zwicker EWA 投影与 4096 桶 `O(N)` 计数深度排序 |
| `src/engine3d/RiggedStudioScene.ts` | `Xbot.glb` 骨骼人台、全息扫描环与实时屏幕坐标围度投影 |
| `src/engine3d/webglUtils.ts` | 递归显存清理（Geometry / Material / Texture）与通用 WebM 画布录制 |
| `src/core/backgroundRemoval.ts` & `batchOutfitEngine.ts` | 端侧 CIE-Lab 泛洪去背、品类识别与海量衣橱 Top-N 协调组合排序 |
| `src/core/colorHarmony.ts` & `sizeEngine.ts` | CIE-Lab 色彩和谐度评分与三维身形/尺码松紧推荐 |
| `src/core/outfitEngine.ts` & `storage.ts` | 不可变穿搭状态机、历史栈、JSON 备份 Schema 校验与 IndexedDB 降级封装 |
| `colab/server.py` & `colab/*.ipynb` | 适配单卡 16GB T4 的显存互斥推理后端与 360° 视频 `gsplat` 训练流程 |

## 3. 工程约束

- **类型安全**：`tsconfig.json` 启用 `strict`、`noUnusedLocals`、`noUncheckedIndexedAccess`。
- **拆包与显存控制**：`Runway3DView` 及 `three.js` 在首屏不加载；切换 3D 视图时通过 `disposeObject3D` 完整释放 GPU 资源，防止 WebGL 上下文泄漏。
- **容错与隐私**：舞台层由 `StageErrorBoundary` 隔离异常；本地数据不出浏览器，备份文件经 `parseBackup` 校验后再写入。
- **持续集成**：`.github/workflows/deploy.yml` 在每次推送 `main` 时自动运行类型检查、单元测试、生产构建与 GitHub Pages 部署。
