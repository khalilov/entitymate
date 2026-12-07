# Entitymate

Entitymate is a TypeScript library for ordered in-memory collections of domain entities. The package must work the same way on the server and in the browser.

## Use cases

| Use case                            | Collection requirements                                                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Chunk registry                      | Unique IDs, lookup by ID and by coordinate key within a world version, loading, and record projection for the manifest. |
| Players, game objects, and sessions | Lookup by ID and stable secondary keys, ordered iteration, and predictable insertion, replacement, and removal.         |
| Client chunks and remote players    | Lookup, replacement, and removal with stable object identity. The application releases Three.js resources.              |

Movement command FIFOs, render queues, and snapshot buffers have their own ordering and lifetime rules and are outside the first release. The application owns files, sockets, GPU resources, and workflow orchestration.

## Public API

`collection(rows, definition)` accepts `cacheBy`, `relations`, `config`, `meta`, `load`, `derive`,
`getters`, `methods`, and `entity`. In the mutual form, `getters` contains zero-argument functions installed
as readonly non-enumerable accessor properties on the collection and its Views. A getter's `this` has the
current View's read operations, other getters, and the owner's `config`, `meta`, and `relations`. Collection-only
operations and custom methods are outside the getter's typed receiver. Custom `methods` use the full collection
as `this`. Both retain full item behavior. String and symbol getter keys are supported. Collisions with
built-ins or methods throw.

`entity: context => behavior` returns ordinary per-record behavior. Its contextual `this.collection`
includes collection methods, computed getter values, exact indexes, relations, config, metadata and load arguments.
The factory's `context.collection` provides exact indexed base-record operations without custom extensions;
this avoids a context-parameter inference cycle. External Item types expose the owner as `object` unless
an explicit `CollectionItem` owner parameter is supplied; full owner inference applies to contextual `this`.
No copied state, extra collection or temporary entity is created. The existing non-enumerable owner property
is used; standalone entities return `undefined` until attached. Owner metadata never enters snapshots.

Declare `getters` and `methods` before `entity` for inference. Scalar getters participating in recursive
dependencies may need explicit return annotations, such as `get isRestricted(): boolean`.
No handwritten extension interfaces, repeated behavior declarations, casts or explicit generics are needed.

Method and getter descriptors are installed before initial entities are created, without evaluating getters.
Initial rows are inserted afterward. Defer content reads to returned methods and getters; custom methods/getters
share the actual collection owner. Existing behavior identity, indexes, loading, derivation and rollback apply.

The package exports the `collection` and `entity` factories. The collection owns order, indexes, and loading. Each entity stores snapshots and prepares record changes. The collection applies those changes after checking the indexes.

`collection(rows, definition?)` accepts plain objects and class instances and preserves their identity and prototypes.
The optional definition contains collection getters/methods, the entity behavior factory, indexes, relations,
config, metadata, loading and derivation. `entity(data, factory?)` creates standalone entities independently.
Behavior factories return ordinary objects and preserve their descriptors without evaluating getters.
Collection creation uses one state owner per row; no temporary Entity is created for descriptors.
The collection passes `meta` by reference; it defaults to `undefined`. There are no positional behavior/options
arguments or methods-factory declaration variants.

The collection uses a string `_id` if present, falls back to a string `id`, then generates an ID with Nano ID. It defines `_id` on the original object as an own, enumerable, non-writable property. Persist the snapshot and key as `{ ...item._current, _id: item._id }`. `get`, `require`, `update`, `rollback`, and `remove` use `_id`. `add` rejects duplicates. `upsert` updates a matching record in place or appends a new one. `set` reconciles by key, sets the new order, and preserves matching instances.

`rows` returns a frozen array in collection order. Iteration and search follow that order, and `total` counts the rows. `ids` returns a frozen array of the current `_id` values in that same order; grouped views expose the ordered `_id` values of their membership. `get` and `remove` return `undefined` for a missing key. `require` and `update` throw. `rollback` returns `undefined` if the key is missing or the record has no previous snapshot. `clear` is equivalent to `set([])`.

`each((item, id, index) => …)` is synchronous and returns `undefined`. It visits the collection or group membership in the order captured when the call starts. Each callback receives the live entity, its `_id`, and its zero-based position in that order.

`map((item, id, index) => …)` uses the same order and arguments and returns an array of callback results. `sort(compare)` returns a new, stably sorted array of the same live entities. The source order stays intact.

`map` and `each` accept `{ sortBy: [[field, direction], ...] }`. Criteria use top-level item fields and are applied in array order. Ties preserve source order, and the callback index follows the resulting order. Strings compare by code unit. Numbers and bigints compare numerically, and dates use their timestamps. In ascending order, numeric values precede strings. Missing or unsupported values, including invalid dates and `NaN`, sort last in either direction. A cached `map` also checks the criteria by value.

`map(project, { cache, deps? })` and `sort(compare, { cache, deps? })` reuse a shallow-frozen result array for the same operation, view, and string or symbol key while the view’s `rows` reference and dependencies stay the same. Dependencies are compared positionally with `Object.is`. Use one key per computation and include each external input the callback reads in `deps`. Keep the group view returned by `getBy` to reuse its cache. Calls without options return a fresh, mutable array.

Input arrays must be dense. Collection creation, `set`, and loading reject duplicate IDs, repeated object references, and unique-index conflicts before applying changes to rows or indexes. An existing key can appear once in the input and will match the existing record.

`reorder(ids)` takes every current `_id` in the new order. It rejects missing, unknown, and duplicate keys before changing the collection. It preserves instances and snapshots, updates group order, and notifies subscribers. Derived collections reject this operation.

`indexOf(id)` returns the zero-based position in `rows` or `-1` when absent. `snapshot(ids = [])` returns a null-prototype dictionary of independent current snapshots keyed by `_id`, with `_id` included in each value. An empty list selects all records. A non-empty list skips unknown IDs and uses each matching ID once.

`normalize(mapping)` on an entity builds a new object with the Objwalk `extract` contract: each destination key maps to a source path or an ordered list of fallback paths. A direct path that resolves to `undefined` still writes its destination key. `normalize(path, mapping)` on a collection applies the mapping to each live entity and returns a null-prototype dictionary keyed by the string value at `path`; it throws when that value is not a string, and later records overwrite earlier ones with the same key. Normalization is not cached because getters can read relations. A behavior or row property named `normalize` takes precedence over the built-in entity method.

## Standalone entities and behavior factories

`entity(data, factory?)` preserves the input object's identity and prototype. Its factory receives a typed
`{ row, _raw, _current, _previous }` context and returns a plain behavior object. The returned entity exposes data,
behavior, snapshots, `belongsTo`, `normalize`, `set`, `update`, and `flush`. Rollback remains a collection operation.
`row` is a stable live reference typed as readonly. Snapshot getters return copies; reading `_current` is not a live view.

`collection(rows, factory?, options?)` invokes its factory once per new plain row, including insertion through
`add`, `set`, `upsert`, or `load`. It receives the existing collection context, including `relations`, `meta`, `_id`,
and `collection`. Matching replacements update data on the existing entity without recreating behavior.
Without a factory, the collection still tracks snapshots, indexes and identity but adds no domain behavior.

Factories return descriptors directly; the previous `context => entity(behavior)` form is no longer supported.
`EntityBehavior` is removed; use `ReturnType<typeof factory>` for a plain behavior factory.

Behavior and metadata are non-enumerable on the public data object in both forms. Data fields retain their
enumerability. Ordinary behavior methods and getters use the public data object as `this`; arrows retain lexical
`this`, and extracted methods are not bound automatically. Data, inherited members and reserved metadata cannot be
shadowed. Custom `belongsTo` and `normalize` remain supported. Internal state-owner method names do not reserve
names on the public object. All attachment conflicts are checked before properties are installed.

A standalone entity can be inserted into a collection. The existing state owner, snapshots, behavior and identity
are reused; the collection factory is skipped. `_id` is assigned on insertion using the normal key rules.
An entity cannot be initialized twice or attached to a different writable collection. Removal permits reinsertion
into the same collection. Derived views reference source entities without attaching them.

Nested computed entities or ordinary getter objects belong in behavior, outside saved data. A computed entity with
empty data has empty snapshots; reading another row does not transfer state ownership. Changes to that row must go
through its owning collection. Parent updates and rollback remain visible to getters reading the live row, but do
not create history in the nested object. There is no cascading rollback or automatic relation-change notification.
Normalization reads nested fields and getters directly; it does not depend on enumerability or snapshot data.

## Record state

- `_raw` is the snapshot from entity creation (first insertion for plain rows). `_current` is the current snapshot. `_previous` is the snapshot from before the last successful entity mutation or collection `update` / `upsert`.
- Reading a snapshot returns an independent copy of the record's own enumerable data properties. Class methods stay on the prototype and private state stays on the instance. Rollback covers record data. Record fields must support structured cloning and updates via property descriptors. The contract excludes proxies and enumerable accessors. The record must accept metadata on first insertion and belongs to one collection. `_raw`, `_current`, `_previous`, and `collection` are reserved metadata names. `set`, `update`, and `flush` are reserved mutation methods; row data and behavior cannot define them.
- Entity `update` applies a shallow patch by default. Collection `rollback` restores and clears the previous snapshot. Collection `set` and successful `load` reset history for replaced records; entity `set` records history like other entity mutations.
- The collection checks key conflicts before changing data and indexes. Direct writes bypass history and indexes. Use entity or collection operations to change tracked data from application methods.

`update(id, path, value)` writes one property using dot notation and explicit array indices. Missing parents are created according to the path. An existing parent with value `undefined` throws. Bracket indices require arrays. Incompatible, inherited, and unsafe paths throw. A write also throws if the updated path is absent from the resulting snapshot. Array indices beyond the current length may leave holes. The update validates indexes before applying the change, then records one rollback step. `update(id, patch)` applies a shallow patch.

## Entity mutations

Every entity exposes fluent `set(path, value)`, `update(patch)`, and `flush(path)` methods returning the same public
entity, including its behavior. Their properties are non-enumerable. Behavior methods can call them through `this`.
`set` types its value using the data path; `update` takes `Partial<Row>`, excluding computed behavior from patches.
`flush` accepts `string | string[]` so callers may delete missing paths without narrowing the declared row type.
Deletion does not narrow the entity's static type; consumers must account for fields they remove.

`set` uses the same strict path preparation as collection `update(id, path, value)`. `update(patch)` applies a shallow patch.

`update(patch, { deep: true })` and `update(id, patch, { deep: true })` accept a `DeepPatch<Row>` and use
Objwalk `merge` on a detached copy of the current snapshot. The root patch is a plain object. When both values
at a field are plain objects (including null-prototype objects), their fields merge recursively. Otherwise the
supplied value replaces the field, including arrays, dates, `null`, and `undefined`. A patch that supplies a
new object where no plain object exists must provide any fields needed by the row at that location.
Merge visits own enumerable string keys and skips `__proto__`, `constructor`, and `prototype` during traversal.
Cyclic merges are outside the contract. The result uses the same snapshot, index validation, history and
notification path as a shallow update.
`flush` runs the installed Objwalk `flush` against an independent current snapshot: it deletes own properties,
processes path arrays in order, skips holes, and treats empty paths, empty arrays and missing/nullish/primitive
parents as data no-ops. It creates no containers and retains empty parents. Array deletion leaves a hole without
shifting later indexes or changing length. Objwalk path errors propagate. Reserved metadata and mutation-method
roots cannot be set or flushed, or replaced by a patch; a patch retains the existing allowance for an unchanged `_id`.

Each successful call prepares and applies one change and replaces `_previous`, even if data is unchanged.
Standalone mutations update their own live row and snapshots. On insertion, the same state owner is connected to
the collection's commit operation. Attached mutations resolve the current entry by identity, validate all unique
indexes before applying data, update index membership, invalidate views/results and notify once. Reorder and
matching replacements do not invalidate this connection. A removed entity rejects mutation until reinserted into
its original collection. Reading source entities through a derived view does not change their writable owner.

All entity mutations are atomic across data, history and collection indexes. A failed batch `flush` discards every
deletion, even if Objwalk would already have applied earlier paths when used directly on the live object.
Collection `rollback(id)` reverses one entity mutation, including a multi-path deletion, subject to unique indexes.
Entity methods do not add a standalone rollback operation or cascade changes into nested computed objects.

## Indexes and search

In `cacheBy`, use a property path for a field index. `{}` creates a grouped index and `{ unique: true }` creates a unique one. For a computed key, supply a name and a selector function or `{ select, unique: true }`. A selector must be pure and depend only on record fields available in the snapshot during updates. Valid keys are strings, numbers, booleans, bigints, and symbols.

`getBy(key, value)` takes a declared path or selector name and a value of the corresponding type. A unique index returns a record or `undefined`. A grouped index returns a live read-only view in collection order. An empty group supports the same interface. Indexes use `Map` equality, so numbers and strings are distinct keys. They skip `null` and `undefined`.

`find`, `findBy`, `filter`, `filterBy`, `matchBy`, and `sortBy` work on collections and Views.
`find` and `filter` accept an item predicate. Each `*By` method accepts a path and value or an object keyed
by paths. Paths support nested fields and explicit array indices. `findBy` and `filterBy` use `Object.is`
on resolved values. `matchBy` tests string values and starts each regular-expression test at index zero.
Search criteria combine with AND. Empty criteria match no records.

`find` and `findBy` return the first match or `undefined`. `filter`, `filterBy`, `matchBy`, and `sortBy`
return live read-only Views of the same entities. Filtering preserves source order. `sortBy` follows object
key enumeration order for priority and uses the same value comparison as ordered traversal. Empty sort
criteria preserve source order. A View lazily computes its selection and reuses it until its source rows
reference changes. A filter that closes over external state needs a new View when that state changes.
Views keep the owner context and getter definitions. Entity ownership, indexes, and history stay on the
original collection. Grouped `getBy` uses its index, and selection methods on the result work within the group.

## Relations, loading, and subscriptions

Standalone entities and collection items expose `belongsTo(criteria, options?)` as a non-enumerable method.
Options are `{ strict?: boolean, ignore?: boolean | readonly (null | undefined)[] }`.
Each own enumerable string key in `criteria` is a property path. First filter criteria by their supplied values:
`ignore: true` skips `null` and `undefined`; an array skips only listed values; `false`, omitted, or `[]` skips nothing.
Then `strict: true` (default) requires every remaining criterion to match; `strict: false` requires at least one.
A matching path must resolve through own properties to a defined value strictly equal to its criterion.
An empty set of criteria, including after filtering, always returns `false` in either mode.
Empty paths, selection syntax, missing paths, and paths resolving to `undefined` do not match.
Calls without options retain the previous behavior. A `belongsTo` already supplied by the record or its behavior takes precedence.

`relations` supplies related collections. Getters synchronously read live record fields through `context.row` and related data through `context.relations`. Use `context.meta` for metadata, `context.collection` for initialization-time base operations, and
`this.collection` inside the new form's returned entity behavior for the full collection contract. The context preserves exact index names, value types, and unique/grouped results. Calling `getBy` on the typed collection distinguishes unique indexes from grouped indexes. Use snapshots for persistence and history.

`derive` builds a read-only view from related collection items with distinct `_id` values. Changes to any source mark its indexes for rebuilding on the next read. Call `dispose()` to unsubscribe when the view is no longer needed.

Asynchronous `load` fetches a full set of rows and applies it like `set`. `loading` reflects the latest request. `ready` indicates that initial rows are available or a load has succeeded, even if that load returned an empty array. With no loader, a collection is ready at creation even when empty. With a loader and no initial rows, it becomes ready after the first successful load.

A failed load stores the cause in `error` and leaves the last consistent set of rows available. When loads overlap, only the latest call can apply rows. An older successful request returns the current rows. An older failed request rejects only its own promise. If the collection changes locally during the latest request, the load rejects.

`subscribe` synchronously notifies listeners when the current load starts or ends and when collection changes are applied. It returns an unsubscribe function.

## Acceptance

Verify plain records, class instances, grouped lookup, unique conflicts, rollback, derived collections, and loading state. For a chunk registry, verify manifest projection, composite coordinate keys, stable IDs after a restart, and bulk loading. Build ESM and CJS with type declarations. The skill documents collection use, including calls from workflow actions.

## Public structural types

`collection()` returns `CollectionContract<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta, Getters>`.
`CollectionDefinition` describes its only declaration format and uses the same parameter order and defaults:
`Row extends object`, `{}`, `{}`, `undefined`, `{}`, `[]`, `{}`, `undefined`, `{}`.
The contract exposes collection operations, custom methods and readonly computed getter values, without private class state.

`CollectionItem<Row, Behavior = {}, Owner = object>` describes an attached entity with its readonly owner,
`_id`, snapshots, mutations and built-in predicates/projections unless overridden by row or behavior.
`CollectionContext<Row, Links = {}, Config = undefined, Args = [], Meta = undefined, Definitions = {}>`
provides snapshots, `_id`, readonly `row`, `relations`, `meta`, and exact indexed base-record operations.
The definition contextually types returned entity behavior with the full owner through `this.collection`.
Standalone exports are `EntityItem<Row, Behavior = {}>`, `EntityContext<Row>`, and `EntityFactory<Row, Behavior = {}>`.

Use `ReturnType<typeof createInventory>` and `Inventory['rows'][number]` for concrete domain models.
Do not repeat built-in operations or extension implementations in handwritten contracts.
