import assert from "node:assert/strict";
import { test } from "node:test";

import type { SpeakingCard, SpeakingTopic } from "../src/features/speaking/api";
import { cardLink, deckOf } from "../src/features/speaking/deck";

const card = (german: string, over: Partial<SpeakingCard> = {}): SpeakingCard => ({
  english: `en ${german}`,
  german,
  audio_path: null,
  credit: null,
  link_url: null,
  link_label: null,
  ...over,
});

const topic: SpeakingTopic = {
  id: "t",
  title: "T",
  subtitle: "S",
  pairs: [
    { id: "a", question: card("Frage A"), answer: card("Antwort A") },
    { id: "b", question: card("Frage B"), answer: card("Antwort B") },
  ],
};

test("each question is followed by its answer, pair after pair", () => {
  const deck = deckOf(topic);
  assert.deepEqual(
    deck.map((d) => [d.key, d.role, d.card.german, d.pair, d.pairs]),
    [
      ["a:q", "question", "Frage A", 1, 2],
      ["a:a", "answer", "Antwort A", 1, 2],
      ["b:q", "question", "Frage B", 2, 2],
      ["b:a", "answer", "Antwort B", 2, 2],
    ],
  );
  assert.equal(new Set(deck.map((d) => d.key)).size, deck.length, "keys are unique");
});

test("a topic with no pairs has no cards", () => {
  assert.deepEqual(deckOf({ ...topic, pairs: [] }), []);
});

test("a card links only when it has both an address and a name for it", () => {
  assert.equal(cardLink(card("x")), null);
  assert.equal(cardLink(card("x", { link_url: "https://tatoeba.org/en/sentences/show/1" })), null);
  assert.deepEqual(cardLink(card("x", { link_url: "https://a.b/c", link_label: "Tatoeba" })), {
    url: "https://a.b/c",
    label: "Tatoeba",
  });
});
