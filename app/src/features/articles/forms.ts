// The article forms of the Articles section (nominative and accusative), and the Kapitel each one is
// first taught in. Plain tables, no AI. Every exercise takes its answer from here, so an answer
// can't disagree with the rule. Pure functions, tested in tests/articles.test.ts.
import type { components } from "@/api/schema";

export type Article = components["schemas"]["Article"];

/** A column of the tables: a noun's gender, or the plural. */
export type Slot = Article | "plural";
export type Case = "nominative" | "accusative";

export const POSSESSIVES = ["mein", "dein", "sein", "ihr", "unser", "euer"] as const;
export type Possessive = (typeof POSSESSIVES)[number];
export type Determiner = "definite" | "indefinite" | "kein" | Possessive;

/** What the noun does in its sentence. It decides the case. */
export type Role = "subject" | "after-sein" | "object" | "after-fuer";

export type Kapitel = 2 | 3 | 4 | 5 | 6;
export const KAPITEL: readonly Kapitel[] = [2, 3, 4, 5, 6];
export const SLOTS: readonly Slot[] = ["der", "die", "das", "plural"];

/** The columns by name: table heads and explanations. */
export const SLOT_NAME: Record<Slot, string> = {
  der: "masculine",
  die: "feminine",
  das: "neuter",
  plural: "plural",
};

export function caseOf(role: Role): Case {
  return role === "object" || role === "after-fuer" ? "accusative" : "nominative";
}

/** "einen" for (indefinite, der, accusative); null for ein in the plural, which doesn't exist. */
export function articleForm(det: Determiner, slot: Slot, kase: Case): string | null {
  // Only masculine changes in the accusative.
  const masculineObject = slot === "der" && kase === "accusative";
  if (det === "definite") return masculineObject ? "den" : slot === "plural" ? "die" : slot;
  if (det === "indefinite" && slot === "plural") return null;
  const base = det === "indefinite" ? "ein" : det;
  const ending = masculineObject ? "en" : slot === "die" || slot === "plural" ? "e" : "";
  // euer loses its second e before an ending: eure, euren.
  return (base === "euer" && ending ? "eur" : base) + ending;
}

/** Every different form of one article type in one case. */
export function formsOf(det: Determiner, kase: Case): string[] {
  const forms = SLOTS.map((slot) => articleForm(det, slot, kase)).filter((f) => f !== null);
  return [...new Set(forms)];
}

/**
 * The answer buttons for one article type. For an object the subject forms are offered too, or "der"
 * for "den", the mistake worth catching, could not be made.
 */
export function choicesFor(det: Determiner, kase: Case): string[] {
  const subject = formsOf(det, "nominative");
  return kase === "nominative" ? subject : [...new Set([subject[0]!, ...formsOf(det, kase), ...subject])];
}

/**
 * The Kapitel that first teaches this form in this role, or null when the book hasn't by Kapitel 6:
 * it shows mein in both cases, but the other possessives in the nominative only.
 */
export function taughtIn(det: Determiner, role: Role): Kapitel | null {
  const possessive = det !== "definite" && det !== "indefinite" && det !== "kein";
  if (possessive && det !== "mein" && caseOf(role) === "accusative") return null;
  if (role === "after-fuer") return 6;
  if (possessive) return 5;
  if (role === "object") return 4;
  return det === "definite" ? 2 : 3;
}
