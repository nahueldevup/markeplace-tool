"""Servicio de dominio de la biblioteca de imágenes y su pipeline de procesamiento."""

import uuid
from pathlib import Path
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ConflictError, NotFoundError, ValidationDomainError
from app.models.images import ImageAsset
from app.schemas.catalog import StateChangeRequest
from app.schemas.images import ImageAssetDetailRead, ImageAssetRead
from app.services.audit import log_creation, log_update, resolve_reason
from app.services.exiftool import ExifToolClient
from app.services.image_processing import (
    PIPELINE_VERSION,
    SIMILARITY_MAX_DISTANCE,
    analyze_image_bytes,
    hamming_distance,
    sha256_bytes,
    sha256_file,
)

_STRUCTURAL_GROUPS = {"ExifTool", "System", "File", "JFIF"}
_STRUCTURAL_COMPOSITE_TAGS = {"ImageSize", "Megapixels"}
_STRUCTURAL_PNG_TAGS = {
    "ImageWidth",
    "ImageHeight",
    "BitDepth",
    "ColorType",
    "Compression",
    "Filter",
    "Interlace",
}
_SENSITIVE_GROUPS = {"GPS", "XMP", "IPTC", "MakerNotes", "Photoshop"}
_SENSITIVE_TAGS = {
    "Make",
    "Model",
    "SerialNumber",
    "InternalSerialNumber",
    "CameraSerialNumber",
    "LensSerialNumber",
    "BodySerialNumber",
    "LensModel",
    "LensMake",
    "LensInfo",
    "CameraOwnerName",
    "OwnerName",
    "Artist",
    "Copyright",
    "Creator",
    "Author",
    "Software",
    "HostComputer",
    "UserComment",
    "ImageDescription",
    "ImageUniqueID",
    "DateTimeOriginal",
    "CreateDate",
    "ModifyDate",
    "DigitalCreationDate",
    "Rating",
    "ThumbnailImage",
    "PreviewImage",
    "XPAuthor",
    "XPComment",
    "XPKeywords",
    "XPSubject",
    "XPTitle",
    "Description",
    "Comment",
    "Title",
    "Source",
    "Warning",
    "Disclaimer",
    "CreationTime",
}


def _split_key(key: str) -> tuple[str, str]:
    group, separator, leaf = key.partition(":")
    if not separator:
        return "", key
    return group, leaf


def _is_structural_key(key: str) -> bool:
    group, leaf = _split_key(key)
    if group in _STRUCTURAL_GROUPS:
        return True
    if group == "Composite" and leaf in _STRUCTURAL_COMPOSITE_TAGS:
        return True
    return group == "PNG" and leaf in _STRUCTURAL_PNG_TAGS


def _is_sensitive_key(key: str) -> bool:
    group, leaf = _split_key(key)
    if group in _SENSITIVE_GROUPS:
        return True
    return leaf in _SENSITIVE_TAGS or leaf.startswith("GPS") or leaf.endswith("SerialNumber")


def _tracked_metadata(metadata: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in metadata.items() if not _is_structural_key(key)}


def _build_metadata_report(
    original_metadata: dict[str, Any],
    processed_metadata: dict[str, Any],
    *,
    exiftool_version: str,
    original_immutable: bool,
) -> dict[str, Any]:
    original_tracked = _tracked_metadata(original_metadata)
    processed_tracked = _tracked_metadata(processed_metadata)
    removed_fields = sorted(key for key in original_tracked if key not in processed_tracked)
    sensitive_fields_found = sorted(key for key in original_tracked if _is_sensitive_key(key))
    verified_clean = not processed_tracked
    return {
        "exiftool_version": exiftool_version,
        "cleanup_tool": "exiftool",
        "cleanup_applied": True,
        "verified_clean": verified_clean,
        "original_immutable": original_immutable,
        "removed_fields": removed_fields,
        "sensitive_fields_found": sensitive_fields_found,
        "original_metadata": original_metadata,
        "processed_metadata": processed_metadata,
    }


def _find_duplicate_warnings(
    db: Session, *, original_sha256: str, perceptual_hash: str
) -> list[dict[str, Any]]:
    """Detecta duplicados exactos y similitud visual contra la biblioteca existente.

    Se ejecuta con la huella del original antes de la limpieza de metadatos: la limpieza no
    altera la detección ni se usa para eludirla.
    """
    rows = db.execute(
        select(
            ImageAsset.id,
            ImageAsset.original_filename,
            ImageAsset.original_sha256,
            ImageAsset.perceptual_hash,
        ).order_by(ImageAsset.id)
    ).all()
    warnings: list[dict[str, Any]] = []
    for row in rows:
        if row.original_sha256 == original_sha256:
            warnings.append(
                {
                    "code": "exact_duplicate",
                    "category": "duplicate",
                    "message": (
                        f"Duplicado exacto de la imagen #{row.id} ({row.original_filename})."
                    ),
                    "related_image_id": row.id,
                }
            )
            continue
        distance = hamming_distance(perceptual_hash, row.perceptual_hash)
        if distance <= SIMILARITY_MAX_DISTANCE:
            warnings.append(
                {
                    "code": "visual_similarity",
                    "category": "duplicate",
                    "message": (
                        f"Similar visualmente a la imagen #{row.id} "
                        f"({row.original_filename}; distancia {distance} de 64)."
                    ),
                    "related_image_id": row.id,
                    "distance": distance,
                }
            )
    return warnings


def _to_read(asset: ImageAsset) -> ImageAssetRead:
    return ImageAssetRead.model_validate(asset)


def _to_detail(asset: ImageAsset) -> ImageAssetDetailRead:
    return ImageAssetDetailRead.model_validate(asset)


def _display_filename(filename: str | None) -> str:
    raw = (filename or "imagen").replace("\\", "/")
    cleaned = raw.rsplit("/", 1)[-1]
    cleaned = "".join(ch for ch in cleaned if ch.isprintable()).strip()
    if cleaned in {"", ".", ".."}:
        cleaned = "imagen"
    return cleaned[:255]


def create_image_asset(
    db: Session,
    *,
    filename: str | None,
    data: bytes,
    settings: Settings,
    actor: str,
    tool: ExifToolClient | None = None,
    reason: str | None = None,
) -> ImageAssetDetailRead:
    if not data:
        raise ValidationDomainError("El archivo está vacío")
    max_bytes = settings.image_max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise ValidationDomainError(
            f"La imagen supera el tamaño máximo permitido ({settings.image_max_upload_mb} MB)"
        )

    client = tool or ExifToolClient(binary=settings.exiftool_path)
    exiftool_version = client.ensure_available()
    analysis = analyze_image_bytes(data)
    original_sha256 = sha256_bytes(data)

    # La detección de duplicados/similitud se hace sobre los píxeles del original.
    warnings: list[dict[str, Any]] = [dict(item) for item in analysis.quality_warnings]
    warnings.extend(
        _find_duplicate_warnings(
            db,
            original_sha256=original_sha256,
            perceptual_hash=analysis.perceptual_hash,
        )
    )

    file_key = uuid.uuid4().hex
    original_rel = Path("images") / "originals" / f"{file_key}{analysis.original_extension}"
    processed_rel = Path("images") / "processed" / f"{file_key}{analysis.processed_extension}"
    thumbnail_rel = (
        Path("images") / "thumbnails" / f"{file_key}_thumb{analysis.processed_extension}"
    )
    original_abs = settings.storage_dir / original_rel
    processed_abs = settings.storage_dir / processed_rel
    thumbnail_abs = settings.storage_dir / thumbnail_rel
    for directory in (original_abs.parent, processed_abs.parent, thumbnail_abs.parent):
        directory.mkdir(parents=True, exist_ok=True)

    written: list[Path] = []
    try:
        original_abs.write_bytes(data)
        written.append(original_abs)
        original_metadata = client.read_metadata(original_abs)

        processed_abs.write_bytes(analysis.processed_bytes)
        written.append(processed_abs)
        client.strip_all_metadata(processed_abs)

        thumbnail_abs.write_bytes(analysis.thumbnail_bytes)
        written.append(thumbnail_abs)
        client.strip_all_metadata(thumbnail_abs)

        processed_metadata = client.read_metadata(processed_abs)
        thumbnail_metadata = client.read_metadata(thumbnail_abs)
        original_immutable = sha256_file(original_abs) == original_sha256
        metadata_report = _build_metadata_report(
            original_metadata,
            processed_metadata,
            exiftool_version=exiftool_version,
            original_immutable=original_immutable,
        )
        if not original_immutable:
            raise ValidationDomainError("No se pudo verificar que el original permanezca intacto")
        if not metadata_report["verified_clean"] or _tracked_metadata(thumbnail_metadata):
            raise ValidationDomainError(
                "No se pudo verificar la eliminación de metadatos de la copia procesada"
            )

        asset = ImageAsset(
            original_filename=_display_filename(filename),
            original_path=original_rel.as_posix(),
            processed_path=processed_rel.as_posix(),
            thumbnail_path=thumbnail_rel.as_posix(),
            original_format=analysis.original_format,
            processed_format=analysis.processed_format,
            mime_type_original=analysis.original_mime_type,
            mime_type_processed=analysis.processed_mime_type,
            original_size_bytes=len(data),
            processed_size_bytes=processed_abs.stat().st_size,
            thumbnail_size_bytes=thumbnail_abs.stat().st_size,
            width=analysis.width,
            height=analysis.height,
            exif_orientation=analysis.exif_orientation,
            orientation_corrected=analysis.orientation_corrected,
            original_sha256=original_sha256,
            processed_sha256=sha256_file(processed_abs),
            perceptual_hash=analysis.perceptual_hash,
            pipeline_version=PIPELINE_VERSION,
            quality_report=analysis.quality_report,
            metadata_report=metadata_report,
            warnings=warnings,
            has_warnings=bool(warnings),
            is_active=True,
        )
        db.add(asset)
        db.flush()
        log_creation(
            db,
            entity_type="image_asset",
            entity_id=asset.id,
            fields={
                "original_filename": asset.original_filename,
                "original_format": asset.original_format,
                "processed_format": asset.processed_format,
                "width": asset.width,
                "height": asset.height,
                "original_size_bytes": asset.original_size_bytes,
                "processed_size_bytes": asset.processed_size_bytes,
                "original_sha256": asset.original_sha256,
                "perceptual_hash": asset.perceptual_hash,
                "has_warnings": asset.has_warnings,
                "is_active": asset.is_active,
            },
            actor=actor,
            reason=resolve_reason(reason, "Alta de imagen en biblioteca"),
            event_type="image_asset.uploaded",
            payload={
                "image_id": asset.id,
                "original_filename": asset.original_filename,
                "original_sha256": asset.original_sha256,
                "perceptual_hash": asset.perceptual_hash,
                "metadata_verified_clean": asset.metadata_verified_clean,
                "exiftool_version": asset.exiftool_version,
                "warning_codes": [str(item["code"]) for item in warnings],
                "has_warnings": asset.has_warnings,
            },
        )
        db.flush()
        db.refresh(asset)
    except Exception:
        for path in written:
            path.unlink(missing_ok=True)
        raise
    return _to_detail(asset)


def list_image_assets(
    db: Session, *, include_inactive: bool = False, only_warnings: bool = False
) -> list[ImageAssetRead]:
    statement = select(ImageAsset).order_by(ImageAsset.created_at.desc(), ImageAsset.id.desc())
    if not include_inactive:
        statement = statement.where(ImageAsset.is_active.is_(True))
    if only_warnings:
        statement = statement.where(ImageAsset.has_warnings.is_(True))
    return [_to_read(asset) for asset in db.scalars(statement).all()]


def get_image_asset(db: Session, image_id: int) -> ImageAssetDetailRead:
    asset = db.get(ImageAsset, image_id)
    if asset is None:
        raise NotFoundError(f"No existe la imagen #{image_id}")
    return _to_detail(asset)


def _load_asset(db: Session, image_id: int) -> ImageAsset:
    asset = db.get(ImageAsset, image_id)
    if asset is None:
        raise NotFoundError(f"No existe la imagen #{image_id}")
    return asset


def change_image_state(
    db: Session, image_id: int, payload: StateChangeRequest, *, active: bool, actor: str
) -> ImageAssetRead:
    asset = _load_asset(db, image_id)
    if asset.is_active == active:
        state = "activa" if active else "archivada"
        raise ConflictError(f"La imagen ya está {state}")
    previous = asset.is_active
    asset.is_active = active
    event_type = "image_asset.reactivated" if active else "image_asset.archived"
    default_reason = "Reactivación de imagen" if active else "Archivo de imagen"
    log_update(
        db,
        entity_type="image_asset",
        entity_id=asset.id,
        changes={"is_active": (previous, active)},
        actor=actor,
        reason=resolve_reason(payload.reason, default_reason),
        event_type=event_type,
        payload={"image_id": asset.id, "original_filename": asset.original_filename},
    )
    db.flush()
    db.refresh(asset)
    return _to_read(asset)


def get_image_file(
    db: Session,
    image_id: int,
    kind: Literal["original", "processed", "thumbnail"],
    *,
    settings: Settings,
) -> tuple[Path, str]:
    asset = _load_asset(db, image_id)
    if kind == "original":
        relative_path = asset.original_path
        media_type = asset.mime_type_original
    elif kind == "processed":
        relative_path = asset.processed_path
        media_type = asset.mime_type_processed
    else:
        relative_path = asset.thumbnail_path
        media_type = asset.mime_type_processed

    storage_root = settings.storage_dir.resolve()
    file_path = (settings.storage_dir / relative_path).resolve()
    if not file_path.is_relative_to(storage_root) or not file_path.is_file():
        raise NotFoundError("El archivo de la imagen no está disponible")
    return file_path, media_type
