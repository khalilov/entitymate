import { collection } from '../src'

const objects = collection([{ id: 'a', meta: { status: 'composed' } }], {
  cacheBy: { id: { unique: true }, 'meta.status': {} },
  config: { limit: 10 },
  meta: { prefix: 'Object' },
  relations: { owners: collection([{ id: 'owner', name: 'Owner' }]) },
  load: async (scope: string) => [{ id: scope, meta: { status: 'composed' } }],
  getters: {
    restricted() {
      return this.filterBy('meta.status', 'composed')
    },
    active() {
      return this.rows.filter((item) => item.isActive)
    },
    firstActive() {
      return this.active[0]
    },
    hasRestricted() {
      return this.restricted.total > 0
    },
  },
  methods: {
    releaseAll() {
      this.each((item) => {
        item.release()
        // @ts-expect-error Collection methods see real behavior, not any.
        item.unknownMethod()
      })
    },
    hasStatus(status: string) {
      return this.getBy('meta.status', status).total > 0
    },
  },
  entity: ({ row, relations, meta }) => ({
    get isActive(): boolean {
      return row.meta.status === 'active'
    },
    get isRestricted(): boolean {
      return this.collection.restricted.ids.includes(row.id)
    },
    get ownerLabel() {
      return `${meta.prefix}: ${relations.owners.require('owner').name}`
    },
    release() {
      this.set('meta.status', 'active')
    },
    releasePeers() {
      this.collection.releaseAll()
    },
    checkErrors() {
      this.collection.restricted.rows[0].release()
      this.collection.config.limit.toFixed()
      this.collection.meta.prefix.toUpperCase()
      this.collection.relations.owners.require('owner').name.toUpperCase()
      this.collection.load('scope')
      // @ts-expect-error Unknown collection getter.
      this.collection.unknownGetter
      // @ts-expect-error Invalid custom method argument.
      this.collection.hasStatus(1)
      // @ts-expect-error Unique indexes do not return Views.
      this.collection.getBy('id', row.id)?.ids
      // @ts-expect-error Index value stays typed.
      this.collection.getBy('meta.status', 1)
      // @ts-expect-error Unknown index.
      this.collection.getBy('unknown', 'composed')
      // @ts-expect-error Config stays typed.
      this.collection.config.limit.toUpperCase()
      // @ts-expect-error Load arguments stay typed.
      this.collection.load(1)
      // @ts-expect-error Entity mutations preserve value types.
      this.set('meta.status', 1)
    },
  }),
})

const active: boolean = objects.restricted.rows[0].isActive
const restricted: boolean = objects.firstActive.isRestricted
const label: string = objects.restricted.rows[0].ownerLabel
objects.require('a').releasePeers()
objects.restricted.rows[0].release()
// @ts-expect-error View items are typed, not any.
objects.restricted.rows[0].unknown
// @ts-expect-error Getter results are typed, not any.
const wrong: string = objects.firstActive.isActive
// @ts-expect-error IDs stay strings.
const wrongId: number = objects.restricted.ids[0]
// @ts-expect-error Getters are readonly values, not functions.
objects.restricted()
// @ts-expect-error Unknown collection method.
objects.unknown()
void [active, restricted, label, wrong, wrongId]

const selected = objects.restricted.sortBy('meta.status', 'asc').filterBy({ id: 'a' })
selected.restricted.matchBy({ 'meta.status': /^composed$/ }).rows[0].release()
selected.meta.prefix.toUpperCase()
selected.findBy({ id: 'a', 'meta.status': 'composed' })?.release()
// @ts-expect-error Selection getter results preserve their element type.
selected.restricted.rows[0].unknown
// @ts-expect-error Views expose read operations.
selected.remove('a')
// @ts-expect-error Sort directions are constrained.
selected.sortBy({ id: 'descending' })
// @ts-expect-error Match criteria are regular expressions.
selected.matchBy({ id: 'a' })

const onlyGetters = collection([{ id: 'a' }], {
  getters: {
    count() {
      return this.total
    },
  },
})
onlyGetters.count.toFixed()
// @ts-expect-error Getter definitions must be functions.
collection([], { getters: { invalid: 1 } })
// @ts-expect-error Behavior belongs in definition.entity.
collection([{ id: 'legacy' }], () => ({}))
// @ts-expect-error The three-argument collection signature is removed.
collection([], undefined, {})
// @ts-expect-error Methods are an object, not a factory.
collection([], { methods: () => ({}) })
