import type { CategoryRead, ProductRead } from '../../lib/api/types'

export type PublicationSuggestion = {
  title: string
  description: string
  tags: string[]
}

function attributePairs(product: ProductRead): Array<{ key: string; value: string }> {
  const seen = new Set<string>()
  const pairs: Array<{ key: string; value: string }> = []
  for (const variant of product.variants) {
    for (const [key, raw] of Object.entries(variant.attributes)) {
      if (raw === null || raw === undefined || raw === '') {
        continue
      }
      const value = String(raw)
      const signature = `${key}:${value}`
      if (!seen.has(signature)) {
        seen.add(signature)
        pairs.push({ key, value })
      }
    }
  }
  return pairs
}

/**
 * Sugerencias deterministas armadas solo con datos reales del catálogo.
 * No propone condición, autenticidad, stock ni entrega: eso lo confirma una persona.
 */
export function buildSuggestion(
  product: ProductRead | null,
  category: CategoryRead | null,
): PublicationSuggestion {
  if (!product) {
    return { title: '', description: '', tags: [] }
  }
  const title = product.brand ? `${product.name} · ${product.brand}` : product.name

  const definitionLabels = new Map(
    (category?.attributes ?? []).map((definition) => [definition.key, definition.label]),
  )
  const pairs = attributePairs(product)
  const attributeLines = pairs.map(
    (pair) => `${definitionLabels.get(pair.key) ?? pair.key}: ${pair.value}`,
  )

  const descriptionParts: string[] = []
  if (product.description) {
    descriptionParts.push(product.description)
  }
  if (attributeLines.length > 0) {
    descriptionParts.push(`Características confirmadas: ${attributeLines.join(' · ')}.`)
  }
  descriptionParts.push('Revisá la condición, el stock y los datos de entrega antes de publicar.')

  const tags: string[] = []
  const addTag = (value: string | null | undefined) => {
    const cleaned = value?.trim()
    if (cleaned && !tags.includes(cleaned)) {
      tags.push(cleaned)
    }
  }
  addTag(category?.name)
  addTag(product.brand)
  for (const pair of pairs) {
    addTag(pair.value)
  }

  return {
    title,
    description: descriptionParts.join('\n\n'),
    tags,
  }
}
