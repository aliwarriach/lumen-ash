import type { SpeakingCard, SpeakingTopic } from "./api";

/** One card of a topic: a question or the answer to it, with its pair's place in the topic. */
export type DeckCard = {
  key: string;
  role: "question" | "answer";
  card: SpeakingCard;
  /** 1-based number of the pair, and how many pairs the topic has. */
  pair: number;
  pairs: number;
};

/** The topic as the learner meets it: each question, then its answer, pair after pair. */
export function deckOf(topic: SpeakingTopic): DeckCard[] {
  return topic.pairs.flatMap((p, i) => [
    { key: `${p.id}:q`, role: "question" as const, card: p.question, pair: i + 1, pairs: topic.pairs.length },
    { key: `${p.id}:a`, role: "answer" as const, card: p.answer, pair: i + 1, pairs: topic.pairs.length },
  ]);
}

/** Where the link under a card goes and what it says; null when there is nowhere to send them. */
export function cardLink(card: SpeakingCard): { url: string; label: string } | null {
  return card.link_url && card.link_label ? { url: card.link_url, label: card.link_label } : null;
}
