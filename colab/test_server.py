"""Unit & FastAPI contract tests for colab/server.py (fitmirror.compute.v1)."""

from __future__ import annotations

import ast
import base64
import io
import json
import struct
import sys
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient
from PIL import Image

COLAB_DIR = Path(__file__).resolve().parent
if str(COLAB_DIR) not in sys.path:
    sys.path.insert(0, str(COLAB_DIR))

import server  # noqa: E402


def _make_b64_png(rgba: tuple[int, int, int, int], size: tuple[int, int] = (32, 32)) -> str:
    img = Image.new("RGBA", size, rgba)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _make_b64_jpeg(rgb: tuple[int, int, int], size: tuple[int, int] = (48, 64)) -> str:
    img = Image.new("RGB", size, rgb)
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.delenv("FITMIRROR_AUTH_TOKEN", raising=False)
    return TestClient(server.app)


def test_decode_b64_image_composites_rgba_onto_white_and_rejects_bad_input() -> None:
    transparent_png = _make_b64_png((0, 0, 0, 0), size=(16, 16))
    decoded = server.decode_b64_image(f"data:image/png;base64,{transparent_png}")
    assert decoded.mode == "RGB"
    assert decoded.getpixel((8, 8)) == (255, 255, 255)

    semi_red = _make_b64_png((200, 0, 0, 255), size=(16, 16))
    decoded_red = server.decode_b64_image(semi_red)
    assert decoded_red.getpixel((4, 4)) == (200, 0, 0)

    with pytest.raises(ValueError, match="为空"):
        server.decode_b64_image("   ")
    with pytest.raises(ValueError, match="Base64"):
        server.decode_b64_image("%%%not-base64%%%")
    with pytest.raises(ValueError, match="无法解析"):
        server.decode_b64_image(base64.b64encode(b"not-an-image").decode("ascii"))


def test_gaussians_to_splat_bytes_packs_valid_32byte_records() -> None:
    # Build 3 splats: 1 high-importance, 1 low-importance, 1 NaN (should be dropped)
    g = torch.tensor(
        [
            [
                # pos(3), opacity(1), scale(3), rot(4), rgb(3)
                [0.1, 0.5, -0.2, 0.9, 0.05, 0.05, 0.05, 2.0, 0.0, 0.0, 0.0, 1.0, 0.5, 0.0],
                [-0.3, -0.2, 0.4, 0.5, 0.01, 0.01, 0.01, 0.0, 1.0, 0.0, 0.0, 0.0, 0.25, 1.0],
                [float("nan"), 0.0, 0.0, 0.9, 0.1, 0.1, 0.1, 1.0, 0.0, 0.0, 0.0, 0.5, 0.5, 0.5],
            ]
        ],
        dtype=torch.float32,
    )
    raw = server.gaussians_to_splat_bytes(g, max_splats=10)
    assert len(raw) == 2 * 32

    # First splat should be the higher-importance one
    x, y, z, sx, sy, sz, r, g_ch, b, a, q0, q1, q2, q3 = struct.unpack_from(
        "<ffffffBBBBBBBB", raw, 0
    )
    assert pytest.approx((x, y, z), abs=1e-5) == (0.1, 0.5, -0.2)
    assert pytest.approx((sx, sy, sz), abs=1e-5) == (0.05, 0.05, 0.05)
    assert (r, g_ch, b) == (255, 128, 0)
    assert a == round(0.9 * 255)
    # Normalized [1, 0, 0, 0] -> (255, 128, 128, 128)
    assert (q0, q1, q2, q3) == (255, 128, 128, 128)


def test_capabilities_and_health_match_open_core_protocol_v1(client: TestClient) -> None:
    for path in ("/v1/capabilities", "/health"):
        resp = client.get(path, headers={"Origin": "https://xinghuoq.github.io"})
        assert resp.status_code == 200
        body = resp.json()
        assert body["ok"] is True
        assert body["protocol_version"] == "fitmirror.compute.v1"
        assert body["capabilities"]["tryon"] is True
        assert body["capabilities"]["reconstruct3dgs"] is True
        assert body["capabilities"]["segment"] is True
        assert "vton" in body["engines"]
        assert "X-Engine" in resp.headers.get("access-control-expose-headers", "")


def test_optional_bearer_auth_enforced_when_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("FITMIRROR_AUTH_TOKEN", "studio-secret-42")
    authed_client = TestClient(server.app)

    assert authed_client.get("/v1/capabilities").status_code == 401
    assert (
        authed_client.get(
            "/v1/capabilities", headers={"Authorization": "Bearer wrong-token"}
        ).status_code
        == 401
    )
    ok_resp = authed_client.get(
        "/v1/capabilities", headers={"Authorization": "Bearer studio-secret-42"}
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["ok"] is True


def test_segment_endpoint_returns_png_data_url_and_validates_payload(
    client: TestClient,
) -> None:
    bad = client.post("/api/v1/segment", json={"image": "not-valid!"})
    assert bad.status_code == 400

    fake_rgba = Image.new("RGBA", (32, 32), (120, 90, 70, 200))
    with patch.object(server, "remove_background_rgba", return_value=fake_rgba):
        resp = client.post("/api/v1/segment", json={"image": _make_b64_jpeg((10, 20, 30))})
    assert resp.status_code == 200
    data = resp.json()
    assert data["result_image"].startswith("data:image/png;base64,")
    assert data["engine"] == "BiRefNet / Rembg"
    assert isinstance(data["elapsed_ms"], int)


def test_tryon_endpoint_preserves_aspect_and_returns_jpeg(client: TestClient) -> None:
    person_b64 = _make_b64_jpeg((220, 210, 200), size=(60, 80))
    garment_b64 = _make_b64_png((180, 120, 90, 255), size=(40, 40))

    captured: dict[str, object] = {}

    def fake_pipe(**kwargs):
        captured.update(kwargs)
        return [Image.new("RGB", (60, 80), (190, 150, 120))]

    fake_mask = Image.new("L", (60, 80), 255)
    with (
        patch.object(server, "build_auto_garment_mask", return_value=fake_mask),
        patch.object(server, "load_catvton", return_value=fake_pipe),
    ):
        resp = client.post(
            "/api/v1/tryon",
            json={
                "person_image": person_b64,
                "garment_image": garment_b64,
                "category": "upper",
                "steps": 24,
                "guidance": 2.5,
            },
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["engine"] == "CatVTON-FP16"
    assert len(body["result_image"]) > 30
    # Ensure garment was NOT stretched before CatVTON's own resize_and_padding
    assert captured["image"].size == (60, 80)  # type: ignore[union-attr]
    assert captured["condition_image"].size == (40, 40)  # type: ignore[union-attr]
    assert captured["num_inference_steps"] == 24


def test_reconstruct_3dgs_returns_binary_stream_with_exposed_headers(
    client: TestClient,
) -> None:
    fake_splat = b"\x00" * 64
    with patch.object(server, "run_lgm_reconstruct", return_value=fake_splat):
        resp = client.post(
            "/api/v1/reconstruct-3dgs",
            json={"image": _make_b64_jpeg((150, 140, 130))},
            headers={"Origin": "https://xinghuoq.github.io"},
        )

    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/octet-stream"
    assert resp.headers["x-engine"] == "LGM-3DGS"
    assert resp.headers["x-protocol-version"] == "fitmirror.compute.v1"
    assert resp.content == fake_splat


@pytest.mark.parametrize(
    "notebook_name",
    [
        "FitMirror_Colab_T4_Backend.ipynb",
        "FitMirror_Video_to_3DGS_T4.ipynb",
    ],
)
def test_colab_notebooks_are_valid_json_python_and_free_of_dead_urls(
    notebook_name: str,
) -> None:
    nb_path = COLAB_DIR / notebook_name
    nb = json.loads(nb_path.read_text(encoding="utf-8"))
    assert nb["nbformat"] == 4
    code_cells = [c for c in nb["cells"] if c.get("cell_type") == "code"]
    assert len(code_cells) >= 3

    full_text = nb_path.read_text(encoding="utf-8")
    assert "github.com/zhengchong/CatVTON" not in full_text
    assert "github.com/Zheng-Chong/CatVTON" not in full_text
    assert "github.com/ashawkey/LGM" not in full_text

    for cell_idx, cell in enumerate(code_cells):
        lines = cell.get("source", [])
        # Replace IPython shell magics (`!cmd`) with indented `pass` before AST check
        cleaned = [
            f"{line[: len(line) - len(line.lstrip())]}pass\n"
            if line.lstrip().startswith("!")
            else line
            for line in lines
        ]
        src = "".join(cleaned)
        try:
            ast.parse(src)
        except SyntaxError as exc:
            pytest.fail(f"{notebook_name} cell {cell_idx} syntax error: {exc}")

