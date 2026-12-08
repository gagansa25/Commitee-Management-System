"""Receipt storage that works on a VPS and on Vercel.

- On Vercel, receipts go to a Vercel Blob store. The store must be created as
  **public** because the admin/member UI opens receipt URLs directly in a
  browser tab, without an Authorization header.
- On a VPS (or local development), receipts are written to backend/uploads and
  served by the existing /uploads static mount.

The returned URL is always usable by ``assetUrl()`` in the frontend: a local
path such as ``/uploads/payment-proof-...`` or an absolute Blob URL.
"""

from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, status

from ..config import settings

ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
    "image/heif": ".heif",
    "application/pdf": ".pdf",
}


def _save_to_blob(data: bytes, content_type: str, prefix: str) -> str:
    from vercel.blob import sync as blob_sync

    result = blob_sync.put_blob(
        f"receipts/{prefix}-{uuid4().hex}{ALLOWED_TYPES[content_type]}",
        data,
        access=settings.blob_access,  # type: ignore[arg-type]
        content_type=content_type,
    )
    return result.url


def _save_to_disk(data: bytes, content_type: str, prefix: str) -> str:
    upload_dir = Path("uploads")
    upload_dir.mkdir(exist_ok=True)
    filename = f"{prefix}-{uuid4().hex}{ALLOWED_TYPES[content_type]}"
    (upload_dir / filename).write_bytes(data)
    return f"/uploads/{filename}"


def save_receipt(data: bytes, content_type: str, prefix: str = "payment-proof") -> str:
    """Persist an uploaded receipt and return the URL to store in the database."""
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Upload an image (JPG, PNG, WEBP, HEIC) or a PDF receipt.",
        )

    if settings.blob_enabled:
        return _save_to_blob(data, content_type, prefix)

    if settings.is_serverless:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Receipt storage is not configured. In Vercel, open Storage, "
                "create a public Blob store, and connect it to this project."
            ),
        )

    return _save_to_disk(data, content_type, prefix)
