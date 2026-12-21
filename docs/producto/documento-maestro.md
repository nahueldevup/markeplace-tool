# Kova Manager — Documento maestro de producto y arquitectura

**Versión 1.0 · 18 de diciembre de 2026**

## Propósito
Kova Manager es un centro de preparación y control comercial para publicaciones de Marketplace. Permite cargar imágenes y datos, recibir sugerencias, preparar variantes para vendedores, revisar todo en una vista central, dejar la publicación lista para realizarla manualmente y medir sus resultados.

La cantidad de vendedores, productos, grupos, ubicaciones y categorías es dinámica. Los 20 vendedores y las zonas de los ejemplos iniciales son datos ilustrativos, nunca límites del software.

## Principios
- Pocas acciones y flujos de una sola pantalla.
- Carga de imágenes primero; formularios progresivos.
- Sugerir, no inventar: los datos inciertos requieren confirmación.
- Reutilizar productos, perfiles, ubicaciones, preferencias y plantillas.
- Edición directa, vista previa y guardado automático.
- Publicación manual con aprobación humana.
- Flexibilidad: ninguna cantidad fija de vendedores, grupos, zonas o productos.
- Historial y trazabilidad.

## Flujo principal
1. Crear publicación o lote.
2. Arrastrar o seleccionar varias imágenes.
3. Procesar copias, crear miniaturas y verificar calidad y metadatos de privacidad.
4. Sugerir producto, categoría y atributos visibles, siempre editables.
5. Confirmar precio, stock, condición, variantes, entrega, retiro y pago.
6. Generar título, descripción, tags y respuestas rápidas.
7. Seleccionar vendedores individuales o grupos configurables.
8. Generar variantes con datos reales de cada vendedor.
9. Revisar y editar en una pantalla comparativa.
10. Validar y marcar “Lista para publicar”.
11. Copiar campos y seguir una checklist para publicar manualmente en Marketplace.
12. Registrar publicación, métricas, ventas y cambios.

## Experiencia de creación
La pantalla “Nueva publicación” es el corazón del producto: carga múltiple, análisis asistido, campos progresivos, regeneración parcial, selección múltiple de vendedores, variantes comparables, edición en línea, validaciones accionables y vista previa. Evitar navegar entre pantallas para tareas frecuentes.

## Módulos
- Dashboard y tareas pendientes.
- Productos, categorías, variantes y stock.
- Vendedores, grupos y ubicaciones configurables.
- Publicaciones y versiones.
- Biblioteca y procesamiento de imágenes.
- Generador de títulos, descripciones y tags.
- Respuestas rápidas.
- Revisión y preparación manual para Marketplace.
- Métricas, analítica y bitácora.
- Competencia y alertas.
- Propuestas de inteligencia y futura integración con Muse.
- Configuración, exportación y auditoría.

## Reglas de vendedores y ubicaciones
Los vendedores se crean, editan, archivan y reactivan sin límites codificados. Los grupos son opcionales y configurables. Las ubicaciones son datos editables. Las publicaciones conservan una instantánea de los datos usados al prepararlas.

## Productos y stock
El catálogo debe servir para cualquier categoría. Los atributos pueden ser talle, color, tamaño, material u otros. El stock se controla por variante y vendedor. Nunca anunciar variantes sin disponibilidad confirmada.

## Generación asistida
Combinar reglas deterministas con IA opcional. La IA redacta y propone; las reglas garantizan consistencia. No inventar autenticidad, condición, stock, ubicación, entrega ni características. Permitir regenerar un campo sin perder el resto y comparar versiones.

## Imágenes
Conservar originales y procesar copias. Eliminar metadatos privados innecesarios con reporte verificable. Registrar formato, dimensiones, tamaño y resultado. Verificar orientación, resolución, nitidez y luminosidad. Permitir ordenar, reemplazar y asignar fotos desde la publicación. Detectar duplicados o similitud visual como advertencia. La limpieza de metadatos no debe usarse ni presentarse como forma de eludir detección de duplicados.

## Publicación manual asistida
La fase inicial no publica automáticamente. Ofrece vista previa, copiar por campo, checklist, guía de pasos y registro posterior de fecha, enlace y estado. Estados sugeridos: borrador, en revisión, lista para publicar, publicada, pausada, vendida, vencida y archivada.

## Métricas y bitácora
Registrar vistas, mensajes, ventas, precio final, tiempo de primera respuesta y notas, siempre con fecha y procedencia del dato. Cada cambio debe guardar campo, valor anterior/nuevo, autor, fecha y motivo/hipótesis. Exportar CSV y JSON.

## Muse
Muse será una capa futura de análisis y generación. Lee datos estructurados, analiza patrones y crea propuestas con hipótesis y métricas objetivo. No modifica directamente registros ni publica. Toda propuesta requiere aprobación humana.

## Stack propuesto
- React + TypeScript.
- HeroUI + Tailwind CSS.
- Bun para runtime/tooling y paquetes frontend.
- TanStack Router, Query y Table.
- React Hook Form + Zod.
- FastAPI + Pydantic.
- SQLAlchemy + Alembic.
- PostgreSQL.
- Pillow + ExifTool.
- Pytest + Vitest/Testing Library.
- Docker Compose opcional.

Comenzar con React + Vite + TanStack Router; FastAPI como backend independiente. TanStack Start no es necesario para la primera versión.

## Arquitectura
Frontend → API FastAPI → servicios de dominio → PostgreSQL y almacenamiento de archivos. El procesamiento de imágenes vive en backend. Muse se conecta luego mediante API de lectura y endpoints de propuestas.

## Entidades principales
Product, ProductVariant, Seller, SellerGroup, SellerStock, Publication, PublicationVersion, ImageAsset, PublicationImage, MetricSnapshot, ChangeLog, ResponseTemplate, CompetitorObservation, Proposal y AuditEvent.

## Criterios de aceptación
1. Vendedores, grupos y ubicaciones dinámicos.
2. Productos de categorías diferentes.
3. Carga múltiple de imágenes con progreso.
4. Generación asistida editable.
5. Asignación a uno o varios vendedores.
6. Variantes y edición centralizada.
7. Detección de faltantes y similitudes.
8. Validación antes de “Lista para publicar”.
9. Copia y checklist para publicación manual.
10. Registro de métricas, ventas y cambios.
11. Exportación estructurada.
12. Muse puede leer y proponer sin publicar ni modificar directamente.

## Instrucción al agente
Construir una plataforma flexible de preparación y control. Priorizar carga de imágenes, sugerencias verificables, edición centralizada y publicación manual asistida. No codificar cantidades ni ubicaciones de los ejemplos. No crear botones decorativos. Entregar fases completas, probadas y documentadas. No implementar publicación ni envío automático.
