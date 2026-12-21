"""Procesamiento determinista de imágenes: calidad, hash perceptual y copias limpias."""

import hashlib
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Any

import pillow_heif
from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError

from app.core.errors import ValidationDomainError

# Registra el soporte HEIC/HEIF/AVIF de pillow-heif al importar el módulo.
pillow_heif.register_heif_opener()

PIPELINE_VERSION = "1.0"

MIN_RECOMMENDED_SIDE = 800
HIGH_RESOLUTION_SIDE = 1600
SHARPNESS_MIN_STDDEV = 8.0
BRIGHTNESS_DARK_THRESHOLD = 45.0
BRIGHTNESS_BRIGHT_THRESHOLD = 215.0
THUMBNAIL_MAX_SIDE = 320
JPEG_QUALITY = 90
THUMBNAIL_JPEG_QUALITY = 85
PERCEPTUAL_HASH_SIZE = 8
SIMILARITY_MAX_DISTANCE = 8

_FORMAT_INFO: dict[str, tuple[str, str]] = {
    "JPEG": (".jpg", "image/jpeg"),
    "MPO": (".jpg", "image/jpeg"),
    "PNG": (".png", "image/png"),
    "WEBP": (".webp", "image/webp"),
    "GIF": (".gif", "image/gif"),
    "BMP": (".bmp", "image/bmp"),
    "TIFF": (".tif", "image/tiff"),
    "HEIF": (".heic", "image/heic"),
    "AVIF": (".avif", "image/avif"),
}


@dataclass(frozen=True)
class AnalyzedImage:
    """Resultado del análisis y renderizado en memoria a partir de los bytes originales."""

    original_format: str
    original_mime_type: str
    original_extension: str
    width: int
    height: int
    exif_orientation: int | None
    orientation_corrected: bool
    perceptual_hash: str
    quality_report: dict[str, Any]
    quality_warnings: list[dict[str, Any]]
    processed_format: str
    processed_mime_type: str
    processed_extension: str
    processed_bytes: bytes
    thumbnail_bytes: bytes


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def compute_dhash(image: Image.Image) -> str:
    """Hash perceptual dHash de 64 bits como hexadecimal (16 caracteres)."""
    width = PERCEPTUAL_HASH_SIZE + 1
    height = PERCEPTUAL_HASH_SIZE
    gray = image.convert("L").resize((width, height), Image.Resampling.LANCZOS)
    values = gray.tobytes()
    bits = 0
    for row in range(height):
        base = row * width
        for col in range(PERCEPTUAL_HASH_SIZE):
            bits = (bits << 1) | (1 if values[base + col] > values[base + col + 1] else 0)
    return f"{bits:016x}"


def hamming_distance(hash_a: str, hash_b: str) -> int:
    return (int(hash_a, 16) ^ int(hash_b, 16)).bit_count()


def _compute_quality(image: Image.Image) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    gray = image.convert("L")
    brightness = round(float(ImageStat.Stat(gray).mean[0]), 2)

    sharp_gray = gray.copy()
    sharp_gray.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    laplacian = sharp_gray.filter(
        ImageFilter.Kernel((3, 3), (0, 1, 0, 1, -4, 1, 0, 1, 0), scale=1, offset=128)
    )
    sharpness = round(float(ImageStat.Stat(laplacian).stddev[0]), 2)

    min_side = min(image.width, image.height)
    if min_side < MIN_RECOMMENDED_SIDE:
        resolution_level = "low"
    elif min_side >= HIGH_RESOLUTION_SIDE:
        resolution_level = "high"
    else:
        resolution_level = "ok"

    if brightness < BRIGHTNESS_DARK_THRESHOLD:
        brightness_level = "dark"
    elif brightness > BRIGHTNESS_BRIGHT_THRESHOLD:
        brightness_level = "bright"
    else:
        brightness_level = "balanced"

    sharpness_level = "sharp" if sharpness >= SHARPNESS_MIN_STDDEV else "blurry"
    megapixels = round((image.width * image.height) / 1_000_000, 2)

    warnings: list[dict[str, Any]] = []
    if resolution_level == "low":
        warnings.append(
            {
                "code": "low_resolution",
                "category": "quality",
                "message": (
                    f"Resolución baja: el lado menor mide {min_side} px "
                    f"(se recomienda al menos {MIN_RECOMMENDED_SIDE} px)."
                ),
            }
        )
    if sharpness_level == "blurry":
        warnings.append(
            {
                "code": "low_sharpness",
                "category": "quality",
                "message": (
                    f"Posible imagen borrosa: nitidez baja ({sharpness:.1f}; "
                    "se recomienda revisar el enfoque)."
                ),
            }
        )
    if brightness_level == "dark":
        warnings.append(
            {
                "code": "dark_image",
                "category": "quality",
                "message": f"Imagen oscura: luminosidad promedio {brightness:.0f} de 255.",
            }
        )
    if brightness_level == "bright":
        warnings.append(
            {
                "code": "overexposed_image",
                "category": "quality",
                "message": f"Imagen sobreexpuesta: luminosidad promedio {brightness:.0f} de 255.",
            }
        )

    report: dict[str, Any] = {
        "brightness": brightness,
        "brightness_level": brightness_level,
        "sharpness": sharpness,
        "sharpness_level": sharpness_level,
        "resolution_level": resolution_level,
        "min_side": min_side,
        "megapixels": megapixels,
    }
    return report, warnings


def _has_alpha(image: Image.Image) -> bool:
    return "A" in image.getbands() or (image.mode in {"P", "PA"} and "transparency" in image.info)


def _encode_copies(
    image: Image.Image,
) -> tuple[bytes, bytes, str, str, str]:
    if _has_alpha(image):
        base = image.convert("RGBA")
        processed_format = "PNG"
        processed_extension = ".png"
        processed_mime_type = "image/png"
        processed_buffer = BytesIO()
        base.save(processed_buffer, format="PNG", optimize=True)
        thumbnail_buffer = BytesIO()
        thumbnail = base.copy()
        thumbnail.thumbnail((THUMBNAIL_MAX_SIDE, THUMBNAIL_MAX_SIDE), Image.Resampling.LANCZOS)
        thumbnail.save(thumbnail_buffer, format="PNG", optimize=True)
    else:
        base = image.convert("RGB")
        processed_format = "JPEG"
        processed_extension = ".jpg"
        processed_mime_type = "image/jpeg"
        processed_buffer = BytesIO()
        base.save(processed_buffer, format="JPEG", quality=JPEG_QUALITY, optimize=True)
        thumbnail_buffer = BytesIO()
        thumbnail = base.copy()
        thumbnail.thumbnail((THUMBNAIL_MAX_SIDE, THUMBNAIL_MAX_SIDE), Image.Resampling.LANCZOS)
        thumbnail.save(
            thumbnail_buffer, format="JPEG", quality=THUMBNAIL_JPEG_QUALITY, optimize=True
        )
    thumbnail.close()
    base.close()
    return (
        processed_buffer.getvalue(),
        thumbnail_buffer.getvalue(),
        processed_format,
        processed_extension,
        processed_mime_type,
    )


def analyze_image_bytes(data: bytes) -> AnalyzedImage:
    """Decodifica el original, corrige orientación, calcula calidad/hash y genera copias.

    El hash perceptual se calcula a partir de los píxeles del original (ya orientados) antes
    de cualquier limpieza de metadatos.
    """
    try:
        with Image.open(BytesIO(data)) as opened:
            opened.load()
            detected = (opened.format or "").upper()
            if detected not in _FORMAT_INFO:
                raise ValidationDomainError(
                    f"Formato de imagen no soportado ({detected or 'desconocido'})"
                )
            extension, mime_type = _FORMAT_INFO[detected]
            exif = opened.getexif()
            raw_orientation = exif.get(0x0112) if exif else None
            orientation = (
                raw_orientation
                if isinstance(raw_orientation, int)
                and not isinstance(raw_orientation, bool)
                and 1 <= raw_orientation <= 8
                else None
            )
            oriented = ImageOps.exif_transpose(opened)
            oriented.load()
            try:
                width, height = oriented.size
                orientation_corrected = orientation is not None and orientation != 1
                perceptual_hash = compute_dhash(oriented)
                quality_report, quality_warnings = _compute_quality(oriented)
                (
                    processed_bytes,
                    thumbnail_bytes,
                    processed_format,
                    processed_extension,
                    processed_mime_type,
                ) = _encode_copies(oriented)
            finally:
                oriented.close()
    except ValidationDomainError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ValidationDomainError(
            "El archivo no es una imagen válida o el formato no está soportado"
        ) from exc

    return AnalyzedImage(
        original_format=detected,
        original_mime_type=mime_type,
        original_extension=extension,
        width=width,
        height=height,
        exif_orientation=orientation,
        orientation_corrected=orientation_corrected,
        perceptual_hash=perceptual_hash,
        quality_report=quality_report,
        quality_warnings=quality_warnings,
        processed_format=processed_format,
        processed_mime_type=processed_mime_type,
        processed_extension=processed_extension,
        processed_bytes=processed_bytes,
        thumbnail_bytes=thumbnail_bytes,
    )
