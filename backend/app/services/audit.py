from datetime import datetime
from decimal import Decimal
from enum import Enum
from typing import Any

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.models.audit import AuditEvent, ChangeLog


def to_jsonable(value: Any) -> Any:
    """Convierte valores de dominio a estructuras serializables en JSON."""
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, BaseModel):
        return to_jsonable(value.model_dump())
    if isinstance(value, dict):
        return {str(key): to_jsonable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [to_jsonable(item) for item in value]
    return value


def resolve_reason(reason: str | None, default: str) -> str:
    return reason.strip() if reason and reason.strip() else default


def log_change(
    db: Session,
    *,
    entity_type: str,
    entity_id: int,
    field: str,
    old_value: Any,
    new_value: Any,
    author: str,
    reason: str,
) -> None:
    db.add(
        ChangeLog(
            entity_type=entity_type,
            entity_id=entity_id,
            field=field,
            old_value=to_jsonable(old_value),
            new_value=to_jsonable(new_value),
            author=author,
            reason=reason,
        )
    )


def log_event(
    db: Session,
    *,
    event_type: str,
    entity_type: str,
    entity_id: int,
    actor: str,
    payload: dict[str, Any] | None = None,
) -> None:
    db.add(
        AuditEvent(
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            actor=actor,
            payload=to_jsonable(payload) if payload is not None else None,
        )
    )


def log_creation(
    db: Session,
    *,
    entity_type: str,
    entity_id: int,
    fields: dict[str, Any],
    actor: str,
    reason: str,
    event_type: str,
    payload: dict[str, Any] | None = None,
) -> None:
    for field, value in fields.items():
        log_change(
            db,
            entity_type=entity_type,
            entity_id=entity_id,
            field=field,
            old_value=None,
            new_value=value,
            author=actor,
            reason=reason,
        )
    log_event(
        db,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=entity_id,
        actor=actor,
        payload=payload,
    )


def log_update(
    db: Session,
    *,
    entity_type: str,
    entity_id: int,
    changes: dict[str, tuple[Any, Any]],
    actor: str,
    reason: str,
    event_type: str,
    payload: dict[str, Any] | None = None,
) -> list[str]:
    changed_fields: list[str] = []
    for field, (old_value, new_value) in changes.items():
        if old_value == new_value:
            continue
        changed_fields.append(field)
        log_change(
            db,
            entity_type=entity_type,
            entity_id=entity_id,
            field=field,
            old_value=old_value,
            new_value=new_value,
            author=actor,
            reason=reason,
        )
    if changed_fields:
        event_payload = dict(payload or {})
        event_payload["fields"] = changed_fields
        log_event(
            db,
            event_type=event_type,
            entity_type=entity_type,
            entity_id=entity_id,
            actor=actor,
            payload=event_payload,
        )
    return changed_fields
