import { tr } from "./i18n";

/**
 * Categorical palette for metrics/habits. Values live in index.css as
 * --series-<token> with separate, validated light and dark steps.
 * Fixed order; the user picks a token per metric/habit, so colour follows the entity.
 */
export const PALETTE = [
  { token: "blue", label: tr("Blue") },
  { token: "orange", label: tr("Orange") },
  { token: "aqua", label: tr("Teal") },
  { token: "yellow", label: tr("Yellow") },
  { token: "magenta", label: tr("Pink") },
  { token: "green", label: tr("Green") },
  { token: "violet", label: tr("Violet") },
  { token: "red", label: tr("Red") },
] as const;

export type ColorToken = (typeof PALETTE)[number]["token"];

export function seriesVar(token: string): string {
  const known = PALETTE.some((p) => p.token === token);
  return `var(--series-${known ? token : "blue"})`;
}

/** Default colour for the n-th new item: next slot in fixed order. */
export const nextColor = (count: number): ColorToken => PALETTE[count % PALETTE.length].token;
