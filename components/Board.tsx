"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, ChevronDown, ChevronUp, ExternalLink, GripVertical, MoreHorizontal, Sun } from "lucide-react";
import type { Issue, PlacedSlot, Plan } from "@/lib/types";
import type { Location } from "@/lib/engine";
import type { GradeData } from "@/lib/readiness";
import { CategoryTag } from "./PlanBits";
import { CORE_NAMES, norm } from "@/lib/core";
import { PREREQS } from "@/lib/data/prereqs";

export type TermRef = { kind: "semester" | "summer"; index: number; label: string };

type CardProps = {
  slot: PlacedSlot;
  issues: Issue[];
  terms: TermRef[];
  grades?: GradeData;
  onMove: (id: string, loc: Location) => void;
  flash: boolean;
  hasSummerOption: boolean;
};

function Card({ slot, issues, terms, grades, onMove, flash, hasSummerOption }: CardProps) {
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [menu]);

  const err = issues.find((i) => i.level === "error");
  const warn = issues.find((i) => i.level === "warning");
  const stat = slot.code ? grades?.courses[norm(slot.code)] : undefined;
  const prereq = slot.code ? PREREQS.find((p) => p.course === norm(slot.code!)) : undefined;
  const head = slot.code ?? slot.label;

  return (
    <div
      ref={ref}
      id={`slot-${slot.id}`}
      className={`card ${slot.code ? "" : "placeholder"} ${err ? "has-error" : warn ? "has-warning" : ""} ${flash ? "flash" : ""}`}
      draggable
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", slot.id); e.dataTransfer.effectAllowed = "move"; (e.currentTarget as HTMLElement).classList.add("dragging"); }}
      onDragEnd={(e) => (e.currentTarget as HTMLElement).classList.remove("dragging")}
    >
      <div className="card-top">
        <span style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <GripVertical size={14} aria-hidden="true" style={{ color: "#b4b2ac", flex: "none" }} />
          <span className={slot.code ? "code" : ""} style={slot.code ? undefined : { fontSize: 13.5, fontWeight: 550 }}>{head}</span>
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 2 }}>
          <span className="card-hours">{slot.hours} hr</span>
          <button className="card-btn" aria-label={`Options for ${head}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><MoreHorizontal /></button>
        </span>
      </div>
      {slot.code && <div className="card-title">{slot.label}{slot.alts?.length ? <span className="tiny"> · or {slot.alts.join(", ")}</span> : null}</div>}
      <div className="card-meta">
        <CategoryTag slot={slot} />
        {stat && (stat.gpa < 3.0 || stat.df >= 0.08) && <span className="tag brown" title="Average grade below a B, or 8% or more D and F grades, Fall 2023 to Fall 2025">Tough course</span>}
      </div>
      {err && <div className="card-issue error"><AlertCircle aria-hidden="true" />{err.message}</div>}
      {!err && warn && <div className="card-issue warning"><AlertTriangle aria-hidden="true" />{warn.message}</div>}
      {open && (
        <div className="small" style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 6, display: "grid", gap: 4 }}>
          {slot.core && <div>Counts toward core {slot.core}: {CORE_NAMES[slot.core]}</div>}
          {prereq && <div>Prerequisite: {prereq.groups.map((g) => g.join(" or ")).join(" and ")}{prereq.grade ? `, grade ${prereq.grade} or better` : ""}.</div>}
          {stat && <div className="num">Recent grades: average {stat.gpa.toFixed(2)}, {Math.round(stat.a * 100)}% A or A-, {Math.round(stat.df * 100)}% D or F ({stat.n.toLocaleString()} grades, {grades?.terms[0]} to {grades?.terms[grades.terms.length - 1]}).</div>}
          {slot.status === "credited" && slot.creditNote && <div>{slot.creditNote}</div>}
          {!slot.code && <div className="tiny">A requirement you fill by choosing a course. Your advisor and IDA list the approved options.</div>}
        </div>
      )}
      <button className="linkish tiny" style={{ justifySelf: "start", marginTop: 2, display: "inline-flex", alignItems: "center", gap: 2 }} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />} {open ? "Less" : "Details"}
      </button>
      {menu && (
        <div className="menu" role="menu">
          <div className="menu-label">Move to</div>
          {terms.map((t) => (
            <button key={`${t.kind}${t.index}`} role="menuitem" onClick={() => { onMove(slot.id, { kind: t.kind, index: t.index }); setMenu(false); }}>
              {t.kind === "summer" ? <Sun aria-hidden="true" /> : <span style={{ width: 15 }} />} {t.label}
            </button>
          ))}
          {hasSummerOption && <a role="menuitem" href="/summer"><ExternalLink aria-hidden="true" /> Community college options</a>}
        </div>
      )}
    </div>
  );
}

type BoardProps = {
  plan: Plan;
  labels: string[];
  issues: Issue[];
  grades?: GradeData;
  flashId?: string;
  summerSlotIds: Set<string>;
  onMove: (id: string, loc: Location) => void;
};

export function Board({ plan, labels, issues, grades, flashId, summerSlotIds, onMove }: BoardProps) {
  const [over, setOver] = useState<string>();
  const terms: TermRef[] = [];
  plan.semesters.forEach((_, i) => {
    terms.push({ kind: "semester", index: i, label: labels[i] });
    if (labels[i]?.startsWith("Spring")) terms.push({ kind: "summer", index: i, label: `Summer ${labels[i].split(" ")[1]}` });
  });
  // A term after the last planned one, so courses can be pushed later.
  const extraIndex = plan.semesters.length;
  terms.push({ kind: "semester", index: extraIndex, label: labels[extraIndex] ?? "Another term" });

  type Row = { fall?: number; spring?: number };
  const rows: Row[] = [];
  labels.slice(0, plan.semesters.length).forEach((l, i) => {
    if (l.startsWith("Fall") || rows.length === 0) rows.push(l.startsWith("Fall") ? { fall: i } : { spring: i });
    else rows[rows.length - 1].spring = i;
  });

  const cell = (kind: "semester" | "summer", index: number, label: string, items: PlacedSlot[]) => {
    const key = `${kind}${index}`;
    const hours = items.reduce((a, s) => a + s.hours, 0);
    return (
      <div
        key={key}
        className={`term ${kind === "summer" ? "summer" : ""} ${over === key ? "drop-target" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(key); }}
        onDragLeave={() => setOver((o) => (o === key ? undefined : o))}
        onDrop={(e) => { e.preventDefault(); setOver(undefined); const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, { kind, index }); }}
        aria-label={`${label}, ${hours} hours`}
      >
        <div className="term-head">
          <strong>{label}</strong>
          <span className={`num ${hours > 18 ? "heavy" : ""}`}>{hours} hr</span>
        </div>
        {items.length === 0 && <div className="term-empty">{kind === "summer" ? "No summer classes. Drag a course here or see Summer courses." : "Nothing planned."}</div>}
        {items.map((slot) => (
          <Card key={slot.id} slot={slot} issues={issues.filter((i) => i.slotId === slot.id)} terms={terms} grades={grades} onMove={onMove} flash={flashId === slot.id} hasSummerOption={summerSlotIds.has(slot.id)} />
        ))}
      </div>
    );
  };

  return (
    <div className="years">
      {rows.map((r, k) => {
        const springLabel = r.spring != null ? labels[r.spring] : undefined;
        return (
          <section key={k} className="year" aria-label={`Academic year ${k + 1}`}>
            {r.fall != null ? cell("semester", r.fall, labels[r.fall], plan.semesters[r.fall]) : <div className="term" style={{ opacity: 0.6 }}><div className="term-head"><strong>Fall</strong></div><div className="term-empty">Finished</div></div>}
            {r.spring != null ? cell("semester", r.spring, labels[r.spring], plan.semesters[r.spring]) : <div className="term" style={{ opacity: 0.6 }}><div className="term-head"><strong>Spring</strong></div><div className="term-empty">Not needed</div></div>}
            {r.spring != null ? cell("summer", r.spring, `Summer ${springLabel?.split(" ")[1]}`, plan.summers[r.spring] ?? []) : <div />}
          </section>
        );
      })}
    </div>
  );
}
