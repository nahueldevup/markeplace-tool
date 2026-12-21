"""Endpoints de publicaciones, versiones e imágenes asignadas."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.schemas.publications import (
    PublicationCreate,
    PublicationImageAssignment,
    PublicationRead,
    PublicationStatusRequest,
    PublicationUpdate,
)
from app.services import publications as publications_service

router = APIRouter(tags=["publicaciones"])

DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]


@router.get("/publications", response_model=list[PublicationRead], summary="Listar publicaciones")
def list_publications(
    db: DbSession,
    status: Annotated[str | None, Query()] = None,
) -> list[PublicationRead]:
    return publications_service.list_publications(db, status=status)


@router.post(
    "/publications",
    response_model=PublicationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear una publicación en borrador",
)
def create_publication(
    payload: PublicationCreate, db: DbSession, settings: AppSettings
) -> PublicationRead:
    return publications_service.create_publication(db, payload, actor=settings.operator_name)


@router.get(
    "/publications/{publication_id}", response_model=PublicationRead, summary="Obtener publicación"
)
def get_publication(publication_id: int, db: DbSession) -> PublicationRead:
    return publications_service.get_publication(db, publication_id)


@router.patch(
    "/publications/{publication_id}",
    response_model=PublicationRead,
    summary="Editar campos de la publicación (cada edición genera una versión)",
)
def update_publication(
    publication_id: int,
    payload: PublicationUpdate,
    db: DbSession,
    settings: AppSettings,
) -> PublicationRead:
    return publications_service.update_publication(
        db, publication_id, payload, actor=settings.operator_name
    )


@router.post(
    "/publications/{publication_id}/status",
    response_model=PublicationRead,
    summary="Cambiar estado sugerido (borrador → en revisión → lista para publicar)",
)
def set_publication_status(
    publication_id: int,
    payload: PublicationStatusRequest,
    db: DbSession,
    settings: AppSettings,
) -> PublicationRead:
    return publications_service.set_publication_status(
        db, publication_id, payload, actor=settings.operator_name
    )


@router.post(
    "/publications/{publication_id}/images",
    response_model=PublicationRead,
    summary="Asignar imágenes de la biblioteca a la publicación",
)
def assign_publication_images(
    publication_id: int,
    payload: PublicationImageAssignment,
    db: DbSession,
    settings: AppSettings,
) -> PublicationRead:
    return publications_service.assign_images(
        db, publication_id, payload, actor=settings.operator_name
    )


@router.get(
    "/publications/{publication_id}/issues",
    response_model=list[str],
    summary="Validación de la publicación para 'Lista para publicar'",
)
def get_publication_issues(publication_id: int, db: DbSession) -> list[str]:
    publication = publications_service.load_publication(db, publication_id)
    return publications_service.collect_publication_issues(db, publication)
