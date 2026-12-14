import { router } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { useSpeakingTopics, type SpeakingTopicSummary } from "@/features/speaking/api";
import { Card, Centered, ErrorText } from "@/ui/components";
import { FormScroll } from "@/ui/FormScroll";
import { ChevronRight, ICON } from "@/ui/icons";
import { Text } from "@/ui/Text";
import { makeStyles, space, useTheme } from "@/ui/theme";

/** The speaking topics: pick one to hear questions and answers and say them yourself. */
export default function SpeakingTopics() {
  const colors = useTheme();
  const styles = useStyles();
  const topics = useSpeakingTopics();

  if (!topics.data) {
    return <Centered>{topics.isError ? <ErrorText error={topics.error} /> : <ActivityIndicator color={colors.primary} />}</Centered>;
  }
  return (
    <FormScroll contentContainerStyle={styles.page}>
      <Text style={styles.intro}>
        Each topic is a set of questions and answers. Read the English, say the German yourself, then
        show it or listen to it. Record yourself and play it back to compare.
      </Text>
      {topics.data.map((t) => (
        <TopicRow key={t.id} topic={t} />
      ))}
    </FormScroll>
  );
}

function TopicRow({ topic: t }: { topic: SpeakingTopicSummary }) {
  const styles = useStyles();
  const colors = useTheme();
  const count = `${t.pair_count} question${t.pair_count === 1 ? "" : "s"} with answers`;
  return (
    <Card
      onPress={() => router.push({ pathname: "/speaking/[topic]", params: { topic: t.id } })}
      label={`${t.title}. ${t.subtitle}. ${count}`}
    >
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={styles.title}>{t.title}</Text>
          <Text style={styles.muted}>{t.subtitle}</Text>
        </View>
        <ChevronRight size={ICON.bar} color={colors.muted} />
      </View>
      <Text style={styles.muted}>{count}</Text>
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl, gap: space.md },
  intro: { fontSize: 15, lineHeight: 22, color: colors.muted, marginHorizontal: space.xs },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 17, lineHeight: 24, fontWeight: "800" },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
}));
