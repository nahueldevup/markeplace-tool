"""Modelos de publicaciones, versiones y asignación de imágenes."""

from typing import TYPE_CHECKING, Any

from sqlalchemy import ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, JSONType, TimestampMixin

if TYPE_CHECKING:
    from app.models.images import ImageAsset


class Publication(Base, TimestampMixin):
    """Publicación en preparación: datos editables y estado sugerido."""

    __tablename__ = "publications"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), index=True)
    description: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(40), default="borrador", index=True)
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL"), index=True
    )
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), index=True
    )
    condition: Mapped[str | None] = mapped_column(String(120))
    delivery: Mapped[str | None] = mapped_column(String(255))
    pickup: Mapped[str | None] = mapped_column(String(255))
    payment: Mapped[str | None] = mapped_column(String(120))
    tags: Mapped[list[str]] = mapped_column(JSONType, default=list)
    seller_ids: Mapped[list[int]] = mapped_column(JSONType, default=list)

    versions: Mapped[list["PublicationVersion"]] = relationship(back_populates="publication")
    images: Mapped[list["PublicationImage"]] = relationship(back_populates="publication")


class PublicationVersion(Base, TimestampMixin):
    """Instantánea inmutable de los datos reales usados al preparar la publicación."""

    __tablename__ = "publication_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    publication_id: Mapped[int] = mapped_column(
        ForeignKey("publications.id", ondelete="CASCADE"), index=True
    )
    version_number: Mapped[int] = mapped_column(Integer)
    data: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)

    publication: Mapped["Publication"] = relationship(back_populates="versions")


class PublicationImage(Base, TimestampMixin):
    """Asignación de una imagen de la biblioteca a una publicación."""

    __tablename__ = "publication_images"

    __table_args__ = (UniqueConstraint("publication_id", "image_id", name="uq_publication_image"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    publication_id: Mapped[int] = mapped_column(
        ForeignKey("publications.id", ondelete="CASCADE"), index=True
    )
    image_id: Mapped[int] = mapped_column(
        ForeignKey("image_assets.id", ondelete="CASCADE"), index=True
    )

    image: Mapped["ImageAsset"] = relationship()
    publication: Mapped["Publication"] = relationship(back_populates="images")
