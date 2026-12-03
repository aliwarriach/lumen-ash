import { savedNote, type ShownQuery } from "@/api/offline";
import { Text } from "@/ui/Text";
import { makeStyles, space } from "@/ui/theme";

/** A line above a screen drawn from data saved on the phone. Nothing when it is up to date. */
export function SavedNote({ queries }: { queries: ShownQuery[] }) {
  const styles = useStyles();
  const note = savedNote(queries);
  if (!note) return null;
  return (
    <Text style={styles.note} accessibilityLiveRegion="polite">
      {note}
    </Text>
  );
}

const useStyles = makeStyles((colors) => ({
  note: { fontSize: 14, lineHeight: 20, color: colors.muted, marginHorizontal: space.xs },
}));
