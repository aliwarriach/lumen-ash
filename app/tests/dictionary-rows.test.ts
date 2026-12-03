// Run with `npm test`. Covers how the dictionary lists are put together.
import assert from "node:assert/strict";
import { test } from "node:test";

import { a1Rows, letterOf, splitMatch } from "../src/features/dictionary/rows";

test("words are grouped under their letter, with umlauts beside their plain letter", () => {
  assert.deepEqual(["Apfel", "ändern", "über", "zwei"].map(letterOf), ["A", "A", "U", "Z"]);
  const rows = a1Rows([
    { key: "1", lemma: "Apfel" },
    { key: "2", lemma: "ändern" },
    { key: "3", lemma: "Bank" },
  ]);
  assert.deepEqual(
    rows.map((r) => (r.type === "letter" ? r.letter : `${r.item.lemma}:${r.first}:${r.last}`)),
    ["A", "Apfel:true:false", "ändern:false:true", "B", "Bank:true:true"],
  );
});

test("the searched text is found inside a meaning, whatever its case", () => {
  assert.deepEqual(splitMatch("building, House", "house"), ["building, ", "House", ""]);
  assert.deepEqual(splitMatch("to go", "to go"), ["to ", "go", ""]);
  assert.deepEqual(splitMatch("table", "xyz"), ["table", "", ""]);
});
