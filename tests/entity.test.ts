import { describe, expect, it } from 'vitest'
import { flush } from 'objwalk'
import { collection, entity } from '../src'

describe('entity mutations', () => {
  it('updates standalone data through domain methods and preserves identity and history', () => {
    const row = { count: 1, meta: { label: 'old', keep: true }, timing: { startedAt: 0, endedAt: 0 } }
    const item = entity(row, () => ({
      activate(boundary: number) {
        return this.update({ timing: { startedAt: boundary, endedAt: boundary + 10 } })
      },
    }))

    expect(item.set('meta.label', 'new')).toBe(item)
    expect(item.meta).toEqual({ label: 'new', keep: true })
    expect(item._previous).toEqual({ ...row, meta: { label: 'old', keep: true } })
    expect(item.activate(5)).toBe(item)
    expect(item.timing).toEqual({ startedAt: 5, endedAt: 15 })
    expect(item.update({ meta: { label: 'replacement', keep: false } })).toBe(row)
    expect(item._current).toEqual({
      count: 1,
      meta: { label: 'replacement', keep: false },
      timing: { startedAt: 5, endedAt: 15 },
    })
    expect(item._raw).toEqual({ count: 1, meta: { label: 'old', keep: true }, timing: { startedAt: 0, endedAt: 0 } })
    expect(Object.keys(item)).toEqual(['count', 'meta', 'timing'])
  })

  it('merges nested standalone fields and replaces arrays and explicit values', () => {
    const row: { meta: { wander: { current: number; limit: number }; path: number[]; label?: string } } = {
      meta: { wander: { current: 3, limit: 5 }, path: [1, 2], label: 'old' },
    }
    const item = entity(row)

    expect(item.update({ meta: { wander: { current: 0 }, path: [], label: undefined } }, { deep: true })).toBe(item)
    expect(item.meta).toStrictEqual({ wander: { current: 0, limit: 5 }, path: [], label: undefined })
    expect(item._previous?.meta).toEqual({ wander: { current: 3, limit: 5 }, path: [1, 2], label: 'old' })
  })

  it('matches objwalk.flush for deletion, sparse paths, missing parents and array holes', () => {
    const data = {
      meta: { value: undefined, keep: 2, empty: { remove: 1 } },
      items: [{ count: 1 }, { count: 2 }],
      nullable: null,
      scalar: 3,
    }
    const item = entity(structuredClone(data))
    const paths = ['meta.value', 'items[0]', 'meta.empty.remove', '', 'missing.deep', 'nullable.value', 'scalar.value']
    const sparse = Array<string>(2)

    sparse[1] = 'meta.keep'
    expect(item.flush(paths)).toBe(item)
    expect(item._current).toEqual(flush(structuredClone(data), paths))
    expect(Object.hasOwn(item.meta, 'value')).toBe(false)
    expect(Object.hasOwn(item.items, 0)).toBe(false)
    expect(item.items).toHaveLength(2)
    expect(item.items[1]).toEqual({ count: 2 })
    expect(item.meta.empty).toEqual({})
    expect(item).not.toHaveProperty('missing')
    expect(item._previous).toEqual(data)
    expect(item.flush(sparse)).toBe(item)
    expect(item.meta).not.toHaveProperty('keep')
    expect(item.flush([]).flush('')).toBe(item)
  })

  it('checks unique keys before applying set, update or flush and rolls back a batch deletion', () => {
    type Row = {
      id: string
      meta: {
        code?: string
        note?: string
      }
      rank: number
    }

    const rows: Row[] = [
      { id: 'a', meta: { code: 'a', note: 'keep' }, rank: 1 },
      { id: 'b', meta: {}, rank: 2 },
    ]
    const records = collection(rows, {
      cacheBy: { code: { unique: true, select: ({ meta }) => meta.code ?? 'default' } },
    })
    const item = records.require('a')
    let notifications = 0

    records.subscribe(() => {
      notifications += 1
    })
    expect(() => item.set('meta.code', 'default')).toThrow('Duplicate index key')
    expect(() => item.update({ meta: {} })).toThrow('Duplicate index key')
    expect(() => item.update({ meta: { code: 'default' }, rank: 3 }, { deep: true })).toThrow('Duplicate index key')
    expect(() => item.flush(['meta.note', 'meta.code'])).toThrow('Duplicate index key')
    expect(notifications).toBe(0)
    expect(item._previous).toBeUndefined()
    expect(item.rank).toBe(1)
    expect(item.meta).toEqual({ code: 'a', note: 'keep' })
    expect(records.getBy('code', 'a')).toBe(item)
    records.remove('b')
    notifications = 0
    expect(item.flush(['meta.note', 'meta.code'])).toBe(item)
    expect(notifications).toBe(1)
    expect(records.getBy('code', 'a')).toBeUndefined()
    expect(records.getBy('code', 'default')).toBe(item)
    expect(records.rollback('a')).toBe(item)
    expect(item.meta).toEqual({ code: 'a', note: 'keep' })
    expect(records.getBy('code', 'a')).toBe(item)
  })

  it('uses the current collection entry after reorder and replacement and invalidates cached projections', () => {
    const records = collection(
      [
        { id: 'a', count: 1 },
        { id: 'b', count: 2 },
      ],
      { cacheBy: { count: {} } }
    )
    const item = records.require('a')
    const group = records.getBy('count', 3)
    const cached = records.map(({ count }) => count, { cache: 'counts' })
    let notifications = 0

    records.reorder(['b', 'a'])
    records.set([
      { id: 'b', count: 2 },
      { id: 'a', count: 1 },
    ])
    records.subscribe(() => {
      notifications += 1
    })
    expect(item.set('count', 3)).toBe(item)
    expect(records.ids).toEqual(['b', 'a'])
    expect(group.rows).toEqual([item])
    expect(records.map(({ count }) => count, { cache: 'counts' })).toEqual([2, 3])
    expect(records.map(({ count }) => count, { cache: 'counts' })).not.toBe(cached)
    expect(notifications).toBe(1)
    expect(item.update({ count: 4 })).toBe(item)
    expect(group.total).toBe(0)
    expect(notifications).toBe(2)
  })

  it('switches standalone mutations to the collection and rejects stale removed items', () => {
    const item = entity({ id: 'a', count: 1 })

    item.set('count', 2)
    const records = collection([item], { cacheBy: { count: { unique: true } } })

    expect(item._raw.count).toBe(1)
    item.update({ count: 3 })
    expect(records.getBy('count', 3)).toBe(item)
    expect(records.rollback('a')).toBe(item)
    expect(item.count).toBe(2)
    records.remove('a')
    expect(() => item.set('count', 4)).toThrow('Missing _id')
    expect(item.count).toBe(2)
    records.add(item)
    item.set('count', 5)
    expect(records.getBy('count', 5)).toBe(item)
  })

  it('rejects invalid writes and reserved fields without changing data or history', () => {
    const item = entity({ id: 'a', count: 1, stamp: new Date(0), meta: { value: 1 } })
    const records = collection([item])

    expect(() => Reflect.apply(item.set, item, ['stamp.extra', 1])).toThrow('does not survive snapshot')
    expect(() => Reflect.apply(item.set, item, ['meta.__proto__.value', 1])).toThrow('Unsafe')
    expect(() => Reflect.apply(item.set, item, ['meta..value', 1])).toThrow('Invalid')
    expect(() => item.flush(['meta.value', '_id'])).toThrow('Reserved')
    expect(() => Reflect.apply(item.update, item, [{ _id: 'changed' }])).toThrow('Cannot change _id')
    expect(() => Reflect.apply(item.update, item, [{ _current: {} }])).toThrow('Reserved')
    expect(() => Reflect.apply(records.update, records, ['a', { collection: {} }])).toThrow('Reserved')
    expect(item.meta).toEqual({ value: 1 })
    expect(item._current).toEqual(item._raw)
    expect(item._previous).toBeUndefined()
    expect(() => entity({}, () => ({ set() {} }))).toThrow('conflicts with property set')
    expect(() =>
      collection([{ id: 'b' }], {
        entity: () => ({ update() {} }),
      })
    ).toThrow('conflicts with property update')
    expect(() => entity({ flush: 1 })).toThrow('metadata conflicts with property flush')
  })

  it('does not apply earlier deletions when a later row property cannot be deleted', () => {
    const row = { removable: 1, fixed: 2 }

    Object.defineProperty(row, 'fixed', { configurable: false })

    const item = entity(row)

    expect(() => item.flush(['removable', 'fixed'])).toThrow('Cannot remove row property fixed')
    expect(item.removable).toBe(1)
    expect(item.fixed).toBe(2)
    expect(item._previous).toBeUndefined()
  })
})
