import { Entity } from './classes/Entity'
import { type EntityFactory, type EntityItem } from './types'

export const entity = <Row extends object, Behavior extends object = {}>(
  row: Row,
  factory?: EntityFactory<NoInfer<Row>, Behavior>
): EntityItem<Row, Behavior> => {
  const existing = Entity.get(row)

  if (existing === undefined) {
    const state = new Entity(row)
    const context = {
      row,
      get _raw() {
        return state._raw
      },
      get _current() {
        return state._current
      },
      get _previous() {
        return state._previous
      },
    }
    const descriptors = Object.getOwnPropertyDescriptors(factory?.(context) ?? {})
    const apply = state.prepareAttachment(undefined, undefined, descriptors)

    apply()

    return row as EntityItem<Row, Behavior>
  }

  throw new TypeError('Entity already initialized')
}
