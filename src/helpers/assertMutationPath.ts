const reserved = new Set(['_id', '_raw', '_current', '_previous', 'collection', 'set', 'update', 'flush'])

export const assertMutationPath = (path: string): void => {
  const [root] = path.split(/[.\[]/, 1)

  if (reserved.has(root)) {
    throw new TypeError(`Reserved mutation path: ${path}`)
  }
}
