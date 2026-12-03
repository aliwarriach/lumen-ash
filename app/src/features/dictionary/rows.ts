// Pure functions for the dictionary lists, no React Native, so they are tested with node:test.

type Listed = { key: string; lemma: string };

export type A1Row<T> =
  | { type: "letter"; key: string; letter: string }
  | { type: "word"; key: string; letter: string; item: T; first: boolean; last: boolean };

/** The letter a word is listed under: ä with a, ö with o, ü with u. Matches the server. */
export function letterOf(lemma: string): string {
  const first = lemma.charAt(0).toLowerCase();
  return ({ ä: "a", ö: "o", ü: "u", ß: "s" }[first] ?? first).toUpperCase();
}

/** The words as rows, with a heading before each letter; `first`/`last` round a letter's ends. */
export function a1Rows<T extends Listed>(items: readonly T[]): A1Row<T>[] {
  const rows: A1Row<T>[] = [];
  items.forEach((item, i) => {
    const letter = letterOf(item.lemma);
    const first = i === 0 || letterOf(items[i - 1].lemma) !== letter;
    const last = i === items.length - 1 || letterOf(items[i + 1].lemma) !== letter;
    if (first) rows.push({ type: "letter", key: `letter-${letter}`, letter });
    rows.push({ type: "word", key: item.key, letter, item, first, last });
  });
  return rows;
}

/** `text` cut at the first place it contains `query`, so that part can be shown in bold. */
export function splitMatch(text: string, query: string): [string, string, string] {
  const wanted = query.trim().replace(/^(to|a|an|the|der|die|das) /i, "");
  const at = wanted ? text.toLowerCase().indexOf(wanted.toLowerCase()) : -1;
  if (at < 0) return [text, "", ""];
  return [text.slice(0, at), text.slice(at, at + wanted.length), text.slice(at + wanted.length)];
}
