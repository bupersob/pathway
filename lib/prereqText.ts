import type { PrereqEntry } from "./store";

/** "M 408D/408L, PHY 303K (same term ok)" for compact display. */
export function prereqShort(p: PrereqEntry | undefined): string | null {
  if (!p || p.loading || p.error || !p.groups.length) return null;
  const parts = p.groups.map((g) => {
    const subj = g.any[0].replace(/ \S+$/, "");
    const tail = g.any.map((c, i) => (i > 0 && c.startsWith(subj + " ") ? c.slice(subj.length + 1) : c)).join("/");
    return g.same ? `${tail} (or same term)` : tail;
  });
  const full = parts.join(", ");
  return full.length <= 70 ? full : `${parts.slice(0, 2).join(", ")}, and more (open for details)`;
}
