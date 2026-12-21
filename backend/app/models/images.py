from typing import Any

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, JSONType, TimestampMixin


class ImageAsset(Base, TimestampMixin):
    """Imagen de la biblioteca: original intacto, copia procesada y miniatura."""

    __tablename__ = "image_assets"

    id: Mapped[int] = mapped_column(primary_key=True)
    original_filename: Mapped[str] = mapped_column(String(255))
    original_path: Mapped[str] = mapped_column(String(500))
    processed_path: Mapped[str] = mapped_column(String(500))
    thumbnail_path: Mapped[str] = mapped_column(String(500))

    original_format: Mapped[str] = mapped_column(String(20))
    processed_format: Mapped[str] = mapped_column(String(20))
    mime_type_original: Mapped[str] = mapped_column(String(100))
    mime_type_processed: Mapped[str] = mapped_column(String(100))

    original_size_bytes: Mapped[int] = mapped_column(Integer)
    processed_size_bytes: Mapped[int] = mapped_column(Integer)
    thumbnail_size_bytes: Mapped[int] = mapped_column(Integer)

    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    exif_orientation: Mapped[int | None] = mapped_column(Integer)
    orientation_corrected: Mapped[bool] = mapped_column(default=False, server_default="false")

    original_sha256: Mapped[str] = mapped_column(String(64), index=True)
    processed_sha256: Mapped[str] = mapped_column(String(64))
    perceptual_hash: Mapped[str] = mapped_column(String(16), index=True)

    pipeline_version: Mapped[str] = mapped_column(String(20), default="1.0", server_default="1.0")
    quality_report: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    metadata_report: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict)
    warnings: Mapped[list[dict[str, Any]]] = mapped_column(JSONType, default=list)
    has_warnings: Mapped[bool] = mapped_column(default=False, server_default="false", index=True)

    is_active: Mapped[bool] = mapped_column(default=True, server_default="true", index=True)

    @property
    def metadata_verified_clean(self) -> bool:
        return bool((self.metadata_report or {}).get("verified_clean", False))

    @property
    def exiftool_version(self) -> str | None:
        value = (self.metadata_report or {}).get("exiftool_version")
        return str(value) if value else None
