// What the practice screen draws for an exercise: the sentence with its article and noun marked,
// so the screen only has to color them. Pure functions, no React Native, tested in
// tests/articles.test.ts.
import { answerFor } from "@/features/articles/items";
import type { ArticleItem } from "@/features/articles/items";
import type { Slot } from "@/features/articles/forms";
import { filled } from "@/features/practice/check";
import type { Palette } from "@/ui/theme";

/** A part of a sentence; `slot` is set where it takes the gender's color. */
export type Part = { text: string; slot?: Slot };

/** The gender's color text, or undefined (normal text) before the answer. The plural takes die's. */
export function slotColor(colors: Palette, slot: Slot | undefined, reveal: boolean): string | undefined {
  if (!slot || !reveal) return undefined;
  return colors[slot === "plural" ? "die" : slot].text;
}

/** The sentence as it stands once answered: complete, with the article and its noun marked. */
export function answerParts(item: ArticleItem): Part[] {
  const sentence = completed(item);
  const { target } = item;
  if (!target) return [{ text: sentence }];
  const phrase = item.roles ? item.roles.object : `${answerFor(target)} ${target.noun}`;
  const at = sentence.toLowerCase().indexOf(phrase.toLowerCase());
  if (at < 0) return [{ text: sentence }];
  return [
    { text: sentence.slice(0, at) },
    { text: sentence.slice(at, at + phrase.length), slot: target.slot },
    { text: sentence.slice(at + phrase.length) },
  ].filter((p) => p.text !== "");
}

/** The right sentence: gap filled, mistake fixed, tiles in order. */
function completed(item: ArticleItem): string {
  if (item.kind === "order") return `${item.answers[0]}${item.end}`;
  if (item.roles) return item.prompt;
  if (item.type === "fix") return item.answers[0]!;
  return filled(item.prompt, item.answers[0]!);
}

/** What the exercise asks the learner to do, in one line above the sentence. */
export function instruction(item: ArticleItem): string {
  switch (item.type) {
    case "choose":
      return "Choose the right article";
    case "type":
      return "Type the right article";
    case "which":
      return "Which article does the noun take?";
    case "possessive":
      return item.options.length ? "Choose the right word" : "Choose the right form";
    case "kein-nicht":
      return "kein or nicht?";
    case "role":
      return item.roles?.ask === "object" ? "Tap the object" : "Tap the subject";
    case "fix":
      return "There is a mistake. Type the right article";
    case "tiles":
      return "Say it in German";
  }
}

/** The task in one line, with the cue, for an "Ask the Community" card. */
export function taskLine(item: ArticleItem): string {
  return [instruction(item), cueLine(item)].filter(Boolean).join(". ");
}

/** The article type a typed or possessive gap wants, or null. */
export function cueLine(item: ArticleItem): string | null {
  return item.cue ? `Use a form of: ${item.cue}` : null;
}
