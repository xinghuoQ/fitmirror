# Colab T4 开源算力后端说明

本目录包含两份适配 **Google Colab 免费 Tesla T4（16GB 显存）** 的 Notebook 与对应推理服务代码。所有模型权重均在 Colab 云端环境下载，本机浏览器仅传输输入图片与生成的 `.splat` 文件。

## 1. 在线实时试穿与单图转 3DGS

- Notebook：[FitMirror_Colab_T4_Backend.ipynb](./FitMirror_Colab_T4_Backend.ipynb)
- 服务端代码：[server.py](./server.py)
- Colab 直达链接：`https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Colab_T4_Backend.ipynb`

依次运行 Notebook 单元格后，服务会在单卡 16GB T4 上按需互斥加载以下开源模块，并通过 `cloudflared` 生成临时 HTTPS 地址：

| 接口 | 模型管线 | 说明 |
| --- | --- | --- |
| `GET /health` | 状态检查 | 返回当前 GPU 型号、显存及可用推理能力 |
| `POST /api/v1/tryon` | `BiRefNet` + `CatVTON (FP16)` | 接收人像图与单品图（`upper` / `lower` / `overall`），约 10–15 秒返回融合试穿图 |
| `POST /api/v1/reconstruct-3dgs` | `LGM` | 从单张试穿图生成 3D 高斯球并打包为 32 字节 `.splat` 二进制流 |

将终端打印的 `https://xxxx.trycloudflare.com` 填入 FitMirror 顶部「Colab 算力」弹窗，连接测试通过后即可在网页端直接使用。

## 2. 360° 实拍视频训练 3DGS

- Notebook：[FitMirror_Video_to_3DGS_T4.ipynb](./FitMirror_Video_to_3DGS_T4.ipynb)
- Colab 直达链接：`https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Video_to_3DGS_T4.ipynb`

流程：上传一段 360° 模特转身视频 → 自动抽帧与 `BiRefNet` 前景去背 → 生成环形相机位姿 → 使用开源 `gsplat` 进行 L1 + Alpha 高斯优化（约 2–3 分钟）→ 导出 `.ply` 与压缩 `.splat`（2–4 MB），拖入网页端「3DGS 空间」即可 60fps 旋转检视。
