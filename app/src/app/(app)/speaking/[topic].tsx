import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";

import { recordingUrl, useSpeakingTopic } from "@/features/speaking/api";
import { cardLink, deckOf, type DeckCard } from "@/features/speaking/deck";
import { RecordButton } from "@/features/speaking/RecordButton";
import { PronounceButton } from "@/features/vocabulary/PronounceButton";
import { Button, Card, Centered, ErrorText, Pill, TextLink } from "@/ui/components";
import { FormScroll } from "@/ui/FormScroll";
import { Eye, EyeOff, ICON } from "@/ui/icons";
import { Text } from "@/ui/Text";
import { makeStyles, space, TOUCH, useTheme } from "@/ui/theme";

/**
 * A topic, one card at a time: the question in English, then the answer in English. On each card
 * the German is hidden until the learner asks for it, and can be heard (a recording where we have
 * one we may use, otherwise the phone's German voice). They can record themselves saying it.
 */
export default function SpeakingTopic() {
  const colors = useTheme();
  const styles = useStyles();
  const { topic: id } = useLocalSearchParams<{ topic: string }>();
  const topic = useSpeakingTopic(id);
  const [index, setIndex] = useState(0);
  // The German shown is remembered by card, so moving on hides it again without any reset.
  const [shownKey, setShownKey] = useState<string | null>(null);

  if (!topic.data) {
    return (
      <Centered>
        {topic.isError ? <ErrorText error={topic.error} /> : <ActivityIndicator color={colors.primary} />}
        {topic.isError && <Button label="Back" variant="secondary" onPress={() => router.back()} />}
      </Centered>
    );
  }

  const deck = deckOf(topic.data);
  const current = deck[index];
  return (
    <FormScroll contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: topic.data.title }} />
      {current ? (
        <>
          <CardView
            key={current.key}
            item={current}
            shown={shownKey === current.key}
            onToggle={() => setShownKey((k) => (k === current.key ? null : current.key))}
          />
          <View style={styles.nav}>
            <View style={styles.navButton}>
              <Button label="Back" variant="secondary" disabled={index === 0} onPress={() => setIndex(index - 1)} />
            </View>
            <View style={styles.navButton}>
              <Button label={index === deck.length - 1 ? "Finish" : "Next"} onPress={() => setIndex(index + 1)} />
            </View>
          </View>
        </>
      ) : (
        <Card glass>
          <Text style={styles.doneTitle}>That was the whole topic</Text>
          <Text style={styles.muted}>
            {topic.data.pairs.length} question{topic.data.pairs.length === 1 ? "" : "s"} and their answers.
          </Text>
          <Button label="Start again" onPress={() => setIndex(0)} />
          <Button label="More topics" variant="secondary" onPress={() => router.back()} />
        </Card>
      )}
    </FormScroll>
  );
}

function CardView({ item, shown, onToggle }: { item: DeckCard; shown: boolean; onToggle: () => void }) {
  const colors = useTheme();
  const styles = useStyles();
  const { card } = item;
  const question = item.role === "question";
  const link = cardLink(card);
  return (
    <Card glass>
      <View style={styles.top}>
        <Pill
          label={question ? "Question" : "Answer"}
          accent={question ? { fg: colors.onPrimaryContainer, bg: colors.primaryContainer } : colors.green}
        />
        <Text style={styles.muted}>
          {item.pair} of {item.pairs}
        </Text>
      </View>

      <Text style={styles.english}>{card.english}</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={shown ? "Hide the German" : "Show the German"}
        accessibilityState={{ expanded: shown }}
        onPress={onToggle}
        android_ripple={{ color: colors.divider }}
        style={styles.eye}
      >
        {shown ? <EyeOff size={ICON.inline} color={colors.primary} /> : <Eye size={ICON.inline} color={colors.primary} />}
        <Text style={styles.eyeLabel}>{shown ? "Hide the German" : "Show the German"}</Text>
      </Pressable>
      {shown && <Text style={styles.german}>{card.german}</Text>}

      <PronounceButton
        text={card.german}
        audioUrl={card.audio_path ? recordingUrl(card.audio_path) : null}
        recordingLabel="Recording"
        accessibilityLabel="Listen to the German"
      />
      <RecordButton />

      {card.credit && <Text style={styles.credit}>{card.credit}</Text>}
      {link && <TextLink label={link.label} onPress={() => void Linking.openURL(link.url)} />}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl, gap: space.lg },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  english: { fontSize: 24, lineHeight: 32, fontWeight: "800" },
  german: { fontSize: 22, lineHeight: 30, fontWeight: "700", color: colors.primary },
  eye: { flexDirection: "row", alignItems: "center", gap: space.sm, alignSelf: "flex-start", minHeight: TOUCH },
  eyeLabel: { color: colors.primary, fontSize: 15, lineHeight: 22, fontWeight: "700" },
  credit: { fontSize: 13, lineHeight: 18, color: colors.muted },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  nav: { flexDirection: "row", gap: space.md },
  navButton: { flex: 1 },
  doneTitle: { fontSize: 20, lineHeight: 28, fontWeight: "800" },
}));
