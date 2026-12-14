import { Redirect, Stack, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { useLesson, useLessons, type LessonSummary } from "@/features/sentences/api";
import { WHOLE_LESSON } from "@/features/sentences/rounds";
import { Button, Card, Centered, ErrorText, Pill, SectionTitle } from "@/ui/components";
import { FormScroll } from "@/ui/FormScroll";
import { Check, ChevronRight, ICON } from "@/ui/icons";
import { Text } from "@/ui/Text";
import { makeStyles, space, useTheme } from "@/ui/theme";

type Choice = LessonSummary["levels"][number];

/**
 * A Kapitel's sentence practice: pick a level (exercises from every section, one difficulty) or a
 * single section of the book (every level). Never both: each choice starts its own round, and
 * back comes here, so the choice can change any time. Each choice keeps its own best score.
 */
export default function KapitelSentences() {
  const styles = useStyles();
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lessons = useLessons();
  // Loaded here so the rounds can be picked on the phone, also offline later.
  useLesson(id);
  const lesson = lessons.data?.find((l) => l.id === id);

  if (lesson?.book_chapter === null) {
    // "From my words" has no levels or sections: straight to a round.
    return <Redirect href={{ pathname: "/sentences/[id]/round", params: { id, scope: WHOLE_LESSON } }} />;
  }
  if (!lessons.data && !lessons.isError) {
    return (
      <Centered>
        <ActivityIndicator color={colors.primary} />
      </Centered>
    );
  }
  if (!lesson) {
    return (
      <Centered>
        {lessons.isError ? <ErrorText error={lessons.error} /> : <Text style={styles.muted}>{"This lesson doesn't exist."}</Text>}
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
      </Centered>
    );
  }

  const levels = lesson.levels.filter((c) => c.exercise_count > 0);
  const sections = lesson.sections.filter((c) => c.exercise_count > 0);
  return (
    <FormScroll contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: `Kapitel ${lesson.book_chapter}` }} />
      <View style={styles.head}>
        <Text style={styles.title}>{lesson.title}</Text>
        <Text style={styles.muted}>{lesson.topic}</Text>
      </View>

      <SectionTitle>Pick a level</SectionTitle>
      <Text style={styles.muted}>Sentences from every part of the Kapitel, at one difficulty.</Text>
      {levels.map((c) => (
        <ChoiceCard key={c.scope} lessonId={lesson.id} choice={c} />
      ))}

      <SectionTitle>Or pick a section</SectionTitle>
      <Text style={styles.muted}>One part of the book, from easy to hard.</Text>
      {sections.map((c) => (
        <ChoiceCard key={c.scope} lessonId={lesson.id} choice={c} />
      ))}
    </FormScroll>
  );
}

function ChoiceCard({ lessonId, choice: c }: { lessonId: string; choice: Choice }) {
  const styles = useStyles();
  const colors = useTheme();
  const started = c.best_right !== null && c.total !== null;
  const score = started ? `Best: ${c.best_right} of ${c.total}` : "Not started";
  const count = `${c.exercise_count} exercise${c.exercise_count === 1 ? "" : "s"}`;
  return (
    <Card
      onPress={() => router.push({ pathname: "/sentences/[id]/round", params: { id: lessonId, scope: c.scope } })}
      label={`${c.title}. ${count}. ${score}`}
    >
      <View style={styles.row}>
        <Text style={styles.choice}>{c.title}</Text>
        <ChevronRight size={ICON.bar} color={colors.muted} />
      </View>
      <View style={styles.row}>
        <Text style={styles.muted}>{count}</Text>
        {started ? <Pill label={score} accent={colors.green} icon={Check} /> : <Text style={styles.muted}>{score}</Text>}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl, gap: space.md },
  head: { gap: 2, marginHorizontal: space.xs },
  title: { fontSize: 20, lineHeight: 28, fontWeight: "800" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm },
  choice: { flex: 1, fontSize: 17, lineHeight: 24, fontWeight: "800" },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
}));
