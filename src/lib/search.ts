const STOP = new Set(
  "a an the and or but to of in on for with my me i is are was be it this that can cant can't not no do does how what why when where please help need get have has from at by as you your we our".split(" "),
);

export function terms(s: string): string[] {
  return (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((t) => t.length > 1 && !STOP.has(t));
}

/** Simple keyword relevance ranking used for retrieval before calling the model. */
export function rank<T>(query: string, items: T[], text: (t: T) => string, limit = 5): T[] {
  const q = new Set(terms(query));
  if (q.size === 0) return items.slice(0, limit);
  return items
    .map((item) => {
      const words = terms(text(item));
      let score = 0;
      for (const w of words) if (q.has(w)) score += 1;
      return { item, score: score / Math.sqrt(words.length + 1) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}
