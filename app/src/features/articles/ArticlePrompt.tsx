import { View } from "react-native";

import { answerParts, cueLine, instruction, slotColor } from "@/features/articles/display";
import type { ArticleItem } from "@/features/articles/items";
import { Text } from "@/ui/Text";
import { makeStyles, space, useTheme } from "@/ui/theme";

/**
 * The card of one exercise. Before the answer everything is neutral, since a color would give the
 * gender away; after it, right or wrong, the article and its noun take the noun's color (the
 * plural takes die's). The explanation below always names the gender in words as well.
 */
export function ArticlePrompt({ item, given }: { item: ArticleItem; given: string | null }) {
  const styles = useStyles();
  const colors = useTheme();
  const answered = given !== null;
  const cue = answered ? null : cueLine(item);
  const tiles = item.type === "tiles";

  return (
    <View style={styles.box}>
      <Text style={styles.kind}>{instruction(item)}</Text>
      {answered ? (
        <Text style={styles.prompt}>
          {answerParts(item).map((p, i) => (
            <Text key={i} style={[styles.prompt, { color: slotColor(colors, p.slot, true) }]}>
              {p.text}
            </Text>
          ))}
        </Text>
      ) : (
        <Text style={styles.prompt}>{item.prompt}</Text>
      )}
      {cue && <Text style={styles.cue}>{cue}</Text>}
      {!tiles && item.english ? <Text style={styles.muted}>{item.english}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: { gap: space.sm },
  kind: { fontSize: 13, lineHeight: 18, fontWeight: "800", color: colors.muted, letterSpacing: 0.4, textTransform: "uppercase" },
  prompt: { fontSize: 22, lineHeight: 30, fontWeight: "700" },
  cue: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: colors.primary },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
}));
