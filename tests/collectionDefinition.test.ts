import { describe, expect, it } from 'vitest'
import { collection, entity } from '../src'

describe('collection definition', () => {
  it('keeps selection chains live and evaluates custom getters against the selected rows', () => {
    const objects = collection(
      [
        { id: 'b', group: 'crew', meta: { rank: 1, label: 'Scout B' }, deleted: false },
        { id: 'a', group: 'crew', meta: { rank: 1, label: 'Scout A' }, deleted: true },
        { id: 'c', group: 'other', meta: { rank: 0, label: 'Pilot' }, deleted: false },
      ],
      {
        cacheBy: { group: {} },
        meta: { prefix: 'Scout' },
        getters: {
          sorted() {
            return this.sortBy({ 'meta.rank': 'asc', id: 'asc' })
          },
          label() {
            return `${this.meta.prefix}: ${this.ids.join(',')}`
          },
        },
        entity: ({ row }) => ({
          get label() {
            return row.meta.label
          },
        }),
      }
    )
    const crew = objects.getBy('group', 'crew')
    const residents = crew.sorted.sortBy('id', 'desc').filterBy({ deleted: false, group: 'crew' })
    const scouts = crew.matchBy({ label: /^Scout/g, id: /^[ab]$/ }).filter(({ meta }) => meta.rank === 1)

    expect(objects.sorted.ids).toEqual(['c', 'a', 'b'])
    expect(crew.sorted.ids).toEqual(['a', 'b'])
    expect(residents.label).toBe('Scout: b')
    expect(residents.sorted.ids).toEqual(['b'])
    expect(residents.findBy({ 'meta.rank': 1, deleted: false })).toBe(objects.require('b'))
    expect(residents.rows[0].collection).toBe(objects)
    expect(scouts.ids).toEqual(['b', 'a'])
    expect(crew.findBy({})).toBeUndefined()
    expect(crew.filterBy({}).ids).toEqual([])
    expect(crew.matchBy({}).ids).toEqual([])

    objects.require('a').set('deleted', false)
    expect(residents.ids).toEqual(['b', 'a'])
    expect(residents.sorted.ids).toEqual(['a', 'b'])
  })

  it('installs descriptors on the same collection before entity factories and keeps Views live', () => {
    const row = { id: 'a', meta: { status: 'composed' } }
    const entityOwners: unknown[] = []
    let getterCalls = 0
    const objects = collection([row], {
      getters: {
        restricted() {
          getterCalls += 1
          return this.filterBy('meta.status', 'composed')
        },
      },
      cacheBy: { 'meta.status': {} },
      methods: {
        hasStatus(status: string) {
          return this.getBy('meta.status', status).total > 0
        },
      },
      entity: ({ row, collection }) => {
        entityOwners.push(collection)
        expect(Object.getOwnPropertyDescriptor(collection, 'hasStatus')?.value).toBeTypeOf('function')

        return {
          get isRestricted(): boolean {
            return this.collection.restricted.ids.includes(row.id)
          },
          release() {
            this.update({ meta: { status: 'free' } })
          },
        }
      },
    })

    const callsBeforeReading = getterCalls
    const view = objects.restricted
    const item = objects.require('a')
    expect(entityOwners).toHaveLength(1)
    expect(entityOwners[0]).toBe(objects)
    expect(callsBeforeReading).toBe(0)
    expect(objects.require('a')).toBe(row)
    expect(Object.getOwnPropertyDescriptor(objects, 'restricted')?.get).toBeTypeOf('function')

    expect(view.ids).toEqual(['a'])
    expect(item.isRestricted).toBe(true)
    item.release()
    expect(view.ids).toEqual([])
    expect(item.isRestricted).toBe(false)
    expect(objects.hasStatus('free')).toBe(true)
    objects.rollback('a')
    expect(view.ids).toEqual(['a'])
    expect(item.isRestricted).toBe(true)
    objects.add({ id: 'b', meta: { status: 'composed' } })
    expect(view.ids).toEqual(['a', 'b'])
    expect(entityOwners).toHaveLength(2)
    expect(entityOwners[1]).toBe(objects)
  })
  it('supports empty definitions, getters-only and entity-only collections', () => {
    const plain = collection([{ id: 'a' }], {})
    const gettersOnly = collection([{ id: 'b' }], {
      getters: {
        count() {
          return this.total
        },
      },
    })
    const entityOnly = collection([{ id: 'c' }], {
      entity: ({ row }) => ({
        get label() {
          return row.id.toUpperCase()
        },
      }),
    })

    expect(plain.require('a').id).toBe('a')
    expect(gettersOnly.count).toBe(1)
    expect(entityOnly.require('c').label).toBe('C')
    expect(collection([], { methods: {} }).total).toBe(0)
  })

  it('preserves loaders, relations, config, metadata and methods across replacement', async () => {
    const owners = collection([{ id: 'owner', name: 'Owner' }])
    const meta = { prefix: 'Object' }
    const objects = collection(
      [] as {
        id: string
        ownerId: string
      }[],
      {
        getters: {
          caption() {
            return `${this.meta.prefix}: ${this.config.limit}`
          },
        },
        config: { limit: 10 },
        meta,
        relations: { owners },
        load: async (id: string) => [{ id, ownerId: 'owner' }],
        entity: ({ row, relations, meta }) => ({
          get label() {
            return `${this.collection.caption}: ${meta.prefix}: ${relations.owners.require(row.ownerId).name}`
          },
        }),
      }
    )

    const [item] = await objects.load('a')

    expect(objects.meta).toBe(meta)
    expect(objects.relations.owners).toBe(owners)
    expect(item.label).toBe('Object: 10: Object: Owner')
    objects.set([{ id: 'a', ownerId: 'owner' }])
    expect(objects.require('a')).toBe(item)
    meta.prefix = 'New'
    expect(item.label).toBe('New: 10: New: Owner')
  })

  it('keeps behavior overrides, standalone identity and method collision checks', () => {
    let entityCalls = 0
    const standalone = entity({ id: 'a' }, () => ({ label: 'standalone' }))
    const objects = collection([standalone], {
      getters: {
        firstId() {
          return this.ids[0]
        },
      },
      entity: () => {
        entityCalls += 1

        return {}
      },
    })
    const custom = collection([{ id: 'b' }], {
      entity: () => ({ belongsTo: (value: string) => value === 'custom' }),
    })

    expect(objects.require('a')).toBe(standalone)
    expect(objects.require('a').label).toBe('standalone')
    expect(objects.firstId).toBe('a')
    expect(entityCalls).toBe(0)
    expect(custom.require('b').belongsTo('custom')).toBe(true)
    expect(() => collection([], { methods: { total: 1 } })).toThrow('Collection method conflicts with property total')
  })

  it('infers both directions with getters and the entity owner, keeping Views live', async () => {
    const symbol = Symbol('count')
    let getterCalls = 0
    const objects = collection([{ id: 'a', meta: { status: 'composed' } }], {
      cacheBy: { 'meta.status': {} },
      load: async (id: string) => [{ id, meta: { status: 'composed' } }],
      getters: {
        restricted() {
          getterCalls += 1

          return this.filterBy('meta.status', 'composed')
        },
        active() {
          return this.rows.filter((item) => item.isActive)
        },
        firstActive() {
          return this.active[0]
        },
        [symbol]() {
          return this.total
        },
      },
      methods: {
        releaseAll() {
          this.each((item) => item.release())
        },
      },
      entity: ({ row, collection }) => {
        expect(Object.getOwnPropertyDescriptor(collection, 'restricted')?.get).toBeTypeOf('function')

        return {
          get isActive(): boolean {
            return row.meta.status === 'active'
          },
          get isRestricted(): boolean {
            return this.collection.restricted.ids.includes(row.id)
          },
          release() {
            this.set('meta.status', 'active')
          },
          releasePeers() {
            this.collection.releaseAll()
          },
        }
      },
    })
    const callsBeforeReading = getterCalls
    const view = objects.restricted
    const item = objects.require('a')

    expect(callsBeforeReading).toBe(0)
    expect(item.collection).toBe(objects)
    expect(view.rows[0]).toBe(item)
    expect(view.rows[0].isRestricted).toBe(true)
    expect(objects[symbol]).toBe(1)
    expect(Object.getOwnPropertyDescriptor(objects, 'restricted')?.set).toBeUndefined()
    expect(Object.keys(objects)).not.toContain('restricted')
    expect(Object.keys(item)).not.toContain('collection')
    expect(item._current).toEqual({ id: 'a', meta: { status: 'composed' } })

    item.releasePeers()
    expect(view.ids).toEqual([])
    expect(item.isRestricted).toBe(false)
    expect(objects.firstActive).toBe(item)
    objects.rollback('a')
    expect(view.ids).toEqual(['a'])
    expect(item.isRestricted).toBe(true)
    objects.set([{ id: 'a', meta: { status: 'active' } }])
    expect(objects.require('a')).toBe(item)
    expect(item.collection).toBe(objects)
    expect(view.ids).toEqual([])

    const [loaded] = await objects.load('b')

    expect(loaded.collection).toBe(objects)
    expect(loaded.isRestricted).toBe(true)
    expect(view.rows[0]).toBe(loaded)
  })

  it('rejects getter collisions with built-ins and custom methods', () => {
    expect(() =>
      collection([], {
        getters: {
          total() {
            return 1
          },
        },
      })
    ).toThrow('conflicts')
    expect(() =>
      collection([], {
        getters: {
          duplicate() {
            return 1
          },
        },
        methods: {
          duplicate() {
            return 2
          },
        },
      })
    ).toThrow('conflicts')
  })
})
