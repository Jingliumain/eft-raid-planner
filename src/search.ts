// Normalize full-width input and equipment names such as "OP-SKS" or "OP SKS".
export function searchText(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s‐‑–—_\-・.']/gu, "");
}
export function matchesQuery(text: string, query: string) {
  if (!query.trim()) return true;
  const haystack = searchText(text);
  return query
    .trim()
    .split(/\s+/)
    .every((term) => haystack.includes(searchText(term)));
}
