import json
import os
from typing import Any, List, Optional
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from embeddings import compute_image_embedding, find_duplicate_matches
from vision_engine import CATEGORY_META, analyze_civic_issue, verify_resolution_images

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:4000").split(",")
    if o.strip()
]

app = FastAPI(
    title="CivicPulse AI Vision & Duplicate Engine",
    version="1.0.0",
    description="Multimodal civic problem classification, severity scoring, 64-dim image embeddings, and before/after resolution verification.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Internal-Token"],
)


async def read_bounded_upload(upload: UploadFile) -> bytes:
    data = await upload.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 5 MB limit")
    return data


def verify_internal_token(token: Optional[str]) -> None:
    expected = os.getenv("AI_INTERNAL_TOKEN", "").strip()
    if expected and token != expected:
        raise HTTPException(status_code=401, detail="Unauthorized internal AI call")


class DuplicateRequest(BaseModel):
    embedding: List[float]
    lat: float
    lng: float
    category: str
    radius_m: float = 200.0
    candidates: List[dict[str, Any]] = []


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "civicpulse-ai",
        "gemini_vision_enabled": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "categories": list(CATEGORY_META.keys()),
    }


@app.post("/analyze")
async def analyze(
    image: Optional[UploadFile] = File(default=None),
    title: str = Form(default=""),
    description: str = Form(default=""),
    hint_category: Optional[str] = Form(default=None),
    lat: Optional[float] = Form(default=None),
    lng: Optional[float] = Form(default=None),
    candidates_json: Optional[str] = Form(default=None),
    x_internal_token: Optional[str] = Header(default=None),
):
    verify_internal_token(x_internal_token)
    image_bytes: Optional[bytes] = None
    mime_type = "image/jpeg"
    if image is not None:
        image_bytes = await read_bounded_upload(image)
        mime_type = image.content_type or "image/jpeg"
        if not image_bytes:
            image_bytes = None

    result = await analyze_civic_issue(
        image_bytes=image_bytes,
        mime_type=mime_type,
        description=description,
        title=title,
        hint_category=hint_category,
    )

    duplicates: list[dict[str, Any]] = []
    if lat is not None and lng is not None and candidates_json:
        try:
            candidates = json.loads(candidates_json)
            if isinstance(candidates, list) and result.get("embedding"):
                duplicates = find_duplicate_matches(
                    embedding=result["embedding"],
                    lat=lat,
                    lng=lng,
                    category=result["category"],
                    candidates=candidates,
                )
        except Exception:
            duplicates = []

    result["duplicates"] = duplicates
    return result


@app.post("/embed")
async def embed(
    image: UploadFile = File(...),
    x_internal_token: Optional[str] = Header(default=None),
):
    verify_internal_token(x_internal_token)
    image_bytes = await read_bounded_upload(image)
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image upload")
    return {"embedding": compute_image_embedding(image_bytes), "dims": 64}


@app.post("/duplicates")
async def duplicates(
    req: DuplicateRequest,
    x_internal_token: Optional[str] = Header(default=None),
):
    verify_internal_token(x_internal_token)
    matches = find_duplicate_matches(
        embedding=req.embedding,
        lat=req.lat,
        lng=req.lng,
        category=req.category,
        candidates=req.candidates,
        radius_m=req.radius_m,
    )
    return {"matches": matches, "count": len(matches)}


@app.post("/verify-resolution")
async def verify_resolution(
    before_image: UploadFile = File(...),
    after_image: UploadFile = File(...),
    category: str = Form(default="pothole"),
    x_internal_token: Optional[str] = Header(default=None),
):
    verify_internal_token(x_internal_token)
    before_bytes = await read_bounded_upload(before_image)
    after_bytes = await read_bounded_upload(after_image)
    if not before_bytes or not after_bytes:
        raise HTTPException(status_code=400, detail="Both before and after images are required")
    return await verify_resolution_images(before_bytes, after_bytes, category)
