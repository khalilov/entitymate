import { collection } from '../src'

export const gameObjects = collection([{ id: 'a', meta: { status: 'composed' } }], {
  getters: {
    restricted() {
      return this.filterBy('meta.status', 'composed')
    },
  },
  cacheBy: { id: { unique: true }, 'meta.status': {} },
  config: { limit: 10 },
  meta: { prefix: 'Object' },
  relations: { owners: collection([{ id: 'owner', name: 'Owner' }]) },
  load: async (scope: string) => [{ id: scope, meta: { status: 'composed' } }],
  methods: {
    hasStatus(status: string) {
      return this.getBy('meta.status', status).total > 0
    },
  },
  entity: ({ row, collection, relations, meta }) => ({
    get isRestricted(): boolean {
      return this.collection.restricted.ids.includes(row.id)
    },
    hasStatus(): boolean {
      return this.collection.hasStatus(row.meta.status)
    },
    get ownerLabel() {
      return `${meta.prefix}: ${relations.owners.require('owner').name}`
    },
    checkErrors() {
      collection.config.limit.toFixed()
      collection.getBy('id', row.id)?.id.toUpperCase()
      collection.getBy('meta.status', row.meta.status).ids.includes(row.id)
      this.set('meta.status', 'free')
      // @ts-expect-error Entity mutation paths preserve value types.
      this.set('meta.status', 1)
      // @ts-expect-error Unique indexes return one item, not a group.
      collection.getBy('id', row.id)?.ids
      collection.meta.prefix.toUpperCase()
      collection.relations.owners.require('owner').name.toUpperCase()
      collection.load('scope')
      // @ts-expect-error Load arguments stay typed.
      collection.load(1)
      // @ts-expect-error Config stays typed.
      collection.config.limit.toUpperCase()
      // @ts-expect-error Unknown collection getter.
      this.collection.unknownGetter
      // @ts-expect-error Invalid custom method argument.
      this.collection.hasStatus(1)
      // @ts-expect-error Invalid index value.
      collection.getBy('meta.status', 1)
      // @ts-expect-error Unknown index.
      collection.getBy('unknownIndex', 'composed')
    },
  }),
})

const result: boolean = gameObjects.require('a').isRestricted
const method: boolean = gameObjects.require('a').hasStatus()
const ids: readonly string[] = gameObjects.restricted.ids
// @ts-expect-error Result getter is boolean, not any.
const wrongResult: string = gameObjects.require('a').isRestricted
// @ts-expect-error Custom method return is boolean, not any.
const wrongMethod: string = gameObjects.hasStatus('composed')
// @ts-expect-error View IDs are strings, not any.
const wrongId: number = gameObjects.restricted.ids[0]
void [result, method, ids, wrongResult, wrongMethod, wrongId]

const ownerLabel: string = gameObjects.require('a').ownerLabel
// Native Views retain entity behavior.
gameObjects.restricted.rows[0].isRestricted
void ownerLabel

const plain = collection([{ id: 'plain' }], {})
const gettersOnly = collection([{ id: 'methods' }], {
  getters: {
    count() {
      return this.total
    },
  },
})
const entityOnly = collection([{ id: 'entity' }], {
  entity: ({ row }) => ({
    get label() {
      return row.id
    },
  }),
})
plain.require('plain').id.toUpperCase()
gettersOnly.count.toFixed()
entityOnly.require('entity').label.toUpperCase()
