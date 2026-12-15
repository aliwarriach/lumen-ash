import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator } from "react-native";

import { FIXED_ITEMS } from "@/features/articles/exercises";
import { ArticlePrompt } from "@/features/articles/ArticlePrompt";
import { taskLine } from "@/features/articles/display";
import { explain, type ArticleItem } from "@/features/articles/items";
import { inKapitel, parseKapitel, pickArticlesRound } from "@/features/articles/round";
import { savedNounItems } from "@/features/articles/savedNouns";
import { forget, nextRound, recordAnswer, type PickerState } from "@/features/practice/picker";
import { loadPicker, savePicker } from "@/features/practice/pickerStore";
import { PracticeSession } from "@/features/practice/Session";
import { useWords } from "@/features/vocabulary/api";
import { Centered } from "@/ui/components";

const PICKER_ID = "articles";
const WORDS_WAIT_MS = 3000;

// A round of the Articles section: fixed exercises and exercises made from the learner's own saved
// nouns, drawn by the shared picker. Practice only: answers are counted on the phone, not saved
// to the server. Checked by plain rules: no AI.
export default function ArticlesPractice() {
  const { kapitel } = useLocalSearchParams<{ kapitel?: string }>();
  const ticked = useMemo(() => parseKapitel(kapitel), [kapitel]);
  const words = useWords();
  const picker = useRef<PickerState | null>(null);
  const [first, setFirst] = useState<ArticleItem[] | null>(null);

  // Saved nouns are a bonus: when the word list is slow or can't load, the round starts with the
  // fixed exercises, and the nouns join the next one.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), WORDS_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const waiting = words.isLoading && !waited;
  const everything = useMemo(
    () => (waiting ? [] : [...FIXED_ITEMS, ...savedNounItems(words.data ?? [])]),
    [waiting, words.data],
  );
  const pool = useMemo(() => inKapitel(everything, ticked), [everything, ticked]);

  /** Starts a round: counted under a new round number, stored before the first answer. */
  function start(): ArticleItem[] {
    if (!picker.current) return [];
    const state = nextRound(picker.current);
    picker.current = state;
    void savePicker(PICKER_ID, state);
    return pickArticlesRound(pool, state);
  }

  useEffect(() => {
    if (waiting || first) return;
    let live = true;
    void loadPicker(PICKER_ID).then((state) => {
      if (!live) return;
      // Counts of a deleted word are dropped; those of the other Kapitel are kept. Without the word
      // list nothing is dropped, or every saved noun would look deleted.
      picker.current = words.data ? forget(state, everything.map((i) => i.id)) : state;
      setFirst(start());
    });
    return () => {
      live = false;
    };
    // Picked once, when the words and the stored counts are there; "Practise again" picks the next round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, first]);

  function answered(item: { id: string }, _given: string, correct: boolean) {
    if (!picker.current) return;
    picker.current = recordAnswer(picker.current, item.id, correct);
    void savePicker(PICKER_ID, picker.current);
  }

  if (!first) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  return (
    <PracticeSession
      items={first}
      askTitle="Articles"
      keepOrder
      newRound={start}
      // The session hands back the items it was given, so they are all ArticleItems.
      renderPrompt={(item, given) => <ArticlePrompt item={item as ArticleItem} given={given} />}
      taskLabel={(item) => taskLine(item as ArticleItem)}
      explain={(item, given) => explain(item as ArticleItem, given)}
      onAnswered={answered}
      onBack={() => router.back()}
    />
  );
}
