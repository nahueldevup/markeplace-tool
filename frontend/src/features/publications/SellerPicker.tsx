import { Button, Checkbox } from '@heroui/react'
import type { SellerGroupRead, SellerRead } from '../../lib/api/types'

export function SellerPicker({
  sellers,
  groups,
  selectedIds,
  onChange,
  isDisabled,
}: {
  sellers: SellerRead[]
  groups: SellerGroupRead[]
  selectedIds: number[]
  onChange: (selectedIds: number[]) => void
  isDisabled?: boolean
}) {
  const toggle = (sellerId: number, selected: boolean) => {
    const next = selected
      ? [...selectedIds.filter((id) => id !== sellerId), sellerId]
      : selectedIds.filter((id) => id !== sellerId)
    onChange(next.sort((left, right) => left - right))
  }

  const addGroup = (group: SellerGroupRead) => {
    const memberIds = group.sellers.filter((seller) => seller.is_active).map((seller) => seller.id)
    onChange([...new Set([...selectedIds, ...memberIds])].sort((left, right) => left - right))
  }

  return (
    <div className="flex flex-col gap-3">
      {groups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted">Agregar grupo:</span>
          {groups.map((group) => (
            <Button
              key={group.id}
              size="sm"
              variant="secondary"
              isDisabled={isDisabled}
              onPress={() => addGroup(group)}
            >
              {group.name} ({group.sellers.filter((seller) => seller.is_active).length})
            </Button>
          ))}
        </div>
      ) : null}
      {sellers.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted">
          No hay vendedores activos. Creálos desde la sección Vendedores.
        </p>
      ) : (
        <fieldset
          className="grid gap-2 border-0 p-0 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Vendedores de la publicación"
        >
          {sellers.map((seller) => (
            <Checkbox
              key={seller.id}
              id={`publication-seller-${seller.id}`}
              isSelected={selectedIds.includes(seller.id)}
              isDisabled={isDisabled}
              onChange={(selected) => toggle(seller.id, selected)}
            >
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                <span className="text-sm">
                  {seller.name}
                  <span className="block text-xs text-muted">
                    {seller.locations.length} ubicación{seller.locations.length === 1 ? '' : 'es'} ·{' '}
                    {seller.confirmed_units} unidades confirmadas
                  </span>
                </span>
              </Checkbox.Content>
            </Checkbox>
          ))}
        </fieldset>
      )}
    </div>
  )
}
