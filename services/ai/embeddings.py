import io
import math
from typing import Any, List, Sequence
import numpy as np
from PIL import Image, ImageOps


def _open_rgb(image_bytes: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img)
    return img.convert("RGB")


def compute_image_embedding(image_bytes: bytes) -> List[float]:
    """
    Computes a deterministic 64-dimensional L2-normalized visual embedding:
      - 24 dims: 4x2 spatial grid mean RGB (color & scene layout)
      - 16 dims: 8-bin hue + 8-bin saturation histogram (material/clutter signature)
      - 16 dims: 4x4 Sobel-like edge energy map (cracks, potholes, structural edges)
      -  8 dims: perceptual difference-hash projection (near-duplicate invariance)
    """
    img = _open_rgb(image_bytes)

    # 1) 4x2 spatial grid RGB means -> 24 dims
    small_grid = img.resize((4, 2), Image.Resampling.BILINEAR)
    rgb_grid = np.asarray(small_grid, dtype=np.float32).reshape(-1) / 255.0

    # 2) HSV hue + saturation histograms -> 16 dims
    hsv = np.asarray(img.resize((64, 64), Image.Resampling.BILINEAR).convert("HSV"), dtype=np.float32)
    h_hist, _ = np.histogram(hsv[:, :, 0], bins=8, range=(0, 256), density=False)
    s_hist, _ = np.histogram(hsv[:, :, 1], bins=8, range=(0, 256), density=False)
    h_hist = h_hist.astype(np.float32) / max(float(h_hist.sum()), 1.0)
    s_hist = s_hist.astype(np.float32) / max(float(s_hist.sum()), 1.0)

    # 3) 4x4 gradient edge energy -> 16 dims
    gray = np.asarray(img.resize((32, 32), Image.Resampling.BILINEAR).convert("L"), dtype=np.float32) / 255.0
    gx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
    gy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
    grad = np.sqrt(gx * gx + gy * gy)
    edge_blocks = grad.reshape(4, 8, 4, 8).mean(axis=(1, 3)).reshape(-1)

    # 4) 8-dim perceptual dHash projection
    dhash_img = np.asarray(img.resize((9, 8), Image.Resampling.BILINEAR).convert("L"), dtype=np.float32) / 255.0
    dhash_diff = (dhash_img[:, 1:] - dhash_img[:, :-1]).mean(axis=1)

    vec = np.concatenate([rgb_grid, h_hist, s_hist, edge_blocks, dhash_diff]).astype(np.float32)
    norm = float(np.linalg.norm(vec))
    if norm > 1e-8:
        vec = vec / norm
    return [round(float(x), 6) for x in vec.tolist()]


def extract_visual_metrics(image_bytes: bytes) -> dict[str, float]:
    """Extracts interpretable computer-vision metrics for civic triage & before/after comparison."""
    img = _open_rgb(image_bytes).resize((160, 120), Image.Resampling.BILINEAR)
    rgb = np.asarray(img, dtype=np.float32) / 255.0
    hsv = np.asarray(img.convert("HSV"), dtype=np.float32) / 255.0
    gray = np.asarray(img.convert("L"), dtype=np.float32) / 255.0

    brightness = float(gray.mean())
    contrast = float(gray.std())
    dark_ratio = float((gray < 0.22).mean())
    bright_spot_ratio = float((gray > 0.85).mean())

    # Central dark cavity heuristic (potholes / open manholes often have darker center region)
    center = gray[30:90, 40:120]
    border_mean = float(gray.mean())
    center_cavity = max(0.0, border_mean - float(center.mean()))

    # Edge density (road cracks, debris, broken structures)
    gx = np.abs(np.diff(gray, axis=1))
    gy = np.abs(np.diff(gray, axis=0))
    edge_density = float((gx.mean() + gy.mean()) * 0.5)

    # Color clutter / saturation entropy (garbage & illegal dumping have high multi-color variance)
    sat_mean = float(hsv[:, :, 1].mean())
    hue_hist, _ = np.histogram(hsv[:, :, 0], bins=12, range=(0.0, 1.0))
    probs = hue_hist.astype(np.float32) / max(float(hue_hist.sum()), 1.0)
    probs = probs[probs > 0]
    color_entropy = float(-(probs * np.log2(probs)).sum() / math.log2(12))

    # Water / blue-cyan reflective sheen
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    water_ratio = float(((b > r + 0.04) & (b > 0.28) & (g > 0.22)).mean())

    # Asphalt / concrete neutral gray ratio
    gray_asphalt_ratio = float((hsv[:, :, 1] < 0.18).mean())

    return {
        "brightness": round(brightness, 4),
        "contrast": round(contrast, 4),
        "dark_ratio": round(dark_ratio, 4),
        "bright_spot_ratio": round(bright_spot_ratio, 4),
        "center_cavity": round(center_cavity, 4),
        "edge_density": round(edge_density, 4),
        "saturation_mean": round(sat_mean, 4),
        "color_entropy": round(color_entropy, 4),
        "water_ratio": round(water_ratio, 4),
        "asphalt_ratio": round(gray_asphalt_ratio, 4),
    }


def cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom < 1e-8:
        return 0.0
    return float(np.clip(np.dot(va, vb) / denom, -1.0, 1.0))


def haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(1.0 - a, 0.0)))


def find_duplicate_matches(
    embedding: List[float],
    lat: float,
    lng: float,
    category: str,
    candidates: List[dict[str, Any]],
    radius_m: float = 200.0,
) -> List[dict[str, Any]]:
    matches: List[dict[str, Any]] = []
    for cand in candidates:
        c_lat = float(cand.get("lat", 0.0))
        c_lng = float(cand.get("lng", 0.0))
        dist = haversine_meters(lat, lng, c_lat, c_lng)
        if dist > radius_m:
            continue

        c_emb = cand.get("embedding") or []
        vis_sim = cosine_similarity(embedding, c_emb) if c_emb else 0.55
        spatial_score = math.exp(-dist / 100.0)
        same_cat = 1.0 if cand.get("category") == category else 0.0

        combined = 0.45 * max(vis_sim, 0.0) + 0.35 * spatial_score + 0.20 * same_cat
        if combined >= 0.58 or (dist <= 120.0 and same_cat == 1.0 and spatial_score >= 0.3):
            matches.append(
                {
                    "report_id": cand.get("id"),
                    "ticket_code": cand.get("ticket_code"),
                    "title": cand.get("title"),
                    "category": cand.get("category"),
                    "status": cand.get("status"),
                    "distance_meters": round(dist, 1),
                    "visual_similarity": round(vis_sim, 3),
                    "duplicate_score": round(min(combined, 0.99), 3),
                    "same_category": bool(same_cat),
                }
            )

    matches.sort(key=lambda m: m["duplicate_score"], reverse=True)
    return matches[:5]
