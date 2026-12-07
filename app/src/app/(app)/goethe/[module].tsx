import { Redirect, Stack, router, useLocalSearchParams } from "expo-router";
import { Fragment } from "react";
import { Alert, Linking, Pressable, RefreshControl, View } from "react-native";

import { AskCommunityButton } from "@/features/community/AskCommunity";
import { aboutResource } from "@/features/community/ask";
import { STATUS_LABELS } from "@/features/course/api";
import { useGoethe, useSetGoetheDone, type GoetheItem } from "@/features/goethe/api";
import { Check, ICON } from "@/ui/icons";
import { FormScroll } from "@/ui/FormScroll";
import { Text } from "@/ui/Text";
import {
  Button,
  Card,
  Centered,
  ErrorText,
  Loading,
  Pill,
  ProgressBar,
  SectionTitle,
  TextLink,
} from "@/ui/components";
import { makeStyles, radius, space, TOUCH, useTheme, type Accent } from "@/ui/theme";

/** Where the answers are on each publisher's page. */
const ANSWER_HELP: Record<string, string> = {
  listening:
    "To check your answers: Goethe, tap “Zu den Lösungen” at the end of a part. Kollego, tap “Check answers”. Schubert, tap “Kontrolle”: it marks right or wrong only.",
  reading: "To check your answers, tap “Zu den Lösungen” at the end of a part.",
  writing: "Teil 1: tap “Zu den Lösungen” under the form. Teil 2 has no answer key.",
  speaking: "There is no answer key for speaking. Practise the cards aloud.",
};

/** One module of the A1 exam: its practice pages, easier ones first. */
export default function GoetheModuleScreen() {
  const colors = useTheme();
  const styles = useStyles();
  const { module: key } = useLocalSearchParams<{ module: string }>();
  const modules = useGoethe();

  if (!modules.data) {
    return (
      <Centered>
        {modules.isError ? (
          <>
            <ErrorText error={modules.error} />
            <Button label="Try again" variant="secondary" onPress={() => void modules.refetch()} />
          </>
        ) : (
          <Loading />
        )}
      </Centered>
    );
  }
  const found = modules.data.find((m) => m.key === key);
  if (!found) return <Redirect href="/course" />;

  // The same header as a chapter's page: how far you are, then the links.
  const total = found.items.length;
  const completed = found.items.filter((i) => i.done).length;
  const status = completed === total ? "completed" : completed > 0 ? "in_progress" : "not_started";
  const statusAccent: Accent =
    status === "completed"
      ? colors.green
      : status === "in_progress"
        ? { fg: colors.onPrimaryContainer, bg: colors.primaryContainer }
        : { fg: colors.muted, bg: colors.well };

  return (
    <>
      <Stack.Screen options={{ title: `${found.title} · ${found.english}` }} />
      <FormScroll
        contentContainerStyle={styles.page}
        refreshControl={
          <RefreshControl refreshing={modules.isRefetching} onRefresh={() => void modules.refetch()} />
        }
      >
        <Card glass>
          <Pill
            label={STATUS_LABELS[status]}
            accent={statusAccent}
            icon={status === "completed" ? Check : undefined}
          />
          <Text style={styles.heading} accessibilityRole="header">
            {found.title}
          </Text>
          <Text style={styles.muted}>
            {completed} of {total} done
          </Text>
          <ProgressBar value={completed / total} color={colors.done} label={`${found.title} progress`} />
          <Text style={styles.body}>{ANSWER_HELP[found.key]}</Text>
        </Card>

        <AskCommunityButton
          attachment={() =>
            aboutResource({ title: `${found.title} · ${found.english}`, reference: null }, "A1 practice", null)
          }
        />

        {[...new Set(found.items.map((i) => i.group))].map((group) => (
          <Fragment key={group}>
            <SectionTitle>{group}</SectionTitle>
            {found.items
              .filter((i) => i.group === group)
              .map((item) => (
                <ExerciseRow key={item.id} item={item} />
              ))}
          </Fragment>
        ))}
      </FormScroll>
    </>
  );
}

function ExerciseRow({ item }: { item: GoetheItem }) {
  const colors = useTheme();
  const styles = useStyles();
  const update = useSetGoetheDone();
  // As with a chapter's links: "Play" stays in the app, "Open" goes to the phone's browser.
  const open = () => {
    if (item.in_app) {
      router.push({ pathname: "/player/[id]", params: { id: item.id, goethe: "1" } });
    } else {
      Linking.openURL(item.url).catch(() => Alert.alert("Couldn't open this link"));
    }
  };

  return (
    <Card>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.done, disabled: update.isPending }}
          accessibilityLabel={item.done ? `Mark ${item.title} as not done` : `Mark ${item.title} as done`}
          onPress={() => update.mutate({ id: item.id, completed: !item.done })}
          disabled={update.isPending}
          android_ripple={{ color: colors.divider, borderless: true, radius: TOUCH / 2 }}
          style={[styles.check, item.done && styles.checkDone]}
        >
          {item.done && <Check size={ICON.mark} strokeWidth={3} color={colors.onDone} />}
        </Pressable>
        <Pressable
          style={styles.text}
          onPress={open}
          accessibilityRole="button"
          android_ripple={{ color: colors.divider }}
        >
          <Text style={[styles.title, item.done && styles.doneText]}>{item.title}</Text>
          <Text style={styles.muted}>
            {item.source} · {item.detail}
          </Text>
        </Pressable>
        <TextLink label={item.in_app ? "Play" : "Open"} onPress={open} />
      </View>
      {update.isError && <ErrorText error={update.error} />}
    </Card>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xl, gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, gap: 2, minHeight: TOUCH, justifyContent: "center" },
  heading: { fontSize: 22, lineHeight: 30, fontWeight: "800" },
  body: { fontSize: 15, lineHeight: 22 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  doneText: { color: colors.muted, textDecorationLine: "line-through" },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
  check: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.md,
    backgroundColor: colors.well,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkDone: { backgroundColor: colors.done, borderColor: colors.done },
}));
