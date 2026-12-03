import { collection, entity } from '../src'

const behavior = () => ({
  get label() {
    return 'Tools'
  },
  setLabel(label: string) {
    return label.length
  },
})
const readLabel = ({ label, setLabel }: ReturnType<typeof behavior>) => setLabel(label)

readLabel(collection([{ id: 'tools' }], behavior).require('tools')).toFixed()

const categories = collection([{ id: 'tools', name: 'Tools' }])
const rows = [{ sku: 'drill', details: { category: { id: 'tools' }, brand: 'Makita' } }]
const products = collection(
  rows,
  ({ row, meta, relations }) => ({
    get caption() {
      return meta.label.toUpperCase()
    },
    get category() {
      return relations.categories.get(row.details.category.id)
    },
  }),
  {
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
  }
)

products.limit().toFixed()
products.ids[0].toUpperCase()
products.normalize('sku', { caption: 'caption', sku: 'sku' })
products.require('drill').normalize({ caption: 'caption' })
products.meta.label.toUpperCase()
products.require('drill').caption.toUpperCase()
products.getBy('sku', 'drill')?.category?.name.toUpperCase()
products.getBy('details.category.id', 'tools').findBy('details.brand', 'Makita')
products.getBy('brand', 'Makita')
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
const nested = collection([{ id: 'nested' }], () => ({ details: standalone }))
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
