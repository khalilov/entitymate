import { describe, expect, it } from 'vitest'
import { collection, entity } from '../src'

describe('collection definition', () => {
  it('installs descriptors on the same collection before entity factories and keeps Views live', () => {
    const row = { id: 'a', meta: { status: 'composed' } }
    const entityOwners: unknown[] = []
    let methodsOwner: unknown
    let methodsCalls = 0
    let getterCalls = 0
    const objects = collection([row], {
      cacheBy: { 'meta.status': {} },
      methods: (collection) => {
        methodsOwner = collection
        methodsCalls += 1

        return {
          get restricted() {
            getterCalls += 1

            return collection.getBy('meta.status', 'composed')
          },
          hasStatus(status: string) {
            return collection.getBy('meta.status', status).total > 0
          },
        }
      },
      entity: ({ row, collection }) => {
        entityOwners.push(collection)
        expect(typeof collection.hasStatus).toBe('function')

        return {
          get isRestricted() {
            return collection.restricted.ids.includes(row.id)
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

    expect(methodsOwner).toBe(objects)
    expect(entityOwners).toHaveLength(1)
    expect(entityOwners[0]).toBe(objects)
    expect(methodsCalls).toBe(1)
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
    expect(methodsCalls).toBe(1)
  })

  it('supports empty definitions, methods-only and entity-only collections', () => {
    const plain = collection([{ id: 'a' }], {})
    const methodsOnly = collection([{ id: 'b' }], {
      methods: (collection) => ({
        get count() {
          return collection.total
        },
      }),
    })
    const entityOnly = collection([{ id: 'c' }], {
      entity: ({ row }) => ({
        get label() {
          return row.id.toUpperCase()
        },
      }),
    })

    expect(plain.require('a').id).toBe('a')
    expect(methodsOnly.count).toBe(1)
    expect(entityOnly.require('c').label).toBe('C')
    expect(collection([], { methods: () => ({}) }).total).toBe(0)
  })

  it('preserves loaders, relations, config, metadata and methods across replacement', async () => {
    const owners = collection([{ id: 'owner', name: 'Owner' }])
    const meta = { prefix: 'Object' }
    const objects = collection([] as { id: string; ownerId: string }[], {
      config: { limit: 10 },
      meta,
      relations: { owners },
      load: async (id: string) => [{ id, ownerId: 'owner' }],
      methods: (collection) => ({
        get caption() {
          return `${collection.meta.prefix}: ${collection.config.limit}`
        },
      }),
      entity: ({ row, collection, relations, meta }) => ({
        get label() {
          return `${collection.caption}: ${meta.prefix}: ${relations.owners.require(row.ownerId).name}`
        },
      }),
    })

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
      methods: (collection) => ({
        get firstId() {
          return collection.ids[0]
        },
      }),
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
    expect(() => collection([], { methods: () => ({ total: 1 }) })).toThrow(
      'Collection method conflicts with property total'
    )
  })
})
