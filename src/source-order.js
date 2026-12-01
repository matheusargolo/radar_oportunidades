const alphabetical = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

export function orderSources(sources, label = source => source.name) {
  return [...sources].sort((left, right) => alphabetical.compare(label(left), label(right)))
}
