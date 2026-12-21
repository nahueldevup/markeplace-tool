from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

WarningCategory = Literal["quality", "duplicate"]
BrightnessLevel = Literal["dark", "balanced", "bright"]
SharpnessLevel = Literal["sharp", "blurry"]
ResolutionLevel = Literal["low", "ok", "high"]
ImageFileKind = Literal["original", "processed", "thumbnail"]


class ImageWarning(BaseModel):
    code: str
    category: WarningCategory
    message: str
    related_image_id: int | None = None
    distance: int | None = None


class QualityReport(BaseModel):
    brightness: float
    brightness_level: BrightnessLevel
    sharpness: float
    sharpness_level: SharpnessLevel
    resolution_level: ResolutionLevel
    min_side: int
    megapixels: float


class MetadataReport(BaseModel):
    exiftool_version: str
    cleanup_tool: str
    cleanup_applied: bool
    verified_clean: bool
    original_immutable: bool
    removed_fields: list[str]
    sensitive_fields_found: list[str]
    original_metadata: dict[str, Any]
    processed_metadata: dict[str, Any]


class ImageAssetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    original_filename: str
    original_format: str
    processed_format: str
    mime_type_original: str
    mime_type_processed: str
    original_size_bytes: int
    processed_size_bytes: int
    thumbnail_size_bytes: int
    width: int
    height: int
    exif_orientation: int | None
    orientation_corrected: bool
    original_sha256: str
    processed_sha256: str
    perceptual_hash: str
    pipeline_version: str
    has_warnings: bool
    warnings: list[ImageWarning]
    metadata_verified_clean: bool
    exiftool_version: str | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ImageAssetDetailRead(ImageAssetRead):
    quality_report: QualityReport
    metadata_report: MetadataReport
