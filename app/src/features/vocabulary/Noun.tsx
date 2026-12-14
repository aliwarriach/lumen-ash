import type { Article } from "@/features/vocabulary/api";
import { useTheme, type Palette } from "@/ui/theme";

/**
 * The color of a noun's article and of the noun itself: the article's color (der / die / das), or
 * undefined (the normal text color) for words with no article. `reveal: false` keeps it neutral,
 * for screens where the article is the question and the color would give the answer away.
 * Every screen takes the color from here, so the rule lives in one place.
 */
export function nounColor(
  colors: Palette,
  article: Article | null | undefined,
  reveal = true,
): string | undefined {
  return article && reveal ? colors[article].text : undefined;
}

/** The same, for a component that has no palette yet (hooks cannot follow an early return). */
export function useNounColor(article: Article | null | undefined, reveal = true): string | undefined {
  return nounColor(useTheme(), article, reveal);
}
