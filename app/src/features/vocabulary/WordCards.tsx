// The parts of a word's page shared by a saved word and a dictionary word.
import type { ReactNode } from "react";
import { View } from "react-native";

import { PERSONS, type Article, type VerbForms } from "@/features/vocabulary/api";
import { useNounColor } from "@/features/vocabulary/Noun";
import { Text } from "@/ui/Text";
import { Card, SectionTitle } from "@/ui/components";
import { makeStyles, space } from "@/ui/theme";

export function Headword({ german, article }: { german: string; article?: Article | null }) {
  const styles = useStyles();
  const color = useNounColor(article);
  return (
    <Text
      style={[styles.headword, color ? { color } : null]}
      accessibilityRole="header"
      accessibilityLabel={article ? `${article} ${german}` : german}
    >
      {article ? `${article} ` : ""}
      {german}
    </Text>
  );
}

/** Present tense for every person, and the Perfekt. */
export function ConjugationCard({ verbForms: vf, children }: { verbForms: VerbForms; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <Card>
      <SectionTitle>Present tense</SectionTitle>
      {PERSONS.map((p) =>
        vf.present?.[p.key] ? (
          <View key={p.key} style={styles.conjRow}>
            <Text style={styles.person}>{p.label}</Text>
            <Text style={styles.body}>{vf.present[p.key]}</Text>
          </View>
        ) : null,
      )}
      {vf.past_participle && (
        <Text style={styles.body}>
          Perfekt: {vf.auxiliary ?? "haben/sein"} … {vf.past_participle}
        </Text>
      )}
      {vf.separable && <Text style={styles.muted}>Separable verb</Text>}
      {children}
    </Card>
  );
}

/** An example sentence (with its translation, if known) and the learner's own sentence. */
export function ExampleCard({
  example,
  translation,
  own,
}: {
  example?: string | null;
  translation?: string | null;
  own?: string | null;
}) {
  const styles = useStyles();
  if (!example && !own) return null;
  return (
    <Card>
      {example && (
        <>
          <SectionTitle>Example</SectionTitle>
          <Text style={styles.body}>{example}</Text>
          {translation && <Text style={styles.muted}>{translation}</Text>}
        </>
      )}
      {own && (
        <>
          <SectionTitle>My sentence</SectionTitle>
          <Text style={styles.body}>{own}</Text>
        </>
      )}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  headword: { fontSize: 34, lineHeight: 42, fontWeight: "800" },
  body: { fontSize: 16, lineHeight: 24 },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  conjRow: { flexDirection: "row", gap: space.md },
  person: { width: 72, fontSize: 16, lineHeight: 24, color: colors.muted },
}));
