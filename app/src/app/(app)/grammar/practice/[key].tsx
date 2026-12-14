import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";

import {
  useAnswerPractice,
  usePracticeSet,
  useRefreshGrammar,
  type PatternKey,
} from "@/features/grammar/api";
import { pickGrammarRound } from "@/features/grammar/practice";
import { forget, nextRound, recordAnswer, type PickerState } from "@/features/practice/picker";
import { loadPicker, savePicker } from "@/features/practice/pickerStore";
import { PracticeSession } from "@/features/practice/Session";
import { Button, Centered, ErrorText } from "@/ui/components";

type Exercise = NonNullable<ReturnType<typeof usePracticeSet>["data"]>["exercises"][number];

// Practice for one grammar pattern. Every first answer is stored and counts towards the pattern's
// accuracy on the Grammar page. A round is chosen by the picker so rounds don't repeat; what it
// remembers stays on the phone. Checked by plain rules: no AI.
export default function GrammarPractice() {
  const { key } = useLocalSearchParams<{ key: PatternKey }>();
  const set = usePracticeSet(key);
  const save = useAnswerPractice();
  const refresh = useRefreshGrammar();
  const [unsaved, setUnsaved] = useState(0);
  const [first, setFirst] = useState<Exercise[] | null>(null);
  const picker = useRef<PickerState | null>(null);
  const pickerId = `grammar:${key}`;
  const pool = set.data?.exercises;

  /** Starts a round: counted under a new round number, stored before the first answer. */
  function start(): Exercise[] {
    if (!picker.current || !pool) return pool ?? [];
    const state = nextRound(picker.current);
    picker.current = state;
    void savePicker(pickerId, state);
    return pickGrammarRound(pool, state);
  }

  useEffect(() => {
    if (!pool || pool.length === 0 || first) return;
    let live = true;
    void loadPicker(pickerId).then((state) => {
      if (!live) return;
      picker.current = forget(state, pool.map((ex) => ex.id));
      setFirst(start());
    });
    return () => {
      live = false;
    };
    // Picked once, when the exercises and the stored counts are there; "Again" picks the next round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, pickerId, first]);

  function answered(item: { id: string }, given: string, correct: boolean) {
    save.mutate({ exercise_id: item.id, given }, { onError: () => setUnsaved((n) => n + 1) });
    if (!picker.current) return;
    picker.current = recordAnswer(picker.current, item.id, correct);
    void savePicker(pickerId, picker.current);
  }

  if (!set.data && !set.isError) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (!set.data) {
    return (
      <Centered>
        <ErrorText error={set.error} />
        <Button label="Try again" variant="secondary" onPress={() => set.refetch()} />
      </Centered>
    );
  }
  // A rule with no exercises needs no stored counts: an empty round, as before.
  const items = set.data.exercises.length === 0 ? [] : first;
  if (!items) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: set.data.title }} />
      <PracticeSession
        items={items}
        label={`Kapitel ${set.data.book_chapter}`}
        askTitle={set.data.title}
        keepOrder
        newRound={start}
        unsaved={unsaved}
        countsTowards="Your answers count towards this rule on the Grammar page."
        onAnswered={answered}
        onFinished={() => void refresh()}
        onBack={() => router.back()}
      />
    </>
  );
}
