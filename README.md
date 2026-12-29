# FitMirror Atelier — 智慧虚拟试衣间 & 3DGS 实景工作室 (V7.0 · 路线 B 进阶版)

> **集「WebGL 实时 3DGS 高斯泼溅引擎（支持拖入本地 `.ply`/`.splat`）· 零成本开源 Colab T4 算力后端（BiRefNet + CatVTON + LGM / gsplat）· 6/6 全系列 AI 360° 动态试衣镜 · 3D 激光量体扫描 · 专属全身模特照上传与海量衣物批量组套 · 4K 大屏投影模式」于一体的商业立项与招标级平台。**

🌐 **在线体验**：[https://xinghuoq.github.io/fitmirror/](https://xinghuoq.github.io/fitmirror/)

---

## 核心技术路线（路线 B 全开源 · 零 API 成本）

### 1. 真 3DGS 实景空间（WebGL EWA 实时渲染）
- **标准格式原生支持**：无需安装客户端、无 SharedArrayBuffer 跨域报错，浏览器端直接拖入标准 Inria / `gsplat` / Nerfstudio / LGM 导出的 **`.ply`** 或 32 字节 **`.splat`** 即可 60fps 实时漫游。
- **科研/工程级检视工具**：支持 **Zwicker EWA 高斯渲染 / 点云质心检视 / 深度热力场** 三模式切换、高斯核缩放、Alpha 裁切、Y 轴翻转（兼容 COLMAP/OpenCV 坐标系）、浏览器内一键压缩导出 `.splat`，以及一键录制 5s `.webm` 演示视频。
- **自带 4 视角 3DGS 演示样例**：开箱即内置基于 4 视角实拍重建的 `demo-parisian.splat`（48,000 高斯球），零流量即时体验。

### 2. 零成本 Google Colab T4 开源算力后端（`colab/`）
- **[FitMirror_Colab_T4_Backend.ipynb](./colab/FitMirror_Colab_T4_Backend.ipynb)**：一键在免费 Colab T4（16GB 显存）启动 `BiRefNet + CatVTON (FP16) + LGM 3DGS` FastAPI 服务 + 免费 `cloudflared` 公网 HTTPS 隧道，粘贴地址进网页顶部「**Colab 算力**」即可在浏览器中直接一键运行真 AI 换装与单图转 3DGS。
- **[FitMirror_Video_to_3DGS_T4.ipynb](./colab/FitMirror_Video_to_3DGS_T4.ipynb)**：上传任意 360° 模特转身视频，2.5 分钟用开源 `gsplat` 训练真实 3DGS 并下载 `.splat` 拖入本平台。
- **零本机流量**：所有模型权重均在 Google Colab 云端机房下载，不消耗本地流量。

### 3. 四重旗舰工作台与双高定主题
- **AI 360° 试衣镜**：全部 6 套精选男女装造型均支持左右手拖 360° 丝滑环视 + 真实走秀/摆拍视频 + 2.5× 织物微距 + CatVTON 实时融合 + 一键转 3DGS。
- **3DGS & 激光量体**：一侧为真 WebGL 3DGS 空间，一侧为纯净的哑光白瓷/黑曜/香槟雕塑三维激光量体扫描仪（含垂直全息扫描面、悬浮 cm 围度标注与 `XS–XXL` 松紧预警）。
- **AB 实拍对比镜 & OOTD 展板**：同模特中轴滑帘实拍对比、CIE-Lab 色彩诊断与 1080×1440 高清方案海报导出。
- **海量衣橱与专属模特拓展**：支持上传本人/品牌全身模特照、批量拖入几十件衣服自动去背、今日试衣架快速混搭、Top 12 智能组套连穿走秀；支持暗夜画廊/高定象牙双主题与快捷键 `F` 4K 大屏投影模式。

---

## 立项与招标配套文档
- [docs/RFP_TECH_SPEC.md](./docs/RFP_TECH_SPEC.md) — **《技术招标规格书 (RFP / SOW · 含 4 条防“水货”强制验收红线)》**
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — **《系统架构与 3DGS / AI VTON 技术白皮书》**
- [docs/PROPOSAL.md](./docs/PROPOSAL.md) — **《项目立项可行性方案书》**
- [colab/README.md](./colab/README.md) — **《Colab T4 零成本开源部署指南》**

---

## 本地开发与验证

```bash
npm install
npm run dev
npm run typecheck
npm run test:coverage
npm run build
```
