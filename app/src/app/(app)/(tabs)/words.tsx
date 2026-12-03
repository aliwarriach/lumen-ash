import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";

import { DictionaryBrowse } from "@/features/dictionary/DictionaryBrowse";
import { ArticleFilterChips, ArticleKey, ArticleQuiz } from "@/features/vocabulary/ArticleQuiz";
import { WordRow } from "@/features/vocabulary/WordRow";
import { filterByArticle, quizNouns, type ArticleFilter } from "@/features/vocabulary/articleRules";
import { useWords } from "@/features/vocabulary/api";
import { useDebounced } from "@/lib/useDebounced";
import { SavedNote } from "@/ui/SavedNote";
import { Button, Card, Centered, ErrorText, Field } from "@/ui/components";
import { AvoidKeyboard } from "@/ui/FormScroll";
import { Text } from "@/ui/Text";
import { makeStyles, radius, space, TOUCH, useTheme } from "@/ui/theme";

type Section = "mine" | "dictionary";

const SECTIONS: { value: Section; label: string }[] = [
  { value: "mine", label: "My words" },
  { value: "dictionary", label: "Dictionary" },
];

/** Words in two sections: the learner's own, and the dictionary. */
export default function Words() {
  const styles = useStyles();
  const colors = useTheme();
  const [section, setSection] = useState<Section>("mine");
  return (
    <View style={styles.fill}>
      <View style={styles.switch} accessibilityRole="tablist">
        {SECTIONS.map((s) => {
          const on = s.value === section;
          return (
            <Pressable
              key={s.value}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setSection(s.value)}
              android_ripple={{ color: colors.divider }}
              style={[styles.segment, on && styles.segmentOn]}
            >
              <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {section === "mine" ? <MyWords /> : <DictionaryBrowse />}
    </View>
  );
}

/**
 * Words, as approved for the glass restyle: the "Which article?" quiz in glass, the colour key,
 * a search box, the All / der / die / das filter, and the words in one rounded list.
 */
function MyWords() {
  const styles = useStyles();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ArticleFilter>("all");
  const q = useDebounced(search.trim());
  const words = useWords({ q });
  // The quiz asks about every noun, whatever is typed in the search box.
  const all = useWords({});
  const pool = quizNouns(all.data ?? []);
  const shown = filterByArticle(words.data ?? [], filter);

  const header = (
    <View style={styles.header}>
      <SavedNote queries={[words]} />
      {pool.length > 0 && <ArticleQuiz pool={pool} />}
      <ArticleKey />
      <Field
        label=""
        value={search}
        onChangeText={setSearch}
        placeholder="Search your words"
        accessibilityLabel="Search your words"
        autoCapitalize="none"
        returnKeyType="search"
      />
      <ArticleFilterChips value={filter} onChange={setFilter} />
    </View>
  );

  return (
    <AvoidKeyboard>
      {!words.data && !q && !words.isError ? (
        <Centered>
          <ActivityIndicator />
        </Centered>
      ) : !words.data && !q ? (
        <Centered>
          <ErrorText error={words.error} />
        </Centered>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(w) => w.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          renderItem={({ item, index }) => (
            <WordRow word={item} first={index === 0} last={index === shown.length - 1} />
          )}
          ListEmptyComponent={
            // A search that has no answer yet keeps the search box on screen.
            !words.data ? (
              words.isError ? <ErrorText error={words.error} /> : <ActivityIndicator />
            ) : (
              <Card>
                <Text style={styles.muted}>
                  {q || filter !== "all"
                    ? "No saved words match."
                    : "No words yet. Add words from class: the dictionary fills in articles, plurals and verb forms for you."}
                </Text>
                {!q && filter === "all" && (
                  <Button label="Add word" onPress={() => router.push("/words/new")} />
                )}
              </Card>
            )
          }
        />
      )}
    </AvoidKeyboard>
  );
}

const useStyles = makeStyles((colors) => ({
  fill: { flex: 1 },
  switch: {
    flexDirection: "row",
    gap: space.xs,
    marginHorizontal: space.lg,
    marginBottom: space.md,
    padding: space.xs,
    borderRadius: 20,
    backgroundColor: colors.nav,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  segment: {
    flex: 1,
    minHeight: TOUCH,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  segmentOn: { backgroundColor: colors.primary },
  segmentText: { fontSize: 15, lineHeight: 22, fontWeight: "700", color: colors.muted },
  segmentTextOn: { color: colors.onPrimary, fontWeight: "800" },
  header: { gap: space.xl - 4, paddingBottom: space.lg },
  list: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl },
  muted: { color: colors.muted },
}));
