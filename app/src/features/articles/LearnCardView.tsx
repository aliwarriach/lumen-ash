import { View } from "react-native";

import { slotColor } from "@/features/articles/display";
import { SLOT_NAME, SLOTS } from "@/features/articles/forms";
import type { Example, FormTable, LearnCard } from "@/features/articles/learnCards";
import { Card } from "@/ui/components";
import { Text } from "@/ui/Text";
import { makeStyles, radius, space, useTheme } from "@/ui/theme";

/** One Learn card: its title, the tables, the rules in a few lines, then examples in color. */
export function LearnCardView({ card }: { card: LearnCard }) {
  const styles = useStyles();
  return (
    <Card>
      <Text style={styles.title} accessibilityRole="header">
        {card.title}
      </Text>
      {card.tables.map((t, i) => (
        <Table key={i} table={t} />
      ))}
      {card.points.map((p) => (
        <Text key={p} style={styles.body}>
          {p}
        </Text>
      ))}
      {card.examples.map((e) => (
        <ExampleLine key={e.german} example={e} />
      ))}
    </Card>
  );
}

/** Five columns on a narrow phone: the full words would break in the middle. */
const SHORT_HEAD = { der: "masc.", die: "fem.", das: "neut.", plural: "plural" } as const;

/** The columns are the four genders, so a color is never the only sign: the head names each. */
function Table({ table }: { table: FormTable }) {
  const styles = useStyles();
  const colors = useTheme();
  return (
    <View style={styles.table} accessible accessibilityLabel={tableLabel(table)}>
      {table.title ? <Text style={styles.tableTitle}>{table.title}</Text> : null}
      <View style={styles.row}>
        <Text style={[styles.cell, styles.label]} />
        {SLOTS.map((slot) => (
          <Text key={slot} style={[styles.cell, styles.head]}>
            {SHORT_HEAD[slot]}
          </Text>
        ))}
      </View>
      {table.rows.map((r) => (
        <View key={r.label} style={styles.row}>
          <Text style={[styles.cell, styles.label]}>{r.label}</Text>
          {r.cells.map((c) => (
            <Text key={c.slot} numberOfLines={1} adjustsFontSizeToFit style={[styles.cell, styles.form, { color: slotColor(colors, c.slot, true) }]}>
              {c.text ?? "·"}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function tableLabel(table: FormTable): string {
  const rows = table.rows.map(
    (r) => `${r.label}: ${r.cells.map((c) => `${SLOT_NAME[c.slot]} ${c.text ?? "none"}`).join(", ")}`,
  );
  return [table.title, ...rows].filter(Boolean).join(". ");
}

function ExampleLine({ example }: { example: Example }) {
  const styles = useStyles();
  const colors = useTheme();
  // Cut the sentence at each marked part; what is between stays in the normal color.
  const parts: { text: string; color?: string }[] = [];
  let rest = example.german;
  for (const m of example.marks) {
    const at = rest.indexOf(m.text);
    if (at < 0) continue;
    if (at > 0) parts.push({ text: rest.slice(0, at) });
    parts.push({ text: m.text, color: slotColor(colors, m.slot, true) });
    rest = rest.slice(at + m.text.length);
  }
  if (rest) parts.push({ text: rest });
  return (
    <View style={styles.example}>
      <Text style={styles.german}>
        {parts.map((p, i) => (
          <Text key={i} style={[styles.german, p.color ? { color: p.color } : null]}>
            {p.text}
          </Text>
        ))}
      </Text>
      <Text style={styles.english}>{example.english}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  title: { fontSize: 20, lineHeight: 28, fontWeight: "800" },
  body: { fontSize: 16, lineHeight: 24 },
  table: { gap: space.xs, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: colors.surface },
  tableTitle: { fontSize: 13, lineHeight: 18, fontWeight: "800", color: colors.muted },
  row: { flexDirection: "row", alignItems: "center" },
  cell: { flex: 1, textAlign: "center", fontSize: 15, lineHeight: 22 },
  label: { flex: 0.9, textAlign: "left", color: colors.muted, fontWeight: "600" },
  head: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: colors.muted },
  form: { fontWeight: "800" },
  example: { gap: 2 },
  german: { fontSize: 17, lineHeight: 24, fontWeight: "600" },
  english: { fontSize: 14, lineHeight: 20, color: colors.muted },
}));
