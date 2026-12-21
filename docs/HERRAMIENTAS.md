# Kova Manager — Herramientas de desarrollo

**Actualizado:** 18 de diciembre de 2026 · OpenCode v2.5.1
**Decisiones aprobadas:** conjunto base completo, Context7 MCP vía OAuth a nivel proyecto, sin
herramientas opcionales adicionales (HeroUI MCP, Playwright E2E, Postgres MCP, reparación de Pen MCP).

## 1. Herramientas instaladas y configuradas

Todo es **local al proyecto** (lockfiles, `.venv`, `node_modules`, config del repo o contenedores
Docker). No se instalaron paquetes globales ni se modificó la configuración global de OpenCode.

### 1.1 Frontend (`frontend/package.json` + `bun.lock`)

| Paquete | Versión | Función |
| --- | --- | --- |
| `react`, `react-dom` | ^19.3.1 | UI (requisito de HeroUI v3) |
| `typescript` | 6.0.3 (fijada) | Tipado estático. Se evitó TS 7.1 (publicado el 17/12/2026) por estabilidad |
| `vite`, `@vitejs/plugin-react` | ^8.4.4, ^6.3.1 | Bundler y dev server |
| `@tailwindcss/vite`, `tailwindcss` | ^4.3.5 | Tailwind CSS v4 |
| `@heroui/react`, `@heroui/styles` | ^3.2.9 | Componentes accesibles (React Aria) y estilos |
| `react-aria-components`, `@internationalized/date`, `tailwind-variants` | ^1.23.0, ^3.12.4, ^4.1.0 | Pares requeridos por HeroUI v3 |
| `@tanstack/react-router` | ^1.171.0 | Ruteo file-based (plugin Vite `@tanstack/router-plugin` ^1.170.1) |
| `@tanstack/react-query` | ^5.108.8 | Estado servidor y caché |
| `@tanstack/react-table` | ^9.3.1 | Tablas (major v9: consultar docs antes de usar) |
| `react-hook-form`, `zod`, `@hookform/resolvers` | ^7.93.0, ^4.6.7, ^7.0.22 | Formularios y validación |
| `openapi-fetch` | ^0.17.0 | Cliente HTTP tipado desde OpenAPI |
| `openapi-typescript` | ^7.13.0 | Genera `src/lib/api/schema.d.ts` desde `openapi.json` (verificado con TS 6.0.3) |
| `vitest`, `jsdom` | ^5.1.2, ^31.3.0 | Runner de tests |
| `@testing-library/react`, `user-event`, `jest-dom` | ^16.3.3, ^14.6.15, ^8.0.0 | Tests de componentes |
| `msw` | ^3.0.11 | Mock de red para tests (instalado, aún sin usar: los tests usan stub de `fetch` y un `XMLHttpRequest` falso para el progreso de carga de imágenes) |
| `@biomejs/biome` | ^2.6.11 | Lint + formato (frontend) |

Scripts: `bun run dev | build | test | lint | format | typecheck | api:types`.

### 1.2 Backend (`backend/pyproject.toml` + `uv.lock`)

| Paquete | Versión | Función |
| --- | --- | --- |
| `fastapi`, `uvicorn[standard]` | 0.168.3, 0.58.0 | API HTTP ASGI |
| `pydantic`, `pydantic-settings` | 2.14.4, 2.16.4 | Validación y configuración por entorno |
| `sqlalchemy`, `alembic`, `psycopg[binary]` | 2.1.10, 1.20.1, 3.3.10 | ORM, migraciones y driver PostgreSQL |
| `python-multipart` | 0.0.36 | Carga multipart de archivos (endpoint de imágenes de Fase 2) |
| `pillow`, `pillow-heif` | 13.0.0, 1.9.0 | Procesamiento de imágenes y soporte HEIC/HEIF |
| `openai` (extra opcional `ai`) | 3.73.0 | Adaptador de IA opcional (no instalado por defecto) |
| `pytest`, `pytest-asyncio`, `pytest-cov`, `httpx` | 9.2.0, 1.5.0, 7.1.0, 0.29.0 | Testing |
| `ruff`, `ty` | 0.17.8, 1.5.0 | Lint/formato y typecheck (ty es estable desde 1.5) |

Comandos: `uv sync`, `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`,
`uv run ty check`, `uv run alembic upgrade head`, `uv run python scripts/export_openapi.py`.

### 1.3 Contenedores (`docker-compose.yml`, `backend/Dockerfile`)

- `postgres:18-alpine` — base de datos (volumen `kova_postgres_data` en `/var/lib/postgresql`).
- `python:3.14-slim` + `ghcr.io/astral-sh/uv:0.12.22` — backend.
- `libimage-exiftool-perl` (apt) — **ExifTool 13.25** dentro de la imagen (no en el host). Es
  obligatorio para el pipeline de imágenes (`POST /api/v1/images` responde `503` si falta).
- `curl` solo para el healthcheck del contenedor.
- Sin Redis/Celery: el procesamiento de imágenes es **in-process y sincrónico**; el estado queda en
  PostgreSQL (`image_assets` + auditoría) y los archivos en `./storage/images/` (bind mount
  `/data/storage`). Límites documentados en la sección 4.

### 1.4 Skills locales (`.opencode/skills/`, descubiertas automáticamente)

| Skill | Origen | Función / permisos |
| --- | --- | --- |
| `heroui-react` | Vendorizada de `github.com/heroui-inc/heroui`, rama `v3`, commit `6c75c9c64d93325548f2c2affa98aa404bceba37`, skill v3.0.1, licencia Apache-2.0 | Guía y consulta de docs HeroUI v3. Scripts `.mjs` revisados antes de copiar: solo lectura de `node_modules/@heroui/react/docs` y, si faltan, `fetch` GET a `mcp-api.heroui.com` / `heroui.com` (parámetro `app=react-skills`). Sin escritura ni ejecución de comandos |
| `kova-manager` | Propia (en el repo) | Reglas de producto, arquitectura, comandos y convenciones de Kova Manager |

### 1.5 Configuración OpenCode del proyecto (`opencode.json`)

- **MCP `context7`**: remoto, OAuth, `https://mcp.context7.com/mcp/oauth`. Estado actual:
  `needs authentication`. **Pendiente:** ejecutar `/mcps` en OpenCode, elegir `context7` e iniciar
  sesión en el navegador. Sin credenciales guardadas en archivos del repo.
- **Formatters**: `biome` (`frontend/node_modules/.bin/biome format --write --config-path . $FILE`)
  y `ruff` (`backend/.venv/bin/ruff format $FILE`) para archivos `.py/.pyi`. Verificado que ambos
  comandos existen y son válidos.

## 2. Evaluación de MCP servers, plugins y herramientas

| Herramienta | Procedencia / mantenimiento | ¿Duplica algo? | Permisos / riesgo | Decisión |
| --- | --- | --- | --- | --- |
| Context7 MCP | Upstash, MIT, v4.9.14, activo | No (docs actualizadas) | Servicio externo: envía librería + consulta; sin acceso a archivos; OAuth | **Instalado (config proyecto)**; falta login del usuario |
| HeroUI React MCP (`@heroui/react-mcp`) | Oficial `heroui-inc`, MIT, v1.2.0, Node ≥22 | Parcial: el skill + docs empaquetadas en `@heroui/react` ya cubren | Proceso local npx con red; dependencia `posthog-node` | **No instalado** (opcional futuro) |
| Pen/Pencil MCP | App local `pen.dev` | No | Local, sin credenciales; ruta temporal AppImage inválida | **No reparado por ahora** (ya fallaba antes; opcional) |
| Postgres MCP Pro (`crystaldba`) | Terceros, MIT, ~3.5k estrellas | psql/Alembic/tests | Acceso directo a BD saltando reglas de dominio/auditoría; etiquetas read-only cuestionadas por terceros | **Descartado**; se documenta la limitación: usar `docker compose exec db psql ...` |
| Playwright MCP / Chrome DevTools MCP | Microsoft / Google | Sí: `browse`, `rune` y `@playwright/test` | Automatización de navegador y superficie extra | **Descartados** |
| Playwright E2E (`@playwright/test`) | Microsoft, activo | No (solo tests E2E) | DevDependency local; Chromium cacheado | **No instalado** (opcional futuro) |
| GitHub / Sentry / Figma MCP | Externos | — | Requieren cuenta/credenciales | **Descartados por ahora** |
| Plugins nuevos de OpenCode | — | `opencode-agy-agent` ya cubre delegación | Riesgo de cadena de suministro en plugins npm no oficiales | **Ninguno nuevo** |
| LSP servers | Docs OpenCode recomiendan CLI directo | — | Procesos y memoria extra | **No configurados**; se usan `ty`, `tsc`, `ruff`, `biome` |
| `shadcn` skill global | Ya existente en `~/.agents/skills` | No aplica (HeroUI usa React Aria) | — | **Se ignora** en Kova |

## 3. Cómo usar

- **Context7**: una vez iniciada la sesión con `/mcps`, pedir documentación actualizada de una
  librería (por ejemplo “consultá Context7 para TanStack Table v9”). Verificar estado con
  `opencode mcp list`.
- **Skill HeroUI**: se activa automáticamente al trabajar en UI o se invoca con `@heroui-react`.
  Leer siempre primero `frontend/node_modules/@heroui/react/docs/`.
- **Skill Kova**: se activa al trabajar en el repo o se invoca con `@kova-manager`.
- **Formatters**: OpenCode los ejecuta al editar archivos; manualmente con `bun run format` y
  `uv run ruff format .` (desde `backend/`).
- **Tipos de API**: tras cambiar endpoints, `cd frontend && bun run api:types`.

## 4. Limitaciones y notas

- **ExifTool** solo existe en el contenedor backend. Si se corre el backend en el host con `uv`,
  `/api/v1/health` informa `exiftool: unavailable` (esperado) y las cargas de imágenes fallan con
  `503` hasta configurar `EXIFTOOL_PATH` o usar Docker.
- **Pipeline de imágenes (Fase 2)**: es sincrónico in-process (sin cola/worker); el request de carga
  analiza con Pillow, invoca ExifTool para limpiar y verificar copia y miniatura y persiste todo
  antes de responder. Límite de entrada `IMAGE_MAX_UPLOAD_MB` (50 MB por defecto; configurable por
  `.env` y pasado por Docker Compose como `IMAGE_MAX_UPLOAD_MB`). El frontend sube lotes en serie
  vía `XMLHttpRequest.upload.onprogress` para mostrar progreso real y garantizar que cada archivo
  confirmado participe en la detección de duplicados del siguiente. La limpieza de metadatos se
  aplica solo a las copias y se verifica con lectura posterior de ExifTool; el original se conserva
  byte a byte. La detección de duplicados exactos (SHA-256) y similitud visual (dHash 64 bits,
  distancia Hamming ≤ 8) se calcula sobre píxeles/bytes del original antes de limpiar, por lo que no
  depende de los metadatos y no puede eludirse limpiándolos. En tests del host (`tests/test_images.py`),
  ExifTool se sustituye por `FakeExifTool` (respaldado por lectura EXIF real con Pillow).
- **Publicaciones (Fase 3)**: usan solo las dependencias existentes (FastAPI + SQLAlchemy +
  JSONB para la instantánea de `PublicationVersion`). Los estados implementados llegan hasta
  `lista_para_publicar`; los posteriores (`publicada`, `pausada`, `vendida`, `vencida`,
  `archivada`) quedan para la fase de seguimiento. El registro posterior de fecha/enlace/estado
  de la publicación manual no está implementado todavía.
- **Archivos en `./storage`**: el contenedor backend corre como root y crea los archivos de
  imágenes con ese usuario en el bind mount; si se necesita limpiar almacenamiento desde el host,
  usar `docker compose exec backend rm -rf /data/storage/images` (no hay borrado de imágenes desde
  la API: se archivan/reactivan).
- **Puertos de esta máquina**: 8000 (redroid-integrity-lab) y 8001 ocupados por otros procesos.
  Para el stack local usar `BACKEND_PORT=8010` en `.env` y
  `VITE_API_PROXY_TARGET=http://localhost:8010 bun run dev`. El puerto 5432 estaba libre.
- **TypeScript 6.0.3 + openapi-typescript 7.13**: el paquete declara peer `^5.x`, pero la generación
  del contrato se ejecutó correctamente. Si en el futuro surge un problema, alternativas: TS 5.9.3
  o evaluar Orval.
- **Warning de Starlette/httpx**: FastAPI muestra un aviso de deprecación de `httpx` en
  `TestClient` (sugiere `httpx2`); no bloquea y se revisará cuando el ecosistema lo estabilice.
- **Sin autenticación multiusuario**: el autor de la bitácora (`ChangeLog`/`AuditEvent`) se toma
  de `OPERATOR_NAME` (variable de entorno, por defecto `Operador local`). Un login multiusuario real
  queda para una fase posterior.
- Las credenciales existentes en la configuración global de OpenCode no fueron leídas para
  modificar nada ni reproducidas en documentación.
