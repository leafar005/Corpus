export function moveItem<T>(source: T[], from: number, to: number) {
  const result = [...source]
  if (from >= 0 && from < source.length && to >= 0 && to < source.length)
    result.splice(to, 0, ...result.splice(from, 1))
  return result
}
