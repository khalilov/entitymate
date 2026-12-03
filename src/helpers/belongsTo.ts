import { pick } from 'objwalk'
import { type BelongsToOptions } from '../types'
import { isFieldPath } from './isFieldPath'

export const belongsTo = (
  row: object,
  criteria: object,
  { strict = true, ignore = false }: BelongsToOptions = {},
): boolean => {
  const keys = Object.keys(criteria).filter((path) => {
    const value: unknown = Reflect.get(criteria, path)

    if (ignore === true) {
      return value !== null && value !== undefined
    }
    if (Array.isArray(ignore)) {
      return ignore.some((ignored) => ignored === value) === false
    }

    return true
  })
  const matches = (path: string): boolean => {
    if (isFieldPath(path)) {
      const actual: unknown = pick(row, path, { inherited: false })

      return actual !== undefined && actual === Reflect.get(criteria, path)
    }

    return false
  }

  if (keys.length > 0) {
    return strict ? keys.every(matches) : keys.some(matches)
  }

  return false
}
