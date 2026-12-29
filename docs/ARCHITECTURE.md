# FitMirror Atelier — 系统架构与前端图形引擎技术白皮书

## 1. 总体分层架构

```mermaid
flowchart TB
    UI["Presentation Layer (React 19 + Tailwind CSS v4)<br/>WardrobeSidebar · EditorialMirror · Runway3DView · CompareMirror · FlatLayBoard · CutoutStudio · ExecutiveModal"]
    DOMAIN["Core Domain Engines (Pure TypeScript, >=80% Unit Tested)<br/>outfitEngine · colorHarmony · backgroundRemoval · sizeEngine · posterExporter"]
    GFX["3D Graphics Engine (Three.js PBR)<br/>RunwayScene · AvatarBuilder · GarmentMeshes"]
    DATA["Persistence & Assets Layer<br/>IndexedDB Storage Facade · Curated Flow Studio Assets"]

    UI --> DOMAIN
    UI --> GFX
    GFX --> DOMAIN
    DOMAIN --> DATA
```

## 2. 核心工程模块说明

| 模块路径 | 职责与核心技术要点 |
| :--- | :--- |
| `src/core/backgroundRemoval.ts` | 纯端侧 CIE-Lab 感知色差边缘泛洪算法（BFS + 羽化过渡带 + 半透明边界去白边 + 魔棒内洞消除 + 软边画笔擦除恢复 + 紧致透明包围盒裁切） |
| `src/core/colorHarmony.ts` | 透明像素过滤量化色卡提取、RGB↔HSL↔CIE-Lab 转换、色相聚类与 6 类配色法则判定（极简中性 / 同色顺色 / 邻近过渡 / 互补撞色 / 三色平衡 / 多元混搭） |
| `src/core/sizeEngine.ts` | 男女/无性别尺码矩阵最小损失拟合、修身/标准/廓形偏好偏移、部位松紧度评估、3D 参数化体型形变比例计算及零售 ROI 测算 |
| `src/core/outfitEngine.ts` | 全不可变（Immutable）穿搭状态流、塞衣角 Z-Index 叠穿分层、有界撤销/重做历史栈、主题灵感生成器及 Schema 校验 JSON 备份序列化 |
| `src/engine3d/AvatarBuilder.ts` | 面向 `+Z` 的 `LatheGeometry` 雕塑级人体曲率建模、4 套 3D 立体发型、自然眨眼与呼吸骨骼组、实时接收三围形变重算几何体并安全释放旧 Buffer |
| `src/engine3d/GarmentMeshes.ts` | 6 品类 18 种 3D 服装廓形生成器（含前襟敞开外套、百褶半身裙、棒球帽帽檐、切尔西短靴、墨镜/围巾/腋下包），支持主色 PBR 织物与弯曲前片透明贴图叠加 |
| `src/engine3d/RunwayScene.ts` | `RoomEnvironment` PMREM 环境反射、4 套影棚灯光、4 组平滑插值机位、4 种动态动作、高分辨率 `preserveDrawingBuffer` 截图导出及完整 `dispose()` 生命周期清理 |
| `src/core/posterExporter.ts` | 离屏 Canvas 1080×1440 高清合成引擎，自动融合主视觉图、色彩分数仪表、色卡圆点、单品缩略图、推荐尺码与商业总价 |
| `src/core/storage.ts` | IndexedDB 异步持久化封装（含隐身模式与测试环境无感降级至内存存储） |

## 3. 质量保障与 CI/CD

- **静态类型门禁**：`tsc --noEmit` 严格检查（`strict`, `noUnusedLocals`, `noUncheckedIndexedAccess`）。
- **自动化测试**：Vitest + jsdom 单元测试覆盖核心引擎 ≥ 80%（`npm run test:coverage`）。
- **持续部署**：`.github/workflows/deploy.yml` 在 `main` 分支推送后自动执行类型检查 → 单元测试 → Vite 生产构建 → GitHub Pages 发布。
