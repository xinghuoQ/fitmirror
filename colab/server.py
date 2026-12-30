"""
FitMirror Atelier — Open-Core Reference GPU Backend (fitmirror.compute.v1)
Google Colab Tesla T4 (16 GB VRAM) & Self-Hosted CUDA Ready

Pipelines (mutually exclusive GPU residency on single 16 GB card):
  1. BiRefNet / Rembg foreground segmentation (`POST /api/v1/segment`)
  2. CatVTON FP16 (< 7.5 GB VRAM) virtual try-on (`POST /api/v1/tryon`)
  3. LGM + ImageDream single-image -> 3DGS `.splat` / `.ply` (`POST /api/v1/reconstruct-3dgs`)
     Runs in-process without compiling `diff_gaussian_rasterization`.
"""

from __future__ import annotations

import base64
import gc
import hmac
import io
import os
import sys
import threading
import time
import types
from typing import Literal, Optional

import numpy as np
import torch
import torch.nn.functional as F
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image, ImageFilter
from pydantic import BaseModel, Field

PROTOCOL_VERSION = "fitmirror.compute.v1"
PROVIDER_NAME = os.environ.get("FITMIRROR_PROVIDER_NAME", "FitMirror Colab T4 Open Backend")
CATVTON_DIR = os.environ.get("FITMIRROR_CATVTON_DIR", "/content/CatVTON")
LGM_DIR = os.environ.get("FITMIRROR_LGM_DIR", "/content/LGM")
SH_C0 = 0.28209479177387814
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)

app = FastAPI(title="FitMirror Atelier Open-Core Compute Backend", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Engine", "X-Elapsed-Ms", "X-Protocol-Version"],
)

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
GPU_LOCK = threading.Lock()
STATE: dict[str, object] = {
    "active_engine": None,
    "catvton": None,
    "lgm_model": None,
    "lgm_opt": None,
    "lgm_rays": None,
    "mvdream": None,
    "rembg_sess": None,
}

SPLAT_DTYPE = np.dtype(
    [
        ("x", "<f4"),
        ("y", "<f4"),
        ("z", "<f4"),
        ("sx", "<f4"),
        ("sy", "<f4"),
        ("sz", "<f4"),
        ("r", "u1"),
        ("g", "u1"),
        ("b", "u1"),
        ("a", "u1"),
        ("q0", "u1"),
        ("q1", "u1"),
        ("q2", "u1"),
        ("q3", "u1"),
    ]
)


def verify_optional_bearer(authorization: Optional[str] = Header(default=None)) -> None:
    """Enforces Bearer auth only when FITMIRROR_AUTH_TOKEN is configured."""
    expected = os.environ.get("FITMIRROR_AUTH_TOKEN", "").strip()
    if not expected:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer authorization token")
    provided = authorization[7:].strip()
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Invalid Bearer authorization token")


def clear_vram() -> None:
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.ipc_collect()


def unload_heavy_models(keep: Optional[str] = None) -> None:
    if keep != "catvton" and STATE["catvton"] is not None:
        STATE["catvton"] = None
    if keep != "lgm":
        STATE["lgm_model"] = None
        STATE["lgm_opt"] = None
        STATE["lgm_rays"] = None
        STATE["mvdream"] = None
    STATE["active_engine"] = keep
    clear_vram()


def decode_b64_image(
    b64_str: str,
    bg_color: tuple[int, int, int] = (255, 255, 255),
) -> Image.Image:
    """Decodes base64 image and composites transparent PNGs onto clean studio white."""
    cleaned = b64_str.strip()
    if not cleaned:
        raise ValueError("图像 Base64 内容为空")
    if "," in cleaned and cleaned.lower().startswith("data:"):
        cleaned = cleaned.split(",", 1)[1]
    try:
        raw = base64.b64decode(cleaned, validate=True)
    except Exception as exc:
        raise ValueError("图像 Base64 编码格式无效") from exc
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except Exception as exc:
        raise ValueError("无法解析图像二进制内容") from exc

    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        canvas = Image.new("RGB", rgba.size, bg_color)
        canvas.paste(rgba, mask=rgba.getchannel("A"))
        return canvas
    return img.convert("RGB")


def encode_image_b64(img: Image.Image, fmt: Literal["JPEG", "PNG"] = "JPEG") -> str:
    buf = io.BytesIO()
    if fmt == "PNG":
        img.convert("RGBA").save(buf, format="PNG", optimize=True)
    else:
        img.convert("RGB").save(buf, format="JPEG", quality=92)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def get_rembg_session():
    if STATE["rembg_sess"] is None:
        from rembg import new_session

        for model_name in ("birefnet-general", "isnet-general-use", "u2net"):
            try:
                STATE["rembg_sess"] = new_session(model_name)
                break
            except Exception:
                continue
        if STATE["rembg_sess"] is None:
            raise RuntimeError("未能初始化 rembg 分割会话")
    return STATE["rembg_sess"]


def remove_background_rgba(img: Image.Image) -> Image.Image:
    from rembg import remove

    return remove(img, session=get_rembg_session()).convert("RGBA")


def build_auto_garment_mask(person_img: Image.Image, category: str) -> Image.Image:
    """Builds anatomical upper/lower/overall inpainting mask from foreground silhouette."""
    w, h = person_img.size
    rgba = remove_background_rgba(person_img)
    alpha = np.asarray(rgba)[:, :, 3] > 25
    ys, _ = np.where(alpha)
    if len(ys) < 100:
        arr = np.zeros((h, w), dtype=np.uint8)
        y0 = int(h * 0.18)
        y1 = int(h * (0.56 if category == "upper" else 0.88))
        arr[y0:y1, int(w * 0.22) : int(w * 0.78)] = 255
        return Image.fromarray(arr, mode="L").filter(ImageFilter.GaussianBlur(6))

    top_y, bot_y = int(ys.min()), int(ys.max())
    span = max(1, bot_y - top_y)
    band = np.zeros_like(alpha, dtype=bool)
    if category == "upper":
        y0, y1 = top_y + int(span * 0.16), top_y + int(span * 0.56)
    elif category == "lower":
        y0, y1 = top_y + int(span * 0.45), top_y + int(span * 0.93)
    else:
        y0, y1 = top_y + int(span * 0.16), top_y + int(span * 0.86)

    band[max(0, y0) : min(h, y1), :] = True
    mask_arr = (alpha & band).astype(np.uint8) * 255
    return (
        Image.fromarray(mask_arr, mode="L")
        .filter(ImageFilter.MaxFilter(9))
        .filter(ImageFilter.GaussianBlur(5))
    )


def pack_splat_arrays(
    positions: np.ndarray,
    scales: np.ndarray,
    rotations: np.ndarray,
    rgb_01: np.ndarray,
    opacities_01: np.ndarray,
    max_splats: int = 65000,
    min_opacity: float = 0.01,
) -> bytes:
    """Vectorized packer for standard 32-byte-per-splat binary format."""
    pos = np.asarray(positions, dtype=np.float32).reshape(-1, 3)
    scl = np.asarray(scales, dtype=np.float32).reshape(-1, 3)
    rot = np.asarray(rotations, dtype=np.float32).reshape(-1, 4)
    rgb = np.asarray(rgb_01, dtype=np.float32).reshape(-1, 3)
    opa = np.asarray(opacities_01, dtype=np.float32).reshape(-1)

    finite_mask = (
        np.isfinite(pos).all(axis=1)
        & np.isfinite(scl).all(axis=1)
        & np.isfinite(rot).all(axis=1)
        & np.isfinite(rgb).all(axis=1)
        & np.isfinite(opa)
        & (opa >= min_opacity)
    )
    pos = pos[finite_mask]
    scl = np.clip(np.abs(scl[finite_mask]), 1e-5, 10.0)
    rot = rot[finite_mask]
    rgb = np.clip(rgb[finite_mask], 0.0, 1.0)
    opa = np.clip(opa[finite_mask], 0.0, 1.0)

    count = len(pos)
    if count == 0:
        raise ValueError("没有有效的 3D 高斯球可供打包")

    importance = opa * (scl[:, 0] * scl[:, 1] * scl[:, 2])
    if count > max_splats:
        top_idx = np.argpartition(-importance, max_splats)[:max_splats]
        order = top_idx[np.argsort(-importance[top_idx])]
    else:
        order = np.argsort(-importance)

    pos = pos[order]
    scl = scl[order]
    rot = rot[order]
    rgb = rgb[order]
    opa = opa[order]

    q_norm = np.linalg.norm(rot, axis=1, keepdims=True)
    q_norm = np.where(q_norm > 1e-8, q_norm, 1.0)
    rot = rot / q_norm

    packed = np.empty(len(pos), dtype=SPLAT_DTYPE)
    packed["x"] = pos[:, 0]
    packed["y"] = pos[:, 1]
    packed["z"] = pos[:, 2]
    packed["sx"] = scl[:, 0]
    packed["sy"] = scl[:, 1]
    packed["sz"] = scl[:, 2]
    packed["r"] = np.clip(np.rint(rgb[:, 0] * 255.0), 0, 255).astype(np.uint8)
    packed["g"] = np.clip(np.rint(rgb[:, 1] * 255.0), 0, 255).astype(np.uint8)
    packed["b"] = np.clip(np.rint(rgb[:, 2] * 255.0), 0, 255).astype(np.uint8)
    packed["a"] = np.clip(np.rint(opa * 255.0), 0, 255).astype(np.uint8)
    packed["q0"] = np.clip(np.rint(rot[:, 0] * 128.0 + 128.0), 0, 255).astype(np.uint8)
    packed["q1"] = np.clip(np.rint(rot[:, 1] * 128.0 + 128.0), 0, 255).astype(np.uint8)
    packed["q2"] = np.clip(np.rint(rot[:, 2] * 128.0 + 128.0), 0, 255).astype(np.uint8)
    packed["q3"] = np.clip(np.rint(rot[:, 3] * 128.0 + 128.0), 0, 255).astype(np.uint8)
    return packed.tobytes()


def gaussians_to_splat_bytes(gaussians: torch.Tensor, max_splats: int = 65000) -> bytes:
    """Packs LGM [B, N, 14] pre-activated Gaussian tensor directly into .splat bytes."""
    g = gaussians[0] if gaussians.ndim == 3 else gaussians
    arr = g.detach().float().cpu().numpy()
    pos = arr[:, 0:3]
    opa = arr[:, 3]
    scl = arr[:, 4:7]
    rot = arr[:, 7:11]
    rgb = arr[:, 11:14]
    return pack_splat_arrays(pos, scl, rot, rgb, opa, max_splats=max_splats)


def ply_to_splat_bytes(ply_path: str, max_splats: int = 65000) -> bytes:
    """Packs standard Inria / LGM 3DGS .ply into compact 32-byte-per-splat binary."""
    from plyfile import PlyData

    plydata = PlyData.read(ply_path)
    vert = plydata["vertex"]
    pos = np.stack(
        [
            np.asarray(vert["x"], dtype=np.float32),
            np.asarray(vert["y"], dtype=np.float32),
            np.asarray(vert["z"], dtype=np.float32),
        ],
        axis=1,
    )
    scl = np.exp(
        np.stack(
            [
                np.asarray(vert["scale_0"], dtype=np.float32),
                np.asarray(vert["scale_1"], dtype=np.float32),
                np.asarray(vert["scale_2"], dtype=np.float32),
            ],
            axis=1,
        )
    )
    rgb = 0.5 + SH_C0 * np.stack(
        [
            np.asarray(vert["f_dc_0"], dtype=np.float32),
            np.asarray(vert["f_dc_1"], dtype=np.float32),
            np.asarray(vert["f_dc_2"], dtype=np.float32),
        ],
        axis=1,
    )
    opa_raw = np.asarray(vert["opacity"], dtype=np.float32)
    opa = 1.0 / (1.0 + np.exp(-np.clip(opa_raw, -30.0, 30.0)))
    rot = np.stack(
        [
            np.asarray(vert["rot_0"], dtype=np.float32),
            np.asarray(vert["rot_1"], dtype=np.float32),
            np.asarray(vert["rot_2"], dtype=np.float32),
            np.asarray(vert["rot_3"], dtype=np.float32),
        ],
        axis=1,
    )
    return pack_splat_arrays(pos, scl, rot, rgb, opa, max_splats=max_splats)


def _install_rasterizer_stub_if_missing() -> None:
    """Allows importing 3DTopia/LGM for forward_gaussians without CUDA rasterizer compilation."""
    if "diff_gaussian_rasterization" in sys.modules:
        return
    try:
        __import__("diff_gaussian_rasterization")
    except ImportError:
        stub = types.ModuleType("diff_gaussian_rasterization")

        class _Stub:
            def __init__(self, *args, **kwargs):
                raise RuntimeError(
                    "diff_gaussian_rasterization is not required for .splat export"
                )

        stub.GaussianRasterizationSettings = _Stub  # type: ignore[attr-defined]
        stub.GaussianRasterizer = _Stub  # type: ignore[attr-defined]
        sys.modules["diff_gaussian_rasterization"] = stub


def load_catvton():
    if STATE["catvton"] is not None:
        return STATE["catvton"]
    unload_heavy_models(keep="catvton")
    if CATVTON_DIR not in sys.path:
        sys.path.insert(0, CATVTON_DIR)
    from huggingface_hub import snapshot_download
    from model.pipeline import CatVTONPipeline

    attn_dir = snapshot_download(repo_id="zhengchong/CatVTON")
    pipe = CatVTONPipeline(
        base_ckpt="booksforcharlie/stable-diffusion-inpainting",
        attn_ckpt=attn_dir,
        attn_ckpt_version="mix",
        weight_dtype=torch.float16 if DEVICE == "cuda" else torch.float32,
        device=DEVICE,
        skip_safety_check=True,
        use_tf32=False,
    )
    STATE["catvton"] = pipe
    return pipe


def load_lgm_stack():
    if STATE["lgm_model"] is not None and STATE["mvdream"] is not None:
        return STATE["lgm_model"], STATE["lgm_opt"], STATE["lgm_rays"], STATE["mvdream"]

    unload_heavy_models(keep="lgm")
    _install_rasterizer_stub_if_missing()
    if LGM_DIR not in sys.path:
        sys.path.insert(0, LGM_DIR)

    from core.models import LGM
    from core.options import config_defaults
    from huggingface_hub import hf_hub_download
    from mvdream.pipeline_mvdream import MVDreamPipeline
    from safetensors.torch import load_file

    opt = config_defaults["big"]
    opt.lambda_lpips = 0.0  # Skip VGG LPIPS download/VRAM during inference

    ckpt_path = os.path.join(LGM_DIR, "pretrained", "model_fp16_fixrot.safetensors")
    if not os.path.exists(ckpt_path):
        os.makedirs(os.path.dirname(ckpt_path), exist_ok=True)
        hf_hub_download(
            repo_id="ashawkey/LGM",
            filename="model_fp16_fixrot.safetensors",
            local_dir=os.path.dirname(ckpt_path),
        )

    model = LGM(opt)
    ckpt = load_file(ckpt_path, device="cpu")
    model.load_state_dict(ckpt, strict=False)
    model = (model.half() if DEVICE == "cuda" else model.float()).to(DEVICE)
    model.eval()
    rays = model.prepare_default_rays(torch.device(DEVICE))

    mvdream = MVDreamPipeline.from_pretrained(
        "ashawkey/imagedream-ipmv-diffusers",
        torch_dtype=torch.float16 if DEVICE == "cuda" else torch.float32,
        trust_remote_code=True,
    )
    # Keep MVDream on CPU until called to protect T4 16 GB VRAM headroom
    mvdream = mvdream.to("cpu")

    STATE["lgm_model"] = model
    STATE["lgm_opt"] = opt
    STATE["lgm_rays"] = rays
    STATE["mvdream"] = mvdream
    return model, opt, rays, mvdream


def run_lgm_reconstruct(img: Image.Image) -> bytes:
    """Runs ImageDream 4-view diffusion + LGM forward_gaussians in-process -> .splat."""
    from kiui.op import recenter
    import torchvision.transforms.functional as TF

    model, opt, rays_embeddings, mvdream = load_lgm_stack()

    rgba = np.asarray(remove_background_rgba(img), dtype=np.uint8)
    mask = rgba[..., 3] > 20
    if not np.any(mask):
        mask = np.ones(rgba.shape[:2], dtype=bool)
    centered = recenter(rgba, mask, border_ratio=0.2).astype(np.float32) / 255.0
    rgb_white = centered[..., :3] * centered[..., 3:4] + (1.0 - centered[..., 3:4])

    # Stage 1: Generate 4 canonical views on GPU, then offload MVDream back to CPU
    mvdream.to(DEVICE)
    try:
        with torch.inference_mode():
            mv = mvdream("", rgb_white, guidance_scale=5.0, num_inference_steps=30, elevation=0)
    finally:
        mvdream.to("cpu")
        clear_vram()

    mv_stack = np.stack([mv[1], mv[2], mv[3], mv[0]], axis=0)
    inp = torch.from_numpy(mv_stack).permute(0, 3, 1, 2).float().to(DEVICE)
    inp = F.interpolate(
        inp,
        size=(opt.input_size, opt.input_size),
        mode="bilinear",
        align_corners=False,
    )
    inp = TF.normalize(inp, IMAGENET_MEAN, IMAGENET_STD)
    inp = torch.cat([inp, rays_embeddings], dim=1).unsqueeze(0)

    # Stage 2: LGM UNet forward pass -> direct .splat binary packing
    with torch.inference_mode():
        if DEVICE == "cuda":
            with torch.autocast(device_type="cuda", dtype=torch.float16):
                gaussians = model.forward_gaussians(inp)
        else:
            gaussians = model.forward_gaussians(inp)

    return gaussians_to_splat_bytes(gaussians)


def build_capabilities_payload() -> dict:
    gpu_name = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
    total_gb, free_gb = 0.0, 0.0
    if torch.cuda.is_available():
        free_b, total_b = torch.cuda.mem_get_info(0)
        total_gb = round(total_b / (1024**3), 2)
        free_gb = round(free_b / (1024**3), 2)
    return {
        "ok": True,
        "protocol_version": PROTOCOL_VERSION,
        "provider_name": PROVIDER_NAME,
        "gpu_name": gpu_name,
        "vram_total_gb": total_gb,
        "vram_free_gb": free_gb,
        "capabilities": {
            "tryon": True,
            "reconstruct3dgs": True,
            "segment": True,
            "video360": False,
        },
        "engines": {
            "segmentation": "BiRefNet / Rembg",
            "vton": "CatVTON-FP16",
            "reconstruct_3dgs": "LGM-3DGS",
        },
    }


class TryOnPayload(BaseModel):
    person_image: str
    garment_image: str
    category: Literal["upper", "lower", "overall"] = "upper"
    steps: int = Field(default=28, ge=12, le=50)
    guidance: float = Field(default=2.5, ge=1.0, le=10.0)
    seed: int = 42


class ReconstructPayload(BaseModel):
    image: str
    format: Literal["splat", "ply"] = "splat"


class SegmentPayload(BaseModel):
    image: str


@app.get("/health", dependencies=[Depends(verify_optional_bearer)])
def health():
    return build_capabilities_payload()


@app.get("/v1/capabilities", dependencies=[Depends(verify_optional_bearer)])
def capabilities():
    return build_capabilities_payload()


@app.post("/api/v1/segment", dependencies=[Depends(verify_optional_bearer)])
def api_segment(payload: SegmentPayload):
    t0 = time.perf_counter()
    try:
        img = decode_b64_image(payload.image)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        with GPU_LOCK:
            cutout = remove_background_rgba(img)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "result_image": f"data:image/png;base64,{encode_image_b64(cutout, fmt='PNG')}",
            "elapsed_ms": elapsed_ms,
            "engine": "BiRefNet / Rembg",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/tryon", dependencies=[Depends(verify_optional_bearer)])
def api_tryon(payload: TryOnPayload):
    t0 = time.perf_counter()
    try:
        person = decode_b64_image(payload.person_image)
        garment = decode_b64_image(payload.garment_image, bg_color=(255, 255, 255))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        with GPU_LOCK:
            mask = build_auto_garment_mask(person, payload.category)
            pipe = load_catvton()
            generator = torch.Generator(device=DEVICE).manual_seed(payload.seed)
            with torch.inference_mode():
                result = pipe(
                    image=person,
                    condition_image=garment,
                    mask=mask,
                    num_inference_steps=payload.steps,
                    guidance_scale=payload.guidance,
                    generator=generator,
                )[0]
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "result_image": encode_image_b64(result, fmt="JPEG"),
            "elapsed_ms": elapsed_ms,
            "engine": "CatVTON-FP16",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/reconstruct-3dgs", dependencies=[Depends(verify_optional_bearer)])
def api_reconstruct_3dgs(payload: ReconstructPayload):
    t0 = time.perf_counter()
    try:
        img = decode_b64_image(payload.image)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        with GPU_LOCK:
            splat_bytes = run_lgm_reconstruct(img)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return Response(
            content=splat_bytes,
            media_type="application/octet-stream",
            headers={
                "X-Engine": "LGM-3DGS",
                "X-Elapsed-Ms": str(elapsed_ms),
                "X-Protocol-Version": PROTOCOL_VERSION,
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
