import { router } from "expo-router";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";

import { BOOKS, useChapters } from "@/features/course/api";
import { Text } from "@/ui/Text";
import { SavedNote } from "@/ui/SavedNote";
import { Button, Card, Centered, ErrorText, Loading, ProgressBar } from "@/ui/components";
import { BookA, BookOpen, ChevronRight, ICON } from "@/ui/icons";
import { makeStyles, space, useTheme } from "@/ui/theme";

/** The Course tab: the two books of the course. Each opens its chapters. */
export default function Course() {
  const styles = useStyles();
  const colors = useTheme();
  const chapters = useChapters();

  if (!chapters.data && !chapters.isError) {
    // The free server may take up to a minute to wake up.
    return (
      <Centered>
        <ActivityIndicator color={colors.primary} />
        <Loading label="Loading your course…" />
      </Centered>
    );
  }
  if (!chapters.data) {
    return (
      <Centered>
        <ErrorText error={chapters.error} />
        <Button label="Try again" variant="secondary" onPress={() => chapters.refetch()} />
      </Centered>
    );
  }

  const data = chapters.data;
  return (
    <ScrollView
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl refreshing={chapters.isRefetching} onRefresh={() => void chapters.refetch()} />
      }
    >
      <SavedNote queries={[chapters]} />
      {BOOKS.map(({ book, label, english }) => {
        const total = data.reduce((sum, c) => sum + c.books[book].total, 0);
        const completed = data.reduce((sum, c) => sum + c.books[book].completed, 0);
        const progress = total ? `${completed} of ${total} done` : "No links added yet";
        const Icon = book === "kursbuch" ? BookOpen : BookA;
        return (
          <Card
            key={book}
            glass
            onPress={() => router.push({ pathname: "/books/[book]", params: { book } })}
            label={`${label}, ${english}. ${progress}`}
          >
            <View style={styles.titleRow}>
              <Icon size={ICON.large} color={colors.primary} />
              <View style={styles.names}>
                <Text style={styles.title}>{label}</Text>
                <Text style={styles.muted}>{english}</Text>
              </View>
              <ChevronRight size={ICON.bar} color={colors.muted} />
            </View>
            <ProgressBar value={total ? completed / total : 0} color={colors.done} label={`${label} progress`} />
            <Text style={styles.muted}>{progress}</Text>
          </Card>
        );
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  list: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl, gap: space.md },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  names: { flex: 1 },
  title: { fontSize: 20, lineHeight: 28, fontWeight: "800" },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
}));
