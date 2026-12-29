<p align="center"><img src="./docs/images/fitmirror.png" width="100%" alt="FitMirror Atelier · 打开浏览器，把衣橱穿在身上转一圈。" /></p>

<p align="center">
  <strong><a href="https://xinghuoq.github.io/fitmirror/">打开 FitMirror ↗</a></strong>
  &nbsp; · &nbsp; <a href="#demo">体验示例</a>
  &nbsp; · &nbsp; <a href="#privacy">数据去向</a>
  &nbsp; · &nbsp; <a href="#engineering">技术设计</a>
  &nbsp; · &nbsp; <a href="#start">本地运行</a>
</p>

**FitMirror Atelier** 是一个运行在浏览器里的虚拟试衣与数字衣橱工作台。你可以拖拽 360° 环视穿搭、在 WebGL 3DGS 空间里直接检视 `.ply` / `.splat` 高斯模型，也可以导入自己的衣服和全身照，在本地完成去背、色彩诊断、三维量体对比，并导出高清 OOTD 海报。

<a id="demo"></a>
## 这套衣服穿在身上，侧面和背面到底合不合身？

只看正面平铺图，很难判断大衣下摆的垂坠感、配色是否压个子，或者两套备选哪一套更衬人。

**平铺图 ≠ 上身效果。** FitMirror 把本地衣橱、360° 动态环视、WebGL 3DGS 空间和 AB 分屏对比放进同一个窗口，让穿搭决策从凭空想象变成看得见、转得动、能对比。

| ① 360° 环视与微距看面料 | ② 切进 3DGS 空间或激光量体 | ③ AB 分屏对比，定下穿搭 |
| :---: | :---: | :---: |
| [![AI 360° 试衣镜支持左右拖拽环视与 2.5× 织物微距](./docs/images/mirror-360.png)](./docs/images/mirror-360.png) | [![WebGL 3DGS 空间实时渲染 58,000 高斯球并支持拖入本地 .ply/.splat](./docs/images/studio-3dgs.png)](./docs/images/studio-3dgs.png) | [![AB 对比镜中轴滑帘实时对比两套穿搭与配色诊断](./docs/images/compare-mirror.png)](./docs/images/compare-mirror.png) |
| 左右拖动模特 360° 查看各角度，或点「自由叠穿层」换上自己的衣服 | 切到「3DGS & 量体」任意旋转 58,000 高斯球，或直接拖入本地 `.ply` / `.splat` | 锁定基准方案 A，拖动中轴滑帘对比当前搭配 B，再导出高清海报 |

> 在[在线体验](https://xinghuoq.github.io/fitmirror/)中直接点击底部的示例造型即可走完这三步，无需注册账号，也无需上传个人照片。图中为内置演示素材，点击可看大图。

试着在「3DGS & 量体」里切换「高斯渲染 / 点云检视 / 深度场」，或者切到「激光量体」把底部尺码从 `M` 调到 `XS`，看看胸围、腰围、臀围的实时松紧标注怎么变化。

## 从整理衣橱到定下穿搭

| 使用场景 | FitMirror 能做什么 |
| --- | --- |
| 手里有一堆自己的衣服想找搭配 | 批量拖入多张服装照片，浏览器端自动去背并识别品类，挂入「今日试衣架」，按色彩协调度生成 Top 12 搭配组合并支持自动连穿展示。 |
| 想看穿在本人或专属模特身上的样子 | 上传全身照并校准身形锚点，在「自由叠穿层」直接拖拽微调位置、比例与塞衣角；若连接自建 Colab 节点，可调用开源 `BiRefNet + CatVTON` 生成光影融合的实穿图。 |
| 手头有 3DGS 模型想直接打开检视 | 把标准 Inria / `gsplat` / Nerfstudio / LGM 导出的 `.ply` 或 `.splat` 拖进浏览器即可 60fps 旋转查看，支持调整高斯核缩放、Alpha 裁切、Y 轴翻转、压缩导出 `.splat` 以及录制 5 秒 `.webm`。 |
| 拿不准尺码或在两套之间犹豫 | 输入身高、体重与胸腰臀围查看三维雕塑量体与 `XS–XXL` 松紧区间；打开「AB 对比镜」拉动滑帘同框对比，或切到「OOTD 展板」导出 1080×1440 清单长图。 |

<a id="privacy"></a>
## 哪些数据会离开设备？

个人衣橱、自传模特照、造型本、试衣架与量体参数默认保存在当前浏览器的本地 IndexedDB 数据库中。换设备或清除浏览器数据前，可在右侧「造型本」导出 JSON 备份。

| 操作 | 数据去向 |
| --- | --- |
| 浏览示例造型、360° 环视、拖入本地 `.ply`/`.splat`、激光量体、色彩诊断、导出海报 | 全部在当前浏览器本地计算与渲染，不上传任何文件。 |
| 上传个人衣服与全身模特照、批量去背、保存造型本与试衣架 | 在本机 Canvas 完成去背并写入浏览器 IndexedDB，图片不离开本机。 |
| 主动连接外部算力节点执行试穿或 3DGS 重建 | 仅在用户主动填写 Colab 或自托管 HTTP v1 地址并点击生成后，向目标节点发送当前选中的图片；可选 Bearer Token 仅存于当前浏览器会话内存，绝不写入本地存储或 JSON 备份。 |
| 导出与导入 JSON 备份 | 包含自传单品、保存造型、自传模特、试衣架清单、当前搭配与 3D 灯光配置，不包含外部节点地址或凭证。 |

**体验建议**　初次浏览可直接使用内置示例造型。共用设备上的其他使用者可能看到本机浏览器缓存的自传照片，使用完毕后可手动删除或清理站点数据。

<a id="engineering"></a>
## 技术设计

前端基于 **React 19、TypeScript、Tailwind CSS v4、Three.js 和 IndexedDB** 构建。本地试穿、去背、色彩与尺码计算、WebGL 3DGS 渲染均在浏览器端完成；需要真实扩散模型试穿或 3DGS 重建时，可按需对接用户在 Google Colab T4 上运行的开源推理服务。

```mermaid
flowchart LR
    A["本地衣橱 / 自传模特"] --> B[("浏览器 IndexedDB")]
    B --> C["360° 试衣镜与自由叠穿"]
    B --> D["色彩诊断与三维量体"]
    B --> E["批量去背与智能组套"]
    C --> F["AB 对比镜 / OOTD 海报"]
    G["本地 .ply / .splat"] --> H["WebGL EWA 3DGS 引擎"]
    C -. "按需连接自建节点" .-> I["Colab T4 (CatVTON / LGM)"]
    I -. "实穿图 / .splat" .-> H
```

| 设计问题 | 实现 |
| --- | --- |
| 如何在普通浏览器里零插件渲染 3DGS？ | [3DGS 解析器](./src/core/splatParser.ts)支持标准二进制/ASCII `.ply` 与 32 字节 `.splat` 双向编解码；[高斯泼溅引擎](./src/engine3d/GaussianSplatEngine.ts)在 GLSL 中完成 Zwicker EWA 协方差投影，并用 4096 桶计数排序实时做深度排序，无需 `SharedArrayBuffer`。 |
| 为什么引入 Three.js 不会拖慢首屏？ | [主应用入口](./src/App.tsx)对[3D 视图容器](./src/components/mirror/Runway3DView.tsx)（含 `three.js`）及全部 8 个弹窗做 `React.lazy` 按需拆包，首屏仅加载约 112 KB（gzip）核心脚本；切换视图时由 [WebGL 清理工具](./src/engine3d/webglUtils.ts)递归释放 Geometry、Material 与 Texture 显存。 |
| 自传几十件衣服怎么自动去背并组套？ | [去背引擎](./src/core/backgroundRemoval.ts)在端侧通过 CIE-Lab 边缘泛洪与羽化去除背景；[批量组套引擎](./src/core/batchOutfitEngine.ts)结合[色彩和谐度分析](./src/core/colorHarmony.ts)筛选高协调度搭配。 |
| 尺码推荐与本地衣橱数据怎么维护？ | [尺码引擎](./src/core/sizeEngine.ts)依据身高体重与三围计算各部位松紧状态与 3D 雕塑形变；[工作区状态 Hook](./src/hooks/useWardrobeWorkspace.ts)与[搭配/备份引擎](./src/core/outfitEngine.ts)管理撤销重做历史与严格校验的 JSON 备份。 |
| 如何接入开源 Colab T4 或自托管推理与目录扩展？ | 基于 Open-Core 架构提供 [Compute Protocol v1](./src/core/computeProtocol.ts)、[Catalog Manifest v1](./src/core/catalogAdapter.ts) 与不可变 [扩展注册表](./src/core/extensionRegistry.ts)，内置免费 T4 适配器（`colab/`）与标准 HTTP v1 网关，可在顶部「算力扩展」接入舱直接切换与导入目录。 |

更多模块划分与扩展协议见 [架构说明](./docs/ARCHITECTURE.md) 与 [Open-Core 扩展接口规范](./docs/OPEN_CORE_EXTENSIONS.md)。

<details>
<summary><strong>查看工程验证记录与已知局限</strong></summary>

| 检查 | 当前记录 | 覆盖范围 |
| --- | --- | --- |
| `npm run typecheck` | 通过（0 报错） | TypeScript 严格模式（`strict`、`noUnusedLocals`、`noUncheckedIndexedAccess`） |
| `npm run test:coverage` | 59 / 59 通过 | `src/core/` 全部 12 个纯函数与协议引擎，行覆盖率 91.9%，分支覆盖率 81.8% |
| `npm run build` | 通过 | 主入口 `366.6 kB`（gzip `111.9 kB`），`three.js`（`539.4 kB`）与 8 个弹窗按需懒加载 |

**已知局限**
- 内置 6 套精选造型采用预渲染 360° 实拍视频；用户自传的任意新衣服在纯本地模式下通过 2.5D 分层叠穿实时预览，如需真实褶皱与手臂遮挡融合，需要自行启动 `colab/` 中的 CatVTON 服务。
- 内置演示文件 `demo-parisian.splat` 由 4 视角图像重建（58,000 高斯球），用于快速体验浏览器渲染；追求更高细节可拖入多视角 `gsplat` 或 Nerfstudio 导出的 `.ply` / `.splat`。
- 端侧自动去背适合纯色或背景较干净的服装照片；复杂背景建议结合上传弹窗内的魔棒/画笔精修，或通过 Colab `BiRefNet` 处理。

</details>

<a id="start"></a>
## 本地运行

建议使用 Node.js 20+ 和 npm。在项目根目录执行以下命令，然后打开终端显示的本地地址。

```bash
npm ci
npm run dev
```

示例造型、本地衣橱、批量去背、拖入 `.ply` / `.splat`、激光量体与海报导出均无需后端服务或 API 密钥。如果希望在免费 Google Colab T4 GPU 上启用开源 CatVTON 实时试穿或 360° 视频训练 3DGS，请参阅 [Colab 算力使用说明](./colab/README.md)。

<details>
<summary><strong>构建与复现测试</strong></summary>

```bash
npm run typecheck
npm run test:coverage
npm run build
npm run preview
```

</details>

## 许可与商用说明

本项目源代码采用 [PolyForm Noncommercial 1.0.0](./LICENSE) 协议公开，品牌视觉与内置演示素材归属见 [NOTICE](./NOTICE)。

- **免费开放**：个人学习、技术研究、本地体验及非商业自部署均可免费使用与交流，欢迎点亮 **Star** 或提交 Issue。
- **商业授权**：如需用于商业产品集成、SaaS 服务、品牌门店/电商上线、外包交付或去标识定制开发，请先通过 GitHub 联系作者获取商业授权。

---

FitMirror Atelier 用于日常穿搭预览、数字衣橱管理与浏览器端 3DGS 展示。三维量体与尺码建议基于通用版型模型估算，实际合身度请以具体品牌尺码表与面料特性为准。

[PolyForm Noncommercial 1.0.0](./LICENSE) · [版权与商业授权说明](./NOTICE)
