// The Learn cards of the Articles section: short, the table first. The forms come from the same
// tables as the exercises (forms.ts), so a card can't disagree with an answer. No AI.
import {
  articleForm,
  POSSESSIVES,
  SLOTS,
  type Case,
  type Determiner,
  type Kapitel,
  type Slot,
} from "@/features/articles/forms";

/** The cells are in the order of SLOTS. A cell takes the color of its slot (the plural takes die's); null is a form that doesn't exist. */
export type FormCell = { slot: Slot; text: string | null };
export type FormTable = { title?: string; rows: { label: string; cells: FormCell[] }[] };

/** A German sentence; `marks` are the parts to color: the article and its noun. */
export type Example = { german: string; english: string; marks: { text: string; slot: Slot }[] };

export type LearnCard = {
  id: string;
  /** Decides when it is listed. Never shown. */
  kapitel: Kapitel;
  title: string;
  tables: FormTable[];
  points: string[];
  examples: Example[];
};

const CASE_LABEL: Record<Case, string> = { nominative: "Subject", accusative: "Object" };

function row(label: string, det: Determiner, kase: Case) {
  return { label, cells: SLOTS.map((slot) => ({ slot, text: articleForm(det, slot, kase) })) };
}

function table(title: string, det: Determiner, cases: Case[]): FormTable {
  return { title, rows: cases.map((kase) => row(CASE_LABEL[kase], det, kase)) };
}

const ex = (german: string, english: string, ...marks: [string, Slot][]): Example => ({
  german,
  english,
  marks: marks.map(([text, slot]) => ({ text, slot })),
});

const BOTH: Case[] = ["nominative", "accusative"];

/** Whose it is, for the possessives. */
const OWNER: Record<(typeof POSSESSIVES)[number], string> = {
  mein: "ich · my",
  dein: "du · your",
  sein: "er, es · his, its",
  ihr: "sie · her, their",
  unser: "wir · our",
  euer: "ihr · your",
};

export const LEARN_CARDS: readonly LearnCard[] = [
  {
    id: "der-die-das",
    kapitel: 2,
    title: "der, die, das: the",
    tables: [{ rows: [row("the", "definite", "nominative")] }],
    points: [
      "Every German noun has a gender: masculine (der), feminine (die) or neuter (das).",
      "The gender belongs to the word, not to the thing. It can't be guessed from the meaning.",
    ],
    examples: [
      ex("Der Computer ist neu.", "The computer is new.", ["Der Computer", "der"]),
      ex("Die Schule ist groß.", "The school is big.", ["Die Schule", "die"]),
      ex("Das Auto ist alt.", "The car is old.", ["Das Auto", "das"]),
    ],
  },
  {
    id: "remember-the-gender",
    kapitel: 2,
    title: "How to remember the gender",
    tables: [],
    points: [
      "Learn the article with the noun, as one word: not Straße, but die Straße.",
      "Keep one color for each article, as in this app, and picture the thing in that color.",
      "Say it aloud with its plural: das Buch, die Bücher.",
      "For the words below, a rule of thumb helps. For all others, learn the two together.",
    ],
    examples: [],
  },
  {
    id: "gender-clues",
    kapitel: 2,
    title: "Endings that give the article away",
    tables: [],
    points: [
      "die: nouns ending in -ung, -heit, -keit, -schaft and -ion, and words for women ending in -in.",
      "das: nouns ending in -chen and -lein.",
      "der: days, months and seasons.",
      "These are guides, not laws: der Kuchen ends in -chen, and das Stadion in -ion.",
    ],
    examples: [
      ex("die Rechnung", "bill", ["die Rechnung", "die"]),
      ex("die Möglichkeit", "possibility", ["die Möglichkeit", "die"]),
      ex("die Information", "information", ["die Information", "die"]),
      ex("die Kollegin", "colleague (woman)", ["die Kollegin", "die"]),
      ex("das Würstchen", "small sausage", ["das Würstchen", "das"]),
      ex("der Montag", "Monday", ["der Montag", "der"]),
    ],
  },
  {
    id: "plural",
    kapitel: 2,
    title: "The plural is always die",
    tables: [],
    points: [
      "In the plural the gender no longer matters: every noun takes die.",
      "The noun itself usually changes too, so learn the plural with the word.",
    ],
    examples: [
      ex("der Stift, die Stifte", "pen, pens", ["der Stift", "der"], ["die Stifte", "plural"]),
      ex("die Frage, die Fragen", "question, questions", ["die Frage", "die"], ["die Fragen", "plural"]),
      ex("das Buch, die Bücher", "book, books", ["das Buch", "das"], ["die Bücher", "plural"]),
    ],
  },
  {
    id: "ein-eine",
    kapitel: 3,
    title: "ein, eine: a",
    tables: [{ rows: [row("the", "definite", "nominative"), row("a", "indefinite", "nominative")] }],
    points: [
      "der and das words take ein, die words take eine.",
      "There is no plural of ein, just as English has no plural of a: Das sind Schiffe.",
    ],
    examples: [
      ex("Das ist ein Turm.", "That is a tower.", ["ein Turm", "der"]),
      ex("Das ist eine Brücke.", "That is a bridge.", ["eine Brücke", "die"]),
      ex("Das ist ein Schiff.", "That is a ship.", ["ein Schiff", "das"]),
    ],
  },
  {
    id: "new-or-known",
    kapitel: 3,
    title: "ein or der? New or known",
    tables: [],
    points: [
      "New in the conversation: ein, eine.",
      "Mentioned before, or both of you know which one: der, die, das.",
    ],
    examples: [
      ex("Das ist eine Kirche. Die Kirche ist alt.", "That is a church. The church is old.", ["eine Kirche", "die"], ["Die Kirche", "die"]),
      ex("Hier ist ein Park. Der Park ist schön.", "Here is a park. The park is beautiful.", ["ein Park", "der"], ["Der Park", "der"]),
    ],
  },
  {
    id: "kein",
    kapitel: 3,
    title: "kein, keine: not a, no",
    tables: [{ rows: [row("a", "indefinite", "nominative"), row("not a", "kein", "nominative")] }],
    points: ["kein is ein with a k, and takes the same endings.", "Unlike ein, it has a plural: keine."],
    examples: [
      ex("Das ist kein Bus.", "That is not a bus.", ["kein Bus", "der"]),
      ex("Das ist keine Kirche.", "That is not a church.", ["keine Kirche", "die"]),
      ex("Das sind keine Tickets.", "Those are not tickets.", ["keine Tickets", "plural"]),
    ],
  },
  {
    id: "kein-or-nicht",
    kapitel: 3,
    title: "kein or nicht?",
    tables: [],
    points: [
      "kein: for a noun that would have ein, or no article.",
      "nicht: for everything else, such as a verb, an adjective, a place, or a noun with der, die or das.",
    ],
    examples: [
      ex("Das ist ein Hotel. Das ist kein Hotel.", "That is a hotel. That is not a hotel.", ["ein Hotel", "das"], ["kein Hotel", "das"]),
      ex("Das Hotel ist nicht schön.", "The hotel is not nice.", ["Das Hotel", "das"]),
      ex("Das ist nicht der Bahnhof.", "That is not the station.", ["der Bahnhof", "der"]),
    ],
  },
  {
    id: "no-article",
    kapitel: 3,
    title: "When there is no article",
    tables: [],
    points: [
      "Jobs after sein: Ich bin Lehrer, not ein Lehrer.",
      "Names, cities and most countries: Ich komme aus Polen. A few countries do have one: die Schweiz, die Türkei.",
      "The plural of ein: Das sind Schiffe.",
    ],
    examples: [
      ex("Ich bin Lehrerin.", "I am a teacher (a woman)."),
      ex("Wir wohnen in Hamburg.", "We live in Hamburg."),
    ],
  },
  {
    id: "subject-or-object",
    kapitel: 4,
    title: "Subject or object?",
    tables: [],
    points: [
      "The subject does the action, and the verb agrees with it. This form is called the nominative.",
      "The object is what the action is done to: what you have, buy, eat or see. This form is called the accusative.",
      "After sein there is no object: Das ist ein Apfel.",
      "The object can come first. The article still shows which is which.",
    ],
    examples: [
      ex("Der Mann kauft den Apfel.", "The man is buying the apple.", ["Der Mann", "der"], ["den Apfel", "der"]),
      ex("Den Apfel kauft der Mann.", "The man is buying the apple.", ["Den Apfel", "der"], ["der Mann", "der"]),
    ],
  },
  {
    id: "accusative",
    kapitel: 4,
    title: "Only masculine changes",
    tables: [table("the", "definite", BOTH), table("a", "indefinite", BOTH), table("not a", "kein", BOTH)],
    points: [
      "der becomes den, ein becomes einen, kein becomes keinen.",
      "Feminine, neuter and plural look the same as subject and as object.",
    ],
    examples: [
      ex("Ich möchte einen Kaffee.", "I would like a coffee.", ["einen Kaffee", "der"]),
      ex("Ich nehme die Suppe.", "I'll take the soup.", ["die Suppe", "die"]),
      ex("Wir kaufen ein Brot.", "We are buying a loaf of bread.", ["ein Brot", "das"]),
      ex("Er hat keinen Stift.", "He doesn't have a pen.", ["keinen Stift", "der"]),
    ],
  },
  {
    id: "object-verbs",
    kapitel: 4,
    title: "Verbs that take an object",
    tables: [],
    points: [
      "haben, brauchen, kaufen, nehmen, möchten, mögen, essen, trinken, sehen, suchen, finden: all take an object.",
      "To find the object, ask what: What do I need? The table.",
    ],
    examples: [
      ex("Ich brauche einen Tisch.", "I need a table.", ["einen Tisch", "der"]),
      ex("Siehst du den Bus?", "Do you see the bus?", ["den Bus", "der"]),
    ],
  },
  {
    id: "mein",
    kapitel: 5,
    title: "mein, meine: my",
    tables: [table("my", "mein", BOTH)],
    points: [
      "mein takes the same endings as kein.",
      "The ending follows the noun, not the owner: a man also says meine Schwester.",
    ],
    examples: [
      ex("Das ist mein Bruder.", "That is my brother.", ["mein Bruder", "der"]),
      ex("Ich besuche meinen Bruder.", "I am visiting my brother.", ["meinen Bruder", "der"]),
      ex("Meine Eltern wohnen in Polen.", "My parents live in Poland.", ["Meine Eltern", "plural"]),
    ],
  },
  {
    id: "possessives",
    kapitel: 5,
    title: "Whose is it?",
    tables: [{ title: "As the subject", rows: POSSESSIVES.map((p) => row(OWNER[p], p, "nominative")) }],
    points: [
      "First pick the word by the owner: Tom, sein; Anna, ihr.",
      "Then pick the ending by the noun: sein Bruder, seine Schwester.",
      "euer loses an e before an ending: eure.",
    ],
    examples: [
      ex("Tom hat eine Schwester. Seine Schwester ist nett.", "Tom has a sister. His sister is nice.", ["eine Schwester", "die"], ["Seine Schwester", "die"]),
      ex("Anna hat einen Bruder. Ihr Bruder ist nett.", "Anna has a brother. Her brother is nice.", ["einen Bruder", "der"], ["Ihr Bruder", "der"]),
    ],
  },
  {
    id: "fuer",
    kapitel: 6,
    title: "für takes the object form",
    tables: [{ title: "after für", rows: [row("the", "definite", "accusative"), row("a", "indefinite", "accusative"), row("my", "mein", "accusative")] }],
    points: [
      "After für the article is always in the object form (accusative), whatever the verb is.",
      "So again only masculine changes: für den, für einen, für meinen.",
    ],
    examples: [
      ex("Das Geschenk ist für den Chef.", "The present is for the boss.", ["Das Geschenk", "das"], ["den Chef", "der"]),
      ex("Die Einladung ist für meine Freundin.", "The invitation is for my friend (a woman).", ["Die Einladung", "die"], ["meine Freundin", "die"]),
      ex("Das Eis ist für das Kind.", "The ice cream is for the child.", ["Das Eis", "das"], ["das Kind", "das"]),
    ],
  },
];
