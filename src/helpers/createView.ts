import { pick } from 'objwalk'
import { type FieldQuery, type ResultCacheOptions, type SortByOptions, type View } from '../types'
import { readCachedResult } from './readCachedResult'
import { fieldEntries } from './fieldEntries'
import { sortRowsBy } from './sortRowsBy'

export const createView = <Item extends { readonly _id: string }>(
  read: () => readonly Item[],
  descriptors: PropertyDescriptorMap
): View<Item> => {
  const cache: { rows: readonly Item[] | undefined; ids: readonly string[] } = { rows: undefined, ids: [] }

  const select = (project: (rows: readonly Item[]) => readonly Item[]) => {
    let source: readonly Item[] | undefined
    let selected: readonly Item[] = []

    return createView(() => {
      const rows = read()

      if (source !== rows) {
        const result = project(rows)

        selected = result === rows ? rows : Object.freeze(result)
        source = rows
      }

      return selected
    }, descriptors)
  }
  const exact = (...query: FieldQuery<unknown>) => {
    const criteria = fieldEntries(query)

    return (item: Item) => criteria.length > 0 && criteria.every(([path, value]) => Object.is(pick(item, path), value))
  }
  const readField = (item: Item, field: keyof Item) => {
    const { [field]: value } = item

    return value
  }
  const view: View<Item> = {
    get rows() {
      return read()
    },
    get ids() {
      const rows = read()

      if (cache.rows !== rows) {
        cache.rows = rows
        cache.ids = Object.freeze(rows.map(({ _id }) => _id))
      }

      return cache.ids
    },
    get total() {
      return read().length
    },
    [Symbol.iterator]() {
      return read()[Symbol.iterator]()
    },
    each: (visit, { sortBy } = {}) => {
      const rows = read()
      const ordered = sortBy === undefined ? rows : sortRowsBy(rows, sortBy, readField)
      const { length } = ordered

      for (let index = 0; index < length; index += 1) {
        const item = ordered[index]
        const { _id } = item

        visit(item, _id, index)
      }
    },
    map: (project, { sortBy, cache, deps }: SortByOptions<Item> & Partial<ResultCacheOptions> = {}) => {
      const rows = read()
      const visit = (item: Item, index: number) => project(item, item._id, index)

      if (cache !== undefined) {
        return readCachedResult(view, rows, 'map', () => sortRowsBy(rows, sortBy, readField).map(visit), {
          cache,
          deps,
          sortBy,
        })
      }

      return (sortBy === undefined ? rows : sortRowsBy(rows, sortBy, readField)).map(visit)
    },
    sort: (compare, options?: ResultCacheOptions) => {
      const rows = read()

      if (options !== undefined) {
        return readCachedResult(view, rows, 'sort', () => [...rows].sort(compare), options)
      }

      return [...rows].sort(compare)
    },
    sortBy: (...query) => {
      const criteria = fieldEntries(query)

      return select((rows) => sortRowsBy(rows, criteria, (item, path) => pick(item, path)))
    },
    filter: (predicate) => select((rows) => rows.filter(predicate)),
    filterBy: (...query) => view.filter(exact(...query)),
    find: (predicate) => read().find(predicate),
    findBy: (...query) => read().find(exact(...query)),
    matchBy: (...query) => {
      const criteria = fieldEntries(query).map(([path, pattern]) => [path, new RegExp(pattern)] as const)

      return view.filter(
        (item) =>
          criteria.length > 0 &&
          criteria.every(([path, matcher]) => {
            const value = pick(item, path)

            matcher.lastIndex = 0

            return typeof value === 'string' && matcher.test(value)
          })
      )
    },
  }

  return Object.defineProperties(view, descriptors)
}
