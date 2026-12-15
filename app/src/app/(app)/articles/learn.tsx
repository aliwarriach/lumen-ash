import { useLocalSearchParams } from "expo-router";

import { LEARN_CARDS } from "@/features/articles/learnCards";
import { LearnCardView } from "@/features/articles/LearnCardView";
import { inKapitel, parseKapitel } from "@/features/articles/round";
import { FormScroll } from "@/ui/FormScroll";
import { makeStyles, space } from "@/ui/theme";

/** The Learn cards of the ticked Kapitel, in the order the book teaches them. */
export default function ArticlesLearn() {
  const styles = useStyles();
  const { kapitel } = useLocalSearchParams<{ kapitel?: string }>();
  const cards = inKapitel(LEARN_CARDS, parseKapitel(kapitel));
  return (
    <FormScroll contentContainerStyle={styles.page}>
      {cards.map((c) => (
        <LearnCardView key={c.id} card={c} />
      ))}
    </FormScroll>
  );
}

const useStyles = makeStyles(() => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xl, gap: space.md },
}));
