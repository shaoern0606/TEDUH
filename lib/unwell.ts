import type { StringKey } from "./i18n";

/** Danger signs on the "Saya rasa tak sihat" checklist. Answers live only in component memory: never stored or sent. */
export const SYMPTOMS = ["symConfused", "symNoSweat", "symHotRed", "symFaint", "symVomit", "symHeadache", "symHeart"] as const satisfies readonly StringKey[];
export type Symptom = (typeof SYMPTOMS)[number];

export type UnwellResult = { kind: "urgent"; title: StringKey; body: StringKey; steps: StringKey[] } | { kind: "rest"; body: StringKey };

/** Any ticked sign means urgent help. No ticks gives neutral rest advice, never reassurance. Pure, no AI. */
export function unwellResult(ticked: readonly Symptom[]): UnwellResult {
  if (ticked.length > 0) return { kind: "urgent", title: "urgentTitle", body: "urgentBody", steps: ["urgentStep1", "urgentStep2", "urgentStep3"] };
  return { kind: "rest", body: "restAdvice" };
}
