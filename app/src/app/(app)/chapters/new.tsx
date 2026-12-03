import { router, useLocalSearchParams } from "expo-router";

import { useCreateChapter } from "@/features/course/api";
import { ChapterForm } from "@/features/course/ChapterForm";

export default function NewChapter() {
  const create = useCreateChapter();
  // The book it was added from, so the new chapter opens in that book.
  const { book } = useLocalSearchParams<{ book?: string }>();
  return (
    <ChapterForm
      submitLabel="Add chapter"
      busy={create.isPending}
      error={create.error}
      onSubmit={(values) =>
        create.mutate(values, {
          onSuccess: (chapter) =>
            router.replace({ pathname: "/chapters/[id]", params: { id: chapter.id, book } }),
        })
      }
    />
  );
}
