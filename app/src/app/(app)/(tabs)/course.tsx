import { router } from "expo-router";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";

import { BOOKS, useChapters } from "@/features/course/api";
import { useGoethe } from "@/features/goethe/api";
import { Text } from "@/ui/Text";
import { Button, Card, Centered, ErrorText, Loading, ProgressBar, SectionTitle } from "@/ui/components";
import { BookA, BookOpen, ChevronRight, ICON, MessagesSquare, PenLine, Volume2, type Icon as IconType } from "@/ui/icons";
import { makeStyles, space, useTheme } from "@/ui/theme";

const MODULE_ICONS: Record<string, IconType> = {
  listening: Volume2,
  reading: BookOpen,
  writing: PenLine,
  speaking: MessagesSquare,
};

/** The Course tab: the two books of the course, then the exam practice by module. */
export default function Course() {
  const styles = useStyles();
  const colors = useTheme();
  const chapters = useChapters();
  const goethe = useGoethe();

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
        <RefreshControl
          refreshing={chapters.isRefetching || goethe.isRefetching}
          onRefresh={() => void Promise.all([chapters.refetch(), goethe.refetch()])}
        />
      }
    >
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

      <SectionTitle>A1 exam practice</SectionTitle>
      {!goethe.data && goethe.isError && <ErrorText error={goethe.error} />}
      {goethe.data?.map(({ key, title, english, items }) => {
        const completed = items.filter((i) => i.done).length;
        const progress = `${completed} of ${items.length} done`;
        const Icon = MODULE_ICONS[key] ?? BookOpen;
        return (
          <Card
            key={key}
            glass
            onPress={() => router.push({ pathname: "/goethe/[module]", params: { module: key } })}
            label={`${title}, ${english}. ${progress}`}
          >
            <View style={styles.titleRow}>
              <Icon size={ICON.large} color={colors.primary} />
              <View style={styles.names}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.muted}>{english}</Text>
              </View>
              <ChevronRight size={ICON.bar} color={colors.muted} />
            </View>
            <ProgressBar value={completed / items.length} color={colors.done} label={`${title} progress`} />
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
