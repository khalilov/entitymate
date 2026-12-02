import { extract, type ExtractMapping } from 'objwalk'
import { belongsTo } from '../helpers/belongsTo'
import { prepareRowChange } from '../helpers/prepareRowChange'
import { snapshot } from '../helpers/snapshot'
import { type State } from '../types'

type EntityChange<Row> = { readonly next: Row; readonly history: boolean } | { readonly patch: Partial<Row> }
export type PreparedChange<Row> = { readonly current: Row; apply(): void }

export class Entity<Row extends object> implements State<Row> {
  private static readonly _states = new WeakMap<object, Entity<object>>()
  private readonly _row: Row
  private readonly _rawSnapshot: Row
  private _currentSnapshot: Row
  private _previousSnapshot?: Row
  private _initialized = false
  private _collection?: object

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
    const next =
      change === 'rollback'
        ? this._previousSnapshot
        : 'patch' in change
          ? { ...this._currentSnapshot, ...change.patch }
          : change.next
    const history = change !== 'rollback' && ('patch' in change || change.history)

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

  prepareAttachment(id: string | undefined, collection: object | undefined, descriptors: PropertyDescriptorMap) {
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

      for (const key of Reflect.ownKeys(descriptors)) {
        if (key in row || key === '_id' || Object.hasOwn(metadata, key)) {
          throw new TypeError(`Entity behavior conflicts with property ${String(key)}`)
        }

        Reflect.set(metadata, key, { ...Reflect.get(descriptors, key), enumerable: false })
      }
      if ('belongsTo' in row === false && Object.hasOwn(descriptors, 'belongsTo') === false) {
        metadata.belongsTo = { value: (criteria: object) => belongsTo(row, criteria) }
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
      Entity._states.set(row, this as Entity<object>)
    }
  }
}
