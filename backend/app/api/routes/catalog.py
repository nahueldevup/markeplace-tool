from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.schemas.catalog import (
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    ProductCreate,
    ProductRead,
    ProductUpdate,
    StateChangeRequest,
    VariantCreate,
    VariantRead,
    VariantUpdate,
)
from app.services import catalog as catalog_service

router = APIRouter(tags=["catálogo"])

DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]


# --- Categorías ---


@router.get("/categories", response_model=list[CategoryRead], summary="Listar categorías")
def list_categories(db: DbSession) -> list[CategoryRead]:
    return catalog_service.list_categories(db)


@router.post(
    "/categories",
    response_model=CategoryRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear categoría con atributos dinámicos",
)
def create_category(payload: CategoryCreate, db: DbSession, settings: AppSettings) -> CategoryRead:
    return catalog_service.create_category(db, payload, actor=settings.operator_name)


@router.get("/categories/{category_id}", response_model=CategoryRead, summary="Obtener categoría")
def get_category(category_id: int, db: DbSession) -> CategoryRead:
    return catalog_service.get_category(db, category_id)


@router.patch("/categories/{category_id}", response_model=CategoryRead, summary="Editar categoría")
def update_category(
    category_id: int, payload: CategoryUpdate, db: DbSession, settings: AppSettings
) -> CategoryRead:
    return catalog_service.update_category(db, category_id, payload, actor=settings.operator_name)


# --- Productos ---


@router.get("/products", response_model=list[ProductRead], summary="Listar productos")
def list_products(
    db: DbSession,
    category_id: Annotated[int | None, Query(gt=0)] = None,
    search: str | None = None,
    include_inactive: bool = False,
) -> list[ProductRead]:
    return catalog_service.list_products(
        db,
        category_id=category_id,
        search=search,
        include_inactive=include_inactive,
    )


@router.post(
    "/products",
    response_model=ProductRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear producto",
)
def create_product(payload: ProductCreate, db: DbSession, settings: AppSettings) -> ProductRead:
    return catalog_service.create_product(db, payload, actor=settings.operator_name)


@router.get("/products/{product_id}", response_model=ProductRead, summary="Obtener producto")
def get_product(product_id: int, db: DbSession) -> ProductRead:
    return catalog_service.get_product(db, product_id)


@router.patch("/products/{product_id}", response_model=ProductRead, summary="Editar producto")
def update_product(
    product_id: int, payload: ProductUpdate, db: DbSession, settings: AppSettings
) -> ProductRead:
    return catalog_service.update_product(db, product_id, payload, actor=settings.operator_name)


@router.post(
    "/products/{product_id}/archive",
    response_model=ProductRead,
    summary="Archivar producto",
)
def archive_product(
    product_id: int, payload: StateChangeRequest, db: DbSession, settings: AppSettings
) -> ProductRead:
    return catalog_service.change_product_state(
        db, product_id, payload, active=False, actor=settings.operator_name
    )


@router.post(
    "/products/{product_id}/reactivate",
    response_model=ProductRead,
    summary="Reactivar producto",
)
def reactivate_product(
    product_id: int, payload: StateChangeRequest, db: DbSession, settings: AppSettings
) -> ProductRead:
    return catalog_service.change_product_state(
        db, product_id, payload, active=True, actor=settings.operator_name
    )


# --- Variantes ---


@router.post(
    "/products/{product_id}/variants",
    response_model=VariantRead,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar variante al producto",
)
def create_variant(
    product_id: int, payload: VariantCreate, db: DbSession, settings: AppSettings
) -> VariantRead:
    return catalog_service.create_variant(db, product_id, payload, actor=settings.operator_name)


@router.patch("/variants/{variant_id}", response_model=VariantRead, summary="Editar variante")
def update_variant(
    variant_id: int, payload: VariantUpdate, db: DbSession, settings: AppSettings
) -> VariantRead:
    return catalog_service.update_variant(db, variant_id, payload, actor=settings.operator_name)
