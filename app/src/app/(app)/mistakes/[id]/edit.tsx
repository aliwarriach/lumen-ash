import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator } from "react-native";

import { useFresh } from "@/api/useFresh";
import { MistakeForm } from "@/features/mistakes/MistakeForm";
import { useMistake, useUpdateMistake } from "@/features/mistakes/api";
import { Button, Centered, ErrorText } from "@/ui/components";

export default function EditMistake() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mistake = useMistake(id);
  const update = useUpdateMistake(id);

  // Saving writes every field back, so the form never starts from an old saved copy.
  const fresh = useFresh(mistake);

  if (!fresh && (!mistake.isError || mistake.isFetching)) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (!fresh) {
    return (
      <Centered>
        <ErrorText error={mistake.error} />
        <Button label="Try again" variant="secondary" onPress={() => void mistake.refetch()} />
      </Centered>
    );
  }

  return (
    <MistakeForm
      initial={fresh}
      submitLabel="Save"
      busy={update.isPending}
      error={update.error}
      onSubmit={(values) => update.mutate(values, { onSuccess: () => router.back() })}
    />
  );
}
