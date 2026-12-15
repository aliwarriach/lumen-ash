// Exercises made from the learner's own saved nouns: fixed sentence patterns the noun is slotted
// into; its stored gender decides the answer. Plain rules, no AI. A noun only gets the patterns that
// are sure to give correct German with it.
import type { components } from "@/api/schema";
import { articleForm, type Article, type Role } from "@/features/articles/forms";
import {
  fixItem,
  gapItem,
  isTimeWord,
  keinNichtItem,
  roleItem,
  tilesItem,
  type ArticleItem,
  type Target,
} from "@/features/articles/items";

/** The part of a saved word the patterns need. */
export type SavedNoun = Pick<
  components["schemas"]["WordOut"],
  "id" | "kind" | "german" | "article" | "plural" | "plural_only" | "meaning_en"
>;

/** One capitalised word: "der rote Wein" or "Tische, Tischer" would need more than a new article. */
const ONE_NOUN = /^[A-ZÀ-Ý][A-Za-zÀ-ÿ-]*$/;

/** Nouns that were adjectives: der Deutsche, but ein Deutscher. */
const ADJECTIVE_NOUN =
  /(deutsch|bekannt|verwandt|erwachsen|angestellt|jugendlich|krank|selbstständig|selbständig|arbeitslos|reisend|studierend|verlobt|beamt)e$/i;

/**
 * Things that are not counted, though the dictionary gives many of them a plural (Gelder, Salze):
 * "Das ist ein Geld" is wrong.
 */
const NOT_COUNTED = new Set(
  (
    "Alkohol Angst Benzin Blut Butter Dank Durst Essig Fett Fieber Fleisch Freizeit Geld Gemüse Gepäck Geschirr " +
    "Gesundheit Glück Hitze Honig Hunger Internet Kälte Käse Kleidung Liebe Luft Lust Milch Musik Müll Obst Öl " +
    "Pfeffer Polizei Post Publikum Quatsch Regen Reis Ruhe Sahne Salz Schmuck Schnee Spaß Sport Stress Strom " +
    "Unterricht Verkehr Wäsche Wasser Wetter Zucker"
  ).split(" "),
);

/** Masculine nouns in -e that don't change. */
const STRONG_E = /(käse|ee)$/i;

/**
 * Masculine nouns that take -n or -en as an object (den Kollegen, den Studenten). Told from the plural;
 * a few that don't change (der See, der Staat) are left out with them, which is the safe side.
 */
function changesAsObject(noun: string, plural: string | null): boolean {
  if (plural) return plural === `${noun}n` || plural === `${noun}en`;
  return (/e$/.test(noun) && !STRONG_E.test(noun)) || /(ent|ant|ist)$/.test(noun);
}

/** "I see the table." when the meaning is a plain noun, else a bare gloss. */
function gloss(meaning: string): string {
  return /^[a-z][a-z -]*$/.test(meaning) && !meaning.startsWith("to ") ? `I see the ${meaning}.` : `I see: ${meaning}`;
}

function singularItems(w: SavedNoun, article: Article, plural: string | null): ArticleItem[] {
  const noun = w.german.trim();
  const id = (pattern: string) => `saved:${w.id}:${pattern}`;
  const common = (pattern: string) => ({ id: id(pattern), source: "saved" as const, english: w.meaning_en });
  const target = (det: Target["det"], role: Role | null, verb?: string): Target => ({
    noun,
    slot: article,
    det,
    role,
    verb,
  });

  const items = [
    gapItem({ ...common("which"), type: "which", sentence: `___ ${noun}`, target: target("definite", null) }),
  ];
  // "Wo ist der Januar?" is not a sentence anyone says.
  if (isTimeWord(noun)) return items;

  items.push(
    gapItem({
      ...common("where"),
      type: "choose",
      sentence: `Wo ist ___ ${noun}?`,
      target: target("definite", "subject"),
    }),
  );
  // Only things that can be counted take ein: "Das ist ein Obst" is wrong.
  const countable = plural !== null && !NOT_COUNTED.has(noun) && !(article === "der" && ADJECTIVE_NOUN.test(noun));
  if (countable) {
    items.push(
      gapItem({
        ...common("this-is"),
        type: "choose",
        sentence: `Das ist ___ ${noun}.`,
        target: target("indefinite", "after-sein"),
      }),
      fixItem({
        ...common("fix-this-is"),
        sentence: `Das ist ___ ${noun}.`,
        target: target("indefinite", "after-sein"),
        wrong: article === "die" ? "ein" : "eine",
      }),
      keinNichtItem({
        ...common("this-is-not"),
        sentence: `Das ist ___ ${noun}.`,
        target: target("kein", "after-sein"),
      }),
      gapItem({
        ...common("this-is-my"),
        type: "possessive",
        sentence: `Das ist ___ ${noun}.`,
        target: target("mein", "after-sein"),
      }),
    );
  }

  if (article === "der" && changesAsObject(noun, plural)) return items;

  const theNoun = `${articleForm("definite", article, "accusative")} ${noun}`;
  items.push(
    gapItem({
      ...common("see"),
      type: "choose",
      sentence: `Ich sehe ___ ${noun}.`,
      target: target("definite", "object", "sehen"),
    }),
    gapItem({
      ...common("look-for"),
      type: "type",
      sentence: `Ich suche ___ ${noun}.`,
      target: target("definite", "object", "suchen"),
    }),
    tilesItem({
      ...common("tiles"),
      english: gloss(w.meaning_en),
      tiles: ["ich", "sehe", ...theNoun.split(" ")],
      sentences: [`Ich sehe ${theNoun}`, `${theNoun.charAt(0).toUpperCase()}${theNoun.slice(1)} sehe ich`],
      target: target("definite", "object", "sehen"),
    }),
    gapItem({
      ...common("for"),
      type: "choose",
      sentence: `Das ist für ___ ${noun}.`,
      target: target("definite", "after-fuer"),
    }),
  );
  // Only der/den shows who does what; "Die Frau sucht das Auto" proves nothing.
  if (article === "der") {
    items.push(
      roleItem({
        ...common("role"),
        sentence: `Die Frau sucht ${theNoun}.`,
        subject: "Die Frau",
        ask: "object",
        target: target("definite", "object", "suchen"),
      }),
    );
  }
  if (countable) {
    items.push(
      gapItem({
        ...common("see-a"),
        type: "choose",
        sentence: `Ich sehe ___ ${noun}.`,
        target: target("indefinite", "object", "sehen"),
      }),
      gapItem({
        ...common("look-for-a"),
        type: "type",
        sentence: `Ich suche ___ ${noun}.`,
        target: target("indefinite", "object", "suchen"),
      }),
      keinNichtItem({
        ...common("have-no"),
        sentence: `Ich habe ___ ${noun}.`,
        target: target("kein", "object", "haben"),
      }),
      gapItem({
        ...common("look-for-my"),
        type: "possessive",
        sentence: `Ich suche ___ ${noun}.`,
        target: target("mein", "object", "suchen"),
      }),
    );
    if (article === "der") {
      items.push(
        fixItem({
          ...common("fix-see"),
          sentence: `Ich sehe ___ ${noun}.`,
          target: target("indefinite", "object", "sehen"),
          wrong: "ein",
        }),
      );
    }
  }
  return items;
}

function pluralItems(w: SavedNoun, noun: string): ArticleItem[] {
  const common = (pattern: string) => ({
    id: `saved:${w.id}:${pattern}`,
    source: "saved" as const,
    english: `${w.meaning_en} (plural)`,
  });
  return [
    gapItem({
      ...common("which-plural"),
      type: "which",
      sentence: `___ ${noun}`,
      target: { noun, slot: "plural", det: "definite", role: null },
      options: ["der", "die", "das"],
    }),
    gapItem({
      ...common("where-plural"),
      type: "choose",
      sentence: `Wo sind ___ ${noun}?`,
      target: { noun, slot: "plural", det: "definite", role: "subject" },
    }),
  ];
}

/** Every exercise the learner's saved words can give. Words that aren't nouns give none. */
export function savedNounItems(words: readonly SavedNoun[]): ArticleItem[] {
  return words.flatMap((w) => {
    const noun = w.german.trim();
    if (w.kind !== "noun" || !ONE_NOUN.test(noun)) return [];
    if (w.plural_only) return pluralItems(w, noun);
    if (!w.article) return [];
    const stored = w.plural?.trim() ?? "";
    const plural = ONE_NOUN.test(stored) ? stored : null;
    return [
      ...singularItems(w, w.article, plural),
      ...(plural && !isTimeWord(noun) ? pluralItems(w, plural) : []),
    ];
  });
}
