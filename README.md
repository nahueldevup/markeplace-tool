# Kova Manager

Centro de preparación y control comercial para publicaciones de Marketplace: carga de imágenes,
sugerencias editables, variantes para vendedores reales, revisión centralizada, publicación manual
asistida, métricas y trazabilidad.

La especificación completa de producto está en
[`docs/producto/documento-maestro.md`](docs/producto/documento-maestro.md).

## Estado por fases

| Fase | Contenido | Estado |
| --- | --- | --- |
| 0 | Base técnica: monorepo, Docker Compose (PostgreSQL + backend con ExifTool), Alembic, lint/typecheck/tests, tipado OpenAPI, documentación | ✅ Completada |
| 1 | Catálogo y red comercial: categorías con atributos dinámicos, productos, variantes, vendedores, grupos, ubicaciones, stock, bitácora/auditoría | ✅ Completada |
| 2 | Biblioteca y pipeline de imágenes (original intacto, copia procesada, ExifTool con reporte verificable, calidad, duplicados/similitud) | ✅ Completada |
| 3 | Pantalla "Nueva publicación": sugerencias, variantes, comparativa editable, validaciones, "Lista para publicar" y kit manual | ✅ Completada |
| 4 | Seguimiento: métricas/ventas con procedencia, bitácora visual, respuestas rápidas, competencia y alertas | ⏳ Pendiente |
| 5 | Muse (API de lectura + propuestas con aprobación humana), exportación CSV/JSON y auditoría | ⏳ Pendiente |

### Fase 1 — Catálogo y red comercial

- **Catálogo**: categorías configurables con atributos dinámicos (`text`, `number`, `select`,
  `boolean`, requeridos u opcionales) que definen los atributos de cada variante; productos y
  variantes con SKU único (sin distinguir mayúsculas), precio decimal y stock confirmado por
  vendedor. Productos y variantes se archivan/reactivan sin borrado físico.
- **Red comercial**: vendedores ilimitados con contacto y notas; grupos configurables con
  membresía editable desde el grupo o desde el vendedor; varias ubicaciones por vendedor
  (también archivables). El stock se confirma por `(vendedor, variante)` con motivo obligatorio y
  se rechaza para vendedores archivados, productos inactivos o variantes inactivas. El stock de un
  vendedor archivado deja de contar como disponibilidad confirmada.
- **Auditoría**: toda alta y cambio de campos queda en `change_log` (campo, valor anterior/nuevo,
  autor, fecha y motivo) y cada operación de dominio en `audit_events`. El autor sale de
  `OPERATOR_NAME` (por defecto `Operador local`).
- **API** (`/api/v1`): `categories`, `products`, `products/{id}/variants`, `variants/{id}`,
  `sellers`, `sellers/{id}/locations`, `seller-groups`, `locations/{id}`, `stock`, `overview`,
  `audit/changes`, `audit/events`.
- **Interfaz**: `/` (resumen comercial y estado técnico), `/catalogo`,
  `/catalogo/productos/$productId`, `/vendedores`, `/vendedores/$sellerId`, `/stock`,
  `/imagenes` y `/bitacora` (pestañas de cambios y eventos con filtros y paginación).

### Fase 2 — Biblioteca y pipeline de imágenes

- **Carga múltiple con progreso**: `POST /api/v1/images` (multipart) acepta un archivo por request y
  un `reason` opcional; la UI `/imagenes` permite arrastrar o seleccionar varios archivos, los
  encola en serie y muestra el progreso real de cada carga (`XMLHttpRequest.upload.onprogress`)
  para que cada archivo ya confirmado participe en la detección de duplicados del siguiente. El
  original se guarda byte a byte y se verifica su SHA-256 al terminar (`original_immutable`).
  Límite configurable `IMAGE_MAX_UPLOAD_MB` (50 MB por defecto). Formatos soportados: JPEG, MPO,
  PNG, WebP, GIF, BMP, TIFF, HEIF/AVIF (estos últimos vía `pillow-heif`). Un archivo vacío,
  inválido o demasiado grande se rechaza con `422`.
- **Copia procesada y reporte ExifTool verificable**: la orientación EXIF se corrige en la copia
  procesada; la salida es JPEG (si no hay canal alfa) o PNG (si hay alfa), con miniatura de lado
  máximo 320 px. ExifTool (`exiftool -all= -overwrite_original`) elimina metadatos de la copia
  procesada y la miniatura (nunca del original), y luego **lee ambas con ExifTool**
  (`exiftool -j -G1 -n`) para verificar que no queden campos privados. El reporte guarda versión de
  ExifTool, herramienta y estado de limpieza, `verified_clean`, `original_immutable`, campos
  eliminados, campos sensibles detectados, metadatos originales y metadatos restantes de la copia.
  Si ExifTool no está disponible la carga se rechaza con `503`; si la verificación o la
  inmutabilidad del original falla, se limpian los archivos escritos y no se crea el registro.
- **Calidad y advertencias no bloqueantes**: se registran formato, dimensiones, tamaños, resolución
  (lado menor y megapíxeles), nitidez (Laplacian), luminosidad y orientación. Las advertencias de
  calidad (`low_resolution`, `low_sharpness`, `dark_image`, `overexposed_image`) y de duplicados se
  guardan y muestran sin impedir la carga. La detección de duplicados exactos (SHA-256 del
  original) y similitud visual (dHash de 64 bits, distancia Hamming ≤ 8) se calcula sobre el
  original **antes e independientemente** de la limpieza de metadatos; limpiar metadatos no evita
  ni oculta las advertencias.
- **Archivo y consulta**: `GET /api/v1/images` (`only_warnings`, `include_inactive`),
  `GET /api/v1/images/{id}` (detalle con reportes),
  `GET /api/v1/images/{id}/file/{original|processed|thumbnail}` y
  `POST /api/v1/images/{id}/archive|reactivate` (auditados en `change_log` y `audit_events`),
  además de los contadores de imágenes en `GET /overview`. Los archivos se sirven desde
  `./storage/images/{originals,processed,thumbnails}` con validación de ruta; el original nunca se
  modifica.
- **Interfaz**: `/imagenes` con zona de carga accesible, lista de cargas de la sesión con estado
  (`En cola`, `Subiendo…`, `Procesada`, `Error`) y barra de progreso por archivo, filtros de
  advertencias y archivadas, tarjetas con miniatura y chips de verificación, modal de detalle con
  visor comparativo (original vs. copia procesada), reporte ExifTool y JSON completo, y acciones de
  archivar/reactivar con motivo. El resumen de inicio (`/`) suma imágenes activas, totales y
  activas con advertencias.

### Fase 3 — Nueva publicación

- **Publicaciones con versiones inmutables**: alta de `Publication`, edición de datos y estados
  sugeridos (`borrador` → `en_revision` → `lista_para_publicar`). Cada alta, edición, cambio de
  estado o asignación de imágenes genera una `PublicationVersion` con la instantánea de los datos
  reales usados (producto, categoría, vendedores, etiquetas, imágenes y estado), además de quedar
  auditado en `change_log` y `audit_events`. Estados posteriores (`publicada`, `pausada`, etc.) no
  se implementan en esta fase: Kova no publica ni envía nada automáticamente.
- **Imágenes asignadas**: `PublicationImage` vincula imágenes activas de la biblioteca a la
  publicación (sin duplicados, con original conservado y copia procesada limpia).
- **Validación antes de "Lista para publicar"**: se exige al menos una imagen activa asignada, un
  producto activo del catálogo, al menos un vendedor y disponibilidad confirmada (stock > 0 de un
  vendedor activo seleccionado) para cada variante activa del producto. La transición se rechaza
  con el detalle de cada faltante.
- **API** (`/api/v1`): `GET/POST /publications`, `GET/PATCH /publications/{id}`,
  `POST /publications/{id}/status`, `POST /publications/{id}/images` y
  `GET /publications/{id}/issues`. Contadores de publicaciones (totales y listas) en
  `GET /overview`.
- **Interfaz**: `/publicaciones` concentra todo el flujo en una pantalla: imágenes de la
  biblioteca, producto del catálogo, título y descripción sugeridos por reglas deterministas a
  partir de datos reales (regenerables por campo sin perder el resto), condición/entrega/retiro/
  pago confirmados por la persona, selección múltiple de vendedores (individual o por grupo),
  comparativa editable de variantes (precio y stock en línea con motivo auditado), validaciones
  accionables y, al marcarse lista, kit manual con vista previa, copia por campo y checklist.


## Stack

- **Frontend** (`frontend/`): React 19, TypeScript 6, Vite 8, TanStack Router/Query/Table,
  HeroUI v3, Tailwind CSS v4, React Hook Form + Zod, openapi-fetch (y XHR para progreso de carga
  multipart). Runtime y paquetes con **Bun**.
- **Backend** (`backend/`): FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 18 (psycopg 3),
  Pillow + pillow-heif, ExifTool (en la imagen Docker). Runtime y dependencias con **uv**.
- **Orquestación local**: `docker-compose.yml` (PostgreSQL + backend).

## Requisitos

- Bun ≥ 1.4
- uv (y Python ≥ 3.13; se probó con 3.14)
- Docker + Docker Compose
- Node ≥ 22 solo si se ejecutan los scripts de la skill `heroui-react` que consultan documentación.

## Puesta en marcha

```bash
cp .env.example .env   # opcional: valores por defecto para desarrollo local

# 1. PostgreSQL + backend (incluye ExifTool en la imagen)
docker compose up -d --build
docker compose exec backend alembic upgrade head

# 2. Verificar API (8000 por defecto)
curl http://localhost:8000/api/v1/health

# 3. Frontend en otra terminal
cd frontend
bun install
bun run dev            # http://localhost:5173 (proxy /api -> http://localhost:8000)
```

> **Si el puerto 8000 está ocupado** (en esta máquina lo usa otro proyecto): definí
> `BACKEND_PORT=8010` en `.env` para Docker y arrancá Vite con
> `VITE_API_PROXY_TARGET=http://localhost:8010 bun run dev`.

Respuesta esperada de `/api/v1/health` dentro de Docker:

```json
{
  "status": "ok",
  "service": "Kova Manager API",
  "version": "0.1.0",
  "database": { "status": "ok", "detail": "PostgreSQL operativa" },
  "exiftool": { "status": "ok", "detail": "ExifTool 13.25" }
}
```

## Verificación

```bash
# Backend
cd backend
uv sync
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run ty check

# Frontend
cd frontend
bun install
bun run test
bun run lint
bun run build         # tsc --noEmit + vite build
bun run api:types     # regenera src/lib/api/schema.d.ts desde OpenAPI
```

## Estructura

```
.
├── .opencode/skills/        # skills locales (heroui-react vendorizada, kova-manager)
├── backend/                 # FastAPI + SQLAlchemy + Alembic + Dockerfile
├── docs/                    # documento maestro y HERRAMIENTAS.md
├── frontend/                # React + Vite + HeroUI + TanStack
├── opencode.json            # config OpenCode del proyecto (Context7 MCP + formatters)
├── storage/                 # archivos de imágenes (originales, copias, miniaturas; ignorado en git)
├── docker-compose.yml       # PostgreSQL + backend
└── AGENTS.md                # guía rápida para agentes
```

## Documentación

- [`docs/producto/documento-maestro.md`](docs/producto/documento-maestro.md) — fuente de verdad de producto.
- [`docs/HERRAMIENTAS.md`](docs/HERRAMIENTAS.md) — herramientas instaladas, evaluación, uso y límites.
- [`AGENTS.md`](AGENTS.md) — comandos y reglas para agentes de desarrollo.
