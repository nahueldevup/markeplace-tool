import { Alert, Button, Card, Checkbox, InputGroup, Label, TextField } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { nativeSelectClassName } from '../../components/FormControls'
import { IconArrowRight, IconPackage, IconPlus, IconSearch, IconTag } from '../../components/icons'
import { PageHeader } from '../../components/PageHeader'
import {
  EmptyState,
  EntityStatusChip,
  LoadingCard,
  QueryErrorAlert,
} from '../../components/QueryFeedback'
import { SectionHeader } from '../../components/SectionHeader'
import {
  TableBody,
  TableCard,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../../components/Table'
import { listCategories, listProducts } from '../../features/catalog/api'
import { CategoryFormModal } from '../../features/catalog/CategoryFormModal'
import { ProductFormModal } from '../../features/catalog/ProductFormModal'
import type { CategoryRead, ProductRead } from '../../lib/api/types'
import { formatAttributeType } from '../../lib/format'

export const Route = createFileRoute('/catalogo/')({
  component: CatalogPage,
})

function CategoryCard({
  category,
  onEdit,
}: {
  category: CategoryRead
  onEdit: (category: CategoryRead) => void
}) {
  return (
    <Card className="h-full gap-4 p-5 transition-shadow hover:shadow-lg">
      <Card.Header className="flex-row items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-soft-foreground">
            <IconTag className="size-5" />
          </span>
          <div className="flex flex-col gap-1">
            <Card.Title className="text-base font-semibold tracking-tight">
              {category.name}
            </Card.Title>
            <span className="inline-flex w-fit items-center rounded-full bg-surface-secondary px-2 py-0.5 text-xs font-medium text-muted">
              {category.product_count} producto{category.product_count === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <Button size="sm" variant="secondary" onPress={() => onEdit(category)}>
          Editar
        </Button>
      </Card.Header>
      <Card.Content className="gap-3">
        {category.description ? (
          <p className="text-sm leading-relaxed text-muted">{category.description}</p>
        ) : null}
        <div className="flex flex-col gap-2">
          <span className="text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
            Atributos
          </span>
          {category.attributes.length === 0 ? (
            <p className="text-sm text-muted">Sin atributos definidos.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {category.attributes.map((attribute) => (
                <span
                  key={attribute.key}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-surface-secondary/60 px-2 py-1 text-xs text-muted"
                >
                  <span className="font-medium text-foreground">{attribute.label}</span>
                  <span>· {formatAttributeType(attribute.type)}</span>
                  {attribute.required ? (
                    <span className="ml-0.5 rounded-md bg-accent-soft px-1.5 py-px text-[10px] font-medium text-accent-soft-foreground">
                      obligatorio
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          )}
        </div>
      </Card.Content>
    </Card>
  )
}

function CatalogPage() {
  const navigate = useNavigate()
  const [categoryForm, setCategoryForm] = useState<{
    isOpen: boolean
    category: CategoryRead | null
  }>({ isOpen: false, category: null })
  const [productForm, setProductForm] = useState<{
    isOpen: boolean
    product: ProductRead | null
  }>({ isOpen: false, product: null })
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: listCategories,
  })

  const productsQuery = useQuery({
    queryKey: ['products', { search, categoryFilter, includeInactive }],
    queryFn: () =>
      listProducts({
        categoryId: categoryFilter ? Number(categoryFilter) : undefined,
        search,
        includeInactive,
      }),
  })

  const categories = categoriesQuery.data ?? []

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Catálogo"
        description="Categorías con atributos dinámicos, productos y sus variantes. Los productos y variantes se archivan en lugar de eliminarse para conservar la trazabilidad."
        icon={<IconPackage className="size-6" />}
      />

      <section className="flex flex-col gap-4" aria-labelledby="categories-title">
        <SectionHeader
          id="categories-title"
          title="Categorías"
          description="Cada categoría define los atributos que se piden a sus variantes."
          icon={<IconTag className="size-[18px]" />}
          actions={
            <Button onPress={() => setCategoryForm({ isOpen: true, category: null })}>
              <IconPlus />
              Nueva categoría
            </Button>
          }
        />

        {categoriesQuery.isPending ? <LoadingCard label="Cargando categorías…" /> : null}
        {categoriesQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar las categorías"
            error={categoriesQuery.error}
          />
        ) : null}
        {categoriesQuery.data && categories.length === 0 ? (
          <EmptyState icon={<IconTag className="size-5" />}>
            Todavía no hay categorías. Creá la primera para poder cargar productos y variantes.
          </EmptyState>
        ) : null}
        {categories.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {categories.map((category) => (
              <CategoryCard
                key={category.id}
                category={category}
                onEdit={(selected) => setCategoryForm({ isOpen: true, category: selected })}
              />
            ))}
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="products-title">
        <SectionHeader
          id="products-title"
          title="Productos"
          description="Los datos base del producto; las variantes, precios y stock se gestionan en el detalle."
          icon={<IconPackage className="size-[18px]" />}
          actions={
            <>
              {categories.length === 0 && categoriesQuery.isSuccess ? (
                <span className="text-xs text-muted">Creá una categoría primero</span>
              ) : null}
              <Button
                onPress={() => setProductForm({ isOpen: true, product: null })}
                isDisabled={categories.length === 0}
              >
                <IconPlus />
                Nuevo producto
              </Button>
            </>
          }
        />

        {categories.length === 0 && categoriesQuery.isSuccess ? (
          <Alert status="accent">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Primero creá una categoría</Alert.Title>
              <Alert.Description>
                Los productos necesitan una categoría para heredar sus atributos dinámicos.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        ) : null}

        <Card className="p-4">
          <Card.Content>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-end">
              <TextField className="w-full" value={search} onChange={setSearch}>
                <Label>Buscar</Label>
                <InputGroup variant="secondary">
                  <InputGroup.Prefix>
                    <IconSearch className="size-4 text-muted" />
                  </InputGroup.Prefix>
                  <InputGroup.Input id="product-search" placeholder="Nombre, marca o descripción" />
                </InputGroup>
              </TextField>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="product-category-filter"
                  className="text-sm font-medium text-foreground"
                >
                  Categoría
                </label>
                <select
                  id="product-category-filter"
                  className={nativeSelectClassName}
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                >
                  <option value="">Todas</option>
                  {categories.map((category) => (
                    <option key={category.id} value={String(category.id)}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pb-2">
                <Checkbox
                  id="include-inactive-products"
                  isSelected={includeInactive}
                  onChange={(selected) => setIncludeInactive(selected)}
                >
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    Incluir archivados
                  </Checkbox.Content>
                </Checkbox>
              </div>
            </div>
          </Card.Content>
        </Card>

        {productsQuery.isPending ? <LoadingCard label="Cargando productos…" /> : null}
        {productsQuery.isError ? (
          <QueryErrorAlert
            title="No se pudieron cargar los productos"
            error={productsQuery.error}
          />
        ) : null}
        {productsQuery.data && productsQuery.data.length === 0 ? (
          <EmptyState>No hay productos que coincidan con el filtro actual.</EmptyState>
        ) : null}
        {productsQuery.data && productsQuery.data.length > 0 ? (
          <TableCard minWidthClass="min-w-[820px]">
            <TableHead>
              <TableHeaderCell>Producto</TableHeaderCell>
              <TableHeaderCell>Categoría</TableHeaderCell>
              <TableHeaderCell className="text-right">Variantes</TableHeaderCell>
              <TableHeaderCell className="text-right">Stock confirmado</TableHeaderCell>
              <TableHeaderCell>Estado</TableHeaderCell>
              <TableHeaderCell className="text-right">Acciones</TableHeaderCell>
            </TableHead>
            <TableBody>
              {productsQuery.data.map((product) => {
                const totalStock = product.variants.reduce(
                  (sum, variant) => sum + variant.total_stock,
                  0,
                )
                return (
                  <TableRow key={product.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-secondary text-xs font-semibold text-muted">
                          {product.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="flex min-w-0 flex-col">
                          <Link
                            to="/catalogo/productos/$productId"
                            params={{ productId: String(product.id) }}
                            className="font-medium text-foreground transition-colors hover:text-accent"
                          >
                            {product.name}
                          </Link>
                          {product.brand ? (
                            <span className="text-xs text-muted">{product.brand}</span>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted">{product.category_name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {product.variants.length}
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="font-semibold text-foreground tabular-nums">
                        {totalStock}
                      </span>
                    </TableCell>
                    <TableCell>
                      <EntityStatusChip isActive={product.is_active} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to="/catalogo/productos/$productId"
                        params={{ productId: String(product.id) }}
                        className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
                      >
                        Ver detalle
                        <IconArrowRight className="size-3.5" />
                      </Link>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </TableCard>
        ) : null}
      </section>

      <CategoryFormModal
        isOpen={categoryForm.isOpen}
        onOpenChange={(isOpen) => setCategoryForm((previous) => ({ ...previous, isOpen }))}
        category={categoryForm.category}
      />
      <ProductFormModal
        isOpen={productForm.isOpen}
        onOpenChange={(isOpen) => setProductForm((previous) => ({ ...previous, isOpen }))}
        categories={categories}
        product={productForm.product}
        onSaved={(saved) => {
          if (!productForm.product) {
            void navigate({
              to: '/catalogo/productos/$productId',
              params: { productId: String(saved.id) },
            })
          }
        }}
      />
    </div>
  )
}
