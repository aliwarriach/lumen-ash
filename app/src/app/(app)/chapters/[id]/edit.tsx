import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator } from "react-native";

import { useFresh } from "@/api/useFresh";
import { useChapter, useUpdateChapter } from "@/features/course/api";
import { ChapterForm } from "@/features/course/ChapterForm";
import { Button, Centered, ErrorText } from "@/ui/components";

export default function EditChapter() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const chapter = useChapter(id);
  const update = useUpdateChapter(id);

  // Saving writes every field back, so the form never starts from an old saved copy.
  const fresh = useFresh(chapter);

  if (!fresh && (!chapter.isError || chapter.isFetching)) {
    return (
      <Centered>
        <ActivityIndicator />
      </Centered>
    );
  }
  if (!fresh) {
    return (
      <Centered>
        <ErrorText error={chapter.error} />
        <Button label="Try again" variant="secondary" onPress={() => void chapter.refetch()} />
      </Centered>
    );
  }

  return (
    <ChapterForm
      initial={fresh}
      submitLabel="Save"
      busy={update.isPending}
      error={update.error}
      onSubmit={(values) => update.mutate(values, { onSuccess: () => router.back() })}
    />
  );
}
