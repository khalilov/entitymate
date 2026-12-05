# Entitymate

Entitymate keeps an ordered collection of JavaScript objects in memory. Look up records by stable ID, index nested
fields, and update a record in place so existing references keep working. It accepts plain objects and class instances,
with TypeScript declarations and ESM and CommonJS builds.

> 🤖 Coding agent? Load the [Entitymate skill](skills/entitymate/SKILL.md). For exact behavior and edge cases, see
> the [specification](SPEC.md).

## Install

```sh
npm install entitymate
```

## Quick start

```ts
import { collection } from 'entitymate'

const drill = { id: 'drill', sku: 'ABC-123', details: { categoryId: 'tools', brand: 'Makita' } }
const products = collection([drill], undefined, {
  cacheBy: {
    sku: { unique: true },
    'details.categoryId': {},
  },
})

const product = products.require('drill') // The original drill object
const tools = products.getBy('details.categoryId', 'tools')

products.getBy('sku', 'ABC-123') // The drill, or undefined if the SKU is absent
tools.findBy('details.brand', 'Makita') // The first match within the tools group

products.update(product._id, { details: { ...product.details, categoryId: 'garden' } })
tools.total // 0
products.rollback(product._id)
tools.total // 1
```

The collection uses a supplied string `_id`, falls back to a string `id`, then generates an ID with Nano ID. It
sets `_id` on the original object. Save it alongside `_current` if you need the same key after a restart.

## Index and search

| Operation                                 | Result                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `get(id)` / `require(id)`                 | One record by `_id`. `get` returns `undefined` on a miss, while `require` throws.          |
| `getBy(key, value)` on a unique index     | One record or `undefined`.                                                                 |
| `getBy(key, value)` on a grouped index    | A live, read-only view in collection order, including an empty view on a miss.             |
| `find(predicate)` / `findBy(path, value)` | The first match in a collection or group.                                                  |
| `each((item, id, index) => …)`            | Visits each live entity with its `_id` and zero-based position in the collection or group. |
| `map((item, id, index) => …)`             | An array of callback results in collection or group order.                                 |
| `sort(compare)`                           | A new array of live entities in comparator order.                                          |
| `ids`                                     | A frozen array of `_id` values in collection or group order.                               |
| `normalize(path, mapping)`                | A dictionary of `extract` projections keyed by the string value at `path`.                 |
| `matchBy(path, regexp)`                   | All records whose string field matches the expression.                                     |

Pass `{ sortBy: [['createdAt', 'asc'], ['name', 'desc']] }` to `map` or `each` to order the traversal by item fields.
The callback index follows that order.

Pass `{ cache: "labels", deps: [locale] }` to `map` or `sort` to reuse a frozen result array until rows or dependencies
change. Keep the cache key unique to that computation within the view.

Use a property path such as `details.categoryId` or `items[0].sku` to index a nested field. Use a named selector when
the key comes from several fields. Pass the function directly for a grouped index or use `{ select, unique: true }` for
a unique one. Unique indexes reject conflicts, while grouped indexes keep every matching record.

## Change records and undo

Use `item.belongsTo({ userId, 'meta.colonyId': colonyId })` to test several fields on a live record. Every path must
match by strict equality by default (`strict: true`); pass `{ strict: false }` to match at least one criterion.
`ignore` filters the supplied criterion values before matching: `true` skips `null` and `undefined`, an array skips
only its listed values, and `false`, omitted, or `[]` skips nothing. Empty criteria, including after filtering,
always return `false`. Paths that resolve to `undefined` never match, preserving calls without options.
The contract is identical for standalone entities and collection items; custom behavior takes precedence.

```typescript
item.belongsTo({ userId, 'meta.colonyId': colonyId }, { strict: false, ignore: true })
item.belongsTo({ userId, 'meta.colonyId': colonyId }, { ignore: [undefined] })
```

`add` appends a new record. `upsert` updates the record with the same `_id` in place or appends it. `set` replaces the
membership and order while retaining matching instances. Use `reorder(ids)` with every current `_id` exactly once to
change only the order. Group views follow the new order and rollback history stays available. `remove` removes one
record and `clear` empties the collection.

`update` applies a shallow patch and updates the indexes. `rollback` undoes one successful update or upsert. Both keep
the instance alive. The record exposes three snapshots:

- `_raw` holds the data captured when the entity was created (on insertion for plain rows).
- `_current` holds the current data.
- `_previous` holds the data before the last undoable change, if there is one.

For persistence, project the data as `{ ...product._current, _id: product._id }`. Use entity or collection operations to edit
tracked fields so snapshots and indexes agree.

`snapshot()` or `snapshot([])` returns independent snapshots keyed by `_id`. Pass a non-empty ID list to copy only
matching records. `ids` returns the frozen key order, and `indexOf(id)` returns the current zero-based row position
or `-1`.

`update(id, patch)` applies a shallow patch to several fields in one operation.
Use `update(id, 'details.categoryId', 'garden')` to change a single nested field. The path form preserves siblings and
creates missing objects or arrays. Either form creates one rollback step.

## Change an entity directly

Standalone and collection entities expose the same fluent mutations:

```ts
import { entity } from 'entitymate'

const item = entity({ count: 1, meta: { label: 'old', temporary: true } })

item.set('meta.label', 'new') // Changes one path; preserves siblings.
item.update({ count: 2 }) // Shallow patch.
item.flush('meta.temporary') // Deletes a property, rather than assigning undefined.
item.set('count', 3).flush(['meta.label', 'meta.temporary']) // Returns the same entity.
```

`set(path, value)` follows collection path-update rules, including strict parent validation and typed values.
`update(patch)` applies a shallow patch. `flush(path)` accepts one string or a string array and uses Objwalk
`flush`: own properties only, missing/empty paths leave data unchanged, empty parents remain, and deleting an
array slot leaves a hole without changing its length. Sparse path arrays skip holes.

Each successful mutation records one previous snapshot, including calls whose resulting data is unchanged.
For collection members, mutations check unique indexes before applying data, refresh indexes and cached views,
and notify once. A failed operation leaves data, history, indexes and notifications unchanged. A batch `flush`
is one atomic mutation, so a later failure also discards earlier deletions. Use collection `rollback(id)` to undo it.

`set`, `update`, and `flush` are reserved member names; remove custom behavior methods with those names.
Paths cannot change reserved metadata or mutation methods. Once an entity belongs to a collection, mutations
require it to remain a member; a removed entity must be reinserted into that collection before mutation.

## Normalize records

`normalize` uses the Objwalk `extract` mapping: destination keys map to source paths or ordered fallback path lists. A
missing direct path keeps its destination key with `undefined`.

```ts
const bySku = products.normalize('sku', {
  id: 'id',
  category: 'details.categoryId',
  brand: ['details.brand', 'details.altBrand'],
})

products.require('drill').normalize({ sku: 'sku', category: 'details.categoryId' })
```

The collection result is a null-prototype dictionary keyed by the string at the path; it throws when that value is not a
string, and later records overwrite earlier ones with the same key. Values are live references, and the result is not
cached because getters can read related collections. A behavior or row property named `normalize` overrides the
built-in entity method.

## Standalone entities

`entity(data, factory?)` adds behavior to the original data object and preserves its identity and prototype.
The factory receives `{ row, _raw, _current, _previous }` and returns an ordinary object of getters, setters and methods.
Getters are not evaluated during construction. Without a factory, only built-in snapshot, projection and mutation methods are added.

```ts
import { collection, entity } from 'entitymate'

const source = { count: 10 }
const inventory = entity({ name: 'cargo' }, ({ row }) => ({
  get count() {
    return source.count
  },
  get label() {
    return `${row.name}: ${this.count}`
  },
}))
const objects = collection([{ id: 'a', inventory: [] }], () => ({ effectiveInventory: inventory }))

inventory.count // 10
objects.normalize('id', { count: 'effectiveInventory.count' })
inventory._current // { name: 'cargo' }
```

Data remains enumerable; behavior and metadata are non-enumerable in both standalone and collection entities.
Use `normalize` to project computed values and `_current` for saved data. Behavior cannot shadow data or reserved
metadata. `this` in a behavior method or getter is the original data object. Arrow functions keep lexical `this`.

A standalone entity can join a collection with `collection([item])` or `items.add(item)`. Its state and behavior are
reused, and its `_id` is assigned on insertion. The collection factory is skipped for an already-created entity.
Use entity `set`, `update`, and `flush` before or after insertion; attached mutations go through the owning
collection. Rollback remains a collection operation.
An entity belongs to one collection; removal permits reinsertion into that same collection.

A nested computed object can also be an ordinary object with getters. It reads its owner's live data through a
closure and has no separate history. Route changes through the collection that owns the data. A getter should read
`row.inventory` each time rather than capture an array that an update can replace. Do not put domain entities or
resources into saved row fields; keep them in behavior.

## Add behavior and relations

Use the object form to let entity behavior read custom methods and getters of its own collection:

```ts
import { collection } from 'entitymate'

const gameObjects = collection([{ id: 'a', meta: { status: 'composed' } }], {
  cacheBy: {
    'meta.status': {},
  },
  methods: (collection) => ({
    get restricted() {
      return collection.getBy('meta.status', 'composed')
    },
  }),
  entity: ({ row, collection }) => ({
    get isRestricted() {
      return collection.restricted.ids.includes(row.id)
    },
  }),
})

const restricted = gameObjects.restricted

gameObjects.require('a').isRestricted // true
gameObjects.update('a', { meta: { status: 'free' } })
restricted.ids // []: a native, live View
gameObjects.require('a').isRestricted // false

type GameObjects = typeof gameObjects
type GameObject = GameObjects['rows'][number]
```

No handwritten methods interface, item type, or generic arguments are needed. Declare `methods` before `entity` so
TypeScript can infer the extension first. `methods` runs once and receives the actual collection. Its returned
getters and methods are installed before entity factories run, without evaluating the getters or copying state.
Initial rows are installed afterward: read collection contents from the returned getters/methods, not eagerly
inside the methods factory.

Inference follows a directed contract: collection factories access base row data; entity behavior can access the
custom collection methods. Both factory contexts retain typed indexes, relations, config, metadata, loading and
base collection operations. They do not expose entity behavior on records returned by those operations.
For example, `gameObjects.require('a').isRestricted` is typed, but
`gameObjects.restricted.rows[0].isRestricted` is not. Custom Views contain base row types; runtime still uses the
same entities. Full mutual inference between collection methods and entity behavior is not supported by this form.
Standalone `entity(data, factory?)` is unchanged.

### Existing three-argument form

Use `collection(rows, behavior, options)` to add entity behavior. Pass `undefined` for behavior when you only need
options. `relations` supplies related collections, and `meta` supplies application metadata such as UI labels. Both are
available directly in the collection factory context and on the collection. The factory runs once per new row,
including rows inserted through `add`, `set` or `load`. Updates and matching replacements retain the behavior.
Without a factory, rows retain their data and receive only built-in metadata and methods.

```ts
import { collection } from 'entitymate'

const categories = collection([{ id: 'tools', name: 'Tools' }])
const products = collection(
  [{ id: 'drill', categoryId: 'tools' }],
  ({ row, relations, meta }) => ({
    get categoryLabel() {
      const { name } = relations.categories.get(row.categoryId) ?? {}

      return name === undefined ? undefined : `${meta.categoryPrefix}: ${name}`
    },
  }),
  { relations: { categories }, meta: { categoryPrefix: 'Category' } }
)

products.require('drill').categoryLabel // 'Category: Tools'
```

In this form, use the `options.methods` object for collection methods and getters. Use `ReturnType<typeof factory>` when a type
needs the behavior returned by a named factory. Each factory returns a plain behavior object, not an `entity()` result.

### Public model types

Infer concrete domain models from their creation function. This preserves indexes, item behavior, relations,
load arguments, config, metadata, and collection methods without repeating their contracts:

```ts
import { collection } from 'entitymate'

const createInventory = () =>
  collection([{ id: 'tool', count: 1 }], {
    cacheBy: { count: { unique: true } },
    methods: (collection) => ({
      first() {
        return collection.require(collection.ids[0])
      },
    }),
  })

type Inventory = ReturnType<typeof createInventory>
type InventoryItem = Inventory['rows'][number]
```

For separately declared object-form options, `CollectionDefinition<Row>` describes the new definition.
`CollectionOptions` and `CollectionFactory` describe the existing three-argument form. Prefer inference for ordinary
creation; import structural types only for shared consumers or explicitly declared contracts:

```ts
import {
  type CollectionContract,
  type CollectionFactory,
  type CollectionItem,
  type CollectionOptions,
  type EntityItem,
} from 'entitymate'

type Row = { id: string; count: number }
type Behavior = { readonly doubled: number }
type Inventory = CollectionContract<Row>
type InventoryItem = CollectionItem<Row, Behavior>
type StandaloneItem = EntityItem<Row, Behavior>

const behavior: CollectionFactory<Row, {}, undefined, [], Behavior> = ({ row }) => ({
  get doubled() {
    return row.count * 2
  },
})
const options: CollectionOptions<Row> = {}
```

`CollectionContract`, `CollectionDefinition`, and legacy `CollectionOptions` take parameters in factory order:
`Row, Definitions = {}, Links = {}, Config = undefined, Methods = {}, Args = [], Behavior = {}, Meta = undefined`.
The contract includes `Methods`; a bare `CollectionContract<Row>` describes a collection with no declared indexes
or custom methods. `CollectionItem<Row, Behavior = {}>` includes `_id` and tracked entity operations.
`CollectionContext<Row, Links = {}, Config = undefined, Args = [], Meta = undefined>` describes the behavior context.
`CollectionFactory` uses that same order with `Behavior = {}` before `Meta`.
Its context exposes base row data and relations; use relations for cross-record behavior.
Standalone types are `EntityItem<Row, Behavior = {}>`, `EntityContext<Row>`, and `EntityFactory<Row, Behavior = {}>`.
All are type-only exports; `collection()` returns the structural contract without private class fields.
Prefer inferred domain types; do not copy collection methods into handwritten interfaces.

### Apply a domain change with one patch

```ts
import { collection } from 'entitymate'

type Status = 'pending' | 'completed' | 'cancelled'
type Operation = { id: string; status: Status; reservedHexIds: string[] }

const rows: Operation[] = [{ id: 'build', status: 'pending', reservedHexIds: ['a1'] }]
const operations = collection(rows, () => ({
  transition(status: Exclude<Status, 'pending'>) {
    this.update({ status, reservedHexIds: [] })
  },
}))

operations.require('build').transition('completed')
operations.rollback('build') // Restores both status and reservations.
```

### Keep UI resources in behavior

A toast can store its message in the row and hold the DOM node in the behavior closure.

```ts
import { collection } from 'entitymate'

const toasts = collection([{ id: 'saved', message: 'Saved' }], ({ row }) => {
  let node: HTMLElement | undefined

  return {
    show(container: HTMLElement) {
      if (node === undefined) {
        node = document.createElement('div')
        node.textContent = row.message
        container.append(node)
      }
    },
    dismiss() {
      node?.remove()
      node = undefined
    },
  }
})

toasts.require('saved').show(document.body)
```

Snapshots cover row data. The UI owns DOM cleanup and calls `dismiss()` before removing the item.

## Load and derive collections

Pass an async `load` option when rows come from a server. Await `store.load(...args)` at the call site. Lookups stay
synchronous and read the last committed rows while loading. Use `loading`, `ready`, and `error` for load state,
and `subscribe(listener)` to observe changes. The subscription returns an unsubscribe function.

Use `derive: (relations) => rows` to combine or filter existing collections. A derived collection is read-only, keeps
the source instances, and refreshes its indexes after a source changes. Call `dispose()` when the derived collection is
no longer needed.

## Development

```sh
bun install
npm run check
npm run pack:check
```
