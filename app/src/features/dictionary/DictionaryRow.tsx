import { router } from "expo-router";
import { Pressable, View } from "react-native";

import type { DictionaryListItem } from "@/features/dictionary/api";
import { splitMatch } from "@/features/dictionary/rows";
import { kindLabel } from "@/features/vocabulary/articleRules";
import { headword } from "@/features/vocabulary/api";
import { useNounColor } from "@/features/vocabulary/Noun";
import { Text } from "@/ui/Text";
import { ICON, Volume2 } from "@/ui/icons";
import { makeStyles, radius, space, useTheme } from "@/ui/theme";

type Props = {
  item: DictionaryListItem;
  /** Rows are drawn as one rounded list: the first and last row round its ends. */
  first?: boolean;
  last?: boolean;
  /** Mark words that have a native speaker's recording (the A1 list). */
  showRecording?: boolean;
  /** The searched text, shown in bold where the meaning contains it. */
  highlight?: string;
};

/** One dictionary word in a list, drawn like a saved word's row. Opens the word. */
export function DictionaryRow({ item, first, last, showRecording, highlight = "" }: Props) {
  const styles = useStyles();
  const colors = useTheme();
  const nounColor = useNounColor(item.article);
  const saved = item.saved_word_id !== null;
  const recording = showRecording && item.audio_url !== null;
  const plural = item.plural_only ? "plural only" : item.plural ? `die ${item.plural}` : null;
  const [before, match, after] = splitMatch(item.meaning, highlight);
  const label = [
    headword({ german: item.lemma, article: item.article }),
    item.meaning,
    plural,
    saved ? "saved" : null,
    recording ? "has a recording" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <View style={[styles.outer, first && styles.first, last && styles.last]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens the word"
        onPress={() => router.push({ pathname: "/dictionary/word", params: { key: item.key } })}
        android_ripple={{ color: colors.divider }}
        style={[styles.row, !first && styles.divider]}
      >
        {item.article ? (
          <Text style={[styles.article, { color: nounColor }]}>{item.article}</Text>
        ) : (
          <Text style={styles.kind}>{kindLabel(item.kind)}</Text>
        )}
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text style={[styles.german, nounColor ? { color: nounColor } : null]}>{item.lemma}</Text>
            {saved && <Text style={styles.saved}>Saved</Text>}
          </View>
          <Text style={styles.meaning} numberOfLines={1}>
            {before}
            {match ? <Text style={styles.match}>{match}</Text> : null}
            {after}
          </Text>
        </View>
        {plural && (
          <Text style={styles.plural} numberOfLines={2}>
            {plural}
          </Text>
        )}
        {recording && (
          <View style={styles.sound}>
            <Volume2 size={ICON.badge} color={colors.onPrimaryContainer} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  outer: {
    backgroundColor: colors.card,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.cardBorder,
    overflow: "hidden",
  },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.md,
    paddingLeft: space.lg,
    paddingRight: space.md,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  article: { width: 44, fontSize: 16, lineHeight: 22, fontWeight: "800" },
  kind: { width: 44, fontSize: 13, lineHeight: 18, fontWeight: "700", color: colors.muted },
  text: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.sm },
  german: { fontSize: 17, lineHeight: 24, fontWeight: "800" },
  saved: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
    color: colors.green.fg,
    backgroundColor: colors.green.bg,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    overflow: "hidden",
  },
  meaning: { fontSize: 14, lineHeight: 20, color: colors.muted },
  match: { fontWeight: "800", color: colors.text },
  plural: { maxWidth: "34%", fontSize: 14, lineHeight: 20, color: colors.plural, textAlign: "right" },
  sound: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.primaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
}));
