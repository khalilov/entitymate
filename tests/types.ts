import {
  collection,
  entity,
  type CollectionContract,
  type CollectionItem,
  type CollectionContext,
  type CollectionDefinition,
  type EntityItem,
  type EntityContext,
  type EntityFactory,
} from '../src'

const behavior = () => ({
  get label() {
    return 'Tools'
  },
  setLabel(label: string) {
    return label.length
  },
})
const readLabel = ({ label, setLabel }: ReturnType<typeof behavior>) => setLabel(label)
readLabel(
  collection([{ id: 'tools' }], {
    entity: behavior,
  }).require('tools')
).toFixed()

const categories = collection([{ id: 'tools', name: 'Tools' }])
const rows = [{ sku: 'drill', details: { category: { id: 'tools' }, brand: 'Makita' } }]
const products = collection(rows, {
  cacheBy: {
    sku: { unique: true },
    'details.category.id': {},
    brand: (row) => row.details.brand,
  },
  relations: { categories },
  config: { limit: 10 },
  meta: { label: 'Products' },
  methods: {
    limit() {
      return this.config.limit
    },
  },
  entity: ({ row, meta, relations }) => ({
    get caption() {
      return meta.label.toUpperCase()
    },
    get category() {
      return relations.categories.get(row.details.category.id)
    },
  }),
})

products.limit().toFixed()
products.ids[0].toUpperCase()
products.normalize('sku', { caption: 'caption', sku: 'sku' })
products.require('drill').normalize({ caption: 'caption' })
products.meta.label.toUpperCase()
products.require('drill').caption.toUpperCase()
products.getBy('sku', 'drill')?.category?.name.toUpperCase()
products.getBy('details.category.id', 'tools').findBy('details.brand', 'Makita')
products.getBy('brand', 'Makita')
products.update('drill', { details: { category: { id: 'tools' } } }, { deep: true }).caption.toUpperCase()
products
  .require('drill')
  .update({ details: { category: { id: 'tools' } } }, { deep: true })
  .caption.toUpperCase()
// @ts-expect-error Deep patches still check nested value types.
products.update('drill', { details: { category: { id: 1 } } }, { deep: true })
// @ts-expect-error Shallow patches require the full nested object.
products.require('drill').update({ details: { category: { id: 'tools' } } })
products.update('drill', 'details.category.id', 'tools')
// @ts-expect-error Category ID is a string.
products.update('drill', 'details.category.id', 1)
// @ts-expect-error Unknown property path.
products.update('drill', 'details.missing', 'tools')
products.require('drill').belongsTo({ _id: 'drill', 'details.category.id': 'tools' })
// @ts-expect-error Unknown property path.
products.require('drill').belongsTo({ 'details.missing': 'tools' })
// @ts-expect-error Category ID is a string.
products.require('drill').belongsTo({ 'details.category.id': 1 })
// @ts-expect-error Index must be declared.
products.getBy('missing', 'value')
// @ts-expect-error SKU is a string.
products.getBy('sku', 1)

// @ts-expect-error Field indexes are addressed by the declared path.
products.getBy('categoryId', 'tools')

const standalone = entity({ count: 2 }, ({ row }) => ({
  ...behavior(),
  get doubled() {
    return row.count * 2
  },
  readCount() {
    return this.count
  },
}))
standalone.label.toUpperCase()
standalone.setLabel('Tools').toFixed()
const standaloneBehavior: ReturnType<typeof behavior> = standalone
standaloneBehavior.label.toUpperCase()
const nested = collection([{ id: 'nested' }], {
  entity: () => ({ details: standalone }),
})
nested.require('nested').details.label.toUpperCase()

standalone.doubled.toFixed()
standalone.readCount().toFixed()
standalone._current.count.toFixed()
// @ts-expect-error Computed behavior is not snapshot data.
standalone._current.doubled
// @ts-expect-error Behavior is a factory, not a descriptor container.
entity({}, { count: 1 })

standalone.set('count', 3).readCount().toFixed()
standalone.update({ count: 4 }).doubled.toFixed()
standalone.flush(['count']).label.toUpperCase()
products.require('drill').set('details.category.id', 'tools').caption.toUpperCase()
products.require('drill').update({ sku: 'new' }).category?.name.toUpperCase()
products.require('drill').flush('details.brand').sku.toUpperCase()
const mutableDomain = entity({ count: 1 }, () => ({
  increment() {
    this.set('count', this.count + 1)
    this.update({ count: this.count + 1 })
    this.flush('count')
  },
}))
mutableDomain.increment()
// @ts-expect-error Count requires a number.
standalone.set('count', 'bad')
// @ts-expect-error Unknown path cannot accept a value.
standalone.set('missing', 1)
// @ts-expect-error Count requires a number.
standalone.update({ count: 'bad' })
// @ts-expect-error Computed behavior is not data.
standalone.update({ doubled: 1 })
// @ts-expect-error Category ID requires a string.
products.require('drill').set('details.category.id', 1)

const ownershipOptions: import('../src').BelongsToOptions = { strict: false, ignore: [null, undefined] }
products.require('drill').belongsTo({ sku: 'drill' }, ownershipOptions)
standalone.belongsTo({ count: 2 }, { strict: true, ignore: false })
standalone.belongsTo({ count: 2 }, { ignore: true })
standalone.belongsTo({ count: 2 }, { ignore: [] })
// @ts-expect-error Only null and undefined can be ignored.
standalone.belongsTo({ count: 2 }, { ignore: [0] })
// @ts-expect-error Strict must be boolean.
standalone.belongsTo({ count: 2 }, { strict: 'any' })
// @ts-expect-error Options preserve criterion value types.
standalone.belongsTo({ count: '2' }, ownershipOptions)
// @ts-expect-error Options preserve property path validation.
standalone.belongsTo({ missing: 2 }, ownershipOptions)
type PublicRow = {
  id: string
  count: number
}
type PublicBehavior = {
  doubled: number
  increment(): void
}
type PublicDefinitions = {
  count: {
    unique: true
  }
}
type PublicMethods = {
  first(): CollectionItem<PublicRow, PublicBehavior>
}
type PublicCollection = CollectionContract<
  PublicRow,
  PublicDefinitions,
  {},
  undefined,
  PublicMethods,
  [],
  PublicBehavior
>
const publicDefinition: CollectionDefinition<
  PublicRow,
  PublicDefinitions,
  {},
  undefined,
  PublicMethods,
  [],
  PublicBehavior
> = {
  cacheBy: { count: { unique: true } },
  methods: {
    first() {
      return this.require(this.ids[0])
    },
  },
  entity: ({ row }) => ({
    get doubled() {
      return row.count * 2
    },
    increment() {
      this.set('count', this.count + 1)
    },
  }),
}
const createPublicCollection = () => collection([{ id: 'a', count: 1 }], publicDefinition)
const publicCollection: PublicCollection = createPublicCollection()
const structuralCollection: ReturnType<typeof createPublicCollection> = {
  ...publicCollection,
  [Symbol.iterator]: () => publicCollection[Symbol.iterator](),
}
const publicItem: CollectionItem<PublicRow, PublicBehavior> = structuralCollection.first()
const basicCollection: CollectionContract<PublicRow> = collection([{ id: 'a', count: 1 }])
const inferredItem: ReturnType<typeof createPublicCollection>['rows'][number] = publicItem
publicCollection.getBy('count', 1)?.increment()
publicItem.set('count', 2).increment()
inferredItem.doubled.toFixed()
basicCollection.require('a').belongsTo({ _id: 'a' })
// @ts-expect-error Unique indexes return an item, not a group.
publicCollection.getBy('count', 1)?.rows
// @ts-expect-error Count index requires a number.
publicCollection.getBy('count', '1')
// @ts-expect-error Only declared indexes are available.
publicCollection.getBy('missing', 1)
// @ts-expect-error Private implementation fields are absent from the public result.
createPublicCollection()._entries
const readPublicContext = ({ row, collection, _id }: CollectionContext<PublicRow>) =>
  collection.require(_id).id === row.id
const readEntityContext = ({ row }: EntityContext<PublicRow>) => row.count
const standaloneFactory: EntityFactory<PublicRow> = () => ({})
const publicEntity: EntityItem<PublicRow> = entity({ id: 'a', count: 1 }, standaloneFactory)
readEntityContext({
  row: publicEntity,
  _raw: publicEntity._raw,
  _current: publicEntity._current,
  _previous: publicEntity._previous,
}).toFixed()
void readPublicContext
