/**
 * The server returns at most 1000 rows per request (`max_rows`) and says nothing about the
 * rest, so lists are read page by page until the reported count is reached.
 */
export const PAGE_ROWS = 1000;

export async function allRows<T, E>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<
    | { data: T[]; error: null; count: number | null }
    | { data: null; error: E; count: number | null }
  >,
): Promise<{ data: T[]; error: null } | { data: null; error: E }> {
  const rows: T[] = [];
  for (;;) {
    const reply = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (reply.data === null) return { data: null, error: reply.error };
    rows.push(...reply.data);
    // A short page is not the end: the server's limit may be below ours.
    if (reply.data.length === 0 || rows.length >= (reply.count ?? Infinity))
      return { data: rows, error: null };
  }
}
