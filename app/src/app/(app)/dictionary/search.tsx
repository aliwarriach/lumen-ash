import { useState } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";

import { useDictionarySearch, type DictionaryListItem, type SearchLanguage } from "@/features/dictionary/api";
import { DictionaryRow } from "@/features/dictionary/DictionaryRow";
import { useDebounced } from "@/lib/useDebounced";
import { Text } from "@/ui/Text";
import { Button, Chips, ErrorText, Field } from "@/ui/components";
import { AvoidKeyboard, useBottomInset } from "@/ui/FormScroll";
import { makeStyles, space, useTheme } from "@/ui/theme";

const LANGUAGES: { value: SearchLanguage; label: string }[] = [
  { value: "de", label: "German" },
  { value: "en", label: "English" },
];

type Row =
  | { type: "title"; key: string; title: string }
  | { type: "word"; key: string; item: DictionaryListItem; first: boolean; last: boolean };

/**
 * The A1 words the server put first under one heading, everything after them under another. The
 * server's order is kept: an A1 word that is only a weak match comes further down.
 */
function sections(items: DictionaryListItem[]): Row[] {
  const rest = items.findIndex((i) => !i.in_a1);
  const split = rest < 0 ? items.length : rest;
  const groups = [
    { title: "IN THE A1 LIST", items: items.slice(0, split) },
    { title: "MORE FROM THE DICTIONARY", items: items.slice(split) },
  ];
  return groups.flatMap((g) =>
    g.items.length === 0
      ? []
      : [
          { type: "title" as const, key: g.title, title: g.title },
          ...g.items.map((item, i) => ({
            type: "word" as const,
            key: item.key,
            item,
            first: i === 0,
            last: i === g.items.length - 1,
          })),
        ],
  );
}

/** Search the whole dictionary, typing in German or in English. */
export default function DictionarySearch() {
  const styles = useStyles();
  const colors = useTheme();
  const bottom = useBottomInset();
  const [text, setText] = useState("");
  const [lang, setLang] = useState<SearchLanguage>("de");
  const q = useDebounced(text.trim());
  const found = useDictionarySearch(lang, q);
  const rows = q ? sections(found.data?.pages.flatMap((p) => p.items) ?? []) : [];

  return (
    <AvoidKeyboard>
      <View style={styles.top}>
        <Field
          label=""
          accessibilityLabel="Search word"
          value={text}
          onChangeText={setText}
          placeholder={lang === "de" ? "e.g. Haus, gehst" : "e.g. house, to go"}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="search"
        />
        <View style={styles.language}>
          <Text style={styles.muted}>I’m typing in</Text>
          <Chips options={LANGUAGES} selected={lang} onSelect={setLang} />
        </View>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: space.xl + bottom }]}
        renderItem={({ item: row }) =>
          row.type === "title" ? (
            <Text style={styles.section} accessibilityRole="header">
              {row.title}
            </Text>
          ) : (
            <DictionaryRow item={row.item} first={row.first} last={row.last} highlight={q} />
          )
        }
        onEndReached={() => {
          if (found.hasNextPage && !found.isFetching && !found.isError) void found.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        ListEmptyComponent={
          !q ? (
            <Text style={styles.muted}>Search the whole dictionary. A1 words come first.</Text>
          ) : found.data ? (
            <Text style={styles.muted}>
              Nothing found. Check that “I’m typing in” matches the language.
            </Text>
          ) : undefined
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {q && found.isFetching && <ActivityIndicator color={colors.primary} />}
            {q && found.isError && (
              <>
                <ErrorText error={found.error} />
                <Button label="Try again" variant="secondary" onPress={() => void found.refetch()} />
              </>
            )}
            {rows.length > 0 && (
              <Text style={styles.muted}>Word data from Wiktionary (CC BY-SA 4.0), via kaikki.org.</Text>
            )}
          </View>
        }
      />
    </AvoidKeyboard>
  );
}

const useStyles = makeStyles((colors) => ({
  top: { paddingHorizontal: space.lg, paddingTop: space.xs, gap: space.md },
  language: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  list: { paddingHorizontal: space.lg, paddingTop: space.md },
  section: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
    color: colors.muted,
    paddingHorizontal: space.xs,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  footer: { paddingTop: space.md, gap: space.md },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
}));
