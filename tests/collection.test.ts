import { describe, expect, it } from 'vitest'
import { collection, entity } from '../src'
import { Collection } from '../src/classes/Collection'

describe('collection', () => {
  it('uses sortBy criteria in declaration order for map and each', () => {
    const date = new Date(0)
    const records = collection(
      [
        { id: 'a', kind: 'x', name: 'A', date },
        { id: 'b', kind: 'x', name: 'Z', date: null },
        { id: 'c', kind: 'x', name: 'Z', date },
        { id: 'd', kind: 'x', name: 'Z', date },
      ],
      { cacheBy: { kind: {} } }
    )
    const group = records.getBy('kind', 'x')
    const visits: string[] = []
    const mapped = records.map((_item, id) => id, {
      cache: 'ids',
      sortBy: [
        ['name', 'desc'],
        ['date', 'asc'],
      ],
    })

    expect(mapped).toEqual(['c', 'd', 'b', 'a'])
    expect(
      records.map((_item, id) => id, {
        cache: 'ids',
        sortBy: [
          ['name', 'desc'],
          ['date', 'asc'],
        ],
      })
    ).toBe(mapped)
    expect(
      records.map((_item, id) => id, {
        cache: 'ids',
        sortBy: [
          ['date', 'desc'],
          ['name', 'asc'],
        ],
      })
    ).toEqual(['a', 'c', 'd', 'b'])
    group.each((_item, id, index) => visits.push(`${index}:${id}`), {
      sortBy: [
        ['name', 'desc'],
        ['date', 'asc'],
      ],
    })
    expect(visits).toEqual(['0:c', '1:d', '2:b', '3:a'])
    expect(records.map((_item, id) => id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('caches map and sort per view and key until rows or dependencies change', () => {
    const records = collection(
      [
        { id: 'a', group: 'tools', rank: 2 },
        { id: 'b', group: 'tools', rank: 1 },
      ],
      { cacheBy: { group: {} } }
    )
    const tools = records.getBy('group', 'tools')
    const key = Symbol('rank')
    const deps = [1]
    const mapped = records.map(({ rank }) => rank * deps[0], { cache: key, deps })
    const sorted = records.sort((left, right) => left.rank - right.rank, { cache: key })
    const group = tools.map(({ rank }) => rank, { cache: key })

    expect(Object.isFrozen(mapped)).toBe(true)
    expect(Object.isFrozen(sorted)).toBe(true)
    expect(Object.isFrozen(sorted[0])).toBe(false)
    expect(records.map(() => 0, { cache: key, deps: [1] })).toBe(mapped)
    expect(records.sort(() => 0, { cache: key })).toBe(sorted)
    expect(tools.map(() => 0, { cache: key })).toBe(group)
    expect(group).not.toBe(mapped)
    expect(Object.isFrozen(records.map(({ rank }) => rank))).toBe(false)

    deps[0] = 2
    expect(records.map(({ rank }) => rank * deps[0], { cache: key, deps })).toEqual([4, 2])
    records.update('a', { rank: 0 })
    expect(records.map(({ rank }) => rank * deps[0], { cache: key, deps })).toEqual([0, 2])
    expect(records.sort((left, right) => left.rank - right.rank, { cache: key })[0]).toBe(records.require('a'))
    expect(tools.map(({ rank }) => rank, { cache: key })).toEqual([0, 1])
  })

  it('maps and sorts the collection and its live groups', () => {
    const records = collection(
      [
        { _id: 'a', group: 'tools', rank: 2 },
        { _id: 'b', group: 'tools', rank: 1 },
        { _id: 'c', group: 'other', rank: 1 },
      ],
      { cacheBy: { group: {} } }
    )
    const tools = records.getBy('group', 'tools')
    const compare: Parameters<typeof records.sort>[0] = (left, right) => left.rank - right.rank
    const sorted = records.sort(compare)

    expect(records.map(({ rank }, id, index) => `${index}:${id}:${rank}`)).toEqual(['0:a:2', '1:b:1', '2:c:1'])
    expect(sorted.map(({ _id }) => _id)).toEqual(['b', 'c', 'a'])
    expect(sorted[0]).toBe(records.require('b'))
    expect(tools.sort(compare).map(({ _id }) => _id)).toEqual(['b', 'a'])
    expect(tools.map(({ rank }, id) => `${id}:${rank}`)).toEqual(['a:2', 'b:1'])
    records.update('a', { group: 'other' })
    expect(tools.map((_item, id, index) => `${index}:${id}`)).toEqual(['0:b'])
  })

  it('visits live entities by _id in collection and group order', () => {
    const records = collection(
      [
        { _id: 'a', id: 'domain-a', group: 'tools' },
        { _id: 'b', id: 'domain-b', group: 'tools' },
      ],
      { cacheBy: { group: {} } }
    )
    const tools = records.getBy('group', 'tools')
    const visited: string[] = []

    records.reorder(['b', 'a'])
    expect(
      records.each((item, id, index) => {
        expect(item).toBe(records.get(id))
        visited.push(`${index}:${id}`)
        records.remove(id)
      })
    ).toBeUndefined()
    expect(visited).toEqual(['0:b', '1:a'])
    records.add({ _id: 'c', id: 'domain-c', group: 'tools' })
    tools.each(({ id }, key, index) => visited.push(`${index}:${key}:${id}`))
    expect(visited).toEqual(['0:b', '1:a', '0:c:domain-c'])
  })

  it('lists frozen _id values in collection and group order', () => {
    const records = collection(
      [
        { id: 'a', group: 'tools' },
        { id: 'b', group: 'garden' },
        { id: 'c', group: 'tools' },
      ],
      { cacheBy: { group: {} } }
    )
    const tools = records.getBy('group', 'tools')
    const ids = records.ids

    expect(ids).toEqual(['a', 'b', 'c'])
    expect(Object.isFrozen(ids)).toBe(true)
    expect(records.ids).toBe(ids)
    expect(tools.ids).toEqual(['a', 'c'])
    expect(Object.isFrozen(tools.ids)).toBe(true)
    records.reorder(['c', 'b', 'a'])
    expect(records.ids).toEqual(['c', 'b', 'a'])
    expect(records.ids).not.toBe(ids)
    expect(tools.ids).toEqual(['c', 'a'])
    records.remove('c')
    expect(records.ids).toEqual(['b', 'a'])
    expect(tools.ids).toEqual(['a'])
    expect(
      collection<{
        id: string
      }>([]).ids
    ).toEqual([])
    expect(() => collection([], { methods: { ids: () => [] } })).toThrow('conflicts')
  })

  it('normalizes live records through extract mappings', () => {
    const records = collection(
      [
        { userId: 'u1', name: 'Ada', meta: { rank: 1 } },
        { userId: 'u2', name: 'Grace', meta: { rank: 2 } },
      ],
      {
        entity: ({ row }) => ({
          get label() {
            return `${row.name}:${row.meta.rank}`
          },
        }),
      }
    )
    const [first] = records.rows
    const normalized = first.normalize({
      id: 'userId',
      label: 'label',
      rank: 'meta.rank',
      missing: 'absent',
      fallback: ['absent', 'name'],
    })
    const byUser = records.normalize('userId', { name: 'name', label: 'label' })
    const custom = collection([{ userId: 'u3' }], {
      entity: () => ({ normalize: () => ({ custom: true }) }),
    })

    expect(normalized).toEqual({
      id: 'u1',
      label: 'Ada:1',
      rank: 1,
      missing: undefined,
      fallback: 'Ada',
    })
    expect(Object.hasOwn(normalized, 'missing')).toBe(true)
    expect(byUser).toEqual({
      u1: { name: 'Ada', label: 'Ada:1' },
      u2: { name: 'Grace', label: 'Grace:2' },
    })
    expect(Object.getPrototypeOf(byUser)).toBe(null)
    expect(() => records.normalize('absent', { name: 'name' })).toThrow('Expected a string key')
    expect(custom.rows[0].normalize()).toEqual({ custom: true })
  })

  it('updates a nested path atomically and rolls back created containers', () => {
    type Row = {
      id: string
      meta: {
        label: string
        samples?: {
          value: number
        }[]
        owner?: string
      }
    }

    const rows: Row[] = [
      { id: 'a', meta: { label: 'A' } },
      { id: 'b', meta: { label: 'B', owner: 'taken' } },
    ]
    const records = collection(rows, { cacheBy: { 'meta.owner': { unique: true } } })
    const item = records.require('a')

    records.update('a', 'meta.samples[0].value', 1)
    expect(item.meta).toEqual({ label: 'A', samples: [{ value: 1 }] })
    expect(() => records.update('a', 'meta.owner', 'taken')).toThrow('Duplicate index key')
    expect(item._previous?.meta).toEqual({ label: 'A' })
    expect(() => Reflect.apply(records.update, records, ['a', 'meta.label.value', 1])).toThrow('Incompatible')
    expect(() => Reflect.apply(records.update, records, ['a', 'meta.__proto__.value', 1])).toThrow('Unsafe')
    expect(() => Reflect.apply(records.update, records, ['a', '_id', 'other'])).toThrow('Reserved')
    expect(() => Reflect.apply(records.update, records, ['a', 'meta..value', 1])).toThrow('Invalid')
    records.rollback('a')
    expect(item.meta).toEqual({ label: 'A' })
    expect(records.update('a', { meta: { owner: 'free' } }, { deep: true })).toBe(item)
    expect(item.meta).toEqual({ label: 'A', owner: 'free' })
    expect(records.getBy('meta.owner', 'free')).toBe(item)
    records.rollback('a')
    expect(records.getBy('meta.owner', 'free')).toBeUndefined()
    expect(item.meta).toEqual({ label: 'A' })
    records.update('a', { meta: { label: 'new', owner: 'free' } })
    expect(records.getBy('meta.owner', 'free')).toBe(item)
    records.rollback('a')
    expect(item.meta).toEqual({ label: 'A' })
  })

  it('rejects path updates discarded by snapshots without changing history', () => {
    const records = collection([{ id: 'a', stamp: new Date(0), label: 'before' }])
    const item = records.update('a', { label: 'after' })

    expect(() => Reflect.apply(records.update, records, ['a', 'stamp.extra', 'lost'])).toThrow('does not survive')
    expect(() => Reflect.apply(records.update, records, ['a', 'stamp.extra', undefined])).toThrow('does not survive')
    expect(item._previous?.label).toBe('before')
    expect(item.stamp).not.toHaveProperty('extra')
    Reflect.apply(records.update, records, ['a', 'optional', undefined])
    expect(Object.hasOwn(item, 'optional')).toBe(true)
  })

  it('snapshots selected keys and reports positions after membership and order changes', () => {
    const records = collection([{ details: { count: 1 } }])
    const [first] = records.rows
    const second = records.add({ details: { count: 2 } })
    const selected = records.snapshot([first._id, 'missing', first._id])

    expect(selected).toEqual({ [first._id]: { _id: first._id, details: { count: 1 } } })
    expect(records.snapshot([])).toEqual(records.snapshot())
    expect(records.snapshot(['constructor']).constructor).toBeUndefined()
    expect(records.indexOf(second._id)).toBe(1)
    records.update(first._id, 'details.count', 3)
    expect(selected[first._id]?.details.count).toBe(1)
    records.reorder([second._id, first._id])
    expect(records.indexOf(first._id)).toBe(1)
    records.remove(second._id)
    expect(records.indexOf(first._id)).toBe(0)
    expect(records.indexOf(second._id)).toBe(-1)
  })

  it('matches all own paths against live data and preserves custom predicates', () => {
    const records = collection([{ id: 'a', owner: null, cargo: [{ count: 0 }], pending: false }])
    const item = records.require('a')
    const custom = collection([{ id: 'b' }], {
      entity: () => ({ belongsTo: (owner: string) => owner === 'custom' }),
    })

    expect(item.belongsTo({ _id: 'a', owner: null, 'cargo[0].count': 0, pending: false })).toBe(true)
    expect(item.belongsTo({ id: 'wrong', owner: null })).toBe(false)
    expect(item.belongsTo({})).toBe(false)
    expect(Reflect.apply(item.belongsTo, item, [{ '': item }])).toBe(false)
    expect(Reflect.apply(item.belongsTo, item, [{ '{id}': 'a' }])).toBe(false)
    expect(Reflect.apply(item.belongsTo, item, [{ 'cargo[1].count': undefined }])).toBe(false)
    expect(Reflect.apply(item.belongsTo, item, [{ 'cargo.toString': Array.prototype.toString }])).toBe(false)
    expect(Object.keys(item)).not.toContain('belongsTo')
    records.update('a', { pending: true })
    expect(item.belongsTo({ pending: true })).toBe(true)
    expect(custom.require('b').belongsTo('custom')).toBe(true)
  })

  it('reorders live groups without replacing rows or changing history', () => {
    const records = collection(
      [
        { id: 'a', group: 'tools', count: 1 },
        { id: 'b', group: 'tools', count: 2 },
      ],
      { cacheBy: { group: {} } }
    )
    const a = records.update('a', { count: 3 })
    const b = records.require('b')
    const tools = records.getBy('group', 'tools')
    const orders: string[][] = []

    records.subscribe(() => orders.push(tools.rows.map(({ _id }) => _id)))
    expect(() => records.reorder(['a'])).toThrow()
    expect(() => records.reorder(['b', 'missing'])).toThrow()
    expect(() => records.reorder(['b', 'b'])).toThrow()
    expect(records.rows).toEqual([a, b])
    expect(orders).toEqual([])

    expect(records.reorder(['b', 'a'])).toEqual([b, a])
    expect(records.require('a')).toBe(a)
    expect(orders).toEqual([['b', 'a']])
    expect(a._current.count).toBe(3)
    expect(a._previous?.count).toBe(1)
    expect(records.rollback('a')).toBe(a)
    expect(a.count).toBe(1)
    records.add({ id: 'c', group: 'tools', count: 4 })
    expect(tools.rows.map(({ _id }) => _id)).toEqual(['b', 'a', 'c'])
  })

  it('keeps ordered groups live through update, rollback, and reload', () => {
    const rows = [
      { id: 'a', sku: '1', details: { category: 'tools', brand: 'Makita' } },
      { id: 'b', sku: '2', details: { category: 'tools', brand: 'Bosch' } },
    ]
    const products = collection(rows, {
      cacheBy: {
        sku: { unique: true },
        'details.category': {},
        categorySku: { unique: true, select: ({ details, sku }) => `${details.category}:${sku}` },
      },
    })
    const tools = products.getBy('details.category', 'tools')
    const garden = products.getBy('details.category', 'garden')
    const drill = products.require('a')

    expect(drill).toBe(rows[0])
    expect(tools.findBy('details.brand', 'Makita')).toBe(drill)
    expect(tools.matchBy('details.brand', /mak/i).rows).toEqual([drill])
    products.update('a', { details: { category: 'garden', brand: 'Makita' } })
    expect(tools.rows.map(({ _id }) => _id)).toEqual(['b'])
    expect(garden.rows).toEqual([drill])
    expect(products.getBy('categorySku', 'garden:1')).toBe(drill)
    expect(products.getBy('categorySku', 'tools:1')).toBeUndefined()
    expect(drill._raw.details.category).toBe('tools')
    expect(drill._previous?.details.category).toBe('tools')
    expect(products.rollback('a')).toBe(drill)
    expect(tools.rows.map(({ _id }) => _id)).toEqual(['a', 'b'])
    expect(garden.total).toBe(0)
    products.set([{ id: 'a', sku: '1', details: { category: 'garden', brand: 'Makita' } }])
    expect(products.require('a')).toBe(drill)
    expect(drill._current.details.category).toBe('garden')
    products.update('a', { sku: '3' })
    expect(drill._previous?.sku).toBe('1')
    expect(products.getBy('sku', '3')).toBe(drill)
  })

  it('rejects conflicts before changing any rows, indexes, or history', () => {
    const records = collection(
      [
        { id: 'a', code: 'x' },
        { id: 'b', code: 'y' },
      ],
      {
        cacheBy: { code: { unique: true } },
      }
    )
    const a = records.require('a')
    const b = records.require('b')

    expect(() => records.update('a', { code: 'y' })).toThrow()
    expect(() =>
      records.set([
        { id: 'a', code: 'z' },
        { id: 'b', code: 'z' },
      ])
    ).toThrow()
    expect(a.code).toBe('x')
    expect(a._previous).toBeUndefined()
    expect(records.getBy('code', 'x')).toBe(a)
    expect(records.getBy('code', 'y')).toBe(b)
    records.update('a', { code: 'z' })
    records.update('b', { code: 'x' })
    expect(() => records.rollback('a')).toThrow()
    expect(records.getBy('code', 'z')).toBe(a)
    expect(a._previous?.code).toBe('x')
  })

  it('rejects duplicate IDs, repeated references, and sparse replacements before applying changes', () => {
    const row: {
      id?: string
      code: string
    } = { id: 'a', code: 'original' }
    const pending = { code: 'new' }
    const records = collection([row])
    const sparse = Array<typeof row>(2)

    sparse[0] = { id: 'a', code: 'modified' }
    expect(() =>
      records.set([
        { id: 'a', code: 'modified' },
        { id: 'a', code: 'duplicate' },
      ])
    ).toThrow('Duplicate _id')
    expect(() => records.set([pending, pending])).toThrow('Duplicate _id')
    expect(() => records.set(sparse)).toThrow('dense array')
    expect(pending).not.toHaveProperty('_id')
    expect(records.require('a')).toBe(row)
    expect(row.code).toBe('original')
  })

  it('preserves class identity, behavior, and related reads', () => {
    class Product {
      #offset = 1

      constructor(public count: number) {}

      get total() {
        return this.count + this.#offset
      }
    }

    const related = collection([{ id: 'category', name: 'Tools' }])
    const input = new Product(1)
    const meta = { label: 'Category' }
    const records = collection([input], {
      relations: { related },
      meta,
      entity: ({ relations, meta }) => ({
        get category() {
          return `${meta.label}: ${relations.related.get('category')?.name}`
        },
      }),
    })
    const [product] = records.rows

    expect(product).toBe(input)
    expect(product).toBeInstanceOf(Product)
    expect(product._id).toMatch(/^[\w-]{21}$/)
    expect(records.meta).toBe(meta)
    expect(product.category).toBe('Category: Tools')
    related.update('category', { name: 'Garden' })
    records.update(product._id, { count: 4 })
    expect(product.total).toBe(5)
    expect(product.category).toBe('Category: Garden')
    records.remove(product._id)
    expect(records.add(input)).toBe(product)
  })

  it('treats an empty load as ready and keeps committed rows on failure', async () => {
    const records = collection<{
      id: string
    }>([], {
      load: async () => [],
    })
    const states: boolean[] = []

    records.subscribe(() => {
      states.push(records.loading)
    })
    expect(records.ready).toBe(false)
    await expect(records.load()).resolves.toEqual([])
    expect(records.ready).toBe(true)
    expect(states).toEqual([true, false])
    const failing = collection([{ id: 'a' }], {
      load: async () => {
        throw new Error('offline')
      },
    })

    await expect(failing.load()).rejects.toThrow('offline')
    expect(failing.ready).toBe(true)
    expect(failing.loading).toBe(false)
    expect(failing.error).toBeInstanceOf(Error)
    expect(failing.get('a')).toBeDefined()
  })

  it('refreshes a derived index after either source changes', () => {
    const signed = collection([{ id: 'signed', state: 'done' }])
    const drafts = collection([{ id: 'draft', state: 'open' }])
    const docs = collection([], {
      relations: { signed, drafts },
      derive: ({ signed, drafts }) => [...signed, ...drafts],
      cacheBy: { state: {} },
    })
    const open = docs.getBy('state', 'open')

    expect(open.rows).toEqual(drafts.rows)
    signed.update('signed', { state: 'open' })
    expect(open.rows.map(({ _id }) => _id)).toEqual(['signed', 'draft'])
    drafts.clear()
    expect(open.rows.map(({ _id }) => _id)).toEqual(['signed'])
  })
})

it('keeps the latest load and rejects a snapshot that races with a local edit', async () => {
  type Row = {
    id: string
    value: number
  }

  const loads = new Map<number, (rows: Row[]) => void>()
  const records = collection([{ id: 'a', value: 0 }], {
    load: (ticket: number) =>
      new Promise<Row[]>((resolve) => {
        loads.set(ticket, resolve)
      }),
  })
  const first = records.load(1)
  const second = records.load(2)

  loads.get(2)?.([{ id: 'a', value: 2 }])
  await second
  loads.get(1)?.([{ id: 'a', value: 1 }])
  await first
  expect(records.require('a').value).toBe(2)

  const third = records.load(3)

  records.update('a', { value: 4 })
  loads.get(3)?.([{ id: 'a', value: 3 }])
  await expect(third).rejects.toThrow('Collection changed during load')
  expect(records.require('a').value).toBe(4)
})

it('supports direct construction, subclassing, and factory shortcuts', () => {
  class Products extends Collection<{
    id: string
    price: number
  }> {
    get subtotal() {
      return this.rows.reduce((total, { price }) => total + price, 0)
    }
  }

  const input = { id: 'a', price: 1 }
  const products = new Products([input])
  const definition = {
    get label() {
      return 'product'
    },
  }
  const enhanced = collection([{ id: 'b' }], {
    entity: () => definition,
  })

  expect(enhanced).toBeInstanceOf(Collection)
  expect(enhanced.require('b').label).toBe('product')
  expect(products.update('a', { price: 2 })).toBe(input)
  expect(products.subtotal).toBe(2)
  expect(products.rollback('a')).toBe(input)
  expect(products.subtotal).toBe(1)
})

describe('standalone entity', () => {
  it('preserves data identity, lazy descriptors, receiver and external reads', () => {
    const source = { count: 10 }
    const token = Symbol('token')
    const row = { label: 'inventory' }
    let reads = 0
    const inventory = entity(row, ({ row }) => ({
      get count() {
        reads += 1
        return source.count
      },
      set count(value: number) {
        source.count = value
      },
      [token]: 'inventory',
      readCount() {
        return `${this.label}:${this.count}`
      },
      get caption() {
        return row.label
      },
    }))
    const current = inventory._current

    expect(inventory).toBe(row)
    expect(reads).toBe(0)
    expect(inventory.readCount()).toBe('inventory:10')
    inventory.count = 20
    expect(source.count).toBe(20)
    source.count = 30
    expect(inventory.count).toBe(30)
    expect(inventory[token]).toBe('inventory')
    expect(inventory.caption).toBe('inventory')
    expect(Object.keys(inventory)).toEqual(['label'])
    expect(JSON.parse(JSON.stringify(inventory))).toEqual({ label: 'inventory' })
    expect(current).toEqual({ label: 'inventory' })
    expect(inventory._raw).toEqual(current)
    expect(inventory._previous).toBeUndefined()
    Reflect.set(current, 'label', 'copy')
    expect(inventory.label).toBe('inventory')
    expect(inventory.belongsTo({ label: 'inventory' })).toBe(true)
    expect(inventory.normalize({ count: 'count' })).toEqual({ count: 30 })
  })

  it('normalizes live nested entities without including behavior in snapshots', () => {
    const source = { count: 10 }
    const inventory = entity({}, () => ({
      get count() {
        return source.count
      },
    }))
    const records = collection([{ id: 'a', inventory: [] }], {
      entity: () => ({ effectiveInventory: inventory }),
    })

    expect(records.normalize('id', { count: 'effectiveInventory.count' }).a.count).toBe(10)
    expect(records.normalize('id', { inventory: 'effectiveInventory' }).a.inventory).toBe(inventory)
    source.count = 20
    expect(records.normalize('id', { count: 'effectiveInventory.count' }).a.count).toBe(20)
    expect(records.require('a')._current).toEqual({ id: 'a', inventory: [] })
  })

  it('shares standalone state with the collection and preserves class receivers', () => {
    class Product {
      #offset = 1

      constructor(
        public id: string,
        public count: number
      ) {}

      get total() {
        return this.count + this.#offset
      }
    }

    const row = new Product('a', 1)
    const product = entity(row, ({ row, _raw }) => ({
      get label() {
        return `${row.count}:${_raw.count}`
      },
    }))
    const records = collection([product], { cacheBy: { count: { unique: true } } })
    const other = collection<typeof product>([])

    expect(records.require('a')).toBe(product)
    expect(product).toBeInstanceOf(Product)
    expect(product.total).toBe(2)
    expect(() => other.add(product)).toThrow('another collection')
    records.update('a', { count: 3 })
    expect(product.total).toBe(4)
    expect(product.label).toBe('3:1')
    expect(product._current).toEqual({ id: 'a', count: 3 })
    expect(records.getBy('count', 3)).toBe(product)
    expect(records.rollback('a')).toBe(product)
    expect(product.label).toBe('1:1')
    records.remove('a')
    expect(records.add(product)).toBe(product)
  })

  it('keeps standalone state intact when collection attachment fails', () => {
    const product = entity({ id: 'a', code: 'taken' }, ({ row }) => ({
      get label() {
        return row.code
      },
    }))
    let calls = 0
    const records = collection([{ id: 'b', code: 'taken' }], {
      cacheBy: { code: { unique: true } },
      entity: () => {
        calls += 1

        return {}
      },
    })

    expect(() => records.add(product)).toThrow('Duplicate index key')
    expect(product).not.toHaveProperty('_id')
    expect(product._current).toEqual({ id: 'a', code: 'taken' })
    expect(product.label).toBe('taken')
    expect(calls).toBe(1)
    records.remove('b')
    expect(records.add(product)).toBe(product)
    expect(calls).toBe(1)
    expect(records.snapshot().a).toEqual({ id: 'a', code: 'taken', _id: 'a' })
    records.update('a', { code: 'free' })
    expect(product.label).toBe('free')
    expect(product._previous).toEqual({ id: 'a', code: 'taken' })
  })

  it('rejects behavior and metadata collisions before attaching anything', () => {
    const row = { inventory: [] }
    const factory = () => ({
      get label() {
        return 'item'
      },
    })
    const first = collection([{ id: 'a' }], {
      entity: factory,
    })
    const second = collection([{ id: 'b' }], {
      entity: factory,
    })
    const standalone = entity({ id: 'c' }, factory)

    expect(first.require('a').label).toBe('item')
    expect(second.require('b').label).toBe('item')
    expect(standalone.label).toBe('item')
    expect(() =>
      entity(row, () => ({
        get inventory() {
          return []
        },
      }))
    ).toThrow('conflicts with property inventory')
    expect(row).not.toHaveProperty('_current')
    expect(() => entity({}, () => ({ _current: {} }))).toThrow('conflicts with property _current')
    expect(() => entity({}, () => ({ _id: 'override' }))).toThrow('conflicts with property _id')
    expect(() => entity({ _current: {} })).toThrow('metadata conflicts')
    expect(() => entity(standalone)).toThrow('already initialized')
    expect(entity({ descriptors: 'data', prepare: 'data' }).descriptors).toBe('data')
  })

  it('creates behavior once per added row and keeps nested reads live through replacement and rollback', () => {
    type Row = {
      id: number
      inventory: {
        count: number
      }[]
    }

    let calls = 0
    const records = collection([] as Row[], {
      entity: ({ row }) => {
        const effectiveInventory = {
          get count() {
            return row.inventory.reduce((total, { count }) => total + count, 0)
          },
          get items() {
            return row.inventory
          },
        }
        calls += 1
        return { effectiveInventory }
      },
    })
    const first = records.add({ id: 1, inventory: [{ count: 2 }] })
    const second = records.add({ id: 2, inventory: [] })
    const { effectiveInventory, _id } = first

    expect(calls).toBe(2)
    expect(first._id).not.toBe('1')
    expect(second.effectiveInventory).not.toBe(effectiveInventory)
    records.update(_id, 'inventory[0].count', 3)
    expect(effectiveInventory.count).toBe(3)
    records.rollback(_id)
    expect(effectiveInventory.count).toBe(2)
    records.set([Object.assign({ id: 1, inventory: [{ count: 5 }] }, { _id })])
    expect(records.require(_id).effectiveInventory).toBe(effectiveInventory)
    expect(effectiveInventory.count).toBe(5)
    expect(first._previous).toBeUndefined()
    expect(calls).toBe(2)
  })
})
