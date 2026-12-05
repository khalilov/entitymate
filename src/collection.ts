import { Collection } from './classes/Collection'
import {
  type CollectionContract,
  type CollectionCreator,
  type CollectionDefinition,
  type CollectionFactory,
  type CollectionOptions,
  type Indexes,
  type Relations,
} from './types'

export const collection: CollectionCreator = <
  Row extends object,
  const Definitions extends Indexes<Row> = {},
  const Links extends Relations = {},
  Config = undefined,
  Methods extends object = {},
  Args extends unknown[] = [],
  Behavior extends object = {},
  Meta = undefined,
>(
  rows: readonly Row[],
  behavior?:
    | CollectionFactory<Row, Links, Config, Args, Behavior, Meta>
    | CollectionDefinition<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta>,
  options?: CollectionOptions<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta>
): CollectionContract<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta> => {
  if (typeof behavior === 'object') {
    const { entity, methods, ...options } = behavior

    return new Collection(rows, entity, options, methods) as Collection<
      Row,
      Definitions,
      Links,
      Config,
      Methods,
      Args,
      Behavior,
      Meta
    > &
      Methods
  }

  return new Collection(rows, behavior, options) as Collection<
    Row,
    Definitions,
    Links,
    Config,
    Methods,
    Args,
    Behavior,
    Meta
  > &
    Methods
}
