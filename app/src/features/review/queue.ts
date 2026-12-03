import type { components } from "@/api/schema";

type Queue = components["schemas"]["QueueOut"];

/**
 * The queue without a card that has just been answered. The queue is saved on the phone, so
 * without this a session started again offline would ask the same cards a second time.
 */
export function withoutCard(queue: Queue, cardId: string): Queue {
  const card = queue.cards.find((c) => c.card_id === cardId);
  if (!card) return queue;
  return {
    ...queue,
    cards: queue.cards.filter((c) => c !== card),
    new_count: card.is_new ? Math.max(0, queue.new_count - 1) : queue.new_count,
    due_count: card.is_new ? queue.due_count : Math.max(0, queue.due_count - 1),
  };
}
