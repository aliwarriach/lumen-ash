import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { ICON, Mic, Play, Square } from "@/ui/icons";
import { Text } from "@/ui/Text";
import { makeStyles, radius, space, TOUCH, useTheme } from "@/ui/theme";

/**
 * Records the learner saying the sentence, and plays it back. The recording stays on the phone:
 * it is never uploaded, and a new one replaces the last. Give it a `key` that changes with the
 * card, so each card starts without a recording of the one before.
 */
export function RecordButton() {
  const colors = useTheme();
  const styles = useStyles();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const player = useAudioPlayer(null);
  const [mine, setMine] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (mine) player.replace(mine);
  }, [mine, player]);

  async function start() {
    setProblem(null);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setProblem("Lumen needs the microphone to record you. Allow it in Android Settings, under Apps, Lumen.");
        return;
      }
      player.pause();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      setProblem("Couldn't start recording. Try again.");
    }
  }

  async function stop() {
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setMine(recorder.uri);
    } catch {
      setProblem("Couldn't save that recording. Try again.");
    }
  }

  function playMine() {
    // Rewind without waiting: a seek that never finishes must not stop the sound.
    player.seekTo(0).catch(() => undefined);
    player.play();
  }

  const recording = state.isRecording;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={recording ? "Stop recording" : mine ? "Record yourself again" : "Record yourself"}
          onPress={recording ? stop : start}
          android_ripple={{ color: colors.divider }}
          style={[styles.button, recording && styles.recording]}
        >
          {recording ? (
            <Square size={ICON.inline} color={colors.onPrimary} />
          ) : (
            <Mic size={ICON.inline} color={colors.onPrimaryContainer} />
          )}
          <Text style={[styles.label, recording && styles.recordingLabel]}>
            {recording ? "Stop" : mine ? "Record again" : "Record yourself"}
          </Text>
        </Pressable>
        {mine && !recording && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play your recording"
            onPress={playMine}
            android_ripple={{ color: colors.divider }}
            style={styles.button}
          >
            <Play size={ICON.inline} color={colors.onPrimaryContainer} />
            <Text style={styles.label}>Play mine</Text>
          </Pressable>
        )}
      </View>
      {problem && <Text style={styles.problem}>{problem}</Text>}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: TOUCH,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primaryContainer,
    overflow: "hidden",
  },
  recording: { backgroundColor: colors.danger },
  label: { color: colors.onPrimaryContainer, fontSize: 14, lineHeight: 20, fontWeight: "700" },
  recordingLabel: { color: colors.onPrimary },
  problem: { color: colors.danger, fontSize: 14, lineHeight: 20 },
}));
