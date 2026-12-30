# Colab T4 开源算力后端说明

本目录包含两份适配 **Google Colab 免费 Tesla T4（16GB 显存）** 的 Notebook 与兼容 Open-Core **`fitmirror.compute.v1`** 协议的参考推理服务代码。所有模型权重均在 Colab 云端机房下载，本机浏览器仅传输输入图片与生成的 `.splat` 文件。

## 1. 在线实时试穿、分割与单图转 3DGS

- Notebook：[FitMirror_Colab_T4_Backend.ipynb](./FitMirror_Colab_T4_Backend.ipynb)
- 服务端代码：[server.py](./server.py)（单元测试：[test_server.py](./test_server.py)）
- Colab 直达链接：`https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Colab_T4_Backend.ipynb`

依次运行 Notebook 单元格后，服务会在单卡 16GB T4 上通过线程互斥锁与显存切换按需加载以下开源模块，并通过 `cloudflared` 生成临时 HTTPS 地址：

| 接口 | 模型管线 | 说明 |
| --- | --- | --- |
| `GET /v1/capabilities` / `GET /health` | 能力探测 | 返回 `fitmirror.compute.v1` 协议版本、GPU 显存与能力开关位 |
| `POST /api/v1/segment` | `BiRefNet / Rembg` | 返回带透明通道的高精前景 PNG 抠图 |
| `POST /api/v1/tryon` | `BiRefNet` + `CatVTON (FP16)` | 接收人像图与单品图（自动将透明单品合成为纯净白底并保持原比例），约 10–15 秒返回融合试穿图 |
| `POST /api/v1/reconstruct-3dgs` | `3DTopia/LGM` + `ImageDream` | 进程内推理（免编译 CUDA 光栅器），直接将张量打包为 32 字节 `.splat` 二进制流 |

将终端打印的 `https://xxxx.trycloudflare.com` 填入 FitMirror 顶部「算力扩展」接入舱即可使用；若在 Cell 3 设置了 `AUTH_TOKEN`，可切换到「标准协议接入 (v1)」标签填入会话级 Bearer 令牌连接。

## 2. 360° 实拍视频训练 3DGS

- Notebook：[FitMirror_Video_to_3DGS_T4.ipynb](./FitMirror_Video_to_3DGS_T4.ipynb)
- Colab 直达链接：`https://colab.research.google.com/github/xinghuoQ/fitmirror/blob/main/colab/FitMirror_Video_to_3DGS_T4.ipynb`

流程：上传一段 360° 模特转身视频（或直接使用内置 `parisian-spin360.mp4` 示例）→ 按视频实际时长均匀抽帧与 `BiRefNet` 前景去背 → 使用开源 `gsplat` 进行 L1 + 轮廓 + 尺度正则优化（约 2.5 分钟）并在 Notebook 内渲染 4 视角质检图 → 同时导出正向 `.splat` 与标准 Inria `.ply`，拖入网页端「3DGS & 量体」即可 60fps 旋转检视。

## 3. 本地运行后端契约测试

无需下载大模型即可在本地验证 `server.py` 协议、鉴权与 `.splat` 二进制打包逻辑：

```bash
pytest colab/test_server.py -v
```
