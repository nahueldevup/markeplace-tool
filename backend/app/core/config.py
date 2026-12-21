from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración de la aplicación cargada desde variables de entorno o `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Kova Manager API"
    app_version: str = "0.1.0"
    environment: str = "development"
    operator_name: str = "Operador local"

    database_url: str = "postgresql+psycopg://kova:kova@localhost:5432/kova"
    storage_dir: Path = Path("./storage")
    cors_origins: str = "http://localhost:5173"

    # Pipeline de imágenes: límite de carga y ruta opcional del binario ExifTool.
    image_max_upload_mb: int = 50
    exiftool_path: str | None = None

    # Generación asistida opcional: si no hay clave, el adaptador de IA queda desactivado.
    kova_ai_base_url: str | None = None
    kova_ai_api_key: str | None = None
    kova_ai_model: str | None = None

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def ai_enabled(self) -> bool:
        return bool(self.kova_ai_api_key and self.kova_ai_model)


@lru_cache
def get_settings() -> Settings:
    return Settings()
