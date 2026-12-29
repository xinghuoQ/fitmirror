# FitMirror Atelier — 零成本开源 Colab T4 算力后端（路线 B + 3DGS 进阶版）

本目录提供两份开箱即用、针对 **Google Colab 免费 Tesla T4（16GB 显存）** 深度显存优化的 Jupyter Notebook：

> 💡 **零本地流量提示**：所有开源模型权重（BiRefNet、CatVTON、LGM、gsplat）均在 **Google Colab 云端机房光纤** 下载，**不消耗你本机/手机流量**！本机浏览器仅收发几百 KB 的图片与压缩 `.splat` 模型。

---

## 1. 在线实时 AI 试穿 + 单图转 3DGS 后端服务

- 文件：[FitMirror_Colab_T4_Backend.ipynb](./FitMirror_Colab_T4_Backend.ipynb)
- 一键在 Colab 打开：
  `https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Colab_T4_Backend.ipynb`
- **包含完整开源管线**：
  1. **人像/服装分割**：`rembg`（BiRefNet / u2net_cloth_seg）发丝级自动抠图与版型 Mask 提取
  2. **写实虚拟试穿**：`CatVTON (FP16)` — 显存占用 < 7.5 GB，T4 上约 10–15 秒生成真光影、真褶皱、真手臂遮挡的实穿图，支持 `upper / lower / overall`
  3. **单图转 3DGS 高斯模型**：`LGM (Large Multi-View Gaussian Model)` — 1 张试穿图 12 秒生成 3D 高斯球并实时打包为标准 32 字节 `.splat` 返回前端
  4. **免费 HTTPS 公网隧道**：内置 `cloudflared`（零成本、无需注册账号、无请求次数限制），启动后将打印的 `https://xxxx.trycloudflare.com` 粘贴进网页端右上角「**Colab T4 算力舱**」即可实时联动！

---

## 2. 360° 实拍视频 → 真 `gsplat` 3DGS 精细重建（进阶最高画质）

- 文件：[FitMirror_Video_to_3DGS_T4.ipynb](./FitMirror_Video_to_3DGS_T4.ipynb)
- 一键在 Colab 打开：
  `https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Video_to_3DGS_T4.ipynb`
- **工作流**：
  1. 上传任意 360° 转身视频（如本仓库的 `parisian-spin360.mp4` 或手机拍摄的真人模特转身视频）
  2. 自动抽帧 + BiRefNet 去背（剔除房间杂物防止悬浮噪点）+ 生成高精度环形转台相机位姿（免 COLMAP 失败）
  3. 在 T4 GPU 上用开源 **`gsplat`** 跑 3,000–7,000 步真实 L1 + SSIM 高斯优化（约 2.5 分钟）
  4. 一键导出标准 `.ply` 与轻量化 `.splat`（2–4 MB），直接拖入 FitMirror「**3DGS 实景空间**」即可 60fps 实时任意视角漫游！
