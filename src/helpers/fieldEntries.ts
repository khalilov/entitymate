import { type FieldQuery } from '../types'

export const fieldEntries = <Value>(query: FieldQuery<Value>): [string, Value][] => {
  if (query.length === 2) {
    return [query]
  }

  const [criteria] = query

  return Object.entries(criteria)
}
