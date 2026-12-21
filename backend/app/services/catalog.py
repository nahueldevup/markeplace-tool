"""Servicios de dominio del catálogo: categorías, productos, variantes y su auditoría."""

import math
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.errors import ConflictError, NotFoundError, ValidationDomainError
from app.models.catalog import Category, Product, ProductVariant
from app.models.commercial import SellerStock
from app.schemas.catalog import (
    AttributeDefinition,
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    ProductCreate,
    ProductRead,
    ProductUpdate,
    StateChangeRequest,
    VariantCreate,
    VariantRead,
    VariantStockRead,
    VariantUpdate,
)
from app.services.audit import log_creation, log_update, resolve_reason

# ---------------------------------------------------------------------------
# Validación de atributos dinámicos
# ---------------------------------------------------------------------------


def _clean_text(value: str, label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValidationDomainError(f"El atributo '{label}' no puede estar vacío")
    return cleaned


def validate_attribute_values(
    definitions: list[AttributeDefinition],
    values: dict[str, Any],
) -> dict[str, Any]:
    """Valida y normaliza los valores de atributos de una variante según su categoría."""
    by_key = {definition.key: definition for definition in definitions}
    cleaned: dict[str, Any] = {}

    for key, raw_value in values.items():
        definition = by_key.get(key)
        if definition is None:
            raise ValidationDomainError(
                f"El atributo '{key}' no está definido en la categoría del producto"
            )
        if raw_value is None:
            continue
        if isinstance(raw_value, str) and not raw_value.strip():
            continue

        if definition.type == "text":
            if not isinstance(raw_value, str):
                raise ValidationDomainError(f"El atributo '{definition.label}' debe ser un texto")
            cleaned[key] = _clean_text(raw_value, definition.label)
        elif definition.type == "number":
            if isinstance(raw_value, bool) or not isinstance(raw_value, (int, float, Decimal)):
                raise ValidationDomainError(f"El atributo '{definition.label}' debe ser un número")
            if isinstance(raw_value, float) and not math.isfinite(raw_value):
                raise ValidationDomainError(
                    f"El atributo '{definition.label}' debe ser un número finito"
                )
            if isinstance(raw_value, Decimal):
                if not raw_value.is_finite():
                    raise ValidationDomainError(
                        f"El atributo '{definition.label}' debe ser un número finito"
                    )
                cleaned[key] = (
                    float(raw_value) if raw_value != raw_value.to_integral() else int(raw_value)
                )
            else:
                cleaned[key] = raw_value
        elif definition.type == "boolean":
            if not isinstance(raw_value, bool):
                raise ValidationDomainError(
                    f"El atributo '{definition.label}' debe ser verdadero o falso"
                )
            cleaned[key] = raw_value
        elif definition.type == "select":
            if not isinstance(raw_value, str) or raw_value not in definition.options:
                options_text = ", ".join(definition.options)
                raise ValidationDomainError(
                    f"El atributo '{definition.label}' debe ser una de las opciones: {options_text}"
                )
            cleaned[key] = raw_value

    for definition in definitions:
        if definition.required and definition.key not in cleaned:
            raise ValidationDomainError(f"El atributo obligatorio '{definition.label}' está vacío")
    return cleaned


def _definition_dicts(definitions: list[AttributeDefinition]) -> list[dict[str, Any]]:
    return [definition.model_dump() for definition in definitions]


def _validate_existing_variants(
    db: Session,
    *,
    category_id: int,
    definitions: list[AttributeDefinition],
) -> None:
    variants = db.scalars(
        select(ProductVariant)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(Product.category_id == category_id)
        .order_by(ProductVariant.id)
    ).all()
    for variant in variants:
        try:
            validate_attribute_values(definitions, variant.attributes or {})
        except ValidationDomainError as exc:
            identifier = f"variante #{variant.id}" + (
                f" (SKU {variant.sku})" if variant.sku else ""
            )
            raise ConflictError(
                "No se pueden aplicar los atributos de la categoría: la "
                f"{identifier} quedaría inválida. {exc.message}"
            ) from exc


# ---------------------------------------------------------------------------
# Categorías
# ---------------------------------------------------------------------------


def _get_category(db: Session, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise NotFoundError(f"No existe la categoría #{category_id}")
    return category


def _category_product_count(db: Session, category_id: int) -> int:
    return int(
        db.scalar(
            select(func.count()).select_from(Product).where(Product.category_id == category_id)
        )
        or 0
    )


def _category_to_read(category: Category, product_count: int) -> CategoryRead:
    return CategoryRead(
        id=category.id,
        name=category.name,
        description=category.description,
        attributes=[AttributeDefinition.model_validate(item) for item in category.attributes],
        product_count=product_count,
        created_at=category.created_at,
        updated_at=category.updated_at,
    )


def _ensure_unique_category_name(db: Session, name: str, *, exclude_id: int | None = None) -> None:
    statement = select(Category.id).where(func.lower(Category.name) == name.lower())
    if exclude_id is not None:
        statement = statement.where(Category.id != exclude_id)
    if db.scalar(statement) is not None:
        raise ConflictError(f"Ya existe una categoría llamada '{name}'")


def list_categories(db: Session) -> list[CategoryRead]:
    rows = db.execute(
        select(Category, func.count(Product.id))
        .outerjoin(Product, Product.category_id == Category.id)
        .group_by(Category.id)
        .order_by(func.lower(Category.name), Category.id)
    ).all()
    return [_category_to_read(category, int(count)) for category, count in rows]


def get_category(db: Session, category_id: int) -> CategoryRead:
    category = _get_category(db, category_id)
    return _category_to_read(category, _category_product_count(db, category_id))


def create_category(db: Session, payload: CategoryCreate, *, actor: str) -> CategoryRead:
    _ensure_unique_category_name(db, payload.name)
    category = Category(
        name=payload.name,
        description=payload.description,
        attributes=_definition_dicts(payload.attributes),
    )
    db.add(category)
    db.flush()
    reason = resolve_reason(payload.reason, "Alta de categoría")
    log_creation(
        db,
        entity_type="category",
        entity_id=category.id,
        fields={
            "name": category.name,
            "description": category.description,
            "attributes": category.attributes,
        },
        actor=actor,
        reason=reason,
        event_type="category.created",
        payload={"name": category.name},
    )
    return _category_to_read(category, 0)


def update_category(
    db: Session, category_id: int, payload: CategoryUpdate, *, actor: str
) -> CategoryRead:
    category = _get_category(db, category_id)
    provided = payload.model_fields_set - {"reason"}
    changes: dict[str, tuple[Any, Any]] = {}

    if "name" in provided:
        if payload.name is None:
            raise ValidationDomainError("El nombre de la categoría no puede ser nulo")
        _ensure_unique_category_name(db, payload.name, exclude_id=category.id)
        changes["name"] = (category.name, payload.name)

    if "description" in provided:
        changes["description"] = (category.description, payload.description)

    new_definitions: list[AttributeDefinition] | None = None
    if "attributes" in provided:
        if payload.attributes is None:
            raise ValidationDomainError("Los atributos de la categoría no pueden ser nulos")
        new_definitions = payload.attributes
        _validate_existing_variants(db, category_id=category.id, definitions=new_definitions)
        changes["attributes"] = (category.attributes, _definition_dicts(new_definitions))

    if changes:
        if "name" in changes:
            category.name = changes["name"][1]
        if "description" in changes:
            category.description = changes["description"][1]
        if new_definitions is not None:
            category.attributes = _definition_dicts(new_definitions)
        log_update(
            db,
            entity_type="category",
            entity_id=category.id,
            changes=changes,
            actor=actor,
            reason=resolve_reason(payload.reason, "Edición de categoría"),
            event_type="category.updated",
            payload={"name": category.name},
        )
    db.flush()
    return _category_to_read(category, _category_product_count(db, category.id))


# ---------------------------------------------------------------------------
# Productos
# ---------------------------------------------------------------------------

_PRODUCT_OPTIONS = (
    selectinload(Product.category),
    selectinload(Product.variants)
    .selectinload(ProductVariant.stock_records)
    .joinedload(SellerStock.seller),
)


def _variant_to_read(variant: ProductVariant) -> VariantRead:
    stock_rows = sorted(
        variant.stock_records,
        key=lambda record: ((record.seller.name if record.seller else "").lower(), record.id),
    )
    stock = [
        VariantStockRead(
            seller_id=record.seller_id,
            seller_name=record.seller.name if record.seller else f"Vendedor #{record.seller_id}",
            seller_active=bool(record.seller and record.seller.is_active),
            quantity=record.quantity,
        )
        for record in stock_rows
    ]
    return VariantRead(
        id=variant.id,
        product_id=variant.product_id,
        sku=variant.sku,
        attributes=variant.attributes or {},
        price=variant.price,
        is_active=variant.is_active,
        stock=stock,
        total_stock=sum(item.quantity for item in stock),
        created_at=variant.created_at,
        updated_at=variant.updated_at,
    )


def _product_to_read(product: Product) -> ProductRead:
    variants = sorted(product.variants, key=lambda variant: variant.id)
    return ProductRead(
        id=product.id,
        category_id=product.category_id,
        category_name=product.category.name,
        name=product.name,
        description=product.description,
        brand=product.brand,
        notes=product.notes,
        is_active=product.is_active,
        variants=[_variant_to_read(variant) for variant in variants],
        created_at=product.created_at,
        updated_at=product.updated_at,
    )


def _load_product(db: Session, product_id: int) -> Product:
    product = db.scalar(select(Product).options(*_PRODUCT_OPTIONS).where(Product.id == product_id))
    if product is None:
        raise NotFoundError(f"No existe el producto #{product_id}")
    return product


def list_products(
    db: Session,
    *,
    category_id: int | None = None,
    search: str | None = None,
    include_inactive: bool = False,
) -> list[ProductRead]:
    statement = select(Product).options(*_PRODUCT_OPTIONS)
    if not include_inactive:
        statement = statement.where(Product.is_active.is_(True))
    if category_id is not None:
        statement = statement.where(Product.category_id == category_id)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        statement = statement.where(Product.name.ilike(pattern) | Product.brand.ilike(pattern))
    statement = statement.order_by(func.lower(Product.name), Product.id)
    products = db.scalars(statement).unique().all()
    return [_product_to_read(product) for product in products]


def get_product(db: Session, product_id: int) -> ProductRead:
    return _product_to_read(_load_product(db, product_id))


def create_product(db: Session, payload: ProductCreate, *, actor: str) -> ProductRead:
    category = _get_category(db, payload.category_id)
    product = Product(
        category_id=category.id,
        category=category,
        name=payload.name,
        description=payload.description,
        brand=payload.brand,
        notes=payload.notes,
        is_active=True,
    )
    db.add(product)
    db.flush()
    log_creation(
        db,
        entity_type="product",
        entity_id=product.id,
        fields={
            "category_id": product.category_id,
            "name": product.name,
            "description": product.description,
            "brand": product.brand,
            "notes": product.notes,
            "is_active": product.is_active,
        },
        actor=actor,
        reason=resolve_reason(payload.reason, "Alta de producto"),
        event_type="product.created",
        payload={"name": product.name, "category_id": product.category_id},
    )
    return _product_to_read(_load_product(db, product.id))


def update_product(
    db: Session, product_id: int, payload: ProductUpdate, *, actor: str
) -> ProductRead:
    product = _load_product(db, product_id)
    provided = payload.model_fields_set - {"reason"}
    changes: dict[str, tuple[Any, Any]] = {}

    if "category_id" in provided:
        if payload.category_id is None:
            raise ValidationDomainError("La categoría del producto no puede ser nula")
        new_category = _get_category(db, payload.category_id)
        if new_category.id != product.category_id:
            # Validar las variantes del producto contra los atributos de la nueva categoría.
            definitions = [
                AttributeDefinition.model_validate(item) for item in new_category.attributes
            ]
            for variant in sorted(product.variants, key=lambda item: item.id):
                try:
                    validate_attribute_values(definitions, variant.attributes or {})
                except ValidationDomainError as exc:
                    raise ConflictError(
                        f"La variante #{variant.id} no es compatible con la categoría "
                        f"'{new_category.name}': {exc.message}"
                    ) from exc
            changes["category_id"] = (product.category_id, new_category.id)

    if "name" in provided:
        if payload.name is None:
            raise ValidationDomainError("El nombre del producto no puede ser nulo")
        changes["name"] = (product.name, payload.name)

    for field in ("description", "brand", "notes"):
        if field in provided:
            changes[field] = (getattr(product, field), getattr(payload, field))

    if changes:
        if "category_id" in changes:
            product.category_id = changes["category_id"][1]
            product.category = _get_category(db, int(changes["category_id"][1]))
        if "name" in changes:
            product.name = changes["name"][1]
        for field in ("description", "brand", "notes"):
            if field in changes:
                setattr(product, field, changes[field][1])
        log_update(
            db,
            entity_type="product",
            entity_id=product.id,
            changes=changes,
            actor=actor,
            reason=resolve_reason(payload.reason, "Edición de producto"),
            event_type="product.updated",
            payload={"product_id": product.id},
        )
    db.flush()
    return _product_to_read(_load_product(db, product.id))


def change_product_state(
    db: Session, product_id: int, payload: StateChangeRequest, *, active: bool, actor: str
) -> ProductRead:
    product = _load_product(db, product_id)
    if product.is_active == active:
        state = "activo" if active else "archivado"
        raise ConflictError(f"El producto ya está {state}")
    previous = product.is_active
    product.is_active = active
    event = "product.reactivated" if active else "product.archived"
    default_reason = "Reactivación de producto" if active else "Archivo de producto"
    log_update(
        db,
        entity_type="product",
        entity_id=product.id,
        changes={"is_active": (previous, active)},
        actor=actor,
        reason=resolve_reason(payload.reason, default_reason),
        event_type=event,
        payload={"product_id": product.id},
    )
    db.flush()
    return _product_to_read(_load_product(db, product.id))


# ---------------------------------------------------------------------------
# Variantes
# ---------------------------------------------------------------------------

_VARIANT_OPTIONS = (
    joinedload(ProductVariant.product).joinedload(Product.category),
    selectinload(ProductVariant.stock_records).joinedload(SellerStock.seller),
)


def _load_variant(db: Session, variant_id: int) -> ProductVariant:
    variant = db.scalar(
        select(ProductVariant).options(*_VARIANT_OPTIONS).where(ProductVariant.id == variant_id)
    )
    if variant is None:
        raise NotFoundError(f"No existe la variante #{variant_id}")
    return variant


def _ensure_unique_sku(db: Session, sku: str | None, *, exclude_id: int | None = None) -> None:
    if sku is None:
        return
    statement = select(ProductVariant.id).where(func.lower(ProductVariant.sku) == sku.lower())
    if exclude_id is not None:
        statement = statement.where(ProductVariant.id != exclude_id)
    if db.scalar(statement) is not None:
        raise ConflictError(f"Ya existe una variante con SKU '{sku}'")


def create_variant(
    db: Session, product_id: int, payload: VariantCreate, *, actor: str
) -> VariantRead:
    product = _load_product(db, product_id)
    definitions = [AttributeDefinition.model_validate(item) for item in product.category.attributes]
    attributes = validate_attribute_values(definitions, payload.attributes)
    _ensure_unique_sku(db, payload.sku)
    variant = ProductVariant(
        product_id=product.id,
        product=product,
        sku=payload.sku,
        attributes=attributes,
        price=payload.price,
        is_active=True,
    )
    db.add(variant)
    db.flush()
    log_creation(
        db,
        entity_type="product_variant",
        entity_id=variant.id,
        fields={
            "product_id": variant.product_id,
            "sku": variant.sku,
            "attributes": variant.attributes,
            "price": variant.price,
            "is_active": variant.is_active,
        },
        actor=actor,
        reason="Alta de variante",
        event_type="product_variant.created",
        payload={"product_id": product.id, "sku": variant.sku},
    )
    return _variant_to_read(_load_variant(db, variant.id))


def update_variant(
    db: Session, variant_id: int, payload: VariantUpdate, *, actor: str
) -> VariantRead:
    variant = _load_variant(db, variant_id)
    provided = payload.model_fields_set - {"reason"}
    changes: dict[str, tuple[Any, Any]] = {}

    if "sku" in provided:
        _ensure_unique_sku(db, payload.sku, exclude_id=variant.id)
        changes["sku"] = (variant.sku, payload.sku)

    new_attributes: dict[str, Any] | None = None
    if "attributes" in provided:
        if payload.attributes is None:
            raise ValidationDomainError("Los atributos de la variante no pueden ser nulos")
        definitions = [
            AttributeDefinition.model_validate(item) for item in variant.product.category.attributes
        ]
        new_attributes = validate_attribute_values(definitions, payload.attributes)
        changes["attributes"] = (variant.attributes or {}, new_attributes)

    if "price" in provided:
        changes["price"] = (variant.price, payload.price)

    if "is_active" in provided:
        if payload.is_active is None:
            raise ValidationDomainError("El estado de la variante no puede ser nulo")
        changes["is_active"] = (variant.is_active, payload.is_active)

    if changes:
        if "sku" in changes:
            variant.sku = changes["sku"][1]
        if new_attributes is not None:
            variant.attributes = new_attributes
        if "price" in changes:
            variant.price = changes["price"][1]
        if "is_active" in changes:
            variant.is_active = bool(changes["is_active"][1])
        log_update(
            db,
            entity_type="product_variant",
            entity_id=variant.id,
            changes=changes,
            actor=actor,
            reason=resolve_reason(payload.reason, "Edición de variante"),
            event_type="product_variant.updated",
            payload={"product_id": variant.product_id, "sku": variant.sku},
        )
    db.flush()
    return _variant_to_read(_load_variant(db, variant.id))
