import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator } from "react-native";

import { useFresh } from "@/api/useFresh";
import { WordForm } from "@/features/vocabulary/WordForm";
import { useUpdateWord, useWord } from "@/features/vocabulary/api";
import { Button, Centered, ErrorText } from "@/ui/components";

export default function EditWord() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const word = useWord(id);
  const update = useUpdateWord(id);

  // Saving writes every field back, so the form never starts from an old saved copy.
  const fresh = useFresh(word);

  if (!fresh && (!word.isError || word.isFetching)) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (!fresh) {
    return (
      <Centered>
        <ErrorText error={word.error} />
        <Button label="Try again" variant="secondary" onPress={() => void word.refetch()} />
      </Centered>
    );
  }

  return (
    <WordForm
      initial={fresh}
      submitLabel="Save"
      busy={update.isPending}
      error={update.error}
      onSubmit={(values) => update.mutate(values, { onSuccess: () => router.back() })}
    />
  );
}
