// The fixed exercises of the Articles section. Written by hand, no AI. Words come from the book's
// list up to the exercise's own Kapitel (reference/netzwerk-neu-a1/vocabulary.md). Answers, Kapitel
// and explanations are worked out by the builders (items.ts) from the noun's gender below and its
// role in the sentence; only the sentence and its meaning are written here.
import type { Determiner, Kapitel, Slot } from "@/features/articles/forms";
import {
  fixItem,
  gapItem,
  keinNichtItem,
  roleItem,
  tilesItem,
  type ArticleItem,
  type Target,
} from "@/features/articles/items";

/** Every noun used below, once, with its gender; plural forms are "plural". */
export const NOUNS = {
  Apfel: "der", Apfelsaft: "der", Arzt: "der", Ausflug: "der", Bahnhof: "der", Ball: "der", Beruf: "der",
  Bruder: "der", Bus: "der", Chef: "der", Computer: "der", Einkaufswagen: "der", Einkaufszettel: "der",
  Film: "der", Fisch: "der", Fluss: "der", Freund: "der", Gast: "der", Großvater: "der",
  Hamster: "der", Hund: "der", Hunger: "der", Kaffee: "der", Kalender: "der", Koch: "der", Kuchen: "der",
  Kurs: "der", Löffel: "der", Montag: "der", Onkel: "der", Opa: "der", Park: "der", Plan: "der", Saft: "der", Salat: "der",
  Schlüssel: "der", Sommer: "der", Januar: "der", Stift: "der", Supermarkt: "der", Tee: "der", Teller: "der",
  Termin: "der", Tisch: "der", Turm: "der", Vater: "der",

  Anmeldung: "die", Ausstellung: "die", Banane: "die", Besprechung: "die", Bestellung: "die", Brücke: "die",
  Chefin: "die", Einladung: "die", Fahrkarte: "die", Freundin: "die", Gurke: "die",
  Information: "die", Karte: "die", Kellnerin: "die", Kirche: "die", Kollegin: "die", Lehrerin: "die",
  Lust: "die", Milch: "die", Möglichkeit: "die", Oma: "die", Party: "die", Pizza: "die",
  Pünktlichkeit: "die", Rechnung: "die", Schule: "die", Schwester: "die", Straße: "die", Straßenbahn: "die",
  Suppe: "die", Tochter: "die", Tüte: "die", "U-Bahn": "die", Überraschung: "die", Zeit: "die", Ärztin: "die",

  Auto: "das", Baby: "das", Bild: "das", Brot: "das", Brötchen: "das", Buch: "das", Fahrrad: "das", Fest: "das",
  Fleisch: "das", Hotel: "das", Hähnchen: "das", Kind: "das", Kino: "das", Krankenhaus: "das",
  Haus: "das", Mädchen: "das", Motorrad: "das", Museum: "das", Rathaus: "das", Schiff: "das", Schnitzel: "das",
  Taxi: "das", Zimmer: "das",

  Autos: "plural", Bücher: "plural", Eier: "plural", Eltern: "plural", Fotos: "plural", Fragen: "plural",
  Geschwister: "plural", Gläser: "plural", Großeltern: "plural", Hausaufgaben: "plural", Kinder: "plural",
  Medikamente: "plural", Schiffe: "plural", Söhne: "plural", Tabletten: "plural", Tickets: "plural",
  Tomaten: "plural", Zwiebeln: "plural",
} as const satisfies Record<string, Slot>;

type Noun = keyof typeof NOUNS;
/** What the noun does: an object is written with its verb, "object:haben". */
type As = "subject" | "after-sein" | "after-fuer" | `object:${string}`;

function t(noun: Noun, det: Determiner, as: As): Target {
  const target = { noun, slot: NOUNS[noun], det };
  return as === "subject" || as === "after-sein" || as === "after-fuer"
    ? { ...target, role: as }
    : { ...target, role: "object", verb: as.slice("object:".length) };
}

type Extra = { kapitel?: Kapitel; note?: string; options?: string[] };
const source = "fixed" as const;

// The id is made from the exercise itself: adding or moving one never mixes up the phone's counts.
const gap =
  (type: "choose" | "type" | "possessive") =>
  (sentence: string, english: string, target: Target, extra: Extra = {}) =>
    gapItem({ id: `fixed:${type}:${target.det}:${sentence}`, source, type, sentence, english, target, ...extra });
const choose = gap("choose");
const type = gap("type");
const possessive = gap("possessive");

const which = (noun: Noun, english: string, extra: Extra = {}) =>
  gapItem({
    id: `fixed:which:${noun}`,
    source,
    type: "which",
    sentence: `___ ${noun}`,
    english,
    target: { noun, slot: NOUNS[noun], det: "definite", role: null },
    ...extra,
  });

const fix = (wrong: string, sentence: string, english: string, target: Target, extra: Extra = {}) =>
  fixItem({ id: `fixed:fix:${wrong}:${sentence}`, source, wrong, sentence, english, target, ...extra });

const kein = (sentence: string, english: string, target: Target, extra: Extra = {}) =>
  keinNichtItem({ id: `fixed:kein-nicht:${sentence}`, source, sentence, english, target, ...extra });

const nicht = (kapitel: Kapitel, sentence: string, english: string, note: string) =>
  keinNichtItem({ id: `fixed:kein-nicht:${sentence}`, source, sentence, english, target: null, kapitel, note });

const role = (
  ask: "subject" | "object",
  sentence: string,
  english: string,
  subject: string,
  target: Target,
  extra: Extra = {},
) => roleItem({ id: `fixed:role:${ask}:${sentence}`, source, ask, sentence, english, subject, target, ...extra });

/** The first sentence gives the tiles; the others are orders that are right too. */
const tiles = (sentences: [string, ...string[]], english: string, target: Target, extra: Extra = {}) => {
  const [first, ...rest] = sentences[0].split(" ");
  // The first word in small letters, or its capital would show where it goes; nouns keep theirs.
  return tilesItem({
    id: `fixed:tiles:${sentences[0]}`,
    source,
    tiles: [first!.toLowerCase(), ...rest],
    sentences,
    english,
    target,
    ...extra,
  });
};

const MENTIONED = "It was mentioned just before, so it is the one we both know: der, die or das.";
const ADJECTIVE = "The sentence says no to an adjective, so it takes nicht.";
const WHOLE = "The sentence says no to the action, so it takes nicht.";
const KNOWN = "The noun already has der, die or das, so it takes nicht.";
const PLACE = "The sentence says no to a place, so it takes nicht.";
const WOMAN = "Words for women ending in -in are die.";

const KAPITEL_2: ArticleItem[] = [
  which("Rechnung", "bill"),
  which("Möglichkeit", "possibility"),
  which("Information", "information"),
  which("Kollegin", "colleague (woman)", { note: WOMAN }),
  which("Straße", "street"),
  which("Montag", "Monday"),
  which("Beruf", "job"),
  which("Computer", "computer"),
  which("Zimmer", "room"),
  which("Museum", "museum"),
  which("Buch", "book"),
  which("Bücher", "books"),
  which("Fragen", "questions"),
  which("Autos", "cars"),

  choose("___ Computer ist neu.", "The computer is new.", t("Computer", "definite", "subject")),
  choose("___ Auto ist alt.", "The car is old.", t("Auto", "definite", "subject")),
  choose("___ Kellnerin kommt aus Spanien.", "The waitress comes from Spain.", t("Kellnerin", "definite", "subject"), { note: WOMAN }),
  choose("Wo ist ___ Schlüssel?", "Where is the key?", t("Schlüssel", "definite", "subject")),
  choose("Wo ist ___ Krankenhaus?", "Where is the hospital?", t("Krankenhaus", "definite", "subject")),
  choose("Wie heißt ___ Straße?", "What is the street called?", t("Straße", "definite", "subject")),
  choose("Wann ist ___ Kurs?", "When is the course?", t("Kurs", "definite", "subject")),
  choose("Wo ist ___ Rechnung?", "Where is the bill?", t("Rechnung", "definite", "subject")),
  choose("Wo sind ___ Tabletten?", "Where are the tablets?", t("Tabletten", "definite", "subject")),
  choose("Wo sind ___ Medikamente?", "Where are the medicines?", t("Medikamente", "definite", "subject")),
  choose("___ Bücher sind alt.", "The books are old.", t("Bücher", "definite", "subject")),

  type("Wo ist ___ Stift?", "Where is the pen?", t("Stift", "definite", "subject")),
  type("___ Zimmer ist groß.", "The room is big.", t("Zimmer", "definite", "subject")),
  type("___ Ärztin arbeitet viel.", "The doctor (a woman) works a lot.", t("Ärztin", "definite", "subject"), { note: WOMAN }),
  type("Wie alt ist ___ Schule?", "How old is the school?", t("Schule", "definite", "subject")),
  type("___ Kino ist super.", "The cinema is great.", t("Kino", "definite", "subject")),
  type("Wann ist ___ Termin?", "When is the appointment?", t("Termin", "definite", "subject")),
  type("Wo sind ___ Gläser?", "Where are the glasses?", t("Gläser", "definite", "subject")),
  type("___ Fotos sind toll.", "The photos are great.", t("Fotos", "definite", "subject")),

  fix("die", "Wo ist ___ Schlüssel?", "Where is the key?", t("Schlüssel", "definite", "subject")),
  fix("das", "___ Straße ist alt.", "The street is old.", t("Straße", "definite", "subject")),
  fix("der", "___ Buch ist neu.", "The book is new.", t("Buch", "definite", "subject")),
  fix("das", "___ Arzt arbeitet viel.", "The doctor works a lot.", t("Arzt", "definite", "subject")),
  fix("die", "___ Krankenhaus ist groß.", "The hospital is big.", t("Krankenhaus", "definite", "subject")),
  fix("das", "___ Fotos sind super.", "The photos are great.", t("Fotos", "definite", "subject")),

  tiles(["Der Kurs ist am Montag", "Am Montag ist der Kurs"], "The course is on Monday.", t("Kurs", "definite", "subject")),
  tiles(["Das Auto ist neu", "Neu ist das Auto"], "The car is new.", t("Auto", "definite", "subject")),
  tiles(
    ["Die Kollegin arbeitet am Samstag", "Am Samstag arbeitet die Kollegin"],
    "The colleague works on Saturday.",
    t("Kollegin", "definite", "subject"),
  ),
  tiles(["Die Fotos sind toll", "Toll sind die Fotos"], "The photos are great.", t("Fotos", "definite", "subject")),
];

const KAPITEL_3: ArticleItem[] = [
  which("Ausstellung", "exhibition", { kapitel: 3 }),
  which("Sommer", "summer", { kapitel: 3 }),
  which("Januar", "January", { kapitel: 3 }),

  choose("Das ist ___ Bahnhof.", "That is a station.", t("Bahnhof", "indefinite", "after-sein")),
  choose("Das ist ___ Kirche.", "That is a church.", t("Kirche", "indefinite", "after-sein")),
  choose("Das ist ___ Schiff.", "That is a ship.", t("Schiff", "indefinite", "after-sein")),
  choose("Das ist ___ Turm.", "That is a tower.", t("Turm", "indefinite", "after-sein")),
  choose("Das ist ___ Rathaus.", "That is a town hall.", t("Rathaus", "indefinite", "after-sein")),
  choose("Hier ist ___ Brücke.", "Here is a bridge.", t("Brücke", "indefinite", "subject")),
  choose("Das ist ___ Bus, das ist eine Straßenbahn.", "That is not a bus, that is a tram.", t("Bus", "kein", "after-sein")),
  choose("Das sind ___ Schiffe.", "Those are not ships.", t("Schiffe", "kein", "after-sein")),
  choose("Das ist eine Kirche. ___ Kirche ist alt.", "That is a church. The church is old.", t("Kirche", "definite", "subject"), {
    kapitel: 3,
    options: ["Der", "Die", "Eine"],
    note: MENTIONED,
  }),
  choose("Das ist ein Schiff. ___ Schiff ist groß.", "That is a ship. The ship is big.", t("Schiff", "definite", "subject"), {
    kapitel: 3,
    options: ["Der", "Das", "Ein"],
    note: MENTIONED,
  }),
  choose("Das ist ein Park. ___ Park ist schön.", "That is a park. The park is beautiful.", t("Park", "definite", "subject"), {
    kapitel: 3,
    options: ["Der", "Das", "Ein"],
    note: MENTIONED,
  }),

  type("Das ist ___ Fahrrad.", "That is a bicycle.", t("Fahrrad", "indefinite", "after-sein")),
  type("Das ist ___ Fahrkarte.", "That is a ticket.", t("Fahrkarte", "indefinite", "after-sein")),
  type("Das ist ___ Film.", "That is a film.", t("Film", "indefinite", "after-sein")),
  type("Das ist ___ Plan.", "That is not a plan.", t("Plan", "kein", "after-sein")),
  type("Das ist ___ Bild.", "That is not a picture.", t("Bild", "kein", "after-sein")),
  type("Das ist ___ Straßenbahn.", "That is not a tram.", t("Straßenbahn", "kein", "after-sein")),
  type("Das sind ___ Tickets.", "Those are not tickets.", t("Tickets", "kein", "after-sein")),

  fix("ein", "Das ist ___ Brücke.", "That is a bridge.", t("Brücke", "indefinite", "after-sein")),
  fix("eine", "Das ist ___ Bus.", "That is a bus.", t("Bus", "indefinite", "after-sein")),
  fix("ein", "Das ist ___ Fahrkarte.", "That is a ticket.", t("Fahrkarte", "indefinite", "after-sein")),
  fix("eine", "Das ist ___ Schiff.", "That is a ship.", t("Schiff", "indefinite", "after-sein")),
  fix("kein", "Das ist ___ Kirche.", "That is not a church.", t("Kirche", "kein", "after-sein")),
  fix("keine", "Das ist ___ Taxi.", "That is not a taxi.", t("Taxi", "kein", "after-sein")),
  fix("kein", "Das sind ___ Tickets.", "Those are not tickets.", t("Tickets", "kein", "after-sein")),

  kein("Das ist ___ Hotel, das ist ein Museum.", "That is not a hotel, that is a museum.", t("Hotel", "kein", "after-sein")),
  kein("Das ist ___ U-Bahn, das ist ein Zug.", "That is not an underground train, that is a train.", t("U-Bahn", "kein", "after-sein")),
  kein("Das ist ___ Fluss, das ist ein Hafen.", "That is not a river, that is a harbour.", t("Fluss", "kein", "after-sein")),
  kein("Das sind ___ Fotos, das sind Plakate.", "Those are not photos, those are posters.", t("Fotos", "kein", "after-sein")),
  nicht(3, "Das Hotel ist ___ schön.", "The hotel is not nice.", ADJECTIVE),
  nicht(3, "Die Kirche ist ___ alt.", "The church is not old.", ADJECTIVE),
  nicht(3, "Der Bus kommt heute ___.", "The bus isn't coming today.", WHOLE),
  nicht(3, "Das ist ___ der Hafen.", "That is not the harbour.", KNOWN),
  nicht(3, "Wir wohnen ___ in Hamburg.", "We don't live in Hamburg.", PLACE),

  tiles(["Das ist ein Schiff", "Ein Schiff ist das"], "That is a ship.", t("Schiff", "indefinite", "after-sein")),
  tiles(["Hier ist eine Brücke", "Eine Brücke ist hier"], "Here is a bridge.", t("Brücke", "indefinite", "subject")),
  tiles(
    ["Das ist leider kein Taxi", "Leider ist das kein Taxi"],
    "Unfortunately, that is not a taxi.",
    t("Taxi", "kein", "after-sein"),
  ),
  tiles(["Das ist keine Kirche", "Keine Kirche ist das"], "That is not a church.", t("Kirche", "kein", "after-sein")),
];

const KAPITEL_4: ArticleItem[] = [
  which("Brötchen", "bread roll", { kapitel: 4 }),
  which("Hähnchen", "chicken (to eat)", { kapitel: 4 }),
  which("Einladung", "invitation", { kapitel: 4 }),

  choose("Ich habe ___ Computer.", "I have a computer.", t("Computer", "indefinite", "object:haben")),
  choose("Ich möchte ___ Kaffee.", "I would like a coffee.", t("Kaffee", "indefinite", "object:möchten")),
  choose("Er isst ___ Apfel.", "He is eating an apple.", t("Apfel", "indefinite", "object:essen")),
  choose("Ich esse ___ Banane.", "I am eating a banana.", t("Banane", "indefinite", "object:essen")),
  choose("Ich nehme ___ Brötchen.", "I'll take a bread roll.", t("Brötchen", "indefinite", "object:nehmen")),
  choose("Ich nehme ___ Apfelsaft.", "I'll take the apple juice.", t("Apfelsaft", "definite", "object:nehmen")),
  choose("Das ist ein Kuchen. Ich nehme ___ Kuchen.", "That is a cake. I'll take the cake.", t("Kuchen", "definite", "object:nehmen")),
  choose("Siehst du ___ Supermarkt?", "Do you see the supermarket?", t("Supermarkt", "definite", "object:sehen")),
  choose("Er trinkt ___ Milch.", "He is drinking the milk.", t("Milch", "definite", "object:trinken")),
  choose("Wir grillen ___ Fleisch.", "We are grilling the meat.", t("Fleisch", "definite", "object:grillen")),
  choose("Ich schneide ___ Zwiebeln.", "I am cutting the onions.", t("Zwiebeln", "definite", "object:schneiden")),
  choose("Ich habe ___ Stift.", "I don't have a pen.", t("Stift", "kein", "object:haben")),
  choose("Ich esse ___ Eier.", "I don't eat eggs.", t("Eier", "kein", "object:essen")),

  type("Ich brauche ___ Tisch.", "I need a table.", t("Tisch", "indefinite", "object:brauchen")),
  type("Wir brauchen ___ Einkaufswagen.", "We need a shopping trolley.", t("Einkaufswagen", "indefinite", "object:brauchen")),
  type("Er kauft ___ Tüte.", "He is buying a bag.", t("Tüte", "indefinite", "object:kaufen")),
  type("Wir kaufen ___ Brot.", "We are buying a loaf of bread.", t("Brot", "indefinite", "object:kaufen")),
  type("Ich nehme ___ Fisch.", "I'll take the fish.", t("Fisch", "definite", "object:nehmen")),
  type("Ich nehme ___ Pizza.", "I'll take the pizza.", t("Pizza", "definite", "object:nehmen")),
  type("Ich suche ___ Einkaufszettel.", "I'm looking for the shopping list.", t("Einkaufszettel", "definite", "object:suchen")),
  type("Sie trinkt ___ Tee.", "She doesn't drink tea.", t("Tee", "kein", "object:trinken")),
  type("Ich habe ___ Auto.", "I don't have a car.", t("Auto", "kein", "object:haben")),
  type("Wir kaufen ___ Tomaten.", "We aren't buying any tomatoes.", t("Tomaten", "kein", "object:kaufen")),

  role("object", "Der Mann kauft den Apfel.", "The man is buying the apple.", "Der Mann", t("Apfel", "definite", "object:kaufen")),
  role("object", "Der Koch schneidet den Fisch.", "The cook is cutting the fish.", "Der Koch", t("Fisch", "definite", "object:schneiden")),
  role("object", "Die Kellnerin sucht den Schlüssel.", "The waitress is looking for the key.", "Die Kellnerin", t("Schlüssel", "definite", "object:suchen")),
  role("object", "Das Team braucht einen Plan.", "The team needs a plan.", "Das Team", t("Plan", "indefinite", "object:brauchen")),
  role("object", "Den Saft trinkt der Gast.", "The guest is drinking the juice.", "der Gast", t("Saft", "definite", "object:trinken"), {
    note: "The object can come first; den still shows that it is the object.",
  }),
  role("subject", "Den Kuchen isst der Chef.", "The boss is eating the cake.", "der Chef", t("Kuchen", "definite", "object:essen"), {
    note: "The object can come first; den still shows that it is the object.",
  }),
  role("subject", "Den Koch sucht der Chef.", "The boss is looking for the cook.", "der Chef", t("Koch", "definite", "object:suchen"), {
    note: "The object can come first; den still shows that it is the object.",
  }),
  role("subject", "Einen Stift braucht der Lehrer.", "The teacher needs a pen.", "der Lehrer", t("Stift", "indefinite", "object:brauchen"), {
    note: "The object can come first; einen still shows that it is the object.",
  }),
  role("subject", "Die Frau nimmt den Salat.", "The woman is taking the salad.", "Die Frau", t("Salat", "definite", "object:nehmen")),

  fix("ein", "Ich möchte ___ Kaffee.", "I would like a coffee.", t("Kaffee", "indefinite", "object:möchten")),
  fix("der", "Ich esse ___ Apfel.", "I am eating the apple.", t("Apfel", "definite", "object:essen")),
  fix("ein", "Wir kaufen ___ Kuchen.", "We are buying a cake.", t("Kuchen", "indefinite", "object:kaufen")),
  fix("kein", "Er hat ___ Stift.", "He doesn't have a pen.", t("Stift", "kein", "object:haben")),
  fix("der", "Siehst du ___ Bus?", "Do you see the bus?", t("Bus", "definite", "object:sehen")),
  fix("einen", "Sie kauft ___ Fahrrad.", "She is buying a bicycle.", t("Fahrrad", "indefinite", "object:kaufen")),
  fix("den", "Ich nehme ___ Suppe.", "I'll take the soup.", t("Suppe", "definite", "object:nehmen")),
  fix("einen", "Ich brauche ___ Gurke.", "I need a cucumber.", t("Gurke", "indefinite", "object:brauchen")),
  fix("den", "___ Kaffee ist teuer.", "The coffee is expensive.", t("Kaffee", "definite", "subject"), { kapitel: 4 }),

  kein("Wir haben ___ Zeit.", "We have no time.", t("Zeit", "kein", "object:haben")),
  kein("Ich esse ___ Fleisch.", "I don't eat meat.", t("Fleisch", "kein", "object:essen")),
  kein("Er trinkt ___ Kaffee.", "He doesn't drink coffee.", t("Kaffee", "kein", "object:trinken")),
  kein("Sie hat ___ Fahrrad.", "She doesn't have a bicycle.", t("Fahrrad", "kein", "object:haben")),
  nicht(4, "Das Brot ist ___ frisch.", "The bread is not fresh.", ADJECTIVE),
  nicht(4, "Die Suppe schmeckt ___.", "The soup doesn't taste good.", WHOLE),
  nicht(4, "Ich kaufe den Fisch ___.", "I'm not buying the fish.", KNOWN),
  nicht(4, "Ich koche ___ gern.", "I don't like cooking.", "The sentence says no to gern, so it takes nicht."),

  tiles(["Ich möchte einen Apfel", "Einen Apfel möchte ich"], "I would like an apple.", t("Apfel", "indefinite", "object:möchten")),
  tiles(["Wir brauchen ein Brot", "Ein Brot brauchen wir"], "We need a loaf of bread.", t("Brot", "indefinite", "object:brauchen")),
  tiles(["Er trinkt keinen Kaffee", "Keinen Kaffee trinkt er"], "He doesn't drink coffee.", t("Kaffee", "kein", "object:trinken")),
  tiles(
    ["Der Koch schneidet den Fisch", "Den Fisch schneidet der Koch"],
    "The cook is cutting the fish.",
    t("Fisch", "definite", "object:schneiden"),
  ),
  tiles(
    ["Ich kaufe heute den Kuchen", "Heute kaufe ich den Kuchen", "Den Kuchen kaufe ich heute", "Ich kaufe den Kuchen heute"],
    "I am buying the cake today.",
    t("Kuchen", "definite", "object:kaufen"),
  ),
];

const KAPITEL_5: ArticleItem[] = [
  which("Mädchen", "girl", { kapitel: 5 }),
  which("Besprechung", "meeting", { kapitel: 5 }),
  which("Pünktlichkeit", "punctuality", { kapitel: 5 }),

  possessive("Das ist ___ Schwester.", "That is my sister.", t("Schwester", "mein", "after-sein")),
  possessive("Das ist ___ Bruder.", "That is my brother.", t("Bruder", "mein", "after-sein")),
  possessive("Das ist ___ Kind.", "That is my child.", t("Kind", "mein", "after-sein")),
  possessive("___ Hund ist süß.", "My dog is sweet.", t("Hund", "mein", "subject")),
  possessive("___ Eltern wohnen in Polen.", "My parents live in Poland.", t("Eltern", "mein", "subject")),
  possessive("Ich besuche ___ Oma.", "I am visiting my grandma.", t("Oma", "mein", "object:besuchen")),
  possessive("Ich suche ___ Ball.", "I am looking for my ball.", t("Ball", "mein", "object:suchen")),
  possessive("Ich treffe ___ Bruder.", "I am meeting my brother.", t("Bruder", "mein", "object:treffen")),
  possessive("Ich mache ___ Hausaufgaben.", "I am doing my homework.", t("Hausaufgaben", "mein", "object:machen")),
  possessive("Anna hat einen Bruder. ___ Bruder heißt Tom.", "Anna has a brother. Her brother is called Tom.", t("Bruder", "ihr", "subject"), {
    options: ["Sein", "Ihr", "Ihre"],
  }),
  possessive("Tom hat eine Schwester. ___ Schwester ist Ärztin.", "Tom has a sister. His sister is a doctor.", t("Schwester", "sein", "subject"), {
    options: ["Sein", "Seine", "Ihre"],
  }),
  possessive("Wir haben einen Hund. ___ Hund ist alt.", "We have a dog. Our dog is old.", t("Hund", "unser", "subject"), {
    options: ["Unser", "Unsere", "Euer"],
  }),
  possessive("Du hast ein Motorrad. Ist das ___ Motorrad?", "You have a motorbike. Is that your motorbike?", t("Motorrad", "dein", "after-sein"), {
    options: ["dein", "deine", "sein"],
  }),
  possessive("Ihr habt ein Baby. Wie heißt ___ Baby?", "You two have a baby. What is your baby called?", t("Baby", "euer", "subject"), {
    options: ["unser", "euer", "eure"],
  }),
  possessive("Frau Klein hat zwei Söhne. ___ Söhne sind nett.", "Mrs Klein has two sons. Her sons are nice.", t("Söhne", "ihr", "subject"), {
    options: ["Seine", "Ihr", "Ihre"],
  }),
  possessive("Meine Eltern haben ein Haus. ___ Haus ist klein.", "My parents have a house. Their house is small.", t("Haus", "ihr", "subject"), {
    options: ["Sein", "Ihr", "Ihre"],
  }),

  type("___ Lehrerin kommt aus Österreich.", "Our teacher comes from Austria.", t("Lehrerin", "unser", "subject")),
  type("Wo ist ___ Vater?", "Where is your father?", t("Vater", "dein", "subject")),
  type("Wie alt ist ___ Tochter?", "How old is your daughter? (to two parents)", t("Tochter", "euer", "subject"), {
    note: "euer loses an e before an ending: eure.",
  }),
  type("Das sind ___ Kinder.", "Those are our children.", t("Kinder", "unser", "after-sein")),
  type("Das ist ___ Onkel.", "That is my uncle.", t("Onkel", "mein", "after-sein")),
  type("Ich besuche ___ Großvater.", "I am visiting my grandfather.", t("Großvater", "mein", "object:besuchen")),
  type("Ich suche ___ Karte.", "I am looking for my card.", t("Karte", "mein", "object:suchen")),

  fix("mein", "Das ist ___ Schwester.", "That is my sister.", t("Schwester", "mein", "after-sein")),
  fix("meine", "___ Bruder ist ledig.", "My brother is single.", t("Bruder", "mein", "subject")),
  fix("mein", "___ Großeltern sind zu Hause.", "My grandparents are at home.", t("Großeltern", "mein", "subject")),
  fix("mein", "Ich suche ___ Kalender.", "I am looking for my calendar.", t("Kalender", "mein", "object:suchen")),
  fix("mein", "Ich besuche ___ Opa.", "I am visiting my grandpa.", t("Opa", "mein", "object:besuchen")),
  fix("unser", "Das ist ___ Oma.", "That is our grandma.", t("Oma", "unser", "after-sein")),
  fix("deine", "Ist das ___ Motorrad?", "Is that your motorbike?", t("Motorrad", "dein", "after-sein")),
  fix("euer", "Wo ist ___ Karte?", "Where is your card? (to several people)", t("Karte", "euer", "subject"), {
    note: "euer loses an e before an ending: eure.",
  }),

  role("object", "Meine Mutter trifft meinen Onkel.", "My mother is meeting my uncle.", "Meine Mutter", t("Onkel", "mein", "object:treffen")),
  role("subject", "Meinen Bruder besucht mein Opa.", "My grandpa is visiting my brother.", "mein Opa", t("Bruder", "mein", "object:besuchen"), {
    note: "The object can come first; meinen still shows that it is the object.",
  }),
  role("object", "Meinen Hamster sucht mein Vater.", "My father is looking for my hamster.", "mein Vater", t("Hamster", "mein", "object:suchen"), {
    note: "The object can come first; meinen still shows that it is the object.",
  }),

  kein("Ich habe ___ Geschwister.", "I have no brothers or sisters.", t("Geschwister", "kein", "object:haben"), { kapitel: 5 }),
  kein("Sie hat ___ Kinder.", "She has no children.", t("Kinder", "kein", "object:haben"), { kapitel: 5 }),
  nicht(5, "Das ist ___ mein Hund.", "That is not my dog.", "The noun already has mein, so it takes nicht."),
  nicht(5, "Meine Oma ist ___ krank.", "My grandma is not ill.", ADJECTIVE),

  tiles(["Das ist meine Schwester", "Meine Schwester ist das"], "That is my sister.", t("Schwester", "mein", "after-sein")),
  tiles(["Mein Vater ist zu Hause", "Zu Hause ist mein Vater"], "My father is at home.", t("Vater", "mein", "subject")),
  tiles(
    [
      "Ich besuche heute meinen Bruder",
      "Heute besuche ich meinen Bruder",
      "Meinen Bruder besuche ich heute",
      "Ich besuche meinen Bruder heute",
    ],
    "I am visiting my brother today.",
    t("Bruder", "mein", "object:besuchen"),
  ),
];

const KAPITEL_6: ArticleItem[] = [
  which("Überraschung", "surprise", { kapitel: 6 }),
  which("Bestellung", "order", { kapitel: 6 }),
  which("Anmeldung", "registration", { kapitel: 6 }),

  choose("Das Geschenk ist für ___ Chef.", "The present is for the boss.", t("Chef", "definite", "after-fuer")),
  choose("Das Geschenk ist für ___ Chefin.", "The present is for the boss (a woman).", t("Chefin", "definite", "after-fuer"), { note: WOMAN }),
  choose("Das Eis ist für ___ Mädchen.", "The ice cream is for the girl.", t("Mädchen", "definite", "after-fuer")),
  choose("Die Gabel ist für ___ Salat.", "The fork is for the salad.", t("Salat", "definite", "after-fuer")),
  choose("Wir brauchen Getränke für ___ Party.", "We need drinks for the party.", t("Party", "definite", "after-fuer")),
  choose("Das Picknick ist für ___ Kinder.", "The picnic is for the children.", t("Kinder", "definite", "after-fuer")),
  choose("Ich suche ein Geschenk für ___ Freund.", "I am looking for a present for a friend.", t("Freund", "indefinite", "after-fuer")),
  choose("Wir suchen ein Lokal für ___ Fest.", "We are looking for a place for a party.", t("Fest", "indefinite", "after-fuer")),
  possessive("Die Einladung ist für ___ Freundin.", "The invitation is for my friend (a woman).", t("Freundin", "mein", "after-fuer")),
  possessive("Das Geschenk ist für ___ Vater.", "The present is for my father.", t("Vater", "mein", "after-fuer")),
  possessive("Die Überraschung ist für ___ Eltern.", "The surprise is for my parents.", t("Eltern", "mein", "after-fuer")),

  type("Der Löffel ist für ___ Suppe.", "The spoon is for the soup.", t("Suppe", "definite", "after-fuer")),
  type("Der Teller ist für ___ Kuchen.", "The plate is for the cake.", t("Kuchen", "definite", "after-fuer")),
  type("Das Messer ist für ___ Schnitzel.", "The knife is for the schnitzel.", t("Schnitzel", "definite", "after-fuer")),
  type("Wir haben eine Idee für ___ Ausflug.", "We have an idea for a trip.", t("Ausflug", "indefinite", "after-fuer")),
  type("Ich habe ein Geschenk für ___ Bruder.", "I have a present for my brother.", t("Bruder", "mein", "after-fuer")),

  fix("mein", "Das Geschenk ist für ___ Bruder.", "The present is for my brother.", t("Bruder", "mein", "after-fuer")),
  fix("der", "Der Löffel ist für ___ Kaffee.", "The spoon is for the coffee.", t("Kaffee", "definite", "after-fuer")),
  fix("ein", "Die Karte ist für ___ Kollegin.", "The card is for a colleague (a woman).", t("Kollegin", "indefinite", "after-fuer")),
  fix("den", "Das Messer ist für ___ Fleisch.", "The knife is for the meat.", t("Fleisch", "definite", "after-fuer")),
  fix("ein", "Der Tisch ist für ___ Gast.", "The table is for a guest.", t("Gast", "indefinite", "after-fuer")),

  role("object", "Der Kellner bringt den Teller.", "The waiter brings the plate.", "Der Kellner", t("Teller", "definite", "object:bringen"), { kapitel: 6 }),
  role("subject", "Den Ausflug plant die Familie.", "The family is planning the trip.", "die Familie", t("Ausflug", "definite", "object:planen"), {
    kapitel: 6,
    note: "The object can come first; den still shows that it is the object.",
  }),
  role("subject", "Den Löffel bringt die Kellnerin.", "The waitress is bringing the spoon.", "die Kellnerin", t("Löffel", "definite", "object:bringen"), {
    kapitel: 6,
    note: "The object can come first; den still shows that it is the object.",
  }),

  kein("Ich habe ___ Hunger.", "I'm not hungry.", t("Hunger", "kein", "object:haben"), { kapitel: 6 }),
  kein("Wir haben ___ Lust.", "We don't feel like it.", t("Lust", "kein", "object:haben"), { kapitel: 6 }),
  nicht(6, "Das Eis ist ___ für den Hund.", "The ice cream is not for the dog.", "The sentence says no to 'für den Hund', so it takes nicht."),
  nicht(6, "Das Wetter ist ___ schön.", "The weather is not nice.", ADJECTIVE),

  tiles(
    ["Das Geschenk ist für den Chef", "Für den Chef ist das Geschenk"],
    "The present is for the boss.",
    t("Chef", "definite", "after-fuer"),
  ),
  tiles(
    ["Der Teller ist für den Salat", "Für den Salat ist der Teller"],
    "The plate is for the salad.",
    t("Salat", "definite", "after-fuer"),
  ),
  tiles(
    [
      "Ich suche ein Geschenk für meine Oma",
      "Für meine Oma suche ich ein Geschenk",
      "Ein Geschenk suche ich für meine Oma",
      "Ein Geschenk für meine Oma suche ich",
      "Ich suche für meine Oma ein Geschenk",
    ],
    "I am looking for a present for my grandma.",
    t("Oma", "mein", "after-fuer"),
  ),
];

/** Every fixed exercise, in the order of the book. */
export const FIXED_ITEMS: readonly ArticleItem[] = [
  ...KAPITEL_2,
  ...KAPITEL_3,
  ...KAPITEL_4,
  ...KAPITEL_5,
  ...KAPITEL_6,
];
