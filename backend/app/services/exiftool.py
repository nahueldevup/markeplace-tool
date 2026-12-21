"""Integración con ExifTool para leer y eliminar metadatos de imágenes."""

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

from app.core.errors import ServiceUnavailableError, ValidationDomainError


class ExifToolClient:
    """Cliente mínimo de ExifTool usado por el pipeline de imágenes."""

    def __init__(self, binary: str | None = None) -> None:
        self._configured_binary = binary

    @property
    def binary(self) -> str | None:
        return self._configured_binary or shutil.which("exiftool")

    def version(self) -> str | None:
        """Devuelve la versión de ExifTool si el binario está disponible; si no, ``None``."""
        binary = self.binary
        if binary is None:
            return None
        try:
            result = subprocess.run(
                [binary, "-ver"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
        except (OSError, subprocess.SubprocessError):
            return None
        if result.returncode != 0:
            return None
        version = result.stdout.strip()
        return version or None

    def ensure_available(self) -> str:
        version = self.version()
        if not version:
            raise ServiceUnavailableError(
                "ExifTool no está disponible en este entorno; ejecutá el backend desde Docker "
                "para procesar imágenes"
            )
        return version

    def require_binary(self) -> str:
        binary = self.binary
        if binary is None:
            raise ServiceUnavailableError(
                "ExifTool no está disponible en este entorno; ejecutá el backend desde Docker "
                "para procesar imágenes"
            )
        return binary

    def read_metadata(self, path: Path) -> dict[str, Any]:
        binary = self.require_binary()
        try:
            result = subprocess.run(
                [binary, "-j", "-G1", "-n", str(path)],
                capture_output=True,
                text=True,
                timeout=60,
                check=False,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise ServiceUnavailableError(
                "No se pudo ejecutar ExifTool para leer metadatos"
            ) from exc
        if result.returncode != 0:
            detail = result.stderr.strip() or "error"
            raise ValidationDomainError(
                f"ExifTool no pudo leer los metadatos de la imagen: {detail}"
            )
        try:
            payload = json.loads(result.stdout)
        except json.JSONDecodeError as exc:
            raise ValidationDomainError("ExifTool devolvió una respuesta inválida") from exc
        if not isinstance(payload, list) or not payload or not isinstance(payload[0], dict):
            raise ValidationDomainError("ExifTool no devolvió metadatos para la imagen")
        metadata = dict(payload[0])
        metadata.pop("SourceFile", None)
        return metadata

    def strip_all_metadata(self, path: Path) -> None:
        binary = self.require_binary()
        try:
            result = subprocess.run(
                [binary, "-all=", "-overwrite_original", str(path)],
                capture_output=True,
                text=True,
                timeout=60,
                check=False,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise ServiceUnavailableError(
                "No se pudo ejecutar ExifTool para limpiar metadatos"
            ) from exc
        if result.returncode != 0:
            raise ServiceUnavailableError(
                f"ExifTool no pudo limpiar los metadatos: {result.stderr.strip() or 'error'}"
            )


def get_exiftool_version(binary: str | None = None) -> str | None:
    """Devuelve la versión de ExifTool si el binario está disponible; si no, ``None``."""
    return ExifToolClient(binary).version()
