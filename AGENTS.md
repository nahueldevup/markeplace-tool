# AGENTS.md — Kova Manager

Guía para agentes que trabajan en este repositorio. Cargar siempre la skill local `kova-manager`
(reglas de producto y convenciones) y `heroui-react` antes de tocar UI.

## Fuente de verdad

- Producto: `docs/producto/documento-maestro.md`.
- Herramientas y decisiones técnicas: `docs/HERRAMIENTAS.md`.

## Reglas clave

- Nada de cantidades fijas de vendedores, grupos, ubicaciones, categorías o productos.
- Sin botones decorativos: toda acción persiste y se audita (`ChangeLog` + `AuditEvent`).
- Sugerir, no inventar: lo incierto requiere confirmación humana.
- Nunca publicación/envío automático; Muse solo lee y propone.
- Stock real por variante y vendedor; no anunciar variantes sin disponibilidad confirmada.
- Imágenes: original intacto, copia procesada con reporte ExifTool verificable; la limpieza de
  metadatos es independiente de la detección de duplicados/similitud.
- Dependencias nuevas: justificar, verificar procedencia y mantenerlas locales al proyecto.

## Comandos

Backend (`backend/`):

```bash
uv sync
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run ty check
uv run alembic revision --autogenerate -m "descripcion"
uv run alembic upgrade head
```

Frontend (`frontend/`):

```bash
bun install
bun run dev
bun run test
bun run lint
bun run build
bun run api:types
```

Stack (`/`):

```bash
docker compose up -d --build
docker compose exec backend alembic upgrade head
docker compose exec db psql -U kova -d kova
curl http://localhost:8000/api/v1/health   # o BACKEND_PORT si 8000 está ocupado
```

## Convenciones

- Cambios de contrato API: actualizar Pydantic y regenerar `frontend/src/lib/api/schema.d.ts`
  (`bun run api:types`).
- UI: consultar docs locales de HeroUI en `frontend/node_modules/@heroui/react/docs/` antes de
  usar un componente. No usar patrones de HeroUI v2 ni shadcn.
- Formato automático de OpenCode: Biome (frontend) y Ruff (backend), definidos en `opencode.json`.
- Verificación mínima antes de cerrar un cambio: `pytest`, `ruff`, `ty`, `vitest`, `biome`,
  `tsc --noEmit` + `vite build`.
