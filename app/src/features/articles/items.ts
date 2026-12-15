// The exercises of the Articles section: their shape, the builders that make them, and the
// explanation shown after every answer. Used for the fixed exercises and for the ones made from the
// learner's own nouns (savedNouns.ts). Plain rules, no AI, no React Native.
import {
  articleForm,
  caseOf,
  choicesFor,
  formsOf,
  SLOT_NAME,
  SLOTS,
  taughtIn,
  type Article,
  type Case,
  type Determiner,
  type Kapitel,
  type Role,
  type Slot,
} from "@/features/articles/forms";
import { isCorrect, type PracticeItem } from "@/features/practice/check";
import { normalize } from "@/features/review/grading";
import { GENDER } from "@/features/vocabulary/articleRules";

/** The exercise types; a round is balanced over them. */
export type ExerciseType =
  | "choose"
  | "type"
  | "role"
  | "which"
  | "fix"
  | "kein-nicht"
  | "possessive"
  | "tiles";

/** The noun an exercise is about. Its article is worked out from this, never written by hand. */
export type Target = {
  /** As it stands in the sentence: the plural form when `slot` is "plural". */
  noun: string;
  slot: Slot;
  det: Determiner;
  /** Null when the noun stands alone ("___ Wohnung"). */
  role: Role | null;
  /** The verb an object belongs to, as an infinitive: "haben". */
  verb?: string;
};

export type ArticleItem = PracticeItem & {
  type: ExerciseType;
  /** Decides which rounds it can be in. Never shown. */
  kapitel: Kapitel;
  source: "fixed" | "saved";
  /** Null only where no article is the answer (nicht). */
  target: Target | null;
  /** Which article type is meant, where a typed answer could be several: "ein", "kein", "mein". */
  cue: string | null;
  /** Subject-or-object exercises: both phrases of the sentence. */
  roles?: { subject: string; object: string; ask: "subject" | "object" };
};

type Common = {
  id: string;
  source: ArticleItem["source"];
  english?: string | null;
  /** Said after the explanation, for what the rules can't say. */
  note?: string;
  /** Only when the exercise needs a later Kapitel than its article form does (its words, its point). */
  kapitel?: Kapitel;
};

const GAP = "___";
/** True when the gap opens a sentence, also a second one: "Das ist ein Park. ___ Park ist schön." */
const opensSentence = (sentence: string) => /(^|[.!?] )___/.test(sentence);
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The right article for a target. Throws on a form that doesn't exist: a mistake in the content. */
export function answerFor(target: Target): string {
  const form = articleForm(target.det, target.slot, target.role ? caseOf(target.role) : "nominative");
  if (form === null) throw new Error(`No ${target.det} article for ${target.noun} (${target.slot})`);
  return form;
}

function kapitelOf(target: Target): Kapitel {
  if (!target.role) return 2; // which article a noun has
  const kapitel = taughtIn(target.det, target.role);
  if (kapitel === null) throw new Error(`${target.det} as ${target.role} is not taught by Kapitel 6`);
  return kapitel;
}

/** "ein" for the indefinite article; the definite one is named by its three forms. */
function cueFor(det: Determiner): string {
  return det === "definite" ? "der / die / das" : det === "indefinite" ? "ein" : det;
}

function base(common: Common, target: Target | null, kapitel: Kapitel) {
  if (common.kapitel && common.kapitel < kapitel) throw new Error(`${common.id}: not taught by Kapitel ${common.kapitel}`);
  return {
    id: common.id,
    source: common.source,
    english: common.english ?? null,
    target,
    kapitel: common.kapitel ?? kapitel,
    cue: null,
    options: [],
    tiles: [],
    exact_case: false,
    end: "",
    hint: "",
    why: common.note ?? "",
  };
}

/**
 * A sentence with one gap for the article: "Ich habe ___ Hund." Choices, or typed with a cue that
 * says which article type is meant. "which" (the noun alone) and "possessive" are choices too.
 */
export function gapItem(
  o: Common & { type: "choose" | "type" | "which" | "possessive"; sentence: string; target: Target; options?: string[] },
): ArticleItem {
  const atStart = o.type !== "which" && opensSentence(o.sentence);
  const cased = (form: string) => (atStart ? capitalise(form) : form);
  const kase: Case = o.target.role ? caseOf(o.target.role) : "nominative";
  const typed = o.type === "type";
  return {
    ...base(o, o.target, kapitelOf(o.target)),
    type: o.type,
    kind: typed ? "fill" : "choice",
    prompt: o.sentence,
    // With choices of their own ("sein" or "ihr"?), the cue would be the answer.
    cue: typed || (o.type === "possessive" && !o.options) ? cueFor(o.target.det) : null,
    options: typed ? [] : (o.options ?? choicesFor(o.target.det, kase)).map(cased),
    answers: [cased(answerFor(o.target))],
  };
}

/** "Ich möchte ein Kaffee.": type the right article, or the whole sentence. */
export function fixItem(o: Common & { sentence: string; target: Target; wrong: string }): ArticleItem {
  const right = answerFor(o.target);
  if (o.wrong === right) throw new Error(`${o.id}: the mistake is the right answer`);
  const put = (form: string) => o.sentence.replace(GAP, opensSentence(o.sentence) ? capitalise(form) : form);
  return {
    ...base(o, o.target, kapitelOf(o.target)),
    type: "fix",
    kind: "fill",
    prompt: put(o.wrong),
    // The sentence first: it is what is shown after a miss.
    answers: [put(right), right],
  };
}

/** "Ich habe ___ Auto.": a form of kein, or nicht. `target` is null when nicht is right. */
export function keinNichtItem(
  o: Common & { sentence: string } & ({ target: Target } | { target: null; kapitel: Kapitel; note: string }),
): ArticleItem {
  const kase = o.target?.role ? caseOf(o.target.role) : "nominative";
  return {
    ...base(o, o.target, o.target ? kapitelOf(o.target) : o.kapitel),
    type: "kein-nicht",
    kind: "choice",
    prompt: o.sentence,
    options: [...choicesFor("kein", kase), "nicht"],
    answers: [o.target ? answerFor(o.target) : "nicht"],
  };
}

/** "Der Mann kauft den Apfel.": tap the subject, or the object. `target` is the object. */
export function roleItem(
  o: Common & { sentence: string; target: Target; subject: string; ask: "subject" | "object" },
): ArticleItem {
  const object = `${answerFor(o.target)} ${o.target.noun}`;
  // In the order of the sentence, so the order of the buttons gives nothing away.
  const at = (phrase: string) => o.sentence.toLowerCase().indexOf(phrase.toLowerCase());
  if (at(object) < 0 || at(o.subject) < 0) throw new Error(`${o.id}: a phrase is not in the sentence`);
  const options = at(object) < at(o.subject) ? [object, o.subject] : [o.subject, object];
  return {
    ...base(o, o.target, kapitelOf(o.target)),
    type: "role",
    kind: "choice",
    prompt: o.sentence,
    options,
    answers: [o.ask === "object" ? object : o.subject],
    roles: { subject: o.subject, object, ask: o.ask },
  };
}

/** Rebuild the sentence. `sentences` are all the accepted orders, without the end mark. */
export function tilesItem(
  o: Common & { tiles: string[]; sentences: string[]; end?: string; target: Target },
): ArticleItem {
  return {
    // The meaning is the prompt here, as in the grammar exercises, so it isn't given a second time.
    ...base({ ...o, english: null }, o.target, kapitelOf(o.target)),
    type: "tiles",
    kind: "order",
    prompt: o.english ?? "",
    tiles: o.tiles,
    end: o.end ?? ".",
    answers: o.sentences,
  };
}

// --- memorising the gender ---

const TIME_WORD =
  /^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Frühling|Sommer|Herbst|Winter)$/;

/** A day, a month or a season. */
export function isTimeWord(noun: string): boolean {
  return TIME_WORD.test(noun);
}

/** The rule of thumb behind a noun's article, or null. A noun that breaks its rule gets none. */
export function genderClue(noun: string, article: Article): string | null {
  if (article === "der" && isTimeWord(noun)) return "Days, months and seasons are der.";
  const rules: [RegExp, Article][] = [
    [/.(ung|heit|keit|schaft|ion)$/, "die"],
    [/.(chen|lein)$/, "das"],
  ];
  for (const [pattern, gender] of rules) {
    const ending = pattern.exec(noun)?.[1];
    if (ending && gender === article) return `Nouns ending in -${ending} are almost always ${gender}.`;
  }
  return null;
}

// --- explanations ---

/** "Hund is masculine (der)", "Hunde is plural". */
function nounFact({ noun, slot }: Target): string {
  return slot === "plural" ? `${noun} is plural` : `${noun} is ${GENDER[slot]} (${slot})`;
}

const ROLE_FACT: Record<Role, (t: Target) => string> = {
  subject: () => "the subject of the sentence",
  "after-sein": () => "comes after 'sein', which keeps the subject form",
  object: (t) => (t.verb ? `the object of '${t.verb}'` : "the object of the sentence"),
  "after-fuer": () => "comes after 'für', which takes the object form",
};

/** Why the right article is right: gender + what the noun does in the sentence. */
export function rule(target: Target): string {
  const right = answerFor(target);
  if (!target.role) {
    if (target.slot === "plural") return `${target.noun} is plural, and the plural article is always die.`;
    const clue = genderClue(target.noun, target.slot) ?? `Learn the two together: ${right} ${target.noun}.`;
    return `${nounFact(target)}. ${clue}`;
  }
  const line = `${nounFact(target)} and ${ROLE_FACT[target.role](target)}, so it is ${right} ${target.noun}.`;
  if (caseOf(target.role) === "nominative") return line;
  return target.slot === "der"
    ? `${line} Only masculine changes for the object.`
    : `${line} Only masculine changes for the object, so this one stays the same.`;
}

const OTHER_KIND: [Determiner, string][] = [
  ["definite", "is a definite article (the)"],
  ["indefinite", "is an indefinite article (a)"],
  ["kein", "is a form of kein (not a, no)"],
  ["mein", "means 'my'"],
  ["dein", "means 'your'"],
  ["sein", "means 'his' or 'its'"],
  ["ihr", "means 'her' or 'their'"],
  ["unser", "means 'our'"],
  ["euer", "means 'your', for several people"],
];

const DATIVE = /^(dem|der|(k?ein|mein|dein|sein|ihr|unser|eur)(em|er))$/;

/**
 * What kind of mistake a wrong article is, or null when the rules can't tell. The subject/object mix-up
 * comes first: "der" for "den" is that, not another gender.
 */
export function mistake(target: Target, given: string): string | null {
  const form = normalize(given).toLowerCase();
  const { det, slot, noun } = target;
  const kase: Case = target.role ? caseOf(target.role) : "nominative";
  const other: Case = kase === "nominative" ? "accusative" : "nominative";
  if (!form || form === answerFor(target)) return null;

  if (form === "nicht") return `'nicht' doesn't go with a noun like this: ein, or no article, becomes kein.`;
  if (articleForm(det, slot, other) === form) {
    return kase === "accusative"
      ? `'${form}' is the subject form, but ${noun} is not the subject here.`
      : `'${form}' is the object form, but ${noun} is not an object here.`;
  }
  const belongsTo = (k: Case) => SLOTS.filter((s) => articleForm(det, s, k) === form).map((s) => SLOT_NAME[s]);
  const same = belongsTo(kase);
  if (same.length > 0) return `'${form}' goes with ${same.join(" and ")} nouns, but ${noun} is ${SLOT_NAME[slot]}.`;
  if (belongsTo(other).length > 0) {
    return `'${form}' is the ${other === "accusative" ? "object" : "subject"} form for ${belongsTo(other).join(" and ")} nouns, but ${noun} is ${SLOT_NAME[slot]}.`;
  }
  for (const [kind, name] of OTHER_KIND) {
    const isForm = [...formsOf(kind, "nominative"), ...formsOf(kind, "accusative")].includes(form);
    if (kind !== det && isForm) return `'${form}' ${name}. This sentence needs ${cueFor(det)}.`;
  }
  if (DATIVE.test(form)) return `'${form}' is a form for another case. This sentence doesn't use it.`;
  return null;
}

/** The article the learner used: the answer itself, or the word before the noun in a whole sentence. */
function givenArticle(target: Target, given: string): string | null {
  const words = normalize(given).split(" ");
  if (words.length === 1) return words[0] || null;
  const at = words.findIndex((w) => w.toLowerCase() === target.noun.toLowerCase());
  return at > 0 ? words[at - 1]! : null;
}

function roleMistake({ subject, object, ask }: NonNullable<ArticleItem["roles"]>): string {
  return ask === "object"
    ? `${capitalise(subject)} is the subject: it does the action.`
    : `${capitalise(object)} is the object: the action is done to it.`;
}

/**
 * Shown after every answer: for a wrong one the kind of mistake first, then the rule, then the
 * exercise's own note.
 */
export function explain(item: ArticleItem, given: string): string {
  const { target, roles } = item;
  const parts: (string | null)[] = [];
  if (!isCorrect(item, given)) {
    if (roles) parts.push(roleMistake(roles));
    else if (item.type === "tiles") {
      // "Den Koch schneidet der Fisch": the order is fine, the articles are on the wrong nouns.
      const article = givenArticle(target!, given);
      parts.push(
        (article && mistake(target!, article)) ||
          "The words are right, but the order isn't. In a statement the verb is the second part.",
      );
    } else if (target) {
      const article = givenArticle(target, given);
      parts.push(article ? mistake(target, article) : null);
    }
  }
  if (target) parts.push(rule(target));
  parts.push(item.why);
  return parts.filter(Boolean).join(" ");
}
