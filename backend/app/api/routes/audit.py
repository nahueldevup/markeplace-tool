from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.models.audit import AuditEvent, ChangeLog
from app.schemas.audit import (
    AuditEventPage,
    AuditEventRead,
    ChangeLogPage,
    ChangeLogRead,
    OverviewRead,
)
from app.services.overview import get_overview as build_overview

router = APIRouter(tags=["bitácora y resumen"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/overview", response_model=OverviewRead, summary="Resumen del catálogo y red")
def get_overview(db: DbSession) -> OverviewRead:
    return build_overview(db)


@router.get("/audit/changes", response_model=ChangeLogPage, summary="Listar cambios de datos")
def list_changes(
    db: DbSession,
    entity_type: str | None = None,
    entity_id: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ChangeLogPage:
    filters = []
    if entity_type:
        filters.append(ChangeLog.entity_type == entity_type)
    if entity_id is not None:
        filters.append(ChangeLog.entity_id == entity_id)

    total = int(db.scalar(select(func.count()).select_from(ChangeLog).where(*filters)) or 0)
    rows = db.scalars(
        select(ChangeLog)
        .where(*filters)
        .order_by(ChangeLog.changed_at.desc(), ChangeLog.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return ChangeLogPage(
        items=[ChangeLogRead.model_validate(row) for row in rows],
        total=total,
    )


@router.get("/audit/events", response_model=AuditEventPage, summary="Listar eventos de auditoría")
def list_events(
    db: DbSession,
    entity_type: str | None = None,
    entity_id: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AuditEventPage:
    filters = []
    if entity_type:
        filters.append(AuditEvent.entity_type == entity_type)
    if entity_id is not None:
        filters.append(AuditEvent.entity_id == entity_id)

    total = int(db.scalar(select(func.count()).select_from(AuditEvent).where(*filters)) or 0)
    rows = db.scalars(
        select(AuditEvent)
        .where(*filters)
        .order_by(AuditEvent.occurred_at.desc(), AuditEvent.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return AuditEventPage(
        items=[AuditEventRead.model_validate(row) for row in rows],
        total=total,
    )
