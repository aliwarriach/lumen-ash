import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";

import { useA1Words, type A1Letter, type DictionaryListItem } from "@/features/dictionary/api";
import { DictionaryRow } from "@/features/dictionary/DictionaryRow";
import { OfflineStatus } from "@/features/dictionary/OfflineStatus";
import { a1Rows, type A1Row } from "@/features/dictionary/rows";
import { SavedNote } from "@/ui/SavedNote";
import { Text } from "@/ui/Text";
import { Button, Centered, ErrorText, Loading } from "@/ui/components";
import { ICON, Search } from "@/ui/icons";
import { makeStyles, radius, space, TOUCH, useTheme } from "@/ui/theme";

const CHIP = 44;

/** The Dictionary section of Words: the A1 words in alphabetical order, loaded a page at a time. */
export function DictionaryBrowse() {
  const styles = useStyles();
  const colors = useTheme();
  // Where the list begins: the top, or the letter that was tapped.
  const [start, setStart] = useState(0);
  const [visible, setVisible] = useState<string | null>(null);
  // The first page is always loaded: it carries where each letter begins.
  const top = useA1Words(0);
  const words = useA1Words(start);
  const letters = top.data?.pages[0]?.letters ?? [];

  const rows = useMemo(
    () => a1Rows(words.data?.pages.flatMap((p) => p.items) ?? []),
    [words.data],
  );

  // Keep the letter at the top of the list picked. FlatList needs this function never to change.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { item: unknown }[] }) => {
    const row = viewableItems[0]?.item as A1Row<DictionaryListItem> | undefined;
    if (row) setVisible(row.letter);
  }, []);

  function jump(to: A1Letter) {
    setStart(to.offset);
    setVisible(to.letter);
  }

  const current = visible ?? letters[0]?.letter;

  // And keep its chip in view.
  const chips = useRef<ScrollViewInstance>(null);
  const currentAt = letters.findIndex((l) => l.letter === current);
  useEffect(() => {
    if (currentAt >= 0) {
      chips.current?.scrollTo({ x: Math.max(0, currentAt - 2) * (CHIP + 6), animated: true });
    }
  }, [currentAt]);

  return (
    <View style={styles.fill}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search the dictionary in German or English"
          onPress={() => router.push("/dictionary/search")}
          android_ripple={{ color: colors.divider }}
          style={styles.search}
        >
          <Search size={ICON.inline} color={colors.muted} />
          <Text style={styles.searchText}>Search German or English</Text>
        </Pressable>
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">
            A1 words
          </Text>
          <Text style={styles.subtitle}>Goethe A1 list · A–Z</Text>
        </View>
        <OfflineStatus hideWhenDone />
      </View>

      {letters.length > 0 && (
        <ScrollView
          ref={chips}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.letters}
          contentContainerStyle={styles.lettersContent}
          accessibilityRole="radiogroup"
          accessibilityLabel="Jump to a letter"
        >
          {letters.map((l) => {
            const on = l.letter === current;
            return (
              <Pressable
                key={l.letter}
                accessibilityRole="radio"
                accessibilityLabel={l.letter}
                accessibilityState={{ selected: on }}
                onPress={() => jump(l)}
                hitSlop={(TOUCH - CHIP) / 2}
                android_ripple={{ color: colors.divider }}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{l.letter}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {!words.data ? (
        <Centered>
          {words.isError ? (
            <>
              <ErrorText error={words.error} />
              <Button label="Try again" variant="secondary" onPress={() => void words.refetch()} />
            </>
          ) : (
            <Loading label="Loading the dictionary…" />
          )}
        </Centered>
      ) : (
        <FlatList
          key={start} // a jump starts a new list at its top
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={styles.list}
          ListHeaderComponent={<SavedNote queries={[words]} />}
          renderItem={({ item: row }) =>
            row.type === "letter" ? (
              <Text style={styles.letter} accessibilityRole="header">
                {row.letter}
              </Text>
            ) : (
              <DictionaryRow item={row.item} first={row.first} last={row.last} showRecording />
            )
          }
          onViewableItemsChanged={onViewable}
          onEndReached={() => {
            if (words.hasNextPage && !words.isFetching && !words.isError) void words.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          ListEmptyComponent={
            <Text style={styles.footer}>The dictionary has not been loaded on the server yet.</Text>
          }
          ListFooterComponent={
            words.isFetchNextPageError ? (
              <View style={styles.more}>
                <ErrorText error={words.error} />
                <Button label="Load more" variant="secondary" onPress={() => void words.fetchNextPage()} />
              </View>
            ) : words.isFetchingNextPage ? (
              <ActivityIndicator style={styles.more} color={colors.primary} />
            ) : rows.length > 0 ? (
              <Text style={styles.footer}>Word data from Wiktionary (CC BY-SA 4.0), via kaikki.org.</Text>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  fill: { flex: 1 },
  top: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: TOUCH + 4,
    paddingHorizontal: space.lg,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    overflow: "hidden",
  },
  searchText: { fontSize: 16, lineHeight: 22, color: colors.muted },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    paddingHorizontal: space.xs,
  },
  title: { fontSize: 17, lineHeight: 24, fontWeight: "800" },
  subtitle: { fontSize: 13, lineHeight: 18, fontWeight: "700", color: colors.muted },
  letters: { flexGrow: 0 },
  lettersContent: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: 6 },
  chip: {
    width: CHIP,
    height: CHIP,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 16, lineHeight: 22, fontWeight: "700" },
  chipTextOn: { color: colors.onPrimary, fontWeight: "800" },
  list: { paddingHorizontal: space.lg, paddingBottom: space.xl },
  letter: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "800",
    color: colors.muted,
    paddingHorizontal: space.xs,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  more: { paddingVertical: space.lg, gap: space.md },
  footer: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    textAlign: "center",
    paddingVertical: space.lg,
  },
}));
