import { extract, flush, is, merge, pick, set, type ExtractMapping } from 'objwalk'
import { assertMutationPath } from '../helpers/assertMutationPath'
import { isFieldPath } from '../helpers/isFieldPath'
import { belongsTo } from '../helpers/belongsTo'
import { prepareRowChange } from '../helpers/prepareRowChange'
import { snapshot } from '../helpers/snapshot'
import { type BelongsToOptions, type DeepPatch, type DeepUpdateOptions, type State } from '../types'

type EntityChange<Row> =
  | { readonly next: Row; readonly history: boolean }
  | { readonly patch: Partial<Row> | DeepPatch<Row>; readonly deep?: boolean }
export type PreparedChange<Row> = { readonly current: Row; apply(): void }

export class Entity<Row extends object> implements State<Row> {
  private static readonly _states = new WeakMap<object, unknown>()
  private readonly _row: Row
  private readonly _rawSnapshot: Row
  private _currentSnapshot: Row
  private _previousSnapshot?: Row
  private _initialized = false
  private _collection?: object
  private _commit?: (change: PreparedChange<Row>) => void

  static get<Row extends object>(row: Row): Entity<Row> | undefined {
    return Entity._states.get(row) as Entity<Row> | undefined
  }

  constructor(row: Row) {
    const raw = snapshot(row)

    this._row = row
    this._rawSnapshot = raw
    this._currentSnapshot = raw
  }

  get _raw() {
    return snapshot(this._rawSnapshot)
  }

  get _current() {
    return snapshot(this._currentSnapshot)
  }

  get _previous() {
    return this._previousSnapshot === undefined ? undefined : snapshot(this._previousSnapshot)
  }

  prepare(change: EntityChange<Row>): PreparedChange<Row>
  prepare(change: 'rollback'): PreparedChange<Row> | undefined
  prepare(change: EntityChange<Row> | 'rollback'): PreparedChange<Row> | undefined {
    let next: Row | undefined
    let history = false

    if (change === 'rollback') {
      next = this._previousSnapshot
    } else if ('patch' in change) {
      const { patch, deep } = change
      const { _id } = patch as { _id?: unknown }

      for (const key of Object.keys(patch)) {
        if (key === '_id') {
          if (_id !== undefined && _id !== Reflect.get(this._row, '_id')) {
            throw new TypeError('Cannot change _id')
          }
        } else {
          assertMutationPath(key)
        }
      }
      if (deep === true) {
        next = merge(this._current, patch)
      } else {
        next = { ...this._currentSnapshot, ...patch }
      }
      history = true
    } else {
      next = change.next
      history = change.history
    }

    if (next !== undefined) {
      const current = snapshot(next)
      const apply = prepareRowChange(this._row, snapshot(current))
      const previous = history ? this._currentSnapshot : undefined

      return {
        current,
        apply: () => {
          apply()
          this._previousSnapshot = previous
          this._currentSnapshot = current
        },
      }
    }

    return undefined
  }

  prepareSet(path: string, value: unknown): PreparedChange<Row> {
    const next = this._current

    assertMutationPath(path)
    if (isFieldPath(path)) {
      set(next, path, value, { strict: true })

      const change = this.prepare({ next, history: true })
      const { current } = change
      const preserved =
        value === undefined ? is(current, path, 'undefined') : pick(current, path, { inherited: false }) !== undefined

      if (preserved) {
        return change
      }

      throw new TypeError(`Update path does not survive snapshot: ${path}`)
    }

    throw new TypeError(`Invalid update path: ${path}`)
  }

  set(path: string, value: unknown): Row {
    return this._apply(this.prepareSet(path, value))
  }

  update(patch: Partial<Row> | DeepPatch<Row>, { deep }: Partial<DeepUpdateOptions> = {}): Row {
    return this._apply(this.prepare({ patch, deep }))
  }

  flush(path: string | string[]): Row {
    const next = this._current
    const paths = typeof path === 'string' ? [path] : path

    paths.forEach(assertMutationPath)

    flush(next, path)

    return this._apply(this.prepare({ next, history: true }))
  }

  private _apply(change: PreparedChange<Row>): Row {
    if (this._commit !== undefined) {
      this._commit(change)
    } else {
      change.apply()
    }

    return this._row
  }

  prepareAttachment(
    id: string | undefined,
    collection: object | undefined,
    descriptors: PropertyDescriptorMap,
    commit?: (change: PreparedChange<Row>) => void
  ) {
    const row = this._row
    const metadata: PropertyDescriptorMap = {}

    if (this._collection !== undefined) {
      if (this._collection === collection) {
        return () => {}
      }

      throw new TypeError('Entity already belongs to another collection')
    }
    if (this._initialized === false) {
      metadata._raw = { get: () => this._raw }
      metadata._current = { get: () => this._current }
      metadata._previous = { get: () => this._previous }
      metadata.collection = { get: () => this._collection }
      metadata.set = { value: (path: string, value: unknown) => this.set(path, value) }
      metadata.update = { value: this.update.bind(this) }
      metadata.flush = { value: (path: string | string[]) => this.flush(path) }

      for (const key of Reflect.ownKeys(descriptors)) {
        if (key in row || key === '_id' || Object.hasOwn(metadata, key)) {
          throw new TypeError(`Entity behavior conflicts with property ${String(key)}`)
        }

        Reflect.set(metadata, key, { ...Reflect.get(descriptors, key), enumerable: false })
      }
      if ('belongsTo' in row === false && Object.hasOwn(descriptors, 'belongsTo') === false) {
        metadata.belongsTo = {
          value: (criteria: object, options?: BelongsToOptions) => belongsTo(row, criteria, options),
        }
      }
      if ('normalize' in row === false && Object.hasOwn(descriptors, 'normalize') === false) {
        metadata.normalize = { value: (mapping: ExtractMapping) => extract(row as Record<string, unknown>, mapping) }
      }
    }
    if (id !== undefined) {
      metadata._id = { value: id, enumerable: true }
    }

    for (const key of Reflect.ownKeys(metadata)) {
      const descriptor = Object.getOwnPropertyDescriptor(row, key)

      if (key !== '_id' && key in row) {
        throw new TypeError(`Entity metadata conflicts with property ${String(key)}`)
      }
      if (descriptor?.configurable === false || (descriptor === undefined && Object.isExtensible(row) === false)) {
        throw new TypeError(`Cannot attach entity property ${String(key)}`)
      }
    }

    return () => {
      Object.defineProperties(row, metadata)
      this._initialized = true
      this._collection = collection
      this._commit = commit
      Entity._states.set(row, this)
    }
  }
}
