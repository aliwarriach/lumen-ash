import { Stack, router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { AskCommunityButton } from "@/features/community/AskCommunity";
import { aboutWord } from "@/features/community/ask";
import { useDictionaryWord } from "@/features/dictionary/api";
import { PronounceButton } from "@/features/vocabulary/PronounceButton";
import { ConjugationCard, ExampleCard, Headword } from "@/features/vocabulary/WordCards";
import { KIND_LABELS, fromDictionary, headword, useCreateWord } from "@/features/vocabulary/api";
import { FormScroll } from "@/ui/FormScroll";
import { SavedNote } from "@/ui/SavedNote";
import { Text } from "@/ui/Text";
import { Button, Card, Centered, ErrorText, Pill } from "@/ui/components";
import { makeStyles, space, useTheme } from "@/ui/theme";

/** One dictionary word, laid out like a saved word, with a button that saves it. */
export default function DictionaryWordScreen() {
  const styles = useStyles();
  const colors = useTheme();
  const { key } = useLocalSearchParams<{ key: string }>();
  const word = useDictionaryWord(key);
  const save = useCreateWord();

  if (!word.data) {
    return (
      <Centered>
        {word.isError ? (
          <>
            <ErrorText error={word.error} />
            <Button label="Try again" variant="secondary" onPress={() => void word.refetch()} />
          </>
        ) : (
          <ActivityIndicator color={colors.primary} />
        )}
      </Centered>
    );
  }

  const e = word.data.entry;
  const values = fromDictionary(e);
  const article = values.article ?? null;
  // The answer just after saving counts only until the server has been asked again: later the word
  // may have been deleted.
  const justSaved = word.dataUpdatedAt < save.submittedAt ? save.data?.id : undefined;
  const savedId = word.data.saved_word_id ?? justSaved;
  const plain = { fg: colors.muted, bg: colors.well };

  return (
    <>
      <Stack.Screen options={{ title: e.lemma }} />
      <FormScroll contentContainerStyle={styles.page}>
        <SavedNote queries={[word]} />
        <Card glass>
          <View style={styles.pills}>
            <Pill label={KIND_LABELS[e.kind]} accent={plain} />
            {word.data.in_a1 && (
              <Pill label="A1" accent={{ fg: colors.onPrimaryContainer, bg: colors.primaryContainer }} />
            )}
            {e.verb_forms?.separable && <Pill label="Separable" accent={colors.amber} />}
          </View>
          <Headword german={e.lemma} article={article} />
          {e.kind === "noun" && (
            <Text style={styles.muted}>
              {e.plural_only ? "Plural only" : e.plurals[0] ? `Plural: die ${e.plurals[0]}` : "No plural"}
            </Text>
          )}
          {e.ipa && <Text style={styles.muted}>{e.ipa}</Text>}
          {/* Only a real recording: the dictionary has no phone voice. */}
          {e.audio_url && (
            <PronounceButton
              text={headword({ german: e.lemma, article })}
              audioUrl={e.audio_url}
              recordingOnly
            />
          )}
          {e.meanings.map((meaning, i) => (
            <Text key={meaning} style={styles.meaning}>
              {e.meanings.length > 1 ? `${i + 1}. ` : ""}
              {meaning}
            </Text>
          ))}
        </Card>

        <AskCommunityButton
          attachment={() =>
            aboutWord({
              kind: values.kind,
              german: values.german,
              article,
              plural: values.plural ?? null,
              plural_only: values.plural_only,
              meaning_en: values.meaning_en,
              example_sentence: values.example_sentence ?? null,
            })
          }
        />

        {e.verb_forms && <ConjugationCard verbForms={e.verb_forms} />}
        <ExampleCard example={e.example_de} translation={e.example_en} />

        {savedId ? (
          <Button
            label="Open in my words"
            variant="secondary"
            onPress={() => router.push({ pathname: "/words/[id]", params: { id: savedId } })}
          />
        ) : (
          <Button
            label="Save to my words"
            busy={save.isPending}
            disabled={word.savedUnknown}
            onPress={() => save.mutate(values)}
          />
        )}
        {save.isError && <ErrorText error={save.error} />}
        <Text style={styles.muted}>
          Word data from Wiktionary (CC BY-SA 4.0), via kaikki.org.
          {e.audio_url ? " Recordings from Wikimedia Commons." : ""}
        </Text>
      </FormScroll>
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl, gap: space.md },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  meaning: { fontSize: 18, lineHeight: 26, fontWeight: "600" },
  muted: { fontSize: 13, lineHeight: 18, color: colors.muted },
}));
