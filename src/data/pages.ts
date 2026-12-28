import { rows, type Row } from '../features/catalog/model'

export async function allPages(
  read: (start: number, end: number) => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const items: Row[] = []
  for (let start = 0; ; start += 500) {
    const { data, error } = await read(start, start + 499)
    if (error) throw error
    const page = rows(data)
    items.push(...page)
    if (page.length < 500) return items
  }
}
