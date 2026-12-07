import { Text } from "@/ui/Text";
import { makeStyles } from "@/ui/theme";

import { useDownloadState } from "./download";

/** The offline download runs unseen. Only a full phone is mentioned: the learner can fix that. */
export function OfflineStatus() {
  const styles = useStyles();
  const { noSpace } = useDownloadState();
  if (!noSpace) return null;
  return (
    <Text style={styles.text}>
      Not enough free space for the offline dictionary (about 250 MB is needed).
    </Text>
  );
}

const useStyles = makeStyles((colors) => ({
  text: { fontSize: 13, lineHeight: 18, color: colors.muted },
}));
