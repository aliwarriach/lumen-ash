// Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";

import { articleForm, KAPITEL, taughtIn, type Determiner, type Slot } from "../src/features/articles/forms";
import { FIXED_ITEMS } from "../src/features/articles/exercises";
import { LEARN_CARDS } from "../src/features/articles/learnCards";
import { explain, fixItem, gapItem, genderClue, keinNichtItem, roleItem } from "../src/features/articles/items";
import { answerParts, cueLine, instruction, slotColor } from "../src/features/articles/display";
import { formatKapitel, inKapitel, parseKapitel, pickArticlesRound, restoreKapitel, upToKapitel } from "../src/features/articles/round";
import { savedNounItems, type SavedNoun } from "../src/features/articles/savedNouns";
import { filled, isCorrect } from "../src/features/practice/check";
import { emptyState, nextRound, recordAnswer, seededRandom } from "../src/features/practice/picker";

function noun(german: string, article: SavedNoun["article"], plural: string | null, extra: Partial<SavedNoun> = {}) {
  return { id: german, kind: "noun" as const, german, article, plural, plural_only: false, meaning_en: "x", ...extra };
}
const patterns = (w: SavedNoun) => savedNounItems([w]).map((i) => i.id.split(":")[2]);

test("the article tables, written out by hand", () => {
  const slots: Slot[] = ["der", "die", "das", "plural"];
  const table: [Determiner, (string | null)[], (string | null)[]][] = [
    ["definite", ["der", "die", "das", "die"], ["den", "die", "das", "die"]],
    ["indefinite", ["ein", "eine", "ein", null], ["einen", "eine", "ein", null]],
    ["kein", ["kein", "keine", "kein", "keine"], ["keinen", "keine", "kein", "keine"]],
    ["mein", ["mein", "meine", "mein", "meine"], ["meinen", "meine", "mein", "meine"]],
    ["unser", ["unser", "unsere", "unser", "unsere"], ["unseren", "unsere", "unser", "unsere"]],
    ["euer", ["euer", "eure", "euer", "eure"], ["euren", "eure", "euer", "eure"]],
  ];
  for (const [det, nominative, accusative] of table) {
    assert.deepEqual(slots.map((s) => articleForm(det, s, "nominative")), nominative, det);
    assert.deepEqual(slots.map((s) => articleForm(det, s, "accusative")), accusative, det);
  }
});

test("each form belongs to the Kapitel that teaches it; other possessives have no accusative yet", () => {
  assert.equal(taughtIn("definite", "subject"), 2);
  assert.equal(taughtIn("kein", "after-sein"), 3);
  assert.equal(taughtIn("indefinite", "object"), 4);
  assert.equal(taughtIn("mein", "object"), 5);
  assert.equal(taughtIn("dein", "subject"), 5);
  assert.equal(taughtIn("dein", "object"), null);
  assert.equal(taughtIn("definite", "after-fuer"), 6);
});

test("every pattern gives the right sentence for each gender", () => {
  const sentences = (w: SavedNoun) =>
    Object.fromEntries(
      savedNounItems([w]).map((i) => [
        i.id.split(":")[2],
        i.type === "role" || i.type === "tiles" || i.type === "fix" ? i.answers[0] : filled(i.prompt, i.answers[0]!),
      ]),
    );
  assert.deepEqual(sentences(noun("Tisch", "der", "Tische")), {
    which: "der Tisch",
    where: "Wo ist der Tisch?",
    "this-is": "Das ist ein Tisch.",
    "fix-this-is": "Das ist ein Tisch.",
    "this-is-not": "Das ist kein Tisch.",
    "this-is-my": "Das ist mein Tisch.",
    see: "Ich sehe den Tisch.",
    "look-for": "Ich suche den Tisch.",
    tiles: "Ich sehe den Tisch",
    for: "Das ist für den Tisch.",
    role: "den Tisch",
    "see-a": "Ich sehe einen Tisch.",
    "look-for-a": "Ich suche einen Tisch.",
    "have-no": "Ich habe keinen Tisch.",
    "look-for-my": "Ich suche meinen Tisch.",
    "fix-see": "Ich sehe einen Tisch.",
    "which-plural": "die Tische",
    "where-plural": "Wo sind die Tische?",
  });
  const lampe = sentences(noun("Lampe", "die", "Lampen"));
  assert.equal(lampe["fix-this-is"], "Das ist eine Lampe.");
  assert.equal(lampe["look-for-a"], "Ich suche eine Lampe.");
  assert.equal(lampe["look-for-my"], "Ich suche meine Lampe.");
  const auto = sentences(noun("Auto", "das", "Autos"));
  assert.equal(auto["have-no"], "Ich habe kein Auto.");
  assert.equal(auto.for, "Das ist für das Auto.");
  assert.ok(!("role" in auto) && !("fix-see" in auto), "only masculine shows the object");
});

test("a noun gets no pattern that would give wrong German", () => {
  for (const w of [noun("Kollege", "der", "Kollegen"), noun("Student", "der", "Studenten"), noun("Kunde", "der", null)]) {
    assert.ok(!savedNounItems([w]).some((i) => i.kapitel === 4 || i.kapitel === 6), `${w.german} changes as an object`);
  }
  assert.ok(patterns(noun("Käse", "der", null)).includes("see"));
  assert.ok(!patterns(noun("Deutsche", "der", "Deutschen")).includes("this-is"), "ein Deutscher");
  assert.ok(!patterns(noun("Obst", "das", null)).some((p) => p === "this-is" || p === "have-no"), "not countable");
  assert.deepEqual(patterns(noun("Montag", "der", "Montage")), ["which"]);
  assert.deepEqual(patterns(noun("Eltern", "die", null, { plural_only: true })), ["which-plural", "where-plural"]);
  assert.deepEqual(patterns(noun("rote Wein", "der", null)), []);
  assert.deepEqual(patterns(noun("gehen", null, null, { kind: "verb" })), []);
});

test("accented nouns are used, and things that aren't counted never take ein", () => {
  assert.ok(patterns(noun("Café", "das", "Cafés")).includes("see-a"));
  for (const [german, article] of [["Geld", "das"], ["Wasser", "das"], ["Zucker", "der"]] as const) {
    const items = savedNounItems([noun(german, article, "Gelder")]);
    assert.ok(items.length > 0);
    assert.ok(items.every((i) => i.target!.det === "definite"), german);
  }
});

test("tiles: articles on the wrong nouns are told apart from a wrong order", () => {
  const cook = FIXED_ITEMS.find((i) => i.type === "tiles" && i.answers[0] === "Der Koch schneidet den Fisch")!;
  assert.match(explain(cook, "den Koch schneidet der Fisch"), /^'der' is the subject form, but Fisch/);
  assert.match(explain(cook, "der Koch den Fisch schneidet"), /^The words are right, but the order/);
  assert.equal(cook.english, null, "the meaning is the prompt, not shown twice");
});

test("every exercise accepts its answer, offers it once, and explains every choice", () => {
  const words = [noun("Tisch", "der", "Tische"), noun("Lampe", "die", "Lampen"), noun("Auto", "das", "Autos")];
  const items = [...savedNounItems(words), ...FIXED_ITEMS];
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  for (const i of items) {
    for (const a of i.answers) assert.ok(isCorrect(i, a), i.id);
    if (i.kind === "choice") assert.equal(i.options.filter((o) => isCorrect(i, o)).length, 1, i.id);
    const right = explain(i, i.answers[0]!);
    assert.ok(right, i.id);
    assert.ok(!/Kapitel/.test(right), i.id);
    if (!i.target) continue; // nicht: the note is the whole explanation
    for (const o of i.options.filter((o) => !isCorrect(i, o))) {
      assert.ok(explain(i, o).length > right.length, `${i.id}: '${o}' names the mistake`);
    }
  }
});

test("the explanation names the mistake, then the rule", () => {
  const common = { id: "x", source: "fixed" as const };
  const dog = gapItem({
    ...common,
    type: "choose",
    sentence: "Ich habe ___ Hund.",
    options: ["ein", "einen", "eine", "einem"],
    target: { noun: "Hund", slot: "der", det: "indefinite", role: "object", verb: "haben" },
  });
  const why =
    "Hund is masculine (der) and the object of 'haben', so it is einen Hund. Only masculine changes for the object.";
  assert.equal(explain(dog, "einen"), why);
  assert.equal(explain(dog, "ein"), `'ein' is the subject form, but Hund is not the subject here. ${why}`);
  assert.equal(explain(dog, "eine"), `'eine' goes with feminine nouns, but Hund is masculine. ${why}`);
  assert.match(explain(dog, "einem"), /^'einem' is a form for another case/);
  assert.match(explain(dog, "den"), /^'den' is a definite article/);

  const coffee = fixItem({
    ...common,
    sentence: "Ich möchte ___ Kaffee.",
    wrong: "ein",
    target: { noun: "Kaffee", slot: "der", det: "indefinite", role: "object", verb: "möchten" },
  });
  assert.ok(isCorrect(coffee, "einen") && isCorrect(coffee, "ich möchte einen Kaffee."));
  assert.match(explain(coffee, "Ich möchte eine Kaffee."), /^'eine' goes with feminine/);

  const apple = roleItem({
    ...common,
    sentence: "Den Apfel kauft der Mann.",
    subject: "der Mann",
    ask: "object",
    target: { noun: "Apfel", slot: "der", det: "definite", role: "object", verb: "kaufen" },
  });
  assert.deepEqual(apple.options, ["den Apfel", "der Mann"]);
  assert.match(explain(apple, "der Mann"), /^Der Mann is the subject/);

  const tired = keinNichtItem({ ...common, sentence: "Ich bin ___ müde.", target: null, kapitel: 3, note: "müde is an adjective." });
  assert.equal(explain(tired, "kein"), "müde is an adjective.");
});

test("content mistakes fail loudly", () => {
  const common = { id: "x", source: "fixed" as const, type: "choose" as const, sentence: "___" };
  assert.throws(() => gapItem({ ...common, target: { noun: "Hunde", slot: "plural", det: "indefinite", role: "subject" } }));
  assert.throws(() => gapItem({ ...common, target: { noun: "Hund", slot: "der", det: "dein", role: "object" } }));
});

test("an object gap offers the subject form too: der for den is the mistake to catch", () => {
  const see = savedNounItems([noun("Tisch", "der", "Tische")]).find((i) => i.id.endsWith(":see"))!;
  assert.deepEqual(see.options, ["der", "den", "die", "das"]);
  assert.match(explain(see, "der"), /^'der' is the subject form/);
});

test("with a long word list, an exercise that went wrong still comes back", () => {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const words = Array.from({ length: 300 }, (_, i) => noun(`N${letters[i % 26]}${letters[Math.floor(i / 26)]}`, "der", "Ne"));
  const pool = savedNounItems(words);
  let state = nextRound(emptyState());
  for (let k = 0; k < 3; k++) state = recordAnswer(state, "saved:Naa:role", false);
  let back = 0;
  for (let r = 0; r < 10; r++) {
    const later = nextRound(nextRound(nextRound(state)));
    if (pickArticlesRound(pool, later, seededRandom(`w${r}`)).some((i) => i.id === "saved:Naa:role")) back++;
  }
  // By chance it would be in about 1 round of 50.
  assert.ok(back >= 2, `came back in ${back} of 10 rounds`);
});

test("the fixed exercises: a full round for each Kapitel, about the noun in the sentence, solvable", () => {
  for (const k of KAPITEL) {
    const items = inKapitel(FIXED_ITEMS, [k]);
    assert.ok(items.length >= 25, `Kapitel ${k} has ${items.length}`);
    const round = pickArticlesRound(items, nextRound(emptyState()), seededRandom(`k${k}`));
    assert.equal(round.length, 10);
    assert.ok(new Set(round.map((i) => i.type)).size >= 4);
  }
  assert.equal(new Set(FIXED_ITEMS.map((i) => i.type)).size, 8, "every exercise type is used");
  for (const i of FIXED_ITEMS) {
    if (i.target && i.type !== "tiles") assert.ok(i.prompt.includes(i.target.noun), i.id);
    if (["choose", "type", "possessive", "which", "kein-nicht"].includes(i.type)) {
      assert.equal(i.prompt.split("___").length, 2, `${i.id}: one gap`);
    }
    if (i.type === "fix") assert.ok(!isCorrect(i, i.prompt), `${i.id}: the mistake is a mistake`);
    if (i.type === "tiles") {
      const sorted = (words: string[]) => words.map((w) => w.toLowerCase()).sort();
      for (const a of i.answers) assert.deepEqual(sorted(a.split(" ")), sorted(i.tiles), `${i.id}: '${a}' uses the tiles`);
    }
  }
});

test("the Learn cards: every Kapitel has one, and every colored part is in its example", () => {
  assert.equal(new Set(LEARN_CARDS.map((c) => c.id)).size, LEARN_CARDS.length);
  for (const k of KAPITEL) assert.ok(inKapitel(LEARN_CARDS, [k]).length > 0, `Kapitel ${k}`);
  for (const c of LEARN_CARDS) {
    const shown = [c.title, ...c.points, ...c.tables.map((t) => t.title ?? "")].join(" ");
    assert.ok(!/Kapitel/.test(shown), c.id);
    for (const e of c.examples) for (const m of e.marks) assert.ok(e.german.includes(m.text), `${c.id}: ${m.text}`);
  }
});

test("the screen colors the article and its noun, by the noun's gender, once answered", () => {
  const find = (type: string, sentence: string) => FIXED_ITEMS.find((i) => i.type === type && i.prompt.startsWith(sentence))!;
  const kaffee = answerParts(find("choose", "Ich möchte ___ Kaffee"));
  assert.deepEqual(kaffee.map((p) => [p.slot, p.text]), [[undefined, "Ich möchte "], ["der", "einen Kaffee"], [undefined, "."]]);
  const plural = answerParts(find("choose", "Wo sind ___ Tabletten"));
  assert.deepEqual(plural.map((p) => [p.slot, p.text]), [[undefined, "Wo sind "], ["plural", "die Tabletten"], [undefined, "?"]]);
  const opening = answerParts(find("choose", "___ Computer ist neu"));
  assert.deepEqual(opening[0], { text: "Der Computer", slot: "der" });
  const fixed = answerParts(find("fix", "Ich möchte ein Kaffee"));
  assert.deepEqual(fixed.map((p) => p.text).join(""), "Ich möchte einen Kaffee.");
  const swapped = answerParts(find("role", "Den Saft trinkt"));
  assert.deepEqual(swapped.find((p) => p.slot), { text: "Den Saft", slot: "der" });
  const tiled = answerParts(FIXED_ITEMS.find((i) => i.type === "tiles" && i.answers[0] === "Ich möchte einen Apfel")!);
  assert.deepEqual(tiled.map((p) => p.text).join(""), "Ich möchte einen Apfel.");
  assert.equal(tiled.find((p) => p.slot)?.text, "einen Apfel");
  const nicht = answerParts(find("kein-nicht", "Das Hotel ist ___ schön"));
  assert.deepEqual(nicht, [{ text: "Das Hotel ist nicht schön." }]);
  const colors = { der: { text: "blue" }, die: { text: "red" }, das: { text: "teal" } } as never;
  assert.equal(slotColor(colors, "plural", true), "red", "plurals take die's color");
  assert.equal(slotColor(colors, "der", false), undefined, "neutral before the answer");
  assert.equal(slotColor(colors, undefined, true), undefined);
  for (const i of FIXED_ITEMS) {
    if (i.target) assert.ok(answerParts(i).some((p) => p.slot === i.target!.slot), `${i.id}: colored part found`);
    assert.ok(instruction(i).length > 0);
  }
  assert.equal(cueLine(find("type", "Ich brauche ___ Tisch"))!, "Use a form of: ein");
  assert.equal(cueLine(find("choose", "Ich möchte ___ Kaffee")), null);
});

test("the ticked Kapitel survive the trip through storage and the address of a screen", () => {
  assert.deepEqual(restoreKapitel([4, 2, 9, "x"]), [2, 4]);
  assert.deepEqual(restoreKapitel([]), KAPITEL);
  assert.deepEqual(restoreKapitel("junk"), KAPITEL);
  assert.deepEqual(parseKapitel(formatKapitel([3, 5])), [3, 5]);
  assert.deepEqual(parseKapitel(undefined), KAPITEL);
  assert.deepEqual(parseKapitel("7,x"), KAPITEL);
});

test("a rule of thumb is given only where it holds", () => {
  assert.match(genderClue("Wohnung", "die")!, /-ung/);
  assert.match(genderClue("Mädchen", "das")!, /-chen/);
  assert.match(genderClue("Montag", "der")!, /Days/);
  assert.equal(genderClue("Kuchen", "der"), null);
  assert.equal(genderClue("Tisch", "der"), null);
});

test("a round: ticked Kapitel only, types mixed, nouns not repeated, both sources, nothing back at once", () => {
  assert.deepEqual(upToKapitel(4), [2, 3, 4]);
  const saved = savedNounItems(Array.from({ length: 60 }, (_, i) => noun(`Tisch${"abcdefghij"[i % 10]}${"abcdef"[Math.floor(i / 10)]}`, "der", "Tische")));
  const fixed = Array.from({ length: 40 }, (_, i) =>
    gapItem({
      id: `f${i}`,
      source: "fixed",
      type: i % 2 ? "choose" : "type",
      sentence: `Ich sehe ___ N${i}.`,
      target: { noun: `N${i}`, slot: "der", det: "definite", role: "object", verb: "sehen" },
    }),
  );
  const pool = inKapitel([...saved, ...fixed], [4]);
  assert.ok(pool.every((i) => i.kapitel === 4));
  assert.deepEqual(KAPITEL.filter((k) => inKapitel(saved, [k]).length === 0), []);

  let state = nextRound(emptyState());
  let fromFixed = 0;
  let previous: string[] = [];
  for (let r = 0; r < 20; r++) {
    const round = pickArticlesRound(pool, state, seededRandom(`r${r}`));
    assert.equal(round.length, 10);
    assert.equal(new Set(round.map((i) => i.target!.noun)).size, 10, "ten different nouns");
    assert.ok(new Set(round.map((i) => i.type)).size >= 4, "types are mixed");
    assert.equal(round.filter((i) => previous.includes(i.id)).length, 0, "nothing from the round before");
    fromFixed += round.filter((i) => i.source === "fixed").length;
    previous = round.map((i) => i.id);
    for (const i of round) state = recordAnswer(state, i.id, true);
    state = nextRound(state);
  }
  assert.ok(fromFixed >= 20, `40 fixed exercises are not drowned by ${saved.length} saved ones (${fromFixed})`);
  // One noun only: it may repeat, rather than leave a short round.
  assert.equal(pickArticlesRound(savedNounItems([noun("Tisch", "der", "Tische")]), state, seededRandom("x")).length, 10);
  assert.deepEqual(pickArticlesRound([], state), []);
});
