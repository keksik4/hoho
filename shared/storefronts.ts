import type { CatalogSearch } from './shop.ts';

type Source = NonNullable<CatalogSearch['sources']>[number];

/** Multiple marketplace sellers are offers on one storefront. Keep the original rows for attribution. */
export function storefronts(sources: readonly Source[]) {
  const grouped = new Map<string, { store: string; count: number; sellers: Source[] }>();
  for (const source of sources) {
    const store = source.store.split(' / ')[0]!.trim();
    const group = grouped.get(store) ?? { store, count: 0, sellers: [] };
    group.count += source.count;
    group.sellers.push(source);
    grouped.set(store, group);
  }
  return [...grouped.values()].sort((a, b) => b.count - a.count || a.store.localeCompare(b.store, 'pl'));
}
