import { Collection } from './classes/Collection'
import { type CollectionContract, type CollectionDefinition, type Indexes, type Relations } from './types'

export const collection = <
  Row extends object,
  const Definitions extends Indexes<Row> = {},
  const Links extends Relations = {},
  Config = undefined,
  Methods extends object = {},
  Args extends unknown[] = [],
  Behavior extends object = {},
  Meta = undefined,
  Getters extends object = {},
>(
  rows: readonly Row[],
  definition?: CollectionDefinition<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta, Getters>
): CollectionContract<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta, Getters> =>
  new Collection(rows, definition) as Collection<
    Row,
    Definitions,
    Links,
    Config,
    Methods,
    Args,
    Behavior,
    Meta,
    Getters
  > &
    CollectionContract<Row, Definitions, Links, Config, Methods, Args, Behavior, Meta, Getters>
