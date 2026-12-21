---
name: kova-manager
description: "Reglas de producto, arquitectura, comandos y convenciones del proyecto Kova Manager. Usar siempre que se implemente, revise o pruebe código de este repositorio."
metadata:
  author: kova-manager
---

# Kova Manager — guía de desarrollo

Centro de preparación y control comercial para publicaciones de Marketplace.
La especificación funcional completa vive en `docs/producto/documento-maestro.md` y es la fuente de verdad del producto.

## Reglas no negociables

1. **Sin límites codificados**: vendedores, grupos, ubicaciones, productos, categorías y atributos son dinámicos. Los ejemplos del documento son ilustrativos, nunca constantes del código.
2. **Sin botones decorativos**: toda acción visible persiste un cambio real y queda auditada.
3. **Sugerir, no inventar**: los datos inciertos o generados requieren confirmación explícita del usuario antes de pasar a "Lista para publicar".
4. **Publicación manual asistida**: nunca implementar publicación, envío automático ni publicación directa desde Muse. Muse solo lee y propone; toda propuesta requiere aprobación humana y se aplica por un servicio de dominio auditado.
5. **Trazabilidad**: cada cambio de datos guarda campo, valor anterior/nuevo, autor, fecha y motivo/hipótesis (`ChangeLog` + `AuditEvent`). Cada métrica guarda fecha y procedencia del dato.
6. **Versiones inmutables**: las publicaciones guardan una instantánea (`PublicationVersion`) de los datos reales usados al prepararlas.
7. **Stock real**: nunca anunciar variantes sin disponibilidad confirmada.
8. **Imágenes**: conservar originales y procesar copias. El reporte de limpieza de metadatos debe ser verificable. La detección de duplicados/similitud es independiente y previa a la limpieza; la limpieza nunca se presenta como forma de eludir detección de duplicados.
9. **Flujo principal**: máxima interacción en la pantalla "Nueva publicación" (carga múltiple, sugerencias editables, campos progresivos, regeneración por campo, selección múltiple de vendedores, comparativa editable, validaciones accionables, vista previa). Evitar navegación innecesaria.
10. **IA opcional**: reglas deterministas por defecto; la IA (adaptador opcional) redacta y propone con salida validada por Pydantic. Si no hay credenciales, el adaptador queda desactivado sin romper el flujo.

## Arquitectura

- `frontend/`: React 19 + TypeScript + Vite + TanStack Router/Query/Table + HeroUI v3 + Tailwind CSS v4 + React Hook Form + Zod. Runtime y paquetes con **Bun**.
- `backend/`: FastAPI + Pydantic + SQLAlchemy 2 + Alembic + PostgreSQL (psycopg 3) + Pillow + pillow-heif + ExifTool (en la imagen Docker del backend). Runtime y dependencias con **uv**.
- `docker-compose.yml`: PostgreSQL + backend (ExifTool incluido).
- Procesamiento de imágenes en backend, sin Redis/Celery: estado persistido en BD y proceso in-process sincrónico. Archivos en `STORAGE_DIR/images/{originals,processed,thumbnails}` (en Docker `./storage:/data/storage`); ExifTool vive en la imagen Docker.
- Frontend consume la API tipada generada desde OpenAPI (`frontend/src/lib/api/schema.d.ts`).

## Convenciones

- **Publicaciones**: `Publication` + `PublicationVersion` (instantánea inmutable por alta/edición/estado/imágenes) + `PublicationImage` (vínculo con la biblioteca). Estados implementados: `borrador` → `en_revision` → `lista_para_publicar`; los posteriores (`publicada`, `pausada`, `vendida`, `vencida`, `archivada`) no se implementan hasta la fase de seguimiento y nunca hay publicación/envío automático. La validación para marcar lista exige imagen activa asignada, producto activo, vendedores seleccionados y stock confirmado por vendedor activo para cada variante activa. Las sugerencias de título/descripción/etiquetas son deterministas sobre datos reales y siempre editables; condición, entrega, retiro y pago los confirma una persona.
- **Auditoría centralizada**: toda mutación usa los helpers de `backend/app/services/audit.py` (`log_creation`, `log_update`, `log_event`, `resolve_reason`) para escribir `ChangeLog` + `AuditEvent` con el autor de `OPERATOR_NAME`.
- **Sin borrado físico**: entidades con historial (productos, variantes, vendedores, ubicaciones) se archivan/reactivan con `is_active` y motivo opcional. Las claves foráneas y la lógica de dominio rechazan operaciones inválidas (stock de vendedor archivado, variante/producto inactivo, etc.).
- **Imágenes**: el original se guarda byte a byte (SHA-256 verificado) y nunca se modifica; las copias procesadas (JPEG sin alfa o PNG con alfa) y miniaturas (≤ 320 px) se limpian con ExifTool y se verifica el resultado en ambas con una lectura posterior. El reporte de metadatos es verificable (versión/herramienta, campos eliminados/sensibles, residuales, `verified_clean`, `original_immutable`). La detección de duplicados (SHA-256) y similitud visual (dHash 64 bits, Hamming ≤ 8) se calcula sobre el original antes de limpiar y es independiente de la limpieza; las advertencias no bloquean la carga. En frontend la carga múltiple se encola en serie y usa `XMLHttpRequest.upload.onprogress` (`FormData`), no `openapi-fetch`; archivar/reactivar se audita con motivo opcional y sin borrado físico. En host `tests/test_images.py` usa `FakeExifTool` (respaldado por Pillow), por lo que cambios al pipeline se prueban también contra el contenedor Docker con ExifTool real.
- **UI e identificadores de dominio en español**; código (tablas, clases, campos) en inglés salvo términos del dominio ya definidos en el documento maestro (`Product`, `ProductVariant`, `Seller`, `SellerGroup`, `SellerStock`, `Publication`, `PublicationVersion`, `ImageAsset`, `PublicationImage`, `MetricSnapshot`, `ChangeLog`, `ResponseTemplate`, `CompetitorObservation`, `Proposal`, `AuditEvent`).
- Antes de construir o editar componentes HeroUI, consultar la skill `heroui-react` y las docs locales del paquete (`frontend/node_modules/@heroui/react/docs/`). No usar patrones de HeroUI v2 ni shadcn.
- Formato: Biome para frontend, Ruff para backend (OpenCode los ejecuta al editar).
- Sin dependencias nuevas sin justificarlas y verificar procedencia/mantenimiento. No instalar nada global si puede ir en el proyecto.

## Comandos

### Frontend (`cd frontend`)
- `bun run dev` — servidor Vite (proxy `/api` a `http://localhost:8000`).
- `bun run build` — typecheck + build.
- `bun run test` — Vitest (una pasada).
- `bun run lint` / `bun run format` — Biome check / fix.
- `bun run typecheck` — `tsc --noEmit`.
- `bun run api:types` — exporta OpenAPI del backend y regenera `src/lib/api/schema.d.ts`.

### Backend (`cd backend`)
- `uv sync` — instalar dependencias (incluye dev).
- `uv run pytest` — tests.
- `uv run ruff check .` / `uv run ruff format --check .` — lint/formato.
- `uv run ty check` — typecheck.
- `uv run alembic upgrade head` — migraciones (requiere `DATABASE_URL`).
- `uv run python scripts/export_openapi.py ../frontend/openapi.json` — exportar contrato OpenAPI.

### Stack local
- `docker compose up -d --build` — PostgreSQL + backend con ExifTool.
- `curl http://localhost:8000/api/v1/health` — estado de API, BD y ExifTool.
- `docker compose exec db psql -U kova -d kova` — consola SQL.

## Flujo de trabajo recomendado

1. Leer la parte relevante de `docs/producto/documento-maestro.md`.
2. Cambios de dominio: modelo SQLAlchemy → migración Alembic → esquema Pydantic → servicio de dominio → endpoint → test.
3. Cambios de contrato API: regenerar `frontend/src/lib/api/schema.d.ts` con `bun run api:types`.
4. Cambios de UI: consultar docs HeroUI locales, implementar en la pantalla correspondiente, test con Vitest + Testing Library.
5. Verificar siempre: backend `pytest` + `ruff` + `ty`; frontend `test` + `build` + `lint`.
6. Registrar en `ChangeLog`/`AuditEvent` toda mutación de datos de negocio.

## Estado

Fases 0, 1, 2 y 3 completadas (base técnica, catálogo/red comercial/stock/auditoría, biblioteca y pipeline de imágenes, y pantalla "Nueva publicación" con versiones inmutables, validaciones y kit manual). El avance por fases, endpoints y el detalle de herramientas instaladas están en `README.md` y `docs/HERRAMIENTAS.md`.
