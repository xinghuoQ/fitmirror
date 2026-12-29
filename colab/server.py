"""
FitMirror Atelier — Zero-Cost Open-Source GPU Backend (Google Colab T4 16GB Ready)
Pipeline:
  1. BiRefNet / Rembg foreground & garment mask extraction
  2. CatVTON (FP16, < 7.5 GB VRAM) photorealistic virtual try-on
  3. LGM (Large Multi-View Gaussian Model) single-image -> 3DGS .ply -> 32-byte .splat
"""

import base64
import gc
import io
import math
import os
import struct
import subprocess
import sys
import time
from typing import Literal, Optional

import numpy as np
import torch
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image, ImageFilter
from pydantic import BaseModel

app = FastAPI(title="FitMirror Atelier Open-Source T4 Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
STATE = {"active_engine": None, "catvton": None, "rembg_sess": None}


def clear_vram() -> None:
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.ipc_collect()


def unload_heavy_models(keep: Optional[str] = None) -> None:
    if keep != "catvton" and STATE["catvton"] is not None:
        STATE["catvton"] = None
    STATE["active_engine"] = keep
    clear_vram()


def decode_b64_image(b64_str: str) -> Image.Image:
    if "," in b64_str:
        b64_str = b64_str.split(",", 1)[1]
    raw = base64.b64decode(b64_str)
    return Image.open(io.BytesIO(raw)).convert("RGB")


def encode_image_b64(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=92)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def get_rembg_session():
    if STATE["rembg_sess"] is None:
        from rembg import new_session

        try:
            STATE["rembg_sess"] = new_session("birefnet-general")
        except Exception:
            STATE["rembg_sess"] = new_session("u2net")
    return STATE["rembg_sess"]


def build_auto_garment_mask(person_img: Image.Image, category: str) -> Image.Image:
    """Builds anatomical upper/lower/overall inpainting mask from BiRefNet silhouette."""
    from rembg import remove

    w, h = person_img.size
    rgba = remove(person_img, session=get_rembg_session()).convert("RGBA")
    alpha = np.array(rgba)[:, :, 3] > 25
    ys, _ = np.where(alpha)
    if len(ys) < 100:
        arr = np.zeros((h, w), dtype=np.uint8)
        y0 = int(h * 0.18)
        y1 = int(h * (0.56 if category == "upper" else 0.88))
        arr[y0:y1, int(w * 0.22) : int(w * 0.78)] = 255
        return Image.fromarray(arr).filter(ImageFilter.GaussianBlur(6))

    top_y, bot_y = int(ys.min()), int(ys.max())
    span = max(1, bot_y - top_y)
    band = np.zeros_like(alpha, dtype=bool)
    if category == "upper":
        y0, y1 = top_y + int(span * 0.16), top_y + int(span * 0.54)
    elif category == "lower":
        y0, y1 = top_y + int(span * 0.45), top_y + int(span * 0.92)
    else:
        y0, y1 = top_y + int(span * 0.16), top_y + int(span * 0.84)

    band[max(0, y0) : min(h, y1), :] = True
    mask_arr = ((alpha & band).astype(np.uint8)) * 255
    return (
        Image.fromarray(mask_arr, mode="L")
        .filter(ImageFilter.MaxFilter(9))
        .filter(ImageFilter.GaussianBlur(5))
    )


def load_catvton():
    if STATE["catvton"] is not None:
        return STATE["catvton"]
    unload_heavy_models(keep="catvton")
    sys.path.insert(0, "/content/CatVTON")
    from huggingface_hub import snapshot_download
    from model.pipeline import CatVTONPipeline

    attn_dir = snapshot_download(repo_id="zhengchong/CatVTON")
    pipe = CatVTONPipeline(
        base_ckpt="booksforcharlie/stable-diffusion-inpainting",
        attn_ckpt=attn_dir,
        attn_ckpt_version="mix",
        weight_dtype=torch.float16,
        device=DEVICE,
        skip_safety_check=True,
    )
    STATE["catvton"] = pipe
    return pipe


def ply_to_splat_bytes(ply_path: str, max_splats: int = 65000) -> bytes:
    """Packs standard Inria/LGM 3DGS .ply into compact 32-byte-per-splat binary."""
    from plyfile import PlyData

    plydata = PlyData.read(ply_path)
    vert = plydata["vertex"]
    n = len(vert)
    sh_c0 = 0.28209479177387814

    xs = np.asarray(vert["x"], dtype=np.float32)
    ys = np.asarray(vert["y"], dtype=np.float32)
    zs = np.asarray(vert["z"], dtype=np.float32)
    s0 = np.exp(np.asarray(vert["scale_0"], dtype=np.float32))
    s1 = np.exp(np.asarray(vert["scale_1"], dtype=np.float32))
    s2 = np.exp(np.asarray(vert["scale_2"], dtype=np.float32))
    dc0 = np.asarray(vert["f_dc_0"], dtype=np.float32)
    dc1 = np.asarray(vert["f_dc_1"], dtype=np.float32)
    dc2 = np.asarray(vert["f_dc_2"], dtype=np.float32)
    op = 1.0 / (1.0 + np.exp(-np.asarray(vert["opacity"], dtype=np.float32)))
    r0 = np.asarray(vert["rot_0"], dtype=np.float32)
    r1 = np.asarray(vert["rot_1"], dtype=np.float32)
    r2 = np.asarray(vert["rot_2"], dtype=np.float32)
    r3 = np.asarray(vert["rot_3"], dtype=np.float32)

    imp = op * (s0 * s1 * s2)
    order = np.argsort(-imp)[: min(n, max_splats)]

    out = bytearray(len(order) * 32)
    for dst, i in enumerate(order):
        r = int(np.clip((0.5 + sh_c0 * dc0[i]) * 255.0, 0, 255))
        g = int(np.clip((0.5 + sh_c0 * dc1[i]) * 255.0, 0, 255))
        b = int(np.clip((0.5 + sh_c0 * dc2[i]) * 255.0, 0, 255))
        a = int(np.clip(op[i] * 255.0, 0, 255))
        qlen = math.sqrt(r0[i] ** 2 + r1[i] ** 2 + r2[i] ** 2 + r3[i] ** 2) or 1.0
        q0 = int(np.clip((r0[i] / qlen) * 128 + 128, 0, 255))
        q1 = int(np.clip((r1[i] / qlen) * 128 + 128, 0, 255))
        q2 = int(np.clip((r2[i] / qlen) * 128 + 128, 0, 255))
        q3 = int(np.clip((r3[i] / qlen) * 128 + 128, 0, 255))
        struct.pack_into(
            "<ffffffBBBBBBBB",
            out,
            dst * 32,
            float(xs[i]),
            float(ys[i]),
            float(zs[i]),
            float(s0[i]),
            float(s1[i]),
            float(s2[i]),
            r,
            g,
            b,
            a,
            q0,
            q1,
            q2,
            q3,
        )
    return bytes(out)


def run_lgm_reconstruct(img: Image.Image) -> bytes:
    """Runs LGM single-image -> 4-view -> 3DGS .ply -> 32-byte .splat on T4."""
    unload_heavy_models(keep="lgm")
    from rembg import remove

    work_dir = "/tmp/fitmirror_lgm"
    out_dir = os.path.join(work_dir, "out")
    os.makedirs(out_dir, exist_ok=True)
    in_path = os.path.join(work_dir, "input.png")

    rgba = remove(img, session=get_rembg_session()).convert("RGBA")
    rgba.save(in_path)

    ckpt_path = "/content/LGM/pretrained/model_fp16_fixrot.safetensors"
    if not os.path.exists(ckpt_path):
        os.makedirs(os.path.dirname(ckpt_path), exist_ok=True)
        from huggingface_hub import hf_hub_download

        hf_hub_download(
            repo_id="ashawkey/LGM",
            filename="model_fp16_fixrot.safetensors",
            local_dir=os.path.dirname(ckpt_path),
        )

    cmd = [
        sys.executable,
        "/content/LGM/infer.py",
        "big",
        "--resume",
        ckpt_path,
        "--workspace",
        out_dir,
        "--test_path",
        in_path,
    ]
    res = subprocess.run(cmd, cwd="/content/LGM", capture_output=True, text=True)
    ply_path = os.path.join(out_dir, "input.ply")
    if res.returncode != 0 or not os.path.exists(ply_path):
        raise RuntimeError(f"LGM 推理异常: {res.stderr[-400:]}")
    return ply_to_splat_bytes(ply_path)


class TryOnPayload(BaseModel):
    person_image: str
    garment_image: str
    category: Literal["upper", "lower", "overall"] = "upper"
    steps: int = 28
    guidance: float = 2.5


class ReconstructPayload(BaseModel):
    image: str


@app.get("/health")
def health():
    gpu_name = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
    total_gb, free_gb = 0.0, 0.0
    if torch.cuda.is_available():
        free_b, total_b = torch.cuda.mem_get_info(0)
        total_gb = round(total_b / (1024**3), 2)
        free_gb = round(free_b / (1024**3), 2)
    return {
        "ok": True,
        "gpu_name": gpu_name,
        "vram_total_gb": total_gb,
        "vram_free_gb": free_gb,
        "engines": {
            "segmentation": "BiRefNet / Rembg",
            "vton": "CatVTON-FP16",
            "reconstruct_3dgs": "LGM-3DGS",
        },
    }


@app.post("/api/v1/tryon")
def api_tryon(payload: TryOnPayload):
    t0 = time.time()
    try:
        person = decode_b64_image(payload.person_image).resize((768, 1024), Image.LANCZOS)
        garment = decode_b64_image(payload.garment_image).resize((768, 1024), Image.LANCZOS)
        mask = build_auto_garment_mask(person, payload.category)

        pipe = load_catvton()
        generator = torch.Generator(device=DEVICE).manual_seed(42)
        result = pipe(
            image=person,
            condition_image=garment,
            mask=mask,
            num_inference_steps=max(12, min(50, payload.steps)),
            guidance_scale=payload.guidance,
            generator=generator,
        )[0]

        elapsed_ms = int((time.time() - t0) * 1000)
        return {
            "result_image": encode_image_b64(result),
            "elapsed_ms": elapsed_ms,
            "engine": "CatVTON-FP16",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/reconstruct-3dgs")
def api_reconstruct_3dgs(payload: ReconstructPayload):
    try:
        img = decode_b64_image(payload.image)
        splat_bytes = run_lgm_reconstruct(img)
        return Response(
            content=splat_bytes,
            media_type="application/octet-stream",
            headers={"X-Engine": "LGM-3DGS"},
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
