# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.12.0]

### Added

- Chainable `sortBy`, `filter`, and `filterBy` on collections and Views. Field-based searches accept multiple path criteria. Grouped and derived selections expose the owner's custom getters over the selected rows.

### Changed

- **Breaking:** `matchBy` returns a live View in both forms. Read `.rows` for the readonly array.
- **Breaking:** getter definitions use the View read API and owner context. Migrate grouped lookups inside getters from `getBy` to `filterBy` when selecting from the current rows.

## [0.11.0]

### Added

- Entity and collection `update` accept `{ deep: true }` for recursive plain-object patches. Arrays are replaced, omitted fields are preserved, and the patch records one history step.

## [0.10.0]

### Added

- Mutual collection/item inference with `getters` and `methods` objects. Zero-argument getter functions become readonly properties; both collection extensions and their native Views retain item behavior. Returned entity behavior accesses the full owner through `this.collection` without handwritten extension contracts or casts.
- `CollectionDefinition` is the single collection declaration contract; `CollectionContract` also carries the inferred computed getters.
- Public owner metadata types: `CollectionItem` accepts an optional owner type; standalone entities expose `collection` as `object | undefined`. The runtime property already existed and remains non-enumerable and excluded from snapshots.

### Changed

- **Breaking:** collection creation uses only `collection(rows, definition?)`. Removed positional behavior/options, methods factories, their overloads and the public `CollectionFactoryDefinition`, `CollectionFactory`, and `CollectionOptions` types. Standalone `entity` remains available.
- README, specification and bundled skill describe the mutual form, recursive scalar return annotations, initialization-time base context, and contextual owner typing limits.

## [0.9.0]

### Added

- Object-form `collection(rows, { methods: collection => extension, entity: context => behavior, ...options })` with inferred custom collection methods/getters available through the entity factory's `context.collection`. Both factory contexts preserve typed indexes, relations, config, metadata, and load arguments without handwritten extension contracts or explicit generic arguments.
- Public `CollectionDefinition` type for object-form options. Methods are installed on the actual collection before entity factories run; custom getters keep native live Views and preserve descriptors.

### Changed

- Documented directed inference for the object form: collection factories and custom Views expose base records, while the returned collection's built-in accessors expose entity behavior. Full mutual inference is not supported. The existing three-argument API and standalone entities remain supported unchanged.

## [0.8.0]

### Added

- `belongsTo(criteria, options?)` supports `strict` (all criteria by default, or any with `false`) and `ignore` for supplied criterion values. `true` skips `null` and `undefined`; an array skips only listed values; omitted, `false`, or `[]` skips nothing. Filtering precedes matching, and empty criteria always return `false`. Standalone and collection entities share the contract; calls without options and custom behavior overrides retain their behavior.
- Public structural types `CollectionContract`, `CollectionItem`, `CollectionContext`, `CollectionFactory`, and `CollectionOptions`, with generic defaults. `CollectionContract` includes custom methods, indexes, and item behavior. `EntityFactory` now defaults its behavior type to `{}`.

### Changed

- `collection()` returns a structural public contract without private implementation fields. Concrete domain types can be inferred with `ReturnType<typeof createInventory>` and `Inventory['rows'][number]`.
- README, specification, and Entitymate skill document the ownership options and public model types.

## [0.7.0]

### Added

- Fluent entity `set(path, value)`, `update(patch)`, and `flush(path)` methods for standalone and collection entities. Mutations preserve identity and record history; attached changes validate indexes before applying and notify once.
- Entity `flush` accepts one or several paths using Objwalk deletion semantics, with atomic batch application and collection rollback support.

### Changed

- **Breaking:** `set`, `update`, and `flush` are reserved entity member names. Existing data or behavior with those names must be migrated.
- Collection path updates share preparation with entity `set`; patches reject reserved metadata instead of silently discarding it.

## [0.6.0]

### Changed

- **Breaking:** Collection behavior factories return ordinary behavior objects instead of `entity(behavior)` descriptor containers. Each new record has one state owner.
- **Breaking:** The standalone factory is now `entity(data, factory?)`, preserves input identity and prototypes, and exposes data, behavior, snapshots and projection methods directly. Existing standalone entities retain state and behavior when inserted into a collection.
- **Breaking:** Removed `EntityBehavior`; use `ReturnType<typeof factory>` for plain behavior factories.
- Behavior and metadata are non-enumerable in both standalone and collection entities. Normalization reads live nested getters; snapshots and JSON of an entity contain data rather than behavior.
- Behavior cannot shadow data or reserved metadata. Internal state-owner method names no longer reserve public row names.

## [0.5.0]

### Added

- `ids` returns a frozen array of current `_id` values in collection order. Grouped views expose the ordered `_id` values of their membership.
- `normalize(mapping)` on entities and `normalize(path, mapping)` on collections build projections with the Objwalk `extract` contract. Missing direct paths keep their destination key with `undefined`. Collection results are null-prototype dictionaries keyed by the string at `path`; normalization is not cached.

## [0.4.0]

### Added

- `each` and `map` visit live entities in collections and grouped views. Callbacks receive `(item, id, index)`, where `id` is `_id` and `index` is the zero-based position in the traversal.
- `each` and `map` accept ordered `sortBy` pairs such as `[['createdAt', 'asc'], ['name', 'desc']]` to sort traversal by entity fields.
- `sort(compare)` returns a new, stably sorted array of live entities from a collection or grouped view.
- `map` and `sort` accept `{ cache, deps }` to reuse a shallow-frozen result until the rows or dependencies change. Cached `map` also tracks `sortBy` criteria.

## [0.3.0]

### Added

- `item.belongsTo(criteria)` checks top-level and nested fields on the live record using strict equality.
- `snapshot(ids?)` returns independent snapshots keyed by `_id`. Omit the IDs or pass an empty list to snapshot the entire collection.
- `indexOf(id)` returns the current zero-based row position or `-1` for an unknown ID.
- `update(id, path, value)` supports typed nested writes and creates missing containers. Index validation and one-step rollback apply to both path updates and shallow object patches.

### Changed

- Updated the nested path dependency to 1.11.0 and use its strict write mode for path updates.

## [0.2.0]

### Added

- `reorder(ids)` changes collection order while preserving record identity and rollback history. It updates live group order and notifies subscribers. The input must contain every current `_id` exactly once.
- `EntityBehavior<ReturnType<typeof factory>>` extracts an entity's methods and getters from a named behavior factory.

### Documentation

- Translated the specification into English and made the use cases project-neutral.
- Updated the documentation to match the factory-based API. Added examples of applying a domain transition in one patch and keeping DOM resources in a behavior closure.

## [0.1.0]

### Added

- Ordered in-memory collections for plain objects and class instances, with stable `_id` keys and Nano ID generation.
- `Collection` and `Entity` classes with `collection()` and `entity()` factories, typed entity behavior, relations, and application metadata.
- Unique and grouped indexes addressed by nested Objwalk paths or named selectors, with live group views and scoped search.
- In-place updates and replacements, record snapshots, one-step rollback, and duplicate checks before applying a batch.
- Async loading with load state, change subscriptions, and read-only collections derived from related sources.
- ESM and CommonJS builds with TypeScript declarations, usage documentation, and an Entitymate agent skill.
