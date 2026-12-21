from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ValidationDomainError
from app.schemas.catalog import StateChangeRequest
from app.schemas.images import ImageAssetDetailRead, ImageAssetRead
from app.services import images as images_service

router = APIRouter(tags=["imágenes"])

DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]

_UPLOAD_CHUNK = 1024 * 1024


def _read_upload(file: UploadFile, max_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = file.file.read(_UPLOAD_CHUNK)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise ValidationDomainError("La imagen supera el tamaño máximo permitido")
        chunks.append(chunk)
    return b"".join(chunks)


@router.post(
    "/images",
    response_model=ImageAssetDetailRead,
    status_code=status.HTTP_201_CREATED,
    summary="Subir imagen al pipeline (original intacto + copia procesada limpia)",
)
def upload_image(
    db: DbSession,
    settings: AppSettings,
    file: Annotated[UploadFile, File(description="Archivo de imagen a procesar")],
    reason: Annotated[str | None, Query(max_length=500)] = None,
) -> ImageAssetDetailRead:
    max_bytes = settings.image_max_upload_mb * 1024 * 1024
    data = _read_upload(file, max_bytes)
    return images_service.create_image_asset(
        db,
        filename=file.filename,
        data=data,
        settings=settings,
        actor=settings.operator_name,
        reason=reason,
    )


@router.get("/images", response_model=list[ImageAssetRead], summary="Listar biblioteca de imágenes")
def list_images(
    db: DbSession,
    include_inactive: bool = False,
    only_warnings: bool = False,
) -> list[ImageAssetRead]:
    return images_service.list_image_assets(
        db, include_inactive=include_inactive, only_warnings=only_warnings
    )


@router.get("/images/{image_id}", response_model=ImageAssetDetailRead, summary="Ver imagen")
def get_image(image_id: int, db: DbSession) -> ImageAssetDetailRead:
    return images_service.get_image_asset(db, image_id)


@router.get(
    "/images/{image_id}/file/{kind}",
    summary="Descargar original, copia procesada o miniatura",
    response_class=FileResponse,
)
def get_image_file(
    image_id: int,
    kind: Literal["original", "processed", "thumbnail"],
    db: DbSession,
    settings: AppSettings,
) -> FileResponse:
    path, media_type = images_service.get_image_file(db, image_id, kind, settings=settings)
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.post(
    "/images/{image_id}/archive",
    response_model=ImageAssetRead,
    summary="Archivar imagen",
)
def archive_image(
    image_id: int, payload: StateChangeRequest, db: DbSession, settings: AppSettings
) -> ImageAssetRead:
    return images_service.change_image_state(
        db, image_id, payload, active=False, actor=settings.operator_name
    )


@router.post(
    "/images/{image_id}/reactivate",
    response_model=ImageAssetRead,
    summary="Reactivar imagen",
)
def reactivate_image(
    image_id: int, payload: StateChangeRequest, db: DbSession, settings: AppSettings
) -> ImageAssetRead:
    return images_service.change_image_state(
        db, image_id, payload, active=True, actor=settings.operator_name
    )
