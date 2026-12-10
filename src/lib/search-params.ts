export type SearchParamUpdates = Record<
  string,
  string | number | null | undefined
>;

export function mergeSearchParams(
  current: URLSearchParams,
  updates: SearchParamUpdates,
) {
  const next = new URLSearchParams(current);

  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === '') {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
  }

  return next;
}
