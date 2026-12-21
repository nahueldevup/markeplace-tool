"""Servicios de dominio de publicaciones, versiones e imágenes asignadas."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError, NotFoundError, ValidationDomainError
from app.models.catalog import Category, Product
from app.models.commercial import Seller, SellerStock
from app.models.images import ImageAsset
from app.models.publications import Publication, PublicationImage, PublicationVersion
from app.schemas.publications import (
    PublicationImageAssignment,
    PublicationImageRead,
    PublicationRead,
    PublicationStatusRequest,
    PublicationVersionRead,
)
from app.services.audit import log_creation, log_update, resolve_reason

# Transiciones de estado sugeridas por el documento maestro.
_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "borrador": {"en_revision"},
    "en_revision": {"lista_para_publicar"},
    "lista_para_publicar": set(),
}

_PUBLICATION_OPTIONS = (
    selectinload(Publication.versions),
    selectinload(Publication.images).selectinload(PublicationImage.image),
)


def _clean_tags(tags: list[str] | None) -> list[str]:
    if tags is None:
        return []
    cleaned: list[str] = []
    for item in tags:
        if not isinstance(item, str):
            raise ValidationDomainError("Las etiquetas deben ser texto")
        text = item.strip()
        if not text:
            continue
        if text not in cleaned:
            cleaned.append(text)
    return cleaned


def _load_publication(db: Session, publication_id: int) -> Publication:
    publication = db.scalar(
        select(Publication).options(*_PUBLICATION_OPTIONS).where(Publication.id == publication_id)
    )
    if publication is None:
        raise NotFoundError(f"No existe la publicación #{publication_id}")
    return publication


def _snapshot_data(publication: Publication) -> dict[str, Any]:
    return {
        "name": publication.name,
        "description": publication.description,
        "notes": publication.notes,
        "status": publication.status,
        "category_id": publication.category_id,
        "product_id": publication.product_id,
        "condition": publication.condition,
        "delivery": publication.delivery,
        "pickup": publication.pickup,
        "payment": publication.payment,
        "tags": list(publication.tags or []),
        "seller_ids": list(publication.seller_ids or []),
        "image_ids": sorted(link.image_id for link in publication.images),
    }


def _append_version(db: Session, publication: Publication, *, actor: str, reason: str) -> None:
    version_number = len(publication.versions) + 1
    version = PublicationVersion(
        publication=publication,
        version_number=version_number,
        data=_snapshot_data(publication),
    )
    db.add(version)
    db.flush()
    log_creation(
        db,
        entity_type="publication_version",
        entity_id=version.id,
        fields={
            "publication_id": version.publication_id,
            "version_number": version.version_number,
            "status": version.data.get("status"),
        },
        actor=actor,
        reason=reason,
        event_type="publication_version.created",
        payload={"publication_id": publication.id, "version_number": version.version_number},
    )


def _resolve_seller_ids(db: Session, seller_ids: list[int]) -> list[int]:
    resolved: list[int] = []
    for seller_id in seller_ids:
        seller = db.get(Seller, seller_id)
        if seller is None:
            raise NotFoundError(f"No existe el vendedor #{seller_id}")
        if seller_id not in resolved:
            resolved.append(seller_id)
    return resolved


def _validate_category_product(
    db: Session,
    category_id: int | None,
    product_id: int | None,
) -> tuple[int | None, int | None]:
    """Valida categoría y producto, derivando la categoría desde el producto."""
    if category_id is not None and db.get(Category, category_id) is None:
        raise NotFoundError(f"No existe la categoría #{category_id}")
    if product_id is not None:
        product = db.get(Product, product_id)
        if product is None:
            raise NotFoundError(f"No existe el producto #{product_id}")
        if not product.is_active:
            raise ValidationDomainError(f"El producto #{product_id} está archivado")
        if category_id is not None and category_id != product.category_id:
            raise ConflictError(
                f"La categoría #{category_id} no coincide con la categoría del producto"
                f" #{product_id}"
            )
        return product.category_id, product_id
    return category_id, product_id


def _publication_to_read(db: Session, publication: Publication) -> PublicationRead:
    versions = [PublicationVersionRead.model_validate(version) for version in publication.versions]
    images = [
        {
            "id": link.id,
            "image_id": link.image_id,
            "image_filename": link.image.original_filename
            if link.image
            else f"imagen #{link.image_id}",
            "image_width": link.image.width if link.image else 0,
            "image_height": link.image.height if link.image else 0,
        }
        for link in publication.images
    ]
    return PublicationRead(
        id=publication.id,
        name=publication.name,
        description=publication.description,
        notes=publication.notes,
        status=publication.status,
        category_id=publication.category_id,
        product_id=publication.product_id,
        condition=publication.condition,
        delivery=publication.delivery,
        pickup=publication.pickup,
        payment=publication.payment,
        tags=list(publication.tags or []),
        seller_ids=list(publication.seller_ids or []),
        versions=versions,
        images=[PublicationImageRead.model_validate(item) for item in images],
        created_at=publication.created_at,
        updated_at=publication.updated_at,
    )


# ---------------------------------------------------------------------------
# Consultas
# ---------------------------------------------------------------------------


def list_publications(db: Session, status: str | None = None) -> list[PublicationRead]:
    statement = select(Publication).options(*_PUBLICATION_OPTIONS).order_by(Publication.id)
    if status is not None:
        statement = statement.where(Publication.status == status)
    publications = db.scalars(statement).unique().all()
    return [_publication_to_read(db, publication) for publication in publications]


def get_publication(db: Session, publication_id: int) -> PublicationRead:
    publication = _load_publication(db, publication_id)
    return _publication_to_read(db, publication)


def load_publication(db: Session, publication_id: int) -> Publication:
    """Carga la publicación (modelo incluidos sus versiones e imágenes)."""
    return _load_publication(db, publication_id)


# ---------------------------------------------------------------------------
# Creación y edición
# ---------------------------------------------------------------------------


def create_publication(db: Session, payload, *, actor: str) -> PublicationRead:
    publication = Publication(
        name=payload.name,
        description=payload.description,
        notes=payload.notes,
        status="borrador",
        tags=[],
        seller_ids=[],
    )
    db.add(publication)
    db.flush()
    reason = resolve_reason(payload.reason, "Alta de publicación")
    log_creation(
        db,
        entity_type="publication",
        entity_id=publication.id,
        fields={
            "name": publication.name,
            "description": publication.description,
            "notes": publication.notes,
            "status": publication.status,
            "category_id": publication.category_id,
            "product_id": publication.product_id,
            "condition": publication.condition,
            "delivery": publication.delivery,
            "pickup": publication.pickup,
            "payment": publication.payment,
            "tags": publication.tags,
            "seller_ids": publication.seller_ids,
        },
        actor=actor,
        reason=reason,
        event_type="publication.created",
        payload={"name": publication.name},
    )
    _append_version(db, publication, actor=actor, reason=reason)
    return _publication_to_read(db, publication)


def update_publication(db: Session, publication_id: int, payload, *, actor: str) -> PublicationRead:
    publication = _load_publication(db, publication_id)
    provided = payload.model_fields_set - {"reason"}

    changes: dict[str, tuple[Any, Any]] = {}

    if "name" in provided:
        if payload.name is None:
            raise ValidationDomainError("El nombre de la publicación no puede ser nulo")
        changes["name"] = (publication.name, payload.name)

    for field in ("description", "notes"):
        if field in provided:
            changes[field] = (getattr(publication, field), getattr(payload, field))

    for field in ("condition", "delivery", "pickup", "payment"):
        if field in provided:
            changes[field] = (getattr(publication, field), getattr(payload, field))

    if "tags" in provided:
        new_tags = _clean_tags(payload.tags)
        changes["tags"] = (publication.tags, new_tags)

    if "seller_ids" in provided:
        new_seller_ids = _resolve_seller_ids(db, payload.seller_ids or [])
        changes["seller_ids"] = (publication.seller_ids, new_seller_ids)

    new_category_id = publication.category_id
    if "category_id" in provided:
        if payload.category_id is None:
            raise ValidationDomainError("La categoría de la publicación no puede ser nula")
        new_category_id = int(payload.category_id)
    new_product_id = publication.product_id
    if "product_id" in provided:
        if payload.product_id is None:
            raise ValidationDomainError("El producto de la publicación no puede ser nulo")
        new_product_id = int(payload.product_id)

    # Resolución de categoría/producto con consistencia (la categoría se deriva
    # del producto cuando el producto cambia).
    final_category_id, final_product_id = _validate_category_product(
        db, new_category_id, new_product_id
    )
    if final_category_id != publication.category_id:
        changes["category_id"] = (publication.category_id, final_category_id)
    if final_product_id != publication.product_id:
        changes["product_id"] = (publication.product_id, final_product_id)

    if changes:
        if "name" in changes:
            publication.name = changes["name"][1]
        for field in ("description", "notes", "condition", "delivery", "pickup", "payment"):
            if field in changes:
                setattr(publication, field, changes[field][1])
        if "tags" in changes:
            publication.tags = list(changes["tags"][1])
        if "seller_ids" in changes:
            publication.seller_ids = list(changes["seller_ids"][1])
        if "category_id" in changes:
            publication.category_id = changes["category_id"][1]
        if "product_id" in changes:
            publication.product_id = changes["product_id"][1]
        reason = resolve_reason(payload.reason, "Edición de publicación")
        log_update(
            db,
            entity_type="publication",
            entity_id=publication.id,
            changes=changes,
            actor=actor,
            reason=reason,
            event_type="publication.updated",
            payload={"name": publication.name},
        )
        _append_version(db, publication, actor=actor, reason=reason)

    return _publication_to_read(db, publication)


# ---------------------------------------------------------------------------
# Estado y asignación de imágenes
# ---------------------------------------------------------------------------


def set_publication_status(
    db: Session,
    publication_id: int,
    payload: PublicationStatusRequest,
    *,
    actor: str,
) -> PublicationRead:
    publication = _load_publication(db, publication_id)
    target = payload.status
    allowed = _STATUS_TRANSITIONS.get(publication.status, set())
    if target not in allowed:
        raise ConflictError(
            f"Transición de estado inválida: '{publication.status}' no permite '{target}'"
        )
    if target == "lista_para_publicar":
        issues = collect_publication_issues(db, publication)
        if issues:
            raise ValidationDomainError("; ".join(issues))
    previous = publication.status
    publication.status = target
    reason = resolve_reason(payload.reason, f"Cambio de estado a '{target}'")
    log_update(
        db,
        entity_type="publication",
        entity_id=publication.id,
        changes={"status": (previous, target)},
        actor=actor,
        reason=reason,
        event_type="publication.status.updated",
        payload={"name": publication.name},
    )
    _append_version(db, publication, actor=actor, reason=reason)
    return _publication_to_read(db, publication)


def assign_images(
    db: Session, publication_id: int, payload: PublicationImageAssignment, *, actor: str
) -> PublicationRead:
    publication = _load_publication(db, publication_id)
    image_ids = payload.image_ids or []
    existing_ids = {link.image_id for link in publication.images}
    new_ids: list[int] = []
    for image_id in image_ids:
        asset = db.get(ImageAsset, image_id)
        if asset is None:
            raise NotFoundError(f"No existe la imagen #{image_id}")
        if not asset.is_active:
            raise ValidationDomainError(f"La imagen #{image_id} está archivada")
        if image_id not in existing_ids and image_id not in new_ids:
            new_ids.append(image_id)
            db.add(PublicationImage(publication=publication, image=asset))
            db.flush()
    final_ids = sorted(existing_ids | set(new_ids))
    if final_ids != sorted(existing_ids):
        reason = resolve_reason(payload.reason, "Asignación de imágenes a la publicación")
        log_update(
            db,
            entity_type="publication",
            entity_id=publication.id,
            changes={"image_ids": (sorted(existing_ids), final_ids)},
            actor=actor,
            reason=reason,
            event_type="publication.images.updated",
            payload={"name": publication.name},
        )
        _append_version(db, publication, actor=actor, reason=reason)
    return _publication_to_read(db, publication)


# ---------------------------------------------------------------------------
# Validaciones
# ---------------------------------------------------------------------------


def collect_publication_issues(db: Session, publication: Publication) -> list[str]:
    issues: list[str] = []

    image_ids = [link.image_id for link in publication.images]
    if not image_ids:
        issues.append("No se asignó ninguna imagen a la publicación")
    for image_id in image_ids:
        asset = db.get(ImageAsset, image_id)
        if asset is None:
            issues.append(f"La imagen #{image_id} no existe")
        elif not asset.is_active:
            issues.append(f"La imagen {asset.original_filename} está archivada")

    if publication.product_id is None:
        issues.append("Seleccioná un producto para la publicación")
    else:
        product = db.get(Product, publication.product_id)
        if product is None:
            issues.append(f"El producto #{publication.product_id} no existe")
        elif not product.is_active:
            issues.append(f"El producto '{product.name}' está archivado")

    if not publication.seller_ids:
        issues.append("Seleccioná al menos un vendedor")
    for seller_id in publication.seller_ids:
        if db.get(Seller, seller_id) is None:
            issues.append(f"El vendedor #{seller_id} no existe")

    if publication.product_id is not None:
        product = db.get(Product, publication.product_id)
        if product is not None and product.is_active:
            for variant in sorted(product.variants, key=lambda item: item.id):
                if not variant.is_active:
                    continue
                if publication.seller_ids:
                    record = db.scalar(
                        select(SellerStock)
                        .join(Seller, SellerStock.seller_id == Seller.id)
                        .where(
                            SellerStock.variant_id == variant.id,
                            SellerStock.quantity > 0,
                            Seller.is_active.is_(True),
                            Seller.id.in_(publication.seller_ids),
                        )
                    )
                    if record is None:
                        label = variant.sku or f"Variante #{variant.id}"
                        issues.append(
                            f"La variante '{label}' no tiene disponibilidad confirmada "
                            "para los vendedores seleccionados"
                        )
    return issues
