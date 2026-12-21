from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.schemas.catalog import StateChangeRequest
from app.schemas.commercial import (
    LocationCreate,
    LocationRead,
    LocationUpdate,
    SellerCreate,
    SellerGroupCreate,
    SellerGroupRead,
    SellerGroupUpdate,
    SellerRead,
    SellerUpdate,
    StockRead,
    StockUpsertRequest,
)
from app.services import commercial as commercial_service

router = APIRouter(tags=["red comercial"])

DbSession = Annotated[Session, Depends(get_db)]
AppSettings = Annotated[Settings, Depends(get_settings)]


# --- Vendedores ---


@router.get("/sellers", response_model=list[SellerRead], summary="Listar vendedores")
def list_sellers(db: DbSession, include_inactive: bool = False) -> list[SellerRead]:
    return commercial_service.list_sellers(db, include_inactive=include_inactive)


@router.post(
    "/sellers",
    response_model=SellerRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear vendedor",
)
def create_seller(payload: SellerCreate, db: DbSession, settings: AppSettings) -> SellerRead:
    return commercial_service.create_seller(db, payload, actor=settings.operator_name)


@router.get("/sellers/{seller_id}", response_model=SellerRead, summary="Obtener vendedor")
def get_seller(seller_id: int, db: DbSession) -> SellerRead:
    return commercial_service.get_seller(db, seller_id)


@router.patch("/sellers/{seller_id}", response_model=SellerRead, summary="Editar vendedor")
def update_seller(
    seller_id: int, payload: SellerUpdate, db: DbSession, settings: AppSettings
) -> SellerRead:
    return commercial_service.update_seller(db, seller_id, payload, actor=settings.operator_name)


@router.post(
    "/sellers/{seller_id}/archive",
    response_model=SellerRead,
    summary="Archivar vendedor",
)
def archive_seller(
    seller_id: int, payload: StateChangeRequest, db: DbSession, settings: AppSettings
) -> SellerRead:
    return commercial_service.change_seller_state(
        db, seller_id, payload, active=False, actor=settings.operator_name
    )


@router.post(
    "/sellers/{seller_id}/reactivate",
    response_model=SellerRead,
    summary="Reactivar vendedor",
)
def reactivate_seller(
    seller_id: int, payload: StateChangeRequest, db: DbSession, settings: AppSettings
) -> SellerRead:
    return commercial_service.change_seller_state(
        db, seller_id, payload, active=True, actor=settings.operator_name
    )


# --- Ubicaciones ---


@router.post(
    "/sellers/{seller_id}/locations",
    response_model=LocationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar ubicación al vendedor",
)
def create_location(
    seller_id: int, payload: LocationCreate, db: DbSession, settings: AppSettings
) -> LocationRead:
    return commercial_service.create_location(db, seller_id, payload, actor=settings.operator_name)


@router.patch("/locations/{location_id}", response_model=LocationRead, summary="Editar ubicación")
def update_location(
    location_id: int, payload: LocationUpdate, db: DbSession, settings: AppSettings
) -> LocationRead:
    return commercial_service.update_location(
        db, location_id, payload, actor=settings.operator_name
    )


# --- Grupos ---


@router.get("/seller-groups", response_model=list[SellerGroupRead], summary="Listar grupos")
def list_groups(db: DbSession) -> list[SellerGroupRead]:
    return commercial_service.list_groups(db)


@router.post(
    "/seller-groups",
    response_model=SellerGroupRead,
    status_code=status.HTTP_201_CREATED,
    summary="Crear grupo de vendedores",
)
def create_group(
    payload: SellerGroupCreate, db: DbSession, settings: AppSettings
) -> SellerGroupRead:
    return commercial_service.create_group(db, payload, actor=settings.operator_name)


@router.get("/seller-groups/{group_id}", response_model=SellerGroupRead, summary="Obtener grupo")
def get_group(group_id: int, db: DbSession) -> SellerGroupRead:
    return commercial_service.get_group(db, group_id)


@router.patch("/seller-groups/{group_id}", response_model=SellerGroupRead, summary="Editar grupo")
def update_group(
    group_id: int, payload: SellerGroupUpdate, db: DbSession, settings: AppSettings
) -> SellerGroupRead:
    return commercial_service.update_group(db, group_id, payload, actor=settings.operator_name)


# --- Stock ---


@router.get("/stock", response_model=list[StockRead], summary="Listar stock confirmado")
def list_stock(
    db: DbSession,
    seller_id: Annotated[int | None, Query(gt=0)] = None,
    variant_id: Annotated[int | None, Query(gt=0)] = None,
) -> list[StockRead]:
    return commercial_service.list_stock(db, seller_id=seller_id, variant_id=variant_id)


@router.put("/stock", response_model=StockRead, summary="Confirmar o actualizar stock")
def upsert_stock(payload: StockUpsertRequest, db: DbSession, settings: AppSettings) -> StockRead:
    return commercial_service.upsert_stock(db, payload, actor=settings.operator_name)
