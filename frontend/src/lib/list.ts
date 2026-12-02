import { listQuerySchema, type ListQuery } from '@erp/shared';

export type SearchParams = Record<string, string | string[] | undefined>;

/** First value of a search param. */
export function param(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

/** Parse table state from the URL; `sort` is restricted to an allow-list of columns. */
export function parseListQuery(
  sp: SearchParams,
  sortable: readonly string[],
  defaultSort: string,
): ListQuery & { sort: string } {
  const q = listQuerySchema.parse({
    page: param(sp, 'page'),
    size: param(sp, 'size'),
    sort: param(sp, 'sort'),
    dir: param(sp, 'dir'),
    q: param(sp, 'q'),
    status: param(sp, 'status'),
  });
  return { ...q, sort: q.sort && sortable.includes(q.sort) ? q.sort : defaultSort };
}

/** Row range for PostgREST `.range(from, to)`. */
export function rangeOf(q: Pick<ListQuery, 'page' | 'size'>): [number, number] {
  const from = (q.page - 1) * q.size;
  return [from, from + q.size - 1];
}

/**
 * Make free text safe inside a PostgREST `or=(…ilike…)` filter: strip the
 * characters that have meaning in the filter grammar and escape LIKE wildcards.
 */
export function ilikeTerm(q: string): string {
  return `%${q
    .replace(/[,()*:"\\]/g, ' ')
    .replace(/[%_]/g, (m) => `\\${m}`)
    .trim()}%`;
}

/** Valid UUID or undefined (for filter params). */
export function uuidParam(sp: SearchParams, key: string): string | undefined {
  const v = param(sp, key);
  return v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
}
