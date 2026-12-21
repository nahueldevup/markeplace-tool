# Kova Manager — Backend

API FastAPI + SQLAlchemy + Alembic + PostgreSQL de Kova Manager.

## Comandos

```bash
uv sync                 # dependencias (incluye dev)
uv run pytest           # tests
uv run ruff check .     # lint
uv run ruff format --check .
uv run ty check         # typecheck
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
uv run python scripts/export_openapi.py ../frontend/openapi.json
```

## Estructura

- `app/core/` — configuración y sesión de base de datos.
- `app/api/` — routers HTTP.
- `app/schemas/` — contratos Pydantic.
- `app/services/` — servicios de dominio (ExifTool, imágenes, etc.).
- `app/models/` — modelos SQLAlchemy (Fase 1+).
- `alembic/` — migraciones.
- `tests/` — pruebas Pytest.

## Notas

- ExifTool se instala en la imagen Docker (`libimage-exiftool-perl`). En el host puede no estar
  disponible; el endpoint de salud lo informa como `unavailable` sin degradar la API.
- La IA es opcional: instalar el extra `ai` (`uv sync --extra ai`) y configurar `KOVA_AI_*`.
