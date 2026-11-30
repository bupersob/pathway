import type { PlacedSlot, Slot } from "@/lib/types";
import { CORE_NAMES } from "@/lib/core";

export function CategoryTag({ slot }: { slot: Slot | PlacedSlot }) {
  const p = slot as PlacedSlot;
  if (p.status === "credited") {
    if (p.creditSource === "ap") return <span className="tag yellow">AP credit</span>;
    if (p.creditSource === "transfer") return <span className="tag green">Transfer</span>;
    return <span className="tag green">Completed</span>;
  }
  const extra = p.status === "summer" ? <span className="tag orange">Summer</span> : null;
  const base =
    slot.category === "core" ? <span className="tag gray" title={slot.core ? `Core ${slot.core}: ${CORE_NAMES[slot.core]}` : undefined}>Core{slot.core ? ` ${slot.core}` : ""}</span>
    : slot.category === "elective" ? <span className="tag purple">Elective</span>
    : slot.category === "language" ? <span className="tag pink">Language</span>
    : <span className="tag blue">Major</span>;
  return <>{base}{extra}</>;
}

export function slotTitle(slot: Slot): { head: string; sub?: string } {
  if (slot.code) return { head: slot.code, sub: slot.label + (slot.alts?.length ? ` (or ${slot.alts.join(", ")})` : "") };
  return { head: slot.label };
}

export function MiniCard({ slot }: { slot: Slot }) {
  const t = slotTitle(slot);
  return (
    <div className={`card ${slot.code ? "" : "placeholder"}`} style={{ cursor: "default" }}>
      <div className="card-top"><span className={slot.code ? "code" : ""} style={slot.code ? undefined : { fontSize: 13.5, fontWeight: 500 }}>{t.head}</span><span className="card-hours">{slot.hours} hr</span></div>
      {t.sub && <div className="card-title">{slot.label}</div>}
      <div className="card-meta"><CategoryTag slot={slot} /></div>
    </div>
  );
}
