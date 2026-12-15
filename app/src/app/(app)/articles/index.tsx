import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { KAPITEL, type Kapitel } from "@/features/articles/forms";
import { FIXED_ITEMS } from "@/features/articles/exercises";
import { LEARN_CARDS } from "@/features/articles/learnCards";
import { formatKapitel, inKapitel } from "@/features/articles/round";
import { loadKapitel, saveKapitel } from "@/features/articles/store";
import { Button, Card, MultiChips, SectionTitle, TextLink } from "@/ui/components";
import { FormScroll } from "@/ui/FormScroll";
import { Text } from "@/ui/Text";
import { makeStyles, space, useTheme } from "@/ui/theme";

/** Articles: learn the forms, then practise them for the Kapitel that are ticked. */
export default function Articles() {
  const styles = useStyles();
  const colors = useTheme();
  const [ticked, setTicked] = useState<Kapitel[]>([...KAPITEL]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void loadKapitel().then((k) => {
      setTicked(k);
      setLoaded(true);
    });
  }, []);

  function change(next: Kapitel[]) {
    setTicked(next);
    void saveKapitel(next);
  }

  // The last chip stays on: with nothing ticked there would be nothing to practise.
  function toggle(k: Kapitel) {
    if (ticked.includes(k)) {
      if (ticked.length > 1) change(ticked.filter((x) => x !== k));
    } else {
      change(KAPITEL.filter((x) => x === k || ticked.includes(x)));
    }
  }

  const highest = Math.max(...ticked) as Kapitel;
  const upTo = KAPITEL.filter((k) => k <= highest);
  const isUpTo = upTo.length === ticked.length;
  const exercises = inKapitel(FIXED_ITEMS, ticked).length;
  const cards = inKapitel(LEARN_CARDS, ticked).length;
  const where = { kapitel: formatKapitel(ticked) };

  return (
    <FormScroll contentContainerStyle={styles.page}>
      <Text style={styles.body}>
        The forms of der, die, das, ein, kein and mein, and how to tell which one fits. Pick the
        Kapitel you want to work on.
      </Text>

      <SectionTitle>Kapitel</SectionTitle>
      <MultiChips
        options={KAPITEL.map((k) => ({ value: String(k), label: `Kapitel ${k}` }))}
        selected={ticked.map(String)}
        onToggle={(v) => toggle(Number(v) as Kapitel)}
      />
      {!isUpTo && loaded && (
        <TextLink label={`Everything up to Kapitel ${highest}`} onPress={() => change(upTo)} />
      )}

      <Card glass>
        <Text style={styles.title}>Practise</Text>
        <Text style={styles.muted}>
          {exercises} exercises in rounds of 10, mixed with your own saved nouns.
        </Text>
        <Button label="Practise" onPress={() => router.push({ pathname: "/articles/practice", params: where })} />
      </Card>

      <Card>
        <Text style={styles.title}>Learn</Text>
        <Text style={styles.muted}>{cards} short cards, the table first.</Text>
        <Button
          label="Open the cards"
          variant="secondary"
          onPress={() => router.push({ pathname: "/articles/learn", params: where })}
        />
      </Card>

      <View style={styles.key}>
        {(["der", "die", "das"] as const).map((a) => (
          <Text key={a} style={[styles.keyText, { color: colors[a].text }]}>
            {a}
          </Text>
        ))}
        <Text style={styles.muted}>Plurals take die, so they use die&apos;s color.</Text>
      </View>
    </FormScroll>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xl, gap: space.md },
  body: { fontSize: 16, lineHeight: 24 },
  title: { fontSize: 20, lineHeight: 28, fontWeight: "800" },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  key: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  keyText: { fontSize: 16, lineHeight: 22, fontWeight: "800" },
}));
