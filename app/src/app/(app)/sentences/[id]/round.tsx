import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";

import { forget, nextRound, recordAnswer, type PickerState } from "@/features/practice/picker";
import { PracticeSession } from "@/features/practice/Session";
import { useLesson, useSaveLessonResult, type Lesson } from "@/features/sentences/api";
import { loadPicker, savePicker } from "@/features/practice/pickerStore";
import {
  WHOLE_LESSON,
  parseScope,
  pickSentenceRound,
  scopePool,
  scopeTitle,
} from "@/features/sentences/rounds";
import { Text } from "@/ui/Text";
import { Button, Centered, ErrorText } from "@/ui/components";
import { makeStyles, space } from "@/ui/theme";

type Exercise = Lesson["exercises"][number];

// One sentence round from a Kapitel's level or section (or "From my words"), chosen by the picker
// so rounds don't repeat. What the picker remembers stays on the phone; the score of each round is
// saved under its scope. Checked by plain rules: no AI.
export default function SentenceRound() {
  const styles = useStyles();
  const { id, scope: rawScope = WHOLE_LESSON } = useLocalSearchParams<{ id: string; scope?: string }>();
  const scope = parseScope(rawScope);
  const lesson = useLesson(id);
  const save = useSaveLessonResult(id);
  const [unsaved, setUnsaved] = useState(0);
  const [first, setFirst] = useState<Exercise[] | null>(null);
  const picker = useRef<PickerState | null>(null);

  const data = lesson.data;
  const pool = data && scope ? scopePool(data, scope) : [];

  /** Starts a round: counted under a new round number, stored before the first answer. */
  function start(): Exercise[] {
    if (!picker.current || !scope) return pool;
    const state = nextRound(picker.current);
    picker.current = state;
    void savePicker(id, state);
    return pickSentenceRound(pool, scope, state);
  }

  useEffect(() => {
    if (!data || pool.length === 0 || first) return;
    let live = true;
    void loadPicker(id).then((state) => {
      if (!live) return;
      // Counts of exercises that no longer exist (a deleted word) are dropped.
      picker.current = forget(state, data.exercises.map((ex) => ex.id));
      setFirst(start());
    });
    return () => {
      live = false;
    };
    // Picked once, when the lesson and the stored counts are there; "Again" picks the next round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, id, rawScope, pool.length, first]);

  function answered(item: { id: string }, _given: string, correct: boolean) {
    if (!picker.current) return;
    picker.current = recordAnswer(picker.current, item.id, correct);
    void savePicker(id, picker.current);
  }

  if (!data && !lesson.isError) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (!data) {
    return (
      <Centered>
        <ErrorText error={lesson.error} />
        <Button label="Try again" variant="secondary" onPress={() => lesson.refetch()} />
      </Centered>
    );
  }
  if (!scope || pool.length === 0) {
    const mine = data.book_chapter === null;
    return (
      <Centered>
        <Stack.Screen options={{ title: data.title }} />
        <Text style={styles.empty}>
          {mine
            ? "No sentences yet. Add words from the dictionary on the Words tab: words that have an example sentence turn into exercises here."
            : "No exercises here yet. Pick another level or section."}
        </Text>
        <Button label="Back" variant="secondary" onPress={() => router.back()} />
      </Centered>
    );
  }
  if (!first) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  const name = scopeTitle(data, scope);
  const kapitel = data.book_chapter !== null;
  return (
    <>
      <Stack.Screen options={{ title: kapitel ? name : data.title }} />
      <PracticeSession
        items={first}
        label={kapitel ? `Kapitel ${data.book_chapter} · ${name}` : data.topic}
        askTitle={kapitel ? `${data.title} · ${name}` : data.title}
        keepOrder
        newRound={start}
        onAnswered={answered}
        unsaved={unsaved}
        countsTowards={
          kapitel ? `Your best score shows on the Kapitel ${data.book_chapter} screen.` : "Your best score shows on the Write tab."
        }
        onFinished={(right, total) =>
          save.mutate({ right, total, scope: rawScope }, { onError: () => setUnsaved((n) => n + 1) })
        }
        onBack={() => router.back()}
      />
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  empty: { color: colors.muted, textAlign: "center", paddingHorizontal: space.lg },
}));
