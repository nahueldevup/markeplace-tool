"""Métricas agregadas del estado del catálogo y la red comercial."""

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models.catalog import Category, Product, ProductVariant
from app.models.commercial import Location, Seller, SellerGroup, SellerStock
from app.models.images import ImageAsset
from app.models.publications import Publication
from app.schemas.audit import OverviewRead


def _count(db: Session, statement: Select[int]) -> int:
    return int(db.scalar(statement) or 0)


def get_overview(db: Session) -> OverviewRead:
    confirmed_variant_ids = (
        select(SellerStock.variant_id)
        .join(Seller, SellerStock.seller_id == Seller.id)
        .where(SellerStock.quantity > 0, Seller.is_active.is_(True))
    )

    categories = _count(db, select(func.count()).select_from(Category))
    products_total = _count(db, select(func.count()).select_from(Product))
    products_active = _count(
        db,
        select(func.count()).select_from(Product).where(Product.is_active.is_(True)),
    )
    variants_total = _count(db, select(func.count()).select_from(ProductVariant))
    variants_active = _count(
        db,
        select(func.count())
        .select_from(ProductVariant)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(ProductVariant.is_active.is_(True), Product.is_active.is_(True)),
    )
    variants_without_confirmed_stock = _count(
        db,
        select(func.count())
        .select_from(ProductVariant)
        .join(Product, ProductVariant.product_id == Product.id)
        .where(
            ProductVariant.is_active.is_(True),
            Product.is_active.is_(True),
            ProductVariant.id.not_in(confirmed_variant_ids),
        ),
    )
    sellers_total = _count(db, select(func.count()).select_from(Seller))
    sellers_active = _count(
        db,
        select(func.count()).select_from(Seller).where(Seller.is_active.is_(True)),
    )
    groups = _count(db, select(func.count()).select_from(SellerGroup))
    locations_total = _count(db, select(func.count()).select_from(Location))
    locations_active = _count(
        db,
        select(func.count()).select_from(Location).where(Location.is_active.is_(True)),
    )
    stock_records = _count(db, select(func.count()).select_from(SellerStock))
    confirmed_units = _count(
        db,
        select(func.coalesce(func.sum(SellerStock.quantity), 0))
        .select_from(SellerStock)
        .join(Seller, SellerStock.seller_id == Seller.id)
        .where(Seller.is_active.is_(True)),
    )
    images_total = _count(db, select(func.count()).select_from(ImageAsset))
    images_active = _count(
        db,
        select(func.count()).select_from(ImageAsset).where(ImageAsset.is_active.is_(True)),
    )
    images_with_warnings = _count(
        db,
        select(func.count())
        .select_from(ImageAsset)
        .where(ImageAsset.is_active.is_(True), ImageAsset.has_warnings.is_(True)),
    )

    publications_total = _count(db, select(func.count()).select_from(Publication))
    publications_ready = _count(
        db,
        select(func.count())
        .select_from(Publication)
        .where(Publication.status == "lista_para_publicar"),
    )

    return OverviewRead(
        categories=categories,
        products_total=products_total,
        products_active=products_active,
        variants_total=variants_total,
        variants_active=variants_active,
        variants_without_confirmed_stock=variants_without_confirmed_stock,
        sellers_total=sellers_total,
        sellers_active=sellers_active,
        groups=groups,
        locations_total=locations_total,
        locations_active=locations_active,
        stock_records=stock_records,
        confirmed_units=confirmed_units,
        images_total=images_total,
        images_active=images_active,
        images_with_warnings=images_with_warnings,
        publications_total=publications_total,
        publications_ready=publications_ready,
    )
