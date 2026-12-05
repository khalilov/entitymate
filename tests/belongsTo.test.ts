import { describe, expect, it } from 'vitest'
import { collection, entity, type BelongsToOptions } from '../src'

describe.each(['standalone', 'collection'])('belongsTo: %s', (kind) => {
  it('filters criterion values before AND/OR and preserves default matching', () => {
    const row = { id: 'a', owner: null as string | null, pending: undefined as boolean | undefined, count: 0 }
    const item = kind === 'standalone' ? entity(row) : collection([row]).require('a')
    const modes = [undefined, true, false]
    const ignores: BelongsToOptions['ignore'][] = [undefined, false, [], true, [null], [undefined], [null, undefined]]

    for (const strict of modes) {
      for (const ignore of ignores) {
        const options = { strict, ignore }
        const skipsNull = ignore === true || (Array.isArray(ignore) && ignore.includes(null))
        const skipsUndefined = ignore === true || (Array.isArray(ignore) && ignore.includes(undefined))
        const isAnd = strict !== false

        expect(item.belongsTo({}, options)).toBe(false)
        expect(item.belongsTo({ owner: null }, options)).toBe(skipsNull === false)
        expect(item.belongsTo({ pending: undefined }, options)).toBe(false)
        expect(item.belongsTo({ owner: null, pending: undefined }, options)).toBe(
          isAnd ? skipsNull === false && skipsUndefined : skipsNull === false
        )
        expect(item.belongsTo({ id: 'a', pending: undefined }, options)).toBe(isAnd === false || skipsUndefined)
        expect(item.belongsTo({ id: 'wrong', owner: null }, options)).toBe(isAnd === false && skipsNull === false)
        expect(item.belongsTo({ count: 0 }, options)).toBe(true)
        expect(item.belongsTo({ id: 'wrong', count: 1 }, options)).toBe(false)
      }
    }

    expect(item.belongsTo({ id: 'a', owner: null, count: 0 })).toBe(true)
    expect(item.belongsTo({ pending: undefined })).toBe(false)
    expect(item.belongsTo({ id: 'a', count: 1 })).toBe(false)
    expect(item.belongsTo({ id: 'a', count: 1 }, { strict: false })).toBe(true)
    item.update({ owner: 'assigned', pending: false })
    expect(item.belongsTo({ owner: null, id: 'a' }, { ignore: true })).toBe(true)
    expect(item.belongsTo({ pending: false }, { ignore: true })).toBe(true)
    expect(item.belongsTo({ owner: 'assigned' })).toBe(true)
  })

  it('preserves behavior overrides', () => {
    const row = { id: 'a' }
    const behavior = () => ({ belongsTo: (value: string) => value === 'custom' })
    const item =
      kind === 'standalone'
        ? entity(row, behavior)
        : collection([row], {
            entity: behavior,
          }).require('a')

    expect(item.belongsTo('custom')).toBe(true)
    expect(item.belongsTo('other')).toBe(false)
  })
})
