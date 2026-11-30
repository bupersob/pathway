"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, AlertTriangle, BadgeCheck, Check, ChevronDown, Copy, Download, ExternalLink, GitBranch, Info, ListChecks,
  MessageSquare, Pencil, Plus, Printer, Search, Send, Sparkles, Trash2, TrendingUp, Upload, X,
} from "lucide-react";
import { sanitizeSchedule, useStore } from "@/lib/store";
import { pilotFor } from "@/lib/data/plans";
import { PROGRAMS } from "@/lib/data/programs";
import { buildPlan, validate } from "@/lib/engine";
import { CORE_NAMES, coreOf, hoursOf, norm } from "@/lib/core";
import { PREREQS } from "@/lib/data/prereqs";
import { prereqShort } from "@/lib/prereqText";
import { tryMove } from "@/lib/moves";
import {
  CREDIT_LABEL, audit as runAudit, blankSchedule, optionsFor, scheduleToPlan, seedSchedule, termHours, uid,
  type CatalogCourse, type CreditKind, type Item, type Schedule, type Term,
} from "@/lib/schedule";
import type { Issue } from "@/lib/types";

const CAT_FILTERS = [
  { id: "major", label: "Major", cls: "blue" },
  { id: "core", label: "Core", cls: "gray" },
  { id: "elective", label: "Elective", cls: "purple" },
  { id: "language", label: "Language", cls: "pink" },
  { id: "choose", label: "Needs a choice", cls: "orange" },
] as const;
type Filter = (typeof CAT_FILTERS)[number]["id"];

function catTag(i: Item) {
  if (i.credit) return <span className="tag yellow">{CREDIT_LABEL[i.credit]}</span>;
  if (i.category === "core") return <span className="tag gray" title={i.core ? `Core ${i.core}: ${CORE_NAMES[i.core]}` : undefined}>Core{i.core ? ` ${i.core}` : ""}</span>;
  if (i.category === "elective") return <span className="tag purple">Elective</span>;
  if (i.category === "language") return <span className="tag pink">Language</span>;
  return <span className="tag blue">Major</span>;
}

/* ---------------- Course search combobox ---------------- */
function CourseSearch({ catalog, onPick, placeholder, autoFocus, id }: { catalog: CatalogCourse[]; onPick: (c: CatalogCourse) => void; placeholder?: string; autoFocus?: boolean; id: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const list = useMemo(() => {
    const t = q.trim().toUpperCase().replace(/\s+/g, " ");
    if (!t) return [];
    const compact = t.replace(/\s/g, "");
    const codeHits = catalog.filter((c) => c.code.replace(/\s/g, "").startsWith(compact));
    const words = t.split(" ").filter((w) => w.length > 1);
    const titleHits = compact.length < 3 ? [] : catalog.filter((c) => !codeHits.includes(c) && words.every((w) => (" " + c.title.toUpperCase()).includes(" " + w)));
    return [...codeHits, ...titleHits].slice(0, 30);
  }, [q, catalog]);
  const custom = (() => {
    const c = norm(q);
    const compact = c.replace(/\s/g, "");
    return /^[A-Z][A-Z ]{0,5} [\dX]\d{2}[A-Z]{0,2}$/.test(c) && !catalog.some((x) => x.code.replace(/\s/g, "") === compact) ? c : undefined;
  })();
  const choose = (c: CatalogCourse) => { onPick(c); setQ(""); setOpen(false); };
  const total = list.length + (custom ? 1 : 0);
  return (
    <div className="combo" style={{ flex: 1, minWidth: 220 }}>
      <input
        id={id} className="input" role="combobox" aria-expanded={open && total > 0} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off" autoFocus={autoFocus}
        aria-activedescendant={open && total > 0 ? `${id}-opt-${act}` : undefined}
        placeholder={placeholder ?? "Search any UT course: code or title"} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setAct(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(a + 1, total - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); if (act < list.length && list[act]) choose(list[act]); else if (custom) choose({ code: custom, title: "" }); }
          else if (e.key === "Escape") { if (open && (total > 0 || q)) { e.preventDefault(); e.stopPropagation(); setOpen(false); } }
        }}
      />
      {open && q.trim().length > 1 && total === 0 && <div className="combo-list down" role="status"><div className="tiny" style={{ padding: 8 }}>No UT course matches &ldquo;{q}&rdquo;. Type a full code like &ldquo;C S 314&rdquo; to add a custom course.</div></div>}
      {open && total > 0 && (
        <div className="combo-list down" id={`${id}-list`} role="listbox">
          {list.map((c, i) => (
            <button key={c.code} id={`${id}-opt-${i}`} type="button" role="option" aria-selected={i === act} data-active={i === act} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(c)}>
              <span><span className="code">{c.code}</span> <span className="muted small">{c.title}</span></span>
              {c.gpa != null && <span className="tiny num">avg {c.gpa.toFixed(2)}</span>}
            </button>
          ))}
          {custom && (
            <button id={`${id}-opt-${list.length}`} type="button" role="option" aria-selected={act === list.length} data-active={act === list.length} onMouseDown={(e) => e.preventDefault()} onClick={() => choose({ code: custom, title: "" })}>
              <span>Add <span className="code">{custom}</span> as a custom course</span><span className="tiny">not in Pathway&rsquo;s list</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Card ---------------- */
function Card({ item, issues, dim, selected, onOpen, onDragStart }: { item: Item; issues: Issue[]; dim: boolean; selected: boolean; onOpen: () => void; onDragStart: (e: React.DragEvent) => void }) {
  const err = issues.find((i) => i.level === "error");
  const warn = issues.find((i) => i.level === "warning");
  const placeholder = !item.code;
  const pre = prereqShort(useStore().prereqs[item.code ? norm(item.code) : ""]);
  return (
    <div
      className={`pcard ${placeholder ? "ph" : ""} ${err ? "has-error" : warn ? "has-warning" : ""} ${dim ? "dim" : ""} ${selected ? "selected" : ""}`}
      draggable onDragStart={onDragStart} onDragEnd={(e) => (e.currentTarget as HTMLElement).classList.remove("dragging")}
    >
      <button className="pcard-hit" data-item={item.id} onClick={onOpen} aria-label={`${item.code ?? item.title}, ${item.hours} hours. Open details`}>
        <span className="pcard-top">
          <span className={placeholder ? "pcard-ph" : "code"}>{item.code ?? item.title}</span>
          <span className="card-hours">{item.hours} hr</span>
        </span>
        {!placeholder && <span className="pcard-title">{item.title || "Custom course"}</span>}
        {item.req && <span className="tiny">Fills: {item.req}</span>}
        {pre && item.status !== "taken" && <span className="tiny pcard-pre">Needs {pre}</span>}
        <span className="card-meta">
          {catTag(item)}
          {item.status === "taken" && !item.credit && <span className="tag green"><Check aria-hidden="true" />Taken</span>}
          {item.status === "progress" && <span className="tag blue">In progress</span>}
          {placeholder && <span className="tag orange">Choose a course</span>}
        </span>
        {err && <span className="card-issue error"><AlertCircle aria-hidden="true" />{err.message}</span>}
        {!err && warn && <span className="card-issue warning"><AlertTriangle aria-hidden="true" />{warn.message}</span>}
      </button>
    </div>
  );
}

/* ---------------- Drawer ---------------- */

/** "Ask the AI" inside one course's details: picks from this requirement's own options. */
function AiPick({ item, options, onPick }: { item: Item; options: CatalogCourse[]; onPick: (c: CatalogCourse) => void }) {
  const s = useStore();
  const [state, setState] = useState<{ busy?: boolean; code?: string; reason?: string; error?: string }>({});
  useEffect(() => setState({}), [item.id]);
  const ask = async () => {
    setState({ busy: true });
    const planned = new Set(s.active?.terms.flatMap((t) => t.items.map((i) => i.code).filter(Boolean)) as string[]);
    const list = options.filter((c) => !planned.has(c.code) && !c.code.includes(" X")).slice(0, 50);
    const p = s.profile;
    try {
      const res = await fetch("/api/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        program: s.active?.programName ?? "", planned: Array.from(planned),
        profile: `Goals: ${p.goals ?? "not given"}. Experience: ${p.experience ?? "not given"}. Math confidence: ${p.mathConfidence ?? "?"}. Status: ${p.status ?? "?"}.`,
        open: [{ id: item.id, label: item.req ?? item.title, options: list.map((c) => ({ code: c.code, title: c.title })) }],
      }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "The AI advisor is unavailable.");
      const hit = d.suggestions?.[0];
      setState(hit ? { code: hit.code, reason: hit.reason } : { error: "The AI found nothing that fits better than the list below." });
    } catch (e) { setState({ error: (e as Error).message }); }
  };
  const c = state.code ? options.find((o) => o.code === state.code) : undefined;
  return (
    <div className="ai-pick" aria-live="polite">
      {!c && <button className="btn sm" onClick={ask} disabled={state.busy}><Sparkles aria-hidden="true" /> {state.busy ? "Thinking…" : item.code ? "Ask the AI for a better fit" : "Ask the AI to pick"}</button>}
      {state.error && <p className="tiny" style={{ margin: "6px 0 0" }}>{state.error}</p>}
      {c && (
        <div className="sugg">
          <div className="small"><span className="code">{c.code}</span> {c.title}</div>
          <div className="small">{state.reason}</div>
          <div className="btn-row"><button className="btn primary sm" onClick={() => onPick(c)}><Check aria-hidden="true" /> Use it</button><button className="btn ghost sm" onClick={() => setState({})}>Dismiss</button></div>
        </div>
      )}
    </div>
  );
}

function PrereqBlock({ code, entry, verified }: { code: string; entry: ReturnType<typeof useStore>["prereqs"][string] | undefined; verified?: string }) {
  const url = `https://catalog.utexas.edu/search/?P=${encodeURIComponent(code.replace(/ (\d)(\d\d[A-Z]{0,2})$/, " X$2"))}`;
  const link = <a href={url} target="_blank" rel="noreferrer">UT catalog <ExternalLink size={12} aria-hidden="true" /></a>;
  return (
    <div className="small prereq-block" aria-live="polite">
      <strong>Prerequisites</strong>
      {verified && <p style={{ margin: "4px 0" }}>Checked on your plan: {verified}.</p>}
      {!entry || entry.loading ? <p className="muted" style={{ margin: "4px 0" }}>Looking this course up in the UT catalog…</p>
        : entry.error ? <p style={{ margin: "4px 0" }}>Pathway could not reach the UT catalog just now. Check the {link} directly.</p>
        : entry.text ? <p style={{ margin: "4px 0" }}>&ldquo;{entry.text}&rdquo; ({link})</p>
        : entry.found === false ? <p style={{ margin: "4px 0" }}>This course is not in the current UT catalog. Check the course number in the {link}.</p>
        : <p style={{ margin: "4px 0" }}>The UT catalog lists no prerequisites for {code} ({link}).</p>}
      {entry && !entry.loading && !entry.error && entry.other.length > 0 && <p className="tiny" style={{ margin: "4px 0" }}>Pathway cannot check these, so confirm them yourself: {entry.other.join("; ")}.</p>}
    </div>
  );
}
function Drawer({ item, term, terms, issues, catalog, onChange, onMove, onRemove, onClose }: {
  item: Item; term: Term; terms: Term[]; issues: Issue[]; catalog: CatalogCourse[];
  onChange: (patch: Partial<Item>) => void; onMove: (termId: string) => void; onRemove: () => void; onClose: () => void;
}) {
  const s = useStore();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (item.code) ref.current?.focus(); }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const stat = item.code ? s.grades?.courses[norm(item.code)] : undefined;
  const prereq = item.code ? PREREQS.find((p) => p.course === norm(item.code!)) : undefined;
  const cat = item.code ? s.prereqs[norm(item.code)] : undefined;
  const opts = useMemo(() => optionsFor(item, catalog), [item, catalog]);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? opts.list : opts.list.slice(0, 12);
  const { ensurePrereqs } = s;
  const shownKey = shown.map((c) => c.code).join(",");
  useEffect(() => {
    const t = setTimeout(() => ensurePrereqs([...(item.code ? [item.code] : []), ...shownKey.split(",").filter((c) => c && !c.includes(" X"))]), 250);
    return () => clearTimeout(t);
  }, [item.code, shownKey, ensurePrereqs]);
  const pick = (c: CatalogCourse) => onChange({ code: c.code, title: c.title || item.title, hours: c.code.match(/ X/) ? item.hours : hoursOf(c.code), req: item.req ?? (!item.code ? item.title : undefined), core: item.core ?? coreOf(c.code) });

  return (
    <aside className="drawer" aria-label="Course details" ref={ref} tabIndex={-1}>
      <div className="drawer-head">
        <div>
          <div className="tiny">{term.label}</div>
          <h2 style={{ margin: 0, fontSize: 20 }}>{item.code ?? item.title}</h2>
          {item.code && <div className="muted small">{item.title || "Custom course"}</div>}
        </div>
        <button className="btn ghost sm" onClick={onClose} aria-label="Close details"><X /></button>
      </div>

      {issues.map((i, k) => (
        <div key={k} className={`callout ${i.level === "error" ? "error" : "warn"} small`} style={{ marginBottom: 8 }}>{i.level === "error" ? <AlertCircle aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}<p>{i.message}</p></div>
      ))}

      {(item.req || (!item.code && item.title)) && <p className="small"><strong>Requirement:</strong> {item.req ?? item.title}{item.core ? ` (core ${item.core}, ${CORE_NAMES[item.core]})` : ""}</p>}

      <div className="field" style={{ marginBottom: 10 }}>
        <label htmlFor="dr-course">{item.code ? "Change course" : "Choose a course"}</label>
        <CourseSearch id="dr-course" catalog={catalog} onPick={pick} autoFocus={!item.code} />
      </div>

      {opts.list.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div className="label" style={{ marginBottom: 4 }}>Options</div>
          <p className="tiny" style={{ margin: "0 0 6px" }}>{opts.hint}</p>
          {s.ai === true && <AiPick item={item} options={opts.list} onPick={pick} />}
          <div className="opt-list">
            {shown.map((c) => (
              <button key={c.code} className={`opt ${item.code && norm(item.code) === c.code ? "on" : ""}`} onClick={() => pick(c)}>
                <span><span className="code">{c.code}</span> <span className="small muted">{c.title}</span>{prereqShort(s.prereqs[c.code]) && <span className="tiny opt-pre">Needs {prereqShort(s.prereqs[c.code])}</span>}</span>
                {c.gpa != null && <span className="tiny num">avg {c.gpa.toFixed(2)}</span>}
              </button>
            ))}
          </div>
          {opts.list.length > 12 && <button className="linkish tiny" onClick={() => setShowAll((x) => !x)}>{showAll ? "Show fewer" : `Show all ${opts.list.length}`}</button>}
        </div>
      )}

      <div className="drawer-grid">
        <div className="field">
          <label htmlFor="dr-term">Term</label>
          <select id="dr-term" className="select" value={term.id} onChange={(e) => onMove(e.target.value)}>
            {terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="dr-hours">Hours</label>
          <input id="dr-hours" className="input num" type="number" inputMode="numeric" step={1} min={0} max={12} defaultValue={item.hours} key={item.id + item.hours} onBlur={(e) => { const v = Math.round(Number(e.target.value)); if (Number.isFinite(v)) onChange({ hours: Math.max(0, Math.min(12, v)) }); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        </div>
      </div>
      {term.kind === "prior" ? (
        <div className="field" style={{ marginTop: 10 }}>
          <label htmlFor="dr-credit">Type of credit</label>
          <select id="dr-credit" className="select" value={item.credit ?? "other"} onChange={(e) => onChange({ credit: e.target.value as CreditKind })}>
            {(Object.keys(CREDIT_LABEL) as CreditKind[]).map((k) => <option key={k} value={k}>{CREDIT_LABEL[k]}</option>)}
          </select>
        </div>
      ) : (
        <div className="field" style={{ marginTop: 10 }}>
          <span className="label">Status</span>
          <div className="seg" role="group" aria-label="Status">
            {(["planned", "progress", "taken"] as const).map((st) => <button key={st} aria-pressed={item.status === st} onClick={() => onChange({ status: st })}>{st === "planned" ? "Planned" : st === "progress" ? "In progress" : "Taken"}</button>)}
          </div>
        </div>
      )}
      <div className="field" style={{ marginTop: 10 }}>
        <label htmlFor="dr-cat">Counts as</label>
        <select id="dr-cat" className="select" value={item.category} onChange={(e) => onChange({ category: e.target.value as Item["category"] })}>
          <option value="major">Major requirement</option><option value="core">Core curriculum</option><option value="elective">Elective</option><option value="language">Language</option>
        </select>
      </div>

      {(item.code || stat || item.note) && <hr className="divider" style={{ margin: "16px 0" }} />}
      {item.note && <p className="small">{item.note}</p>}
      {item.code && <PrereqBlock code={norm(item.code)} entry={cat} verified={prereq && (!cat || cat.error || cat.loading) ? `${prereq.groups.map((g) => g.join(" or ")).join(" and ")}${prereq.grade ? `, grade ${prereq.grade} or better` : ""}` : undefined} />}
      {stat && (
        <p className="small num"><strong>Recent grades</strong> ({s.grades?.terms[0]} to {s.grades?.terms.at(-1)}): average {stat.gpa.toFixed(2)}, {Math.round(stat.a * 100)}% A or A-, {Math.round(stat.df * 100)}% D or F, from {stat.n.toLocaleString()} grades.</p>
      )}
      <div className="btn-row" style={{ marginTop: 16 }}>
        <button className="btn" onClick={onRemove}><Trash2 aria-hidden="true" /> Remove from plan</button>
      </div>
    </aside>
  );
}

/* ---------------- Planner ---------------- */
export function Planner() {
  const s = useStore();
  const [filters, setFilters] = useState<Set<Filter>>(new Set());
  const [openId, setOpenId] = useState<string>();
  const [over, setOver] = useState<string>();
  const [addTerm, setAddTerm] = useState<string>("");
  const [addStatus, setAddStatus] = useState<"planned" | "progress" | "taken">("planned");
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [newMenu, setNewMenu] = useState(false);
  const [pendingBranch, setPendingBranch] = useState<string>();
  const [note, setNote] = useState<string>();
  const [flash, setFlash] = useState<string[]>([]);
  const [undo, setUndo] = useState<{ label: string; snapshot: Schedule }>();
  const menuRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const lastOpened = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!newMenu) return;
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const close = (e: MouseEvent | TouchEvent) => { if (!menuRef.current?.parentElement?.contains(e.target as Node)) setNewMenu(false); };
    document.addEventListener("mousedown", close); document.addEventListener("touchstart", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); };
  }, [newMenu]);

  const sch = s.active;
  const program = s.activeProgram.plan;

  // First visit after the interview: build the AI starting plan automatically.
  useEffect(() => {
    if (!s.hydrated || s.schedules.length > 0 || s.autoSeeded || !s.plan || !s.program.plan) return;
    s.seedFromAnswers("AI starting plan");
  }, [s.hydrated, s.schedules.length, s.autoSeeded, s.plan, s.program.plan]); // eslint-disable-line react-hooks/exhaustive-deps

  // Branch: once the other program's plan loads, seed a schedule from it.
  useEffect(() => {
    if (!pendingBranch) return;
    const st = s.programFor(pendingBranch);
    if (st.loading) return;
    if (st.error || !st.plan) { setNote(`Could not load that program: ${st.error ?? "unknown error"}`); setPendingBranch(undefined); return; }
    const prof = { ...s.profile, majorSlug: st.plan.slug };
    const built = buildPlan(st.plan, prof, { credits: s.credits, maxLoad: s.ready?.maxLoad ?? 17, firstLoad: s.ready?.firstLoad ?? 17, compact: true, moves: {} });
    const name = PROGRAMS.find((p) => p.slug === pendingBranch)?.name ?? st.plan.name;
    const ns = seedSchedule(built, { ...st.plan, name }, prof, `Branch: ${name}`, "branch");
    s.update((p) => ({ ...p, schedules: [...p.schedules, ns], activeId: ns.id }));
    setPendingBranch(undefined);
  }, [pendingBranch, s]);

  const firstOpen = sch?.terms.find((t) => (t.kind === "fall" || t.kind === "spring") && termHours(t) < 15)?.id ?? sch?.terms.find((t) => t.kind === "fall")?.id ?? "";
  const targetTerm = addTerm && sch?.terms.some((t) => t.id === addTerm) ? addTerm : firstOpen;

  const related = useMemo(() => {
    if (!sch) return [];
    const base = sch.programName.split(/[,(]/)[0].trim();
    return PROGRAMS.filter((p) => p.slug !== sch.programSlug && p.name !== sch.programName && !(pilotFor(p.slug) && pilotFor(p.slug)?.slug === sch.programSlug) && p.name.split(/[,(]/)[0].trim() === base);
  }, [sch]);

  if (!s.hydrated) return <div className="page wide"><div className="loading-line" /></div>;

  if (!sch) {
    if (s.profile.majorSlug && (s.program.loading || !s.program.plan) && !s.program.error) {
      return <div className="page wide"><h1 style={{ fontSize: 28 }}>{s.profile.majorName}</h1><p className="muted">Reading this program&rsquo;s Plan of Study from the UT catalog…</p><div className="loading-line" /></div>;
    }
    return (
      <div className="page">
        <div className="empty">
          <h2>No plan yet</h2>
          {s.program.error ? <p>{s.program.error} You can read this program on the <a href={`https://catalog.utexas.edu/undergraduate/programs/${s.profile.majorSlug}/`} target="_blank" rel="noreferrer">official catalog page</a>, or choose another major.</p>
            : <p>The AI advisor builds a starting plan from a short interview. You can then rearrange it however you like.</p>}
          <div className="btn-row" style={{ justifyContent: "center" }}>
            {s.plan ? <button className="btn primary" onClick={() => s.seedFromAnswers("AI starting plan")}><Sparkles aria-hidden="true" /> Build my AI starting plan</button> : <Link className="btn primary" href="/interview">Start the interview</Link>}
            <button className="btn" onClick={() => s.loadExample("freshman")}>Show an example plan</button>
          </div>
        </div>
      </div>
    );
  }

  const issuesFor = (id: string) => s.activeIssues.filter((i) => i.slotId === id);
  const errors = s.activeIssues.filter((i) => i.level === "error");
  const warnings = s.activeIssues.filter((i) => i.level === "warning");
  const showChanged = (ids: string[], label: string, snapshot: Schedule) => {
    setUndo({ label, snapshot });
    setFlash(ids);
    setTimeout(() => setFlash([]), 1600);
    setTimeout(() => document.querySelector(`[data-item="${ids[0]}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  const aud = s.activeAudit;
  const located = sch.terms.flatMap((t) => t.items.map((item) => ({ item, term: t })));
  const open = located.find((x) => x.item.id === openId);
  const lastTerm = [...sch.terms].reverse().find((t) => t.kind !== "prior" && t.items.length);

  const edit = (fn: (sc: Schedule) => Schedule) => s.editActive(fn);
  const patchItem = (id: string, patch: Partial<Item>) => edit((sc) => ({ ...sc, terms: sc.terms.map((t) => ({ ...t, items: t.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })) }));
  const moveItem = (id: string, termId: string) => edit((sc) => {
    const it = sc.terms.flatMap((t) => t.items).find((i) => i.id === id);
    if (!it) return sc;
    const dest = sc.terms.find((t) => t.id === termId);
    const fixed: Item = dest?.kind === "prior" ? { ...it, status: "taken", credit: it.credit ?? "other" } : { ...it, credit: undefined, status: it.credit ? "planned" : it.status };
    return { ...sc, terms: sc.terms.map((t) => ({ ...t, items: t.id === termId ? [...t.items.filter((i) => i.id !== id), fixed] : t.items.filter((i) => i.id !== id) })) };
  });
  const removeItem = (id: string) => { edit((sc) => ({ ...sc, terms: sc.terms.map((t) => ({ ...t, items: t.items.filter((i) => i.id !== id) })) })); setOpenId(undefined); };
  const addCourse = (c: CatalogCourse, termId = targetTerm) => {
    const t = sch.terms.find((x) => x.id === termId);
    const known = s.catalog.some((x) => x.code === c.code);
    const h = hoursOf(c.code);
    const hours = known ? h : h >= 1 && h <= 6 ? h : 3;
    // If an open requirement lists this course as an option, fill it instead of adding an extra card.
    const ph = sch.terms.flatMap((x) => x.items).find((i) => !i.code && optionsFor(i, s.catalog).list.some((o) => o.code === c.code));
    const item: Item = ph
      ? { ...ph, code: c.code, title: c.title, hours: known ? h : ph.hours, req: ph.title, status: t?.kind === "prior" ? "taken" : addStatus, credit: t?.kind === "prior" ? "other" : undefined }
      : { id: uid(), code: c.code, title: c.title, hours, category: coreOf(c.code) ? "core" : "major", core: coreOf(c.code), status: t?.kind === "prior" ? "taken" : addStatus, credit: t?.kind === "prior" ? "other" : undefined };
    edit((sc) => ({ ...sc, terms: sc.terms.map((x) => ({ ...x, items: x.id === termId ? [...x.items.filter((i) => i.id !== item.id), item] : x.items.filter((i) => i.id !== item.id) })) }));
    const dup = sch.terms.some((x) => x.items.some((i) => i.code && norm(i.code) === c.code));
    setNote(ph ? `Added ${c.code} to ${t?.label}. It fills "${ph.title}".` : `Added ${c.code} to ${t?.label}.${dup ? " It was already on your plan." : ""}`);
    setFlash([item.id]); setTimeout(() => setFlash([]), 1600);
  };
  const addSemester = () => edit((sc) => {
    const last = [...sc.terms].reverse().find((t) => t.kind === "fall" || t.kind === "spring");
    const [season, yr] = (last?.label ?? "Spring 2031").split(" ");
    const nextLabel = season === "Fall" ? `Spring ${Number(yr) + 1}` : `Fall ${yr}`;
    const add: Term[] = [{ id: uid(), label: nextLabel, kind: nextLabel.startsWith("Fall") ? "fall" : "spring", items: [] }];
    if (nextLabel.startsWith("Spring")) add.push({ id: uid(), label: `Summer ${nextLabel.split(" ")[1]}`, kind: "summer", items: [] });
    return { ...sc, terms: [...sc.terms, ...add] };
  });

  const toggleFilter = (f: Filter) => setFilters((cur) => { const n = new Set(cur); if (n.has(f)) n.delete(f); else n.add(f); return n; });
  const matches = (i: Item) => filters.size === 0 || (filters.has("choose") && !i.code) || (i.code ? filters.has(i.category as Filter) : false) || (!i.code && filters.has(i.category as Filter));

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ pathway: 1, schedule: sch }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${sch.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "pathway-plan"}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = (file: File) => {
    file.text().then((txt) => {
      try {
        const d = JSON.parse(txt);
        const imp = sanitizeSchedule(d?.schedule);
        if (!imp) throw new Error("bad file");
        if (!pilotFor(imp.programSlug) && !PROGRAMS.some((p) => p.slug === imp.programSlug)) { setNote(`That plan is for a program Pathway doesn't know ("${imp.programSlug}").`); return; }
        const ns: Schedule = { ...imp, id: uid(), name: `${imp.name.replace(/ \(imported\)$/, "")} (imported)`.slice(0, 60), origin: "import", createdAt: Date.now() };
        s.update((p) => ({ ...p, schedules: [...p.schedules, ns], activeId: ns.id }));
        setNote(`Imported "${ns.name}".`);
      } catch { setNote("That file is not a Pathway plan export."); }
    });
  };

  return (
    <div className="page wide">
      {/* Schedule bar */}
      <div className="sched-bar no-print">
        <label className="visually-hidden" htmlFor="sched">Schedule</label>
        {renaming ? (
          <form className="btn-row" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setRenaming(false); } }} onSubmit={(e) => { e.preventDefault(); edit((sc) => ({ ...sc, name: nameDraft.trim() || sc.name })); setRenaming(false); setTimeout(() => document.getElementById("sched")?.focus(), 0); }}>
            <input className="input" style={{ width: 260 }} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} autoFocus maxLength={60} aria-label="Schedule name" />
            <button className="btn primary sm">Save</button><button type="button" className="btn ghost sm" onClick={() => setRenaming(false)}>Cancel</button>
          </form>
        ) : (
          <select id="sched" className="select" style={{ width: "auto", minWidth: 200, maxWidth: 320, fontWeight: 600 }} value={sch.id} onChange={(e) => { s.set({ activeId: e.target.value }); setOpenId(undefined); }}>
            {s.schedules.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        )}
        <div className="combo" style={{ position: "relative" }}>
          <button className="btn sm" aria-haspopup="menu" aria-expanded={newMenu} onClick={() => setNewMenu((m) => !m)} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setNewMenu(true); } }}><Plus aria-hidden="true" /> New plan <ChevronDown aria-hidden="true" /></button>
          {newMenu && (
            <div className="menu plan-menu" role="menu" ref={menuRef} onKeyDown={(e) => {
              const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
              const i = items.indexOf(document.activeElement as HTMLElement);
              if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
              else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
              else if (e.key === "Escape") { e.preventDefault(); setNewMenu(false); (menuRef.current?.previousElementSibling as HTMLElement | null)?.focus(); }
              else if (e.key === "Tab") setNewMenu(false);
            }}>
              {s.plan && <button role="menuitem" onClick={() => { s.seedFromAnswers(`AI starting plan ${s.schedules.filter((x) => x.origin === "ai").length + 1}`); setNewMenu(false); }}><Sparkles aria-hidden="true" /> AI starting plan from my answers</button>}
              {program && <button role="menuitem" onClick={() => { const ns = blankSchedule(program, s.profile, "Blank plan"); s.update((p) => ({ ...p, schedules: [...p.schedules, ns], activeId: ns.id })); setNewMenu(false); }}><Plus aria-hidden="true" /> Blank plan, same major</button>}
              {related.length > 0 && <div className="menu-label">Try another option of this major</div>}
              {related.slice(0, 10).map((p) => (
                <button key={p.slug} role="menuitem" onClick={() => { s.ensureProgram(p.slug); setPendingBranch(p.slug); setNewMenu(false); }}><GitBranch aria-hidden="true" /> {p.name}</button>
              ))}
              <div className="menu-label">Compare a different major</div>
              <Link role="menuitem" href="/interview" onClick={() => setNewMenu(false)}><MessageSquare aria-hidden="true" /> Change my major in the interview</Link>
            </div>
          )}
        </div>
        <button className="btn sm" onClick={() => { const ns: Schedule = { ...structuredClone(sch), id: uid(), name: `${sch.name.replace(/ \(copy( \d+)?\)$/, "")} (copy${s.schedules.filter((x) => x.name.startsWith(sch.name.replace(/ \(copy( \d+)?\)$/, ""))).length > 1 ? ` ${s.schedules.filter((x) => x.name.startsWith(sch.name.replace(/ \(copy( \d+)?\)$/, ""))).length}` : ""})`.slice(0, 60), origin: "copy", createdAt: Date.now() }; s.update((p) => ({ ...p, schedules: [...p.schedules, ns], activeId: ns.id })); }}><Copy aria-hidden="true" /> Duplicate</button>
        <button className="btn sm" onClick={() => { setNameDraft(sch.name); setRenaming(true); }}><Pencil aria-hidden="true" /> Rename</button>
        {confirmDel ? (
          <span className="small">Delete &ldquo;{sch.name}&rdquo;? <button className="btn sm" onClick={() => { s.update((p) => { const rest = p.schedules.filter((x) => x.id !== sch.id); return { ...p, schedules: rest, activeId: rest[0]?.id }; }); setConfirmDel(false); }}>Delete</button> <button className="btn ghost sm" onClick={() => setConfirmDel(false)}>Keep</button></span>
        ) : <button className="btn sm" onClick={() => setConfirmDel(true)}><Trash2 aria-hidden="true" /> Delete</button>}
        <span style={{ flex: 1 }} />
        <button className="btn sm" onClick={exportJson}><Download aria-hidden="true" /> Export</button>
        <button className="btn sm" onClick={() => importRef.current?.click()}><Upload aria-hidden="true" /> Import</button>
        <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ""; }} />
        <button className="btn sm" onClick={() => window.print()}><Printer aria-hidden="true" /> Print</button>
      </div>
      {pendingBranch && <div className="callout blue small" style={{ marginBottom: 10 }}><Info aria-hidden="true" /><p>Building a branch plan from the catalog…</p></div>}
      {note && <div className="callout small no-print" role="status" style={{ marginBottom: 10 }}><Info aria-hidden="true" /><p>{note} <button className="linkish" onClick={() => setNote(undefined)}>Dismiss</button></p></div>}

      <div className="page-head" style={{ marginBottom: 12 }}>
        <div>
          <h1>{sch.programName}</h1>
          <div className="crumbs">
            {program?.verified ? <span className="tag green"><BadgeCheck aria-hidden="true" /> Hand-checked against the catalog</span> : program ? <span className="tag yellow"><Info aria-hidden="true" /> Read automatically from the catalog</span> : null}
            {program && <a href={program.catalogUrl} target="_blank" rel="noreferrer" className="small">Official catalog page <ExternalLink size={13} style={{ verticalAlign: -2 }} /></a>}
            <span>{sch.origin === "ai" ? "Started from the AI's plan" : sch.origin === "branch" ? "Branch plan" : sch.origin === "blank" ? "Blank plan" : sch.origin === "import" ? "Imported plan" : "Your copy"}</span>
          </div>
        </div>
      </div>

      <div className="print-only small" style={{ marginBottom: 8 }}>Plan &ldquo;{sch.name}&rdquo;, printed {new Date().toLocaleDateString()}. Made with Pathway, an unofficial student project not affiliated with UT Austin. Confirm with your advisor and IDA.</div>
      <dl className="summary">
        <div><dt>Hours planned</dt><dd>{aud?.hours.total ?? 0} <small>of {program?.totalHours ?? "?"}</small></dd></div>
        <div><dt>Credit already earned</dt><dd>{aud?.hours.done ?? 0} <small>hours</small></dd></div>
        <div><dt>Requirements covered</dt><dd>{aud ? aud.rows.filter((r) => r.status === "done" || r.status === "planned").length : 0} <small>of {aud?.rows.length ?? 0}</small></dd></div>
        <div><dt>Last term</dt><dd>{lastTerm?.label ?? "—"}</dd></div>
        <div><dt>Rule check</dt><dd style={{ color: errors.length ? "var(--error)" : warnings.length ? "var(--warn)" : "var(--ok)" }}>{errors.length ? `${errors.length} to fix` : warnings.length ? <>Passes <small>{warnings.length} warning{warnings.length === 1 ? "" : "s"}</small></> : "Passes"}</dd></div>
      </dl>

      {/* Quick add */}
      <div className="quickadd no-print">
        <CourseSearch id="qa" catalog={s.catalog} onPick={(c) => addCourse(c)} />
        <div className="field" style={{ minWidth: 170 }}>
          <label className="visually-hidden" htmlFor="qa-term">Add to term</label>
          <select id="qa-term" className="select" value={targetTerm} onChange={(e) => setAddTerm(e.target.value)}>
            {sch.terms.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        {sch.terms.find((t) => t.id === targetTerm)?.kind !== "prior" && (
          <div className="seg" role="group" aria-label="Status for new course">
            {(["planned", "progress", "taken"] as const).map((st) => <button key={st} aria-pressed={addStatus === st} onClick={() => setAddStatus(st)}>{st === "planned" ? "Planned" : st === "progress" ? "In progress" : "Taken"}</button>)}
          </div>
        )}
        <span className="tiny" style={{ alignSelf: "center" }}><Search size={12} style={{ verticalAlign: -2 }} aria-hidden="true" /> Pick a course to add it. Any code works, including courses from other schools entered as their UT equivalent.</span>
      </div>

      <div className="legend no-print" role="group" aria-label="Highlight">
        <span className="tiny">Highlight:</span>
        {CAT_FILTERS.map((f) => <button key={f.id} className={`chip sm ${filters.has(f.id) ? "" : ""}`} aria-pressed={filters.has(f.id)} onClick={() => toggleFilter(f.id)}><span className={`tag ${f.cls}`} style={{ marginRight: 4 }}>&nbsp;</span>{f.label}</button>)}
        {filters.size > 0 && <button className="linkish tiny" onClick={() => setFilters(new Set())}>Clear</button>}
      </div>

      <div className="plan-layout">
        <div className="rows">
          {sch.terms.map((t) => {
            const h = termHours(t);
            const empty = t.items.length === 0;
            const compactRow = t.kind === "summer" && empty;
            return (
              <section
                key={t.id}
                className={`trow ${t.kind} ${over === t.id ? "drop-target" : ""} ${compactRow ? "compact empty-summer" : ""}`}
                aria-label={`${t.label}, ${h} hours`}
                onDragOver={(e) => { e.preventDefault(); setOver(t.id); }}
                onDragLeave={() => setOver((o) => (o === t.id ? undefined : o))}
                onDrop={(e) => { e.preventDefault(); setOver(undefined); const id = e.dataTransfer.getData("text/plain"); if (id) moveItem(id, t.id); }}
              >
                <div className="trow-label">
                  <strong>{t.label}</strong>
                  <span className={`num ${h > 18 ? "heavy" : ""}`}>{t.kind === "summer" && empty ? "Optional" : `${h} hr`}</span>
                  {t.kind === "prior" && <span className="tiny">AP, IB, dual credit, other colleges</span>}
                </div>
                <div className="trow-cards">
                  {t.items.map((it) => (
                    <Card key={it.id} item={it} issues={issuesFor(it.id)} dim={!matches(it)} selected={openId === it.id || flash.includes(it.id)} onOpen={() => { lastOpened.current = it.id; setOpenId(it.id); }}
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", it.id); e.dataTransfer.effectAllowed = "move"; (e.currentTarget as HTMLElement).classList.add("dragging"); }} />
                  ))}
                  <button className="addbtn no-print" onClick={() => { setAddTerm(t.id); document.getElementById("qa")?.focus(); }} aria-label={`Add a course to ${t.label}`}><Plus aria-hidden="true" /> Add</button>
                </div>
              </section>
            );
          })}
          <button className="btn sm no-print" style={{ marginTop: 6 }} onClick={addSemester}><Plus aria-hidden="true" /> Add a semester</button>
          <p className="tiny no-print" style={{ marginTop: 10 }}>Drag cards between terms, or open a card to change its term, status, or course. Each card lists the prerequisites the UT catalog gives for it. A red outline means a prerequisite comes too late; a yellow one means it is missing from your plan or breaks UT&rsquo;s suggested order.</p>
        </div>

        <div className="side no-print">
          {undo && (
            <div className="callout blue small" role="status"><BadgeCheck aria-hidden="true" /><p>{undo.label} <button className="linkish" onClick={() => { s.editActive(() => undo.snapshot); setUndo(undefined); }}>Undo</button></p></div>
          )}
          <AdvisorPanel sch={sch} onChanged={showChanged} />
          <AskPanel sch={sch} onChanged={showChanged} />
          <Requirements onOpen={setOpenId} />
          <RuleCheck errors={errors} warnings={warnings.filter((i) => i.slotId)} others={s.activeIssues.filter((i) => !i.slotId)} onOpen={setOpenId} />
          <Readiness />
        </div>
      </div>

      {open && (
        <Drawer
          item={open.item} term={open.term} terms={sch.terms} issues={issuesFor(open.item.id)} catalog={s.catalog}
          onChange={(p) => patchItem(open.item.id, p)} onMove={(tid) => moveItem(open.item.id, tid)} onRemove={() => removeItem(open.item.id)} onClose={() => { const id = lastOpened.current; setOpenId(undefined); setTimeout(() => (document.querySelector(`[data-item="${id}"]`) as HTMLElement | null)?.focus(), 0); }}
        />
      )}
    </div>
  );
}

/* ---------------- Side panels ---------------- */
function Requirements({ onOpen }: { onOpen: (id: string) => void }) {
  const s = useStore();
  const aud = s.activeAudit;
  const [show, setShow] = useState(false);
  if (!aud) return null;
  const missing = aud.rows.filter((r) => r.status === "missing");
  const choose = aud.rows.filter((r) => r.status === "choose");
  const done = aud.rows.filter((r) => r.status === "done").length;
  const planned = aud.rows.filter((r) => r.status === "planned").length;
  const pct = (n: number) => `${Math.round((n / Math.max(aud.rows.length, 1)) * 100)}%`;
  return (
    <section className="panel" aria-label="Degree requirements">
      <h2><ListChecks aria-hidden="true" /> Degree requirements</h2>
      <div className="progress2" aria-hidden="true"><span className="done" style={{ width: pct(done) }} /><span className="planned" style={{ width: pct(planned) }} /></div>
      <p className="small" style={{ margin: "6px 0 8px" }}>{done} done, {planned} planned, {choose.length} need a course chosen, {missing.length} missing from the plan.</p>
      {missing.length > 0 && (
        <>
          <div className="label">Missing</div>
          <ul className="issue-list" style={{ marginBottom: 8 }}>
            {missing.slice(0, 6).map((r) => <li key={r.slot.id} className="error"><AlertCircle aria-hidden="true" /><span>{r.slot.code ? `${r.slot.code} ${r.slot.label}` : r.slot.label}</span></li>)}
          </ul>
        </>
      )}
      {choose.length > 0 && (
        <>
          <div className="label">Choose a course</div>
          <ul className="issue-list">
            {(show ? choose : choose.slice(0, 5)).map((r) => <li key={r.slot.id} className="warning"><AlertTriangle aria-hidden="true" /><button className="linkish" style={{ color: "var(--ink)" }} onClick={() => r.item && onOpen(r.item.id)}>{r.slot.label} <span className="tiny">({r.term})</span></button></li>)}
          </ul>
          {choose.length > 5 && <button className="linkish tiny" onClick={() => setShow((x) => !x)}>{show ? "Show fewer" : `Show all ${choose.length}`}</button>}
        </>
      )}
    </section>
  );
}

function RuleCheck({ errors, warnings, others, onOpen }: { errors: Issue[]; warnings: Issue[]; others: Issue[]; onOpen: (id: string) => void }) {
  return (
    <section className="panel" aria-label="Rule check">
      <h2>{errors.length ? <AlertCircle style={{ color: "var(--error)" }} aria-hidden="true" /> : <BadgeCheck style={{ color: "var(--ok)" }} aria-hidden="true" />} Rule check</h2>
      {errors.length + warnings.length + others.length === 0 && <p className="small muted">No problems. Every prerequisite from the UT catalog comes before the course that needs it.</p>}
      <ul className="issue-list">
        {[...errors, ...warnings].slice(0, 8).map((i, k) => (
          <li key={k} className={i.level}>{i.level === "error" ? <AlertCircle aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}<button className="linkish" style={{ color: "var(--ink)" }} onClick={() => i.slotId && onOpen(i.slotId)}>{i.message}</button></li>
        ))}
        {others.map((i, k) => <li key={`o${k}`} className={i.level}>{i.level === "warning" ? <AlertTriangle aria-hidden="true" /> : <Info aria-hidden="true" />}<span>{i.message}</span></li>)}
      </ul>
    </section>
  );
}

type Changed = (ids: string[], label: string, snapshot: Schedule) => void;
function planContext(sch: Schedule, s: ReturnType<typeof useStore>): string {
  const program = s.activeProgram.plan;
  const lines: string[] = [];
  if (program) { lines.push(`Program: ${sch.programName} (${program.totalHours} hours required).`); program.notes.forEach((n) => lines.push(`Program rule: ${n}`)); }
  const p = s.profile;
  lines.push(`Student: ${p.status === "current" ? "current UT student" : "incoming freshman"}; work ${p.workHours ?? "?"} h/week; summers ${p.summers === false ? "no" : "maybe"}; experience: ${p.experience ?? "n/a"}; goals: ${p.goals ?? "n/a"}.`);
  let n = 0;
  for (const t of sch.terms) {
    if (t.kind === "prior") { lines.push(`Credit before UT: ${t.items.map((i) => `${i.code ?? i.title} (${i.credit ? CREDIT_LABEL[i.credit] : ""})`).join("; ") || "none"}`); continue; }
    if (t.kind !== "summer") n++;
    if (t.kind === "summer" && !t.items.length) continue;
    lines.push(`${t.kind === "summer" ? `Summer after term ${n}` : `Term ${n}`} (${t.label}, ${termHours(t)} h): ${t.items.map((i) => `${i.code ? `${i.code} ${i.title}` : `[choose a course] ${i.title}`} [${i.hours}h${i.status !== "planned" ? `, ${i.status}` : ""}]`).join("; ")}`);
  }
  const pre = sch.terms.flatMap((t) => t.items).map((i) => (i.code ? [i.code, prereqShort(s.prereqs[norm(i.code)])] as const : undefined)).filter((x) => x?.[1]);
  if (pre.length) lines.push(`Prerequisites from the UT catalog: ${pre.map((x) => `${x![0]} needs ${x![1]}`).join("; ")}.`);
  lines.push(`Rule check: ${s.activeIssues.map((i) => `${i.level}: ${i.message}`).join(" | ") || "no problems"}.`);
  const g = sch.terms.flatMap((t) => t.items).map((i) => (i.code ? [i.code, s.grades?.courses[norm(i.code)]] as const : undefined)).filter((x) => x?.[1] && (x[1].gpa < 3 || x[1].df >= 0.08));
  if (g.length) lines.push(`Grade data (Fall 2023-Fall 2025): ${g.map((x) => `${x![0]} avg ${x![1]!.gpa}, ${Math.round(x![1]!.df * 100)}% D/F`).join("; ")}.`);
  return lines.join("\n");
}

type Pick = { slot: string; code: string; reason: string; label: string; title: string; term: string };
type Review = { summary: string; picks: Pick[]; moves: { code: string; term: number; summer: boolean; reason: string }[]; tips: { text: string }[]; source: "ai" | "rules"; print: string; at: number };

const fingerprint = (sch: Schedule) => sch.terms.map((t) => `${t.id}:${t.items.map((i) => i.code ?? i.title).join(",")}`).join("|");

/** Pathway's main AI feature: one review of the whole plan with course picks, schedule fixes, and notes. */
function AdvisorPanel({ sch, onChanged }: { sch: Schedule; onChanged: Changed }) {
  const s = useStore();
  const program = s.activeProgram.plan;
  const key = `pathway:review:${sch.id}`;
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [done, setDone] = useState<string[]>([]);
  const auto = useRef(false);
  useEffect(() => {
    setErr(undefined); setDone([]); auto.current = false;
    try { const r = JSON.parse(window.localStorage.getItem(key) ?? "null") as Review | null; setReview(r && r.picks ? r : undefined); } catch { setReview(undefined); }
  }, [key]);
  const save = (r: Review | undefined) => { setReview(r); try { if (r) window.localStorage.setItem(key, JSON.stringify(r)); else window.localStorage.removeItem(key); } catch { /* full */ } };

  const planned = useMemo(() => new Set(sch.terms.flatMap((t) => t.items.map((i) => i.code).filter(Boolean)) as string[]), [sch]);
  const openSlots = useMemo(() => sch.terms.flatMap((t) => (t.kind === "prior" ? [] : t.items.filter((i) => !i.code).map((i) => ({ i, t })))), [sch]);
  const ready = useMemo(() => Object.fromEntries(Object.entries(s.prereqs).filter(([, v]) => !v.loading && !v.error)), [s.prereqs]);
  const semCount = sch.terms.filter((t) => t.kind === "fall" || t.kind === "spring").length;

  const rulePicks = (): Pick[] => {
    const used = new Set(planned);
    return openSlots.flatMap(({ i, t }) => {
      const best = optionsFor(i, s.catalog).list.filter((c) => !used.has(c.code) && !c.code.includes(" X") && s.grades?.courses[c.code]).sort((x, y) => (s.grades!.courses[y.code].n - s.grades!.courses[x.code].n))[0];
      if (!best) return [];
      used.add(best.code);
      return [{ slot: i.id, code: best.code, title: best.title, label: i.title, term: t.label, reason: `The most-taken option for this requirement: ${s.grades!.courses[best.code].n.toLocaleString()} grades from Fall 2023 to Fall 2025.` }];
    }).slice(0, 8);
  };

  const run = async () => {
    if (!program) return;
    setBusy(true); setErr(undefined); setDone([]);
    const open = openSlots.slice(0, 12).map(({ i, t }) => ({
      id: i.id, label: i.title, term: t.label,
      options: optionsFor(i, s.catalog).list.filter((c) => !planned.has(c.code) && !c.code.includes(" X")).slice(0, 40).map((c) => ({ code: c.code, title: c.title, needs: prereqShort(s.prereqs[c.code]) ?? undefined })),
    })).filter((o) => o.options.length);
    const print = fingerprint(sch);
    if (s.ai === false) { save({ summary: "", picks: rulePicks(), moves: [], tips: [], source: "rules", print, at: Date.now() }); setBusy(false); return; }
    try {
      const res = await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ context: planContext(sch, s), open, terms: semCount }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "The AI advisor is unavailable.");
      const picks: Pick[] = (d.picks as { slot: string; code: string; reason: string }[]).map((x) => {
        const slot = openSlots.find((o) => o.i.id === x.slot);
        return { ...x, label: slot?.i.title ?? "", term: slot?.t.label ?? "", title: s.catalog.find((c) => c.code === x.code)?.title ?? "" };
      });
      save({ summary: d.summary, picks, moves: d.moves, tips: d.tips, source: "ai", print, at: Date.now() });
    } catch (e) {
      setErr(`${(e as Error).message} Showing Pathway's rule-based picks instead.`);
      save({ summary: "", picks: rulePicks(), moves: [], tips: [], source: "rules", print, at: Date.now() });
    } finally { setBusy(false); }
  };

  // Review a plan automatically the first time it is opened, once prerequisites have had a moment to load.
  const runRef = useRef(run);
  runRef.current = run;
  const hasReview = Boolean(review);
  useEffect(() => {
    if (hasReview || auto.current || s.ai !== true || !program) return;
    const t = setTimeout(() => { if (!auto.current) { auto.current = true; runRef.current(); } }, 2500);
    return () => clearTimeout(t);
  }, [hasReview, s.ai, program, key]);

  const usePick = (x: Pick) => {
    const snapshot = sch;
    if (!sch.terms.some((t) => t.items.some((i) => i.id === x.slot && !i.code))) { setDone((d) => [...d, `pick:${x.slot}`]); return; }
    s.editActive((sc) => ({ ...sc, terms: sc.terms.map((t) => ({ ...t, items: t.items.map((i) => (i.id === x.slot ? { ...i, code: x.code, title: x.title, req: i.title, hours: hoursOf(x.code), core: i.core ?? coreOf(x.code) } : i)) })) }));
    setDone((d) => [...d, `pick:${x.slot}`]);
    onChanged([x.slot], `Added ${x.code} for "${x.label}".`, snapshot);
  };
  const useAllPicks = (list: Pick[]) => {
    const snapshot = sch;
    const map = new Map(list.map((x) => [x.slot, x]));
    s.editActive((sc) => ({ ...sc, terms: sc.terms.map((t) => ({ ...t, items: t.items.map((i) => { const x = map.get(i.id); return x && !i.code ? { ...i, code: x.code, title: x.title, req: i.title, hours: hoursOf(x.code), core: i.core ?? coreOf(x.code) } : i; }) })) }));
    setDone((d) => [...d, ...list.map((x) => `pick:${x.slot}`)]);
    onChanged(list.map((x) => x.slot), `Added ${list.length} AI-picked course${list.length === 1 ? "" : "s"}.`, snapshot);
  };
  const checks = useMemo(() => (review && program ? review.moves.map((m) => tryMove(sch, m, program, ready, s.profile.summers !== false)) : []), [review, sch, program, ready, s.profile.summers]);
  const applyMove = (k: number) => {
    if (!review || !program) return;
    const r = tryMove(sch, review.moves[k], program, ready, s.profile.summers !== false);
    if (!r.ok || !r.next) return;
    s.editActive(() => r.next!);
    setDone((d) => [...d, `move:${k}`]);
    onChanged(r.itemId ? [r.itemId] : [], `Moved ${review.moves[k].code} to ${r.dest}.`, sch);
  };

  const picks = review?.picks.filter((x) => !done.includes(`pick:${x.slot}`) && openSlots.some((o) => o.i.id === x.slot)) ?? [];
  const moves = review?.moves.map((m, k) => ({ m, k, c: checks[k] })).filter((x) => !done.includes(`move:${x.k}`) && x.c && !/already in/.test(x.c.text)) ?? [];
  const stale = review && review.print !== fingerprint(sch) && done.length === 0;
  const isAi = review?.source === "ai";

  return (
    <section className="panel advisor" aria-label="AI advisor">
      <h2><Sparkles aria-hidden="true" /> AI advisor</h2>
      {s.ai === false && <p className="small muted">The AI is off on this copy of the site because no Gemini key is set, so the picks below come from Pathway&rsquo;s rules instead.</p>}
      {!review && !busy && <p className="small muted">The AI reviews your whole plan: it picks courses for open requirements, proposes fixes for crowded or out-of-order terms, and flags what to check. Pathway&rsquo;s rules test every change before you accept it.</p>}
      {busy && <div className="small muted" aria-live="polite"><div className="typing" aria-label="Reviewing"><span /><span /><span /></div> Reviewing your plan…</div>}
      {err && <div className="callout warn small" style={{ marginTop: 8 }}><p>{err}</p></div>}
      {review && !busy && (
        <div aria-live="polite">
          {isAi && review.summary && <p className="small advisor-summary">{review.summary}</p>}
          {stale && <p className="tiny" style={{ margin: "4px 0 8px" }}>Your plan changed since this review. <button className="linkish" onClick={run}>Review again</button></p>}
          {picks.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 10 }}>{isAi ? "Course picks" : "Rule-based picks (not AI)"}</div>
              <div className="sugg-list">
                {picks.map((x) => (
                  <div key={x.slot} className="sugg">
                    <div className="small"><span className="code">{x.code}</span> {x.title}<div className="tiny">for {x.label} &middot; {x.term}</div></div>
                    <div className="small">{x.reason}</div>
                    {prereqShort(s.prereqs[x.code]) && <div className="tiny">Needs {prereqShort(s.prereqs[x.code])}</div>}
                    <div className="btn-row"><button className="btn primary sm" onClick={() => usePick(x)}><Check aria-hidden="true" /> Use it</button><button className="btn ghost sm" onClick={() => setDone((d) => [...d, `pick:${x.slot}`])}>Dismiss</button></div>
                  </div>
                ))}
              </div>
              {picks.length > 1 && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => useAllPicks(picks)}><Check aria-hidden="true" /> Use all {picks.length} picks</button>}
            </>
          )}
          {moves.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 12 }}>Schedule changes</div>
              <div className="sugg-list">
                {moves.map(({ m, k, c }) => (
                  <div key={k} className="sugg">
                    <div className="small"><strong>{c.ok ? c.text : `Move ${m.code}`}</strong></div>
                    <div className="small">{m.reason}</div>
                    <div className={`move-result ${c.ok ? "ok" : "rejected"}`}>{c.ok ? <BadgeCheck aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}<span>{c.ok ? "Pathway's rules found no new problems." : c.text}</span></div>
                    <div className="btn-row">{c.ok && <button className="btn primary sm" onClick={() => applyMove(k)}><Check aria-hidden="true" /> Apply</button>}<button className="btn ghost sm" onClick={() => setDone((d) => [...d, `move:${k}`])}>Dismiss</button></div>
                  </div>
                ))}
              </div>
            </>
          )}
          {isAi && review.tips.length > 0 && (
            <>
              <div className="label" style={{ marginTop: 12 }}>Worth checking</div>
              <ul className="issue-list">{review.tips.map((t, k) => <li key={k} className="info"><Info aria-hidden="true" /><span>{t.text}</span></li>)}</ul>
            </>
          )}
          {picks.length === 0 && moves.length === 0 && !(isAi && review.tips.length) && <p className="small muted">{openSlots.length ? "No open suggestions. Review again for new ones." : "Every requirement has a course and the AI has no changes to suggest."}</p>}
        </div>
      )}
      <div className="btn-row" style={{ marginTop: 10 }}>
        <button className="btn sm" onClick={run} disabled={busy || !program}><Sparkles aria-hidden="true" /> {busy ? "Reviewing…" : review ? "Review again" : s.ai === false ? "Suggest courses" : "Review my plan"}</button>
      </div>
      {isAi && <p className="tiny" style={{ marginTop: 8 }}>AI suggestions from Google Gemini. Confirm your final plan with your academic advisor and UT&rsquo;s degree audit (IDA).</p>}
    </section>
  );
}

type AskEntry = { q: string; a?: string; error?: string; moves?: { text: string; ok: boolean }[] };
function AskPanel({ sch, onChanged }: { sch: Schedule; onChanged: Changed }) {
  const s = useStore();
  const [q, setQ] = useState("");
  const [log, setLog] = useState<AskEntry[]>([]);
  const [asking, setAsking] = useState(false);
  const program = s.activeProgram.plan;
  const semTerms = sch.terms.filter((t) => t.kind === "fall" || t.kind === "spring");

  const context = () => planContext(sch, s);

  const ask = async (question: string) => {
    const qq = question.trim();
    if (!qq || asking || !program) return;
    setQ(""); setAsking(true);
    const entry: AskEntry = { q: qq };
    setLog((l) => [...l, entry]);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: qq, context: context() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The AI advisor is unavailable.");
      entry.a = data.answer;
      const results: { text: string; ok: boolean }[] = [];
      let cur = sch;
      const ready = Object.fromEntries(Object.entries(s.prereqs).filter(([, v]) => !v.loading && !v.error));
      for (const m of (data.moves ?? []) as { code: string; term: number; summer: boolean }[]) {
        const r = tryMove(cur, m, program, ready, s.profile.summers !== false);
        if (r.ok && r.next) { cur = r.next; results.push({ text: `Moved ${r.text.replace(/^Move /, "").replace(/\.$/, "")}. Pathway's rules found no new problems.`, ok: true }); }
        else results.push({ text: r.text, ok: false });
      }
      if (results.some((r) => r.ok)) {
        const moved = cur.terms.flatMap((t) => t.items).filter((i) => !sch.terms.find((t) => t.items.some((x) => x.id === i.id) && cur.terms.find((ct) => ct.id === t.id)?.items.some((y) => y.id === i.id))).map((i) => i.id);
        s.editActive(() => cur);
        onChanged(moved.length ? moved : [], `The AI moved ${results.filter((r) => r.ok).length} course${results.filter((r) => r.ok).length === 1 ? "" : "s"}.`, sch);
      }
      entry.moves = results;
    } catch (e) { entry.error = (e as Error).message; } finally { setLog((l) => [...l.slice(0, -1), { ...entry }]); setAsking(false); }
  };

  const suggestions = ["Which semester looks hardest, and why?", s.profile.summers === false ? "Lighten my heaviest term." : "Move one core class to a summer to lighten my heaviest term.", "How does my background fit this plan?"];
  return (
    <section className="panel" aria-label="Ask about your plan">
      <h2><MessageSquare aria-hidden="true" /> Ask about your plan</h2>
      {s.ai === false ? <p className="small muted">Plan questions need the Gemini key, which is not set on this copy of the site.</p> : (
        <>
          {log.length === 0 && <p className="small muted">The AI answers from this plan and Pathway&rsquo;s data only. If it suggests moving a course, the rule engine checks the move first.</p>}
          <div className="ask-log" aria-live="polite">
            {log.map((e, i) => (
              <div key={i}>
                <div className="ask-q">{e.q}</div>
                {e.a && <div className="ask-a">{e.a}</div>}
                {e.error && <div className="callout warn small"><p>{e.error}</p></div>}
                {e.moves?.map((m, k) => <div key={k} className={`move-result ${m.ok ? "ok" : "rejected"}`}>{m.ok ? <BadgeCheck aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}<span>{m.text}</span></div>)}
                {!e.a && !e.error && <div className="typing" aria-label="Thinking"><span /><span /><span /></div>}
              </div>
            ))}
          </div>
          <div className="chips" style={{ marginBottom: 8 }}>{suggestions.map((t) => <button key={t} className="chip" style={{ textAlign: "left" }} onClick={() => ask(t)} disabled={asking}>{t}</button>)}</div>
          <form className="compose-row" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <label className="visually-hidden" htmlFor="ask">Question about your plan</label>
            <input id="ask" className="input" placeholder="Ask or request a change" value={q} onChange={(e) => setQ(e.target.value)} disabled={asking} />
            <button className="btn primary" aria-label="Ask" disabled={asking || !q.trim()}><Send aria-hidden="true" /></button>
          </form>
        </>
      )}
    </section>
  );
}

function Readiness() {
  const s = useStore();
  const r = s.ready;
  if (!r || (!r.notes.length && !r.gateways.length)) return null;
  return (
    <section className="panel" aria-label="Getting ready">
      <h2><TrendingUp aria-hidden="true" /> Getting ready</h2>
      {r.notes.map((n, i) => <p key={i} className="small">{n}</p>)}
      {r.gateways.length > 0 && (
        <>
          <p className="small" style={{ marginBottom: 6 }}>Early courses in your major where students historically earn lower grades:</p>
          <ul className="issue-list">{r.gateways.slice(0, 5).map((g) => <li key={g.code} className="info"><Info aria-hidden="true" /><span><span className="code">{g.code}</span>: average {g.stat.gpa.toFixed(2)}, {Math.round(g.stat.df * 100)}% D or F</span></li>)}</ul>
          <p className="tiny" style={{ marginTop: 8 }}>UT grade distributions, Fall 2023 to Fall 2025.</p>
        </>
      )}
    </section>
  );
}

export { runAudit };
