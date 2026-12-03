import { View } from "react-native";

import { Text } from "@/ui/Text";
import { ProgressBar, TextLink } from "@/ui/components";
import { makeStyles, space, useTheme } from "@/ui/theme";

import { pauseDownload, resumeDownload, useDownloadState } from "./download";
import { statusText } from "./sync";

const BUSY = ["dictionary", "preparing", "recordings"];

/** How far the offline download is, with a way to pause or resume it. */
export function OfflineStatus({ hideWhenDone = false }: { hideWhenDone?: boolean }) {
  const styles = useStyles();
  const colors = useTheme();
  const state = useDownloadState();
  const text = statusText(state);
  const done = state.phase === "done";
  if (!state.loaded || (done && hideWhenDone)) return null;
  const action = done
    ? null
    : state.paused
      ? { label: "Resume download", run: resumeDownload }
      : BUSY.includes(state.phase)
        ? { label: "Pause download", run: pauseDownload }
        : state.phase === "idle"
          ? null
          : { label: "Try again", run: resumeDownload };
  if (!text && !action) return null;
  const measured = !state.paused && (state.phase === "dictionary" || state.phase === "recordings");
  return (
    <View style={styles.box}>
      {text && <Text style={styles.text}>{text}</Text>}
      {measured && (
        <ProgressBar
          value={state.total ? state.done / state.total : 0}
          color={colors.primary}
          label="Offline download progress"
        />
      )}
      {action && <TextLink label={action.label} onPress={() => void action.run()} />}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: { gap: space.xs },
  text: { fontSize: 13, lineHeight: 18, color: colors.muted },
}));
