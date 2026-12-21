"""Servicios de dominio de la red comercial: vendedores, grupos, ubicaciones y stock."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.errors import ConflictError, NotFoundError, ValidationDomainError
from app.models.catalog import ProductVariant
from app.models.commercial import Location, Seller, SellerGroup, SellerStock
from app.schemas.catalog import StateChangeRequest
from app.schemas.commercial import (
    GroupBrief,
    LocationCreate,
    LocationRead,
    LocationUpdate,
    SellerBrief,
    SellerCreate,
    SellerGroupCreate,
    SellerGroupRead,
    SellerGroupUpdate,
    SellerRead,
    SellerUpdate,
    StockRead,
    StockUpsertRequest,
)
from app.services.audit import log_creation, log_update, resolve_reason

# ---------------------------------------------------------------------------
# Carga y serialización
# ---------------------------------------------------------------------------

_SELLER_OPTIONS = (
    selectinload(Seller.locations),
    selectinload(Seller.groups),
    selectinload(Seller.stock_records),
)


def _load_seller(db: Session, seller_id: int) -> Seller:
    seller = db.scalar(select(Seller).options(*_SELLER_OPTIONS).where(Seller.id == seller_id))
    if seller is None:
        raise NotFoundError(f"No existe el vendedor #{seller_id}")
    return seller


def _get_group(db: Session, group_id: int) -> SellerGroup:
    group = db.get(SellerGroup, group_id)
    if group is None:
        raise NotFoundError(f"No existe el grupo #{group_id}")
    return group


def _load_group(db: Session, group_id: int) -> SellerGroup:
    group = db.scalar(
        select(SellerGroup)
        .options(selectinload(SellerGroup.sellers))
        .where(SellerGroup.id == group_id)
    )
    if group is None:
        raise NotFoundError(f"No existe el grupo #{group_id}")
    return group


def _group_ids(seller: Seller) -> list[int]:
    return sorted(group.id for group in seller.groups)


def _seller_ids(group: SellerGroup) -> list[int]:
    return sorted(seller.id for seller in group.sellers)


def _seller_to_read(seller: Seller) -> SellerRead:
    groups = sorted(seller.groups, key=lambda group: (group.name.lower(), group.id))
    locations = sorted(seller.locations, key=lambda location: location.id)
    return SellerRead(
        id=seller.id,
        name=seller.name,
        contact_name=seller.contact_name,
        phone=seller.phone,
        email=seller.email,
        notes=seller.notes,
        is_active=seller.is_active,
        groups=[GroupBrief(id=group.id, name=group.name) for group in groups],
        locations=[LocationRead.model_validate(location) for location in locations],
        stock_record_count=len(seller.stock_records),
        confirmed_units=sum(record.quantity for record in seller.stock_records),
        created_at=seller.created_at,
        updated_at=seller.updated_at,
    )


def _group_to_read(group: SellerGroup) -> SellerGroupRead:
    sellers = sorted(group.sellers, key=lambda seller: (seller.name.lower(), seller.id))
    return SellerGroupRead(
        id=group.id,
        name=group.name,
        description=group.description,
        sellers=[
            SellerBrief(id=seller.id, name=seller.name, is_active=seller.is_active)
            for seller in sellers
        ],
        created_at=group.created_at,
        updated_at=group.updated_at,
    )


def _resolve_groups(db: Session, group_ids: list[int]) -> list[SellerGroup]:
    if not group_ids:
        return []
    groups = db.scalars(select(SellerGroup).where(SellerGroup.id.in_(group_ids))).all()
    found = {group.id for group in groups}
    missing = [str(group_id) for group_id in group_ids if group_id not in found]
    if missing:
        raise ValidationDomainError(f"No existen los grupos: {', '.join(missing)}")
    return sorted(groups, key=lambda group: group.id)


def _resolve_sellers(db: Session, seller_ids: list[int]) -> list[Seller]:
    if not seller_ids:
        return []
    sellers = db.scalars(select(Seller).where(Seller.id.in_(seller_ids))).all()
    found = {seller.id for seller in sellers}
    missing = [str(seller_id) for seller_id in seller_ids if seller_id not in found]
    if missing:
        raise ValidationDomainError(f"No existen los vendedores: {', '.join(missing)}")
    return sorted(sellers, key=lambda seller: seller.id)


# ---------------------------------------------------------------------------
# Vendedores
# ---------------------------------------------------------------------------


def list_sellers(db: Session, *, include_inactive: bool = False) -> list[SellerRead]:
    statement = select(Seller).options(*_SELLER_OPTIONS)
    if not include_inactive:
        statement = statement.where(Seller.is_active.is_(True))
    statement = statement.order_by(func.lower(Seller.name), Seller.id)
    sellers = db.scalars(statement).unique().all()
    return [_seller_to_read(seller) for seller in sellers]


def get_seller(db: Session, seller_id: int) -> SellerRead:
    return _seller_to_read(_load_seller(db, seller_id))


def create_seller(db: Session, payload: SellerCreate, *, actor: str) -> SellerRead:
    groups = _resolve_groups(db, payload.group_ids)
    seller = Seller(
        name=payload.name,
        contact_name=payload.contact_name,
        phone=payload.phone,
        email=payload.email,
        notes=payload.notes,
        is_active=True,
        groups=groups,
    )
    db.add(seller)
    db.flush()
    group_ids = _group_ids(seller)
    log_creation(
        db,
        entity_type="seller",
        entity_id=seller.id,
        fields={
            "name": seller.name,
            "contact_name": seller.contact_name,
            "phone": seller.phone,
            "email": seller.email,
            "notes": seller.notes,
            "is_active": seller.is_active,
            "group_ids": group_ids,
        },
        actor=actor,
        reason=resolve_reason(payload.reason, "Alta de vendedor"),
        event_type="seller.created",
        payload={"name": seller.name, "group_ids": group_ids},
    )
    return _seller_to_read(_load_seller(db, seller.id))


def update_seller(db: Session, seller_id: int, payload: SellerUpdate, *, actor: str) -> SellerRead:
    seller = _load_seller(db, seller_id)
    provided = payload.model_fields_set - {"reason"}
    changes: dict[str, tuple[Any, Any]] = {}

    if "name" in provided:
        if payload.name is None:
            raise ValidationDomainError("El nombre del vendedor no puede ser nulo")
        changes["name"] = (seller.name, payload.name)
    for field in ("contact_name", "phone", "email", "notes"):
        if field in provided:
            changes[field] = (getattr(seller, field), getattr(payload, field))

    new_groups: list[SellerGroup] | None = None
    if "group_ids" in provided:
        if payload.group_ids is None:
            raise ValidationDomainError("Los grupos del vendedor no pueden ser nulos")
        new_groups = _resolve_groups(db, payload.group_ids)
        new_group_ids = sorted(group.id for group in new_groups)
        changes["group_ids"] = (_group_ids(seller), new_group_ids)

    if changes:
        if "name" in changes:
            seller.name = changes["name"][1]
        for field in ("contact_name", "phone", "email", "notes"):
            if field in changes:
                setattr(seller, field, changes[field][1])
        if new_groups is not None and "group_ids" in changes:
            seller.groups = new_groups
        log_update(
            db,
            entity_type="seller",
            entity_id=seller.id,
            changes=changes,
            actor=actor,
            reason=resolve_reason(payload.reason, "Edición de vendedor"),
            event_type="seller.updated",
            payload={"seller_id": seller.id, "name": seller.name},
        )
    db.flush()
    return _seller_to_read(_load_seller(db, seller.id))


def change_seller_state(
    db: Session, seller_id: int, payload: StateChangeRequest, *, active: bool, actor: str
) -> SellerRead:
    seller = _load_seller(db, seller_id)
    if seller.is_active == active:
        state = "activo" if active else "archivado"
        raise ConflictError(f"El vendedor ya está {state}")
    previous = seller.is_active
    seller.is_active = active
    event = "seller.reactivated" if active else "seller.archived"
    default_reason = "Reactivación de vendedor" if active else "Archivo de vendedor"
    log_update(
        db,
        entity_type="seller",
        entity_id=seller.id,
        changes={"is_active": (previous, active)},
        actor=actor,
        reason=resolve_reason(payload.reason, default_reason),
        event_type=event,
        payload={"seller_id": seller.id, "name": seller.name},
    )
    db.flush()
    return _seller_to_read(_load_seller(db, seller.id))


# ---------------------------------------------------------------------------
# Grupos de vendedores
# ---------------------------------------------------------------------------


def _ensure_unique_group_name(db: Session, name: str, *, exclude_id: int | None = None) -> None:
    statement = select(SellerGroup.id).where(func.lower(SellerGroup.name) == name.lower())
    if exclude_id is not None:
        statement = statement.where(SellerGroup.id != exclude_id)
    if db.scalar(statement) is not None:
        raise ConflictError(f"Ya existe un grupo llamado '{name}'")


def list_groups(db: Session) -> list[SellerGroupRead]:
    groups = db.scalars(
        select(SellerGroup)
        .options(selectinload(SellerGroup.sellers))
        .order_by(func.lower(SellerGroup.name), SellerGroup.id)
    ).all()
    return [_group_to_read(group) for group in groups]


def get_group(db: Session, group_id: int) -> SellerGroupRead:
    return _group_to_read(_load_group(db, group_id))


def create_group(db: Session, payload: SellerGroupCreate, *, actor: str) -> SellerGroupRead:
    _ensure_unique_group_name(db, payload.name)
    sellers = _resolve_sellers(db, payload.seller_ids)
    group = SellerGroup(name=payload.name, description=payload.description, sellers=sellers)
    db.add(group)
    db.flush()
    seller_ids = _seller_ids(group)
    log_creation(
        db,
        entity_type="seller_group",
        entity_id=group.id,
        fields={
            "name": group.name,
            "description": group.description,
            "seller_ids": seller_ids,
        },
        actor=actor,
        reason=resolve_reason(payload.reason, "Alta de grupo"),
        event_type="seller_group.created",
        payload={"name": group.name, "seller_ids": seller_ids},
    )
    return _group_to_read(_load_group(db, group.id))


def update_group(
    db: Session, group_id: int, payload: SellerGroupUpdate, *, actor: str
) -> SellerGroupRead:
    group = _load_group(db, group_id)
    provided = payload.model_fields_set - {"reason"}
    changes: dict[str, tuple[Any, Any]] = {}

    if "name" in provided:
        if payload.name is None:
            raise ValidationDomainError("El nombre del grupo no puede ser nulo")
        _ensure_unique_group_name(db, payload.name, exclude_id=group.id)
        changes["name"] = (group.name, payload.name)
    if "description" in provided:
        changes["description"] = (group.description, payload.description)

    new_sellers: list[Seller] | None = None
    if "seller_ids" in provided:
        if payload.seller_ids is None:
            raise ValidationDomainError("Los vendedores del grupo no pueden ser nulos")
        new_sellers = _resolve_sellers(db, payload.seller_ids)
        changes["seller_ids"] = (
            _seller_ids(group),
            sorted(seller.id for seller in new_sellers),
        )

    if changes:
        if "name" in changes:
            group.name = changes["name"][1]
        if "description" in changes:
            group.description = changes["description"][1]
        if new_sellers is not None and "seller_ids" in changes:
            group.sellers = new_sellers
        log_update(
            db,
            entity_type="seller_group",
            entity_id=group.id,
            changes=changes,
            actor=actor,
            reason=resolve_reason(payload.reason, "Edición de grupo"),
            event_type="seller_group.updated",
            payload={"group_id": group.id, "name": group.name},
        )
    db.flush()
    return _group_to_read(_load_group(db, group.id))


# ---------------------------------------------------------------------------
# Ubicaciones
# ---------------------------------------------------------------------------


def _ensure_unique_location_label(
    db: Session, seller_id: int, label: str, *, exclude_id: int | None = None
) -> None:
    statement = select(Location.id).where(
        Location.seller_id == seller_id,
        func.lower(Location.label) == label.lower(),
    )
    if exclude_id is not None:
        statement = statement.where(Location.id != exclude_id)
    if db.scalar(statement) is not None:
        raise ConflictError(f"El vendedor ya tiene una ubicación llamada '{label}'")


def _get_location(db: Session, location_id: int) -> Location:
    location = db.get(Location, location_id)
    if location is None:
        raise NotFoundError(f"No existe la ubicación #{location_id}")
    return location


def create_location(
    db: Session, seller_id: int, payload: LocationCreate, *, actor: str
) -> LocationRead:
    seller = db.get(Seller, seller_id)
    if seller is None:
        raise NotFoundError(f"No existe el vendedor #{seller_id}")
    if not seller.is_active:
        raise ValidationDomainError("No se pueden agregar ubicaciones a un vendedor archivado")
    _ensure_unique_location_label(db, seller_id, payload.label)
    location = Location(
        seller_id=seller.id,
        label=payload.label,
        address_line=payload.address_line,
        city=payload.city,
        region=payload.region,
        country=payload.country,
        postal_code=payload.postal_code,
        notes=payload.notes,
        is_active=True,
    )
    db.add(location)
    db.flush()
    log_creation(
        db,
        entity_type="location",
        entity_id=location.id,
        fields={
            "seller_id": location.seller_id,
            "label": location.label,
            "address_line": location.address_line,
            "city": location.city,
            "region": location.region,
            "country": location.country,
            "postal_code": location.postal_code,
            "notes": location.notes,
            "is_active": location.is_active,
        },
        actor=actor,
        reason=resolve_reason(payload.reason, "Alta de ubicación"),
        event_type="location.created",
        payload={"seller_id": seller.id, "label": location.label},
    )
    return LocationRead.model_validate(location)


def update_location(
    db: Session, location_id: int, payload: LocationUpdate, *, actor: str
) -> LocationRead:
    location = _get_location(db, location_id)
    provided = payload.model_fields_set - {"reason"}
    changes: dict[str, tuple[Any, Any]] = {}

    if "label" in provided:
        if payload.label is None:
            raise ValidationDomainError("La etiqueta de la ubicación no puede ser nula")
        _ensure_unique_location_label(db, location.seller_id, payload.label, exclude_id=location.id)
        changes["label"] = (location.label, payload.label)
    for field in ("address_line", "city", "region", "country", "postal_code", "notes"):
        if field in provided:
            changes[field] = (getattr(location, field), getattr(payload, field))
    if "is_active" in provided:
        if payload.is_active is None:
            raise ValidationDomainError("El estado de la ubicación no puede ser nulo")
        changes["is_active"] = (location.is_active, payload.is_active)

    if changes:
        for field, (_old, new) in changes.items():
            setattr(location, field, new)
        log_update(
            db,
            entity_type="location",
            entity_id=location.id,
            changes=changes,
            actor=actor,
            reason=resolve_reason(payload.reason, "Edición de ubicación"),
            event_type="location.updated",
            payload={"seller_id": location.seller_id, "label": location.label},
        )
    db.flush()
    return LocationRead.model_validate(location)


# ---------------------------------------------------------------------------
# Stock por variante y vendedor
# ---------------------------------------------------------------------------

_STOCK_OPTIONS = (
    joinedload(SellerStock.seller),
    joinedload(SellerStock.variant).joinedload(ProductVariant.product),
)


def _stock_to_read(record: SellerStock) -> StockRead:
    variant = record.variant
    product = variant.product
    return StockRead(
        id=record.id,
        seller_id=record.seller_id,
        seller_name=record.seller.name,
        seller_active=record.seller.is_active,
        variant_id=record.variant_id,
        variant_sku=variant.sku,
        variant_attributes=variant.attributes or {},
        variant_active=variant.is_active,
        product_id=product.id,
        product_name=product.name,
        product_active=product.is_active,
        quantity=record.quantity,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def list_stock(
    db: Session, *, seller_id: int | None = None, variant_id: int | None = None
) -> list[StockRead]:
    statement = select(SellerStock).options(*_STOCK_OPTIONS)
    if seller_id is not None:
        statement = statement.where(SellerStock.seller_id == seller_id)
    if variant_id is not None:
        statement = statement.where(SellerStock.variant_id == variant_id)
    records = db.scalars(statement).unique().all()
    reads = [_stock_to_read(record) for record in records]
    reads.sort(
        key=lambda item: (
            item.product_name.lower(),
            item.variant_id,
            item.seller_name.lower(),
        )
    )
    return reads


def upsert_stock(db: Session, payload: StockUpsertRequest, *, actor: str) -> StockRead:
    seller = db.get(Seller, payload.seller_id)
    if seller is None:
        raise NotFoundError(f"No existe el vendedor #{payload.seller_id}")
    variant = db.scalar(
        select(ProductVariant)
        .options(joinedload(ProductVariant.product))
        .where(ProductVariant.id == payload.variant_id)
    )
    if variant is None:
        raise NotFoundError(f"No existe la variante #{payload.variant_id}")
    if not seller.is_active:
        raise ValidationDomainError("No se puede registrar stock de un vendedor archivado")
    if not variant.is_active or not variant.product.is_active:
        raise ValidationDomainError(
            "No se puede registrar stock de una variante inactiva o de un producto archivado"
        )

    reason = payload.reason.strip()
    record = db.scalar(
        select(SellerStock)
        .options(*_STOCK_OPTIONS)
        .where(
            SellerStock.seller_id == seller.id,
            SellerStock.variant_id == variant.id,
        )
    )
    if record is None:
        record = SellerStock(
            seller_id=seller.id,
            variant_id=variant.id,
            quantity=payload.quantity,
            seller=seller,
            variant=variant,
        )
        db.add(record)
        db.flush()
        log_creation(
            db,
            entity_type="seller_stock",
            entity_id=record.id,
            fields={
                "seller_id": record.seller_id,
                "variant_id": record.variant_id,
                "quantity": record.quantity,
            },
            actor=actor,
            reason=reason,
            event_type="stock.confirmed",
            payload={
                "seller_id": seller.id,
                "variant_id": variant.id,
                "quantity": record.quantity,
            },
        )
        return _stock_to_read(record)

    if record.quantity == payload.quantity:
        return _stock_to_read(record)

    previous = record.quantity
    record.quantity = payload.quantity
    log_update(
        db,
        entity_type="seller_stock",
        entity_id=record.id,
        changes={"quantity": (previous, payload.quantity)},
        actor=actor,
        reason=reason,
        event_type="stock.updated",
        payload={
            "seller_id": seller.id,
            "variant_id": variant.id,
            "quantity": payload.quantity,
        },
    )
    db.flush()
    return _stock_to_read(record)
