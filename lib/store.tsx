"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ChatMessage, Issue, Plan, Profile, ProgramPlan, Status } from "./types";
import { pilotFor } from "./data/plans";
import { apDecisions, apSummary, type ApDecision } from "./ap";
import { buildPlan, predecessorCodes, transferCredits, validate, type Credit, type Location } from "./engine";
import { readiness, type GradeData, type Readiness } from "./readiness";
import type { Topic } from "./scripted";
import { coreOf, hoursOf, isLanguage, norm } from "./core";
import { audit, scheduleToPlan, seedSchedule, uid, type CatalogCourse, type Item, type Schedule } from "./schedule";
import { PILOT_PLANS } from "./data/plans";
import { PROGRAMS } from "./data/programs";
import type { CatalogPrereq } from "./prereqParse";

type Saved = {
  status?: Status;
  profile: Profile;
  messages: ChatMessage[];
  asked: Topic[];
  apChoices: Record<string, "claim" | "skip">;
  moves: Record<string, Location>;
  interviewDone: boolean;
  schedules: Schedule[];
  activeId?: string;
  /** Set once Pathway has auto-built the first plan, so deleting every plan stays deleted. */
  autoSeeded?: boolean;
};

const EMPTY_PROFILE: Profile = { apScores: [], transfer: [], completed: [] };
const EMPTY: Saved = { profile: EMPTY_PROFILE, messages: [], asked: [], apChoices: {}, moves: {}, interviewDone: false, schedules: [] };
const KEY = "pathway:v1";

type ProgramState = { plan?: ProgramPlan; loading: boolean; error?: string };

type Ctx = Saved & {
  hydrated: boolean;
  ai: boolean | undefined;
  grades?: GradeData;
  program: ProgramState;
  decisions: ApDecision[];
  ap: ReturnType<typeof apSummary>;
  credits: Credit[];
  ready?: Readiness;
  plan?: Plan;
  issues: Issue[];
  active?: Schedule;
  activeProgram: ProgramState;
  activeIssues: Issue[];
  activeAudit?: ReturnType<typeof audit>;
  catalog: CatalogCourse[];
  prereqs: Record<string, PrereqEntry>;
  ensurePrereqs: (codes: string[]) => void;
  programFor: (slug: string) => ProgramState;
  ensureProgram: (slug: string) => void;
  editActive: (fn: (s: Schedule) => Schedule) => void;
  seedFromAnswers: (name?: string) => string | undefined;
  setApChoice: (d: ApDecision, choice: "claim" | "skip") => void;
  set: (patch: Partial<Saved>) => void;
  update: (fn: (s: Saved) => Saved) => void;
  reset: () => void;
  loadExample: (which: "freshman" | "current") => void;
};

export type PrereqEntry = CatalogPrereq & { found?: boolean; error?: string; loading?: boolean };
const PKEY = "pathway:prereqs:v2";

const StoreCtx = createContext<Ctx | null>(null);

const ABBR: Record<string, string> = {
  Intro: "Introduction to", Introductn: "Introduction", Surv: "Survey", Thru: "Through", Renais: "Renaissance", Medvl: "Medieval", Amer: "American", Hist: "History",
  Prin: "Principles", Princ: "Principles", Fund: "Fundamentals", Fundmtls: "Fundamentals", Engr: "Engineering", Engin: "Engineering", Comp: "Computer", Sci: "Science",
  Mgmt: "Management", Lit: "Literature", Lang: "Language", Govt: "Government", Psych: "Psychology", Stat: "Statistics", Stats: "Statistics", Calc: "Calculus",
  Diff: "Differential", Eqns: "Equations", Elem: "Elements", Gen: "General", Lab: "Lab", Phys: "Physics", Chem: "Chemistry", Biol: "Biology", Tech: "Technology",
  Wrtg: "Writing", Res: "Research", Dsgn: "Design", Sys: "Systems", Anlys: "Analysis", Org: "Organization", Arch: "Architecture", Econ: "Economics", Microecon: "Microeconomics", Macroecon: "Macroeconomics",
};
function cleanTitle(t: string): string {
  return t.replace(/-(Wb|Fri|Mon|Tue|Wed|Thu|Hn|Ls|Ia|Es|Ws)$/i, "").split(" ").map((w) => ABBR[w] ?? w).join(" ").replace(/\bTo To\b/g, "To").replace(/\b(And|Of|The|In|For|To|With|On|At)\b/g, (m) => m.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
}

const arr = <T,>(v: unknown, keep: (x: unknown) => boolean = () => true): T[] => (Array.isArray(v) ? (v.filter(keep) as T[]) : []);
const isObj = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === "object" && !Array.isArray(x);

/** Drops anything malformed from a saved or imported schedule. Returns undefined if nothing usable is left. */
export function sanitizeSchedule(raw: unknown): Schedule | undefined {
  if (!isObj(raw) || typeof raw.programSlug !== "string" || !raw.programSlug) return undefined;
  const terms = arr<Record<string, unknown>>(raw.terms, isObj).map((t) => ({
    id: typeof t.id === "string" ? t.id : uid(),
    label: typeof t.label === "string" ? t.label : "Term",
    kind: (["prior", "fall", "spring", "summer"].includes(t.kind as string) ? t.kind : "fall") as Schedule["terms"][number]["kind"],
    items: arr<Record<string, unknown>>(t.items, isObj)
      .filter((i) => typeof i.title === "string" || typeof i.code === "string")
      .map((i) => ({
        ...(i as unknown as Item),
        id: typeof i.id === "string" ? i.id : uid(),
        title: typeof i.title === "string" ? i.title : String(i.code ?? ""),
        hours: Number.isFinite(Number(i.hours)) ? Math.max(0, Math.min(12, Math.round(Number(i.hours)))) : 3,
        category: (["major", "core", "elective", "language"].includes(i.category as string) ? i.category : "major") as Item["category"],
        status: (["planned", "progress", "taken"].includes(i.status as string) ? i.status : "planned") as Item["status"],
      })),
  }));
  if (!terms.some((t) => t.kind === "prior")) terms.unshift({ id: "prior", label: "Credit before UT", kind: "prior", items: [] });
  return {
    id: typeof raw.id === "string" ? raw.id : uid(),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.slice(0, 60) : "Imported plan",
    programSlug: raw.programSlug,
    programName: typeof raw.programName === "string" ? raw.programName : pilotFor(raw.programSlug)?.name ?? PROGRAMS.find((p) => p.slug === raw.programSlug)?.name ?? raw.programSlug,
    terms,
    createdAt: Number(raw.createdAt) || Date.now(),
    origin: (["ai", "blank", "branch", "copy", "import"].includes(raw.origin as string) ? raw.origin : "import") as Schedule["origin"],
  };
}

function readSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!isObj(v)) return EMPTY;
    const prof = isObj(v.profile) ? v.profile : {};
    const profile: Profile = {
      ...EMPTY_PROFILE,
      ...(prof as Partial<Profile>),
      apScores: arr(prof.apScores, (x) => isObj(x) && typeof x.exam === "string"),
      transfer: arr(prof.transfer, (x) => typeof x === "string"),
      completed: arr(prof.completed, (x) => typeof x === "string"),
      prior: arr(prof.prior, (x) => isObj(x) && typeof x.code === "string"),
    };
    const schedules = arr<unknown>(v.schedules).map(sanitizeSchedule).filter(Boolean) as Schedule[];
    return {
      ...EMPTY,
      status: v.status === "incoming" || v.status === "current" ? v.status : undefined,
      profile,
      messages: arr(v.messages, (m) => isObj(m) && typeof m.text === "string"),
      asked: arr(v.asked, (x) => typeof x === "string"),
      apChoices: isObj(v.apChoices) ? (v.apChoices as Saved["apChoices"]) : {},
      moves: isObj(v.moves) ? (v.moves as Saved["moves"]) : {},
      interviewDone: Boolean(v.interviewDone),
      autoSeeded: Boolean(v.autoSeeded),
      schedules,
      activeId: typeof v.activeId === "string" ? v.activeId : undefined,
    };
  } catch {
    return EMPTY;
  }
}

export const EXAMPLES: Record<"freshman" | "current", Saved> = {
  freshman: {
    status: "incoming",
    profile: {
      ...EMPTY_PROFILE,
      name: "Sample student",
      majorName: "Electrical and Computer Engineering (BSECE)",
      majorSlug: "electrical-computer-engineering",
      startTerm: "Fall 2027",
      gpa: 3.9,
      gpaScale: 4,
      highestMath: "AP Calculus BC",
      mathConfidence: "high",
      apScores: [
        { exam: "Calculus BC", score: 5 },
        { exam: "Physics C: Mechanics", score: 4 },
        { exam: "English Language and Composition", score: 4 },
        { exam: "United States History", score: 4 },
        { exam: "Chemistry", score: 4 },
        { exam: "Computer Science A", score: 5 },
      ],
      transfer: ["MATH 2305"],
      workHours: 8,
      summers: true,
      experience: "Robotics club for three years, mostly wiring and programming; interested in embedded systems.",
      goals: "Hardware or embedded systems internship after sophomore year.",
    },
    messages: [],
    asked: ["gpa", "ap", "transfer", "experience"],
    apChoices: {},
    moves: {},
    interviewDone: true,
    schedules: [],
  },
  current: {
    status: "current",
    profile: {
      ...EMPTY_PROFILE,
      name: "Sample student",
      majorName: "Economics (BA)",
      majorSlug: "economics-ba",
      startTerm: "Fall 2026",
      gpa: 3.4,
      gpaScale: 4,
      apScores: [{ exam: "Microeconomics", score: 5 }, { exam: "Spanish Language", score: 4 }],
      transfer: ["HIST 1301"],
      completed: ["ECO 304L", "M 408K", "RHE 306"],
      semestersDone: 1,
      workHours: 15,
      summers: false,
      experience: "Switched from undeclared; works part time at a campus cafe.",
    },
    messages: [],
    asked: ["gpa", "ap", "transfer", "experience"],
    apChoices: {},
    moves: {},
    interviewDone: true,
    schedules: [],
  },
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [hydrated, setHydrated] = useState(false);
  const [ai, setAi] = useState<boolean>();
  const [grades, setGrades] = useState<GradeData>();
  const [remote, setRemote] = useState<Record<string, ProgramState>>({});
  const [prereqs, setPrereqs] = useState<Record<string, PrereqEntry>>({});
  const inflight = useRef(new Set<string>());
  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(PKEY) ?? "{}") as { at?: number; data?: Record<string, PrereqEntry> };
      if (raw.at && Date.now() - raw.at < 7 * 86_400_000 && raw.data && typeof raw.data === "object") setPrereqs(raw.data);
    } catch { /* ignore a damaged cache */ }
  }, []);
  const prereqsRef = useRef(prereqs);
  prereqsRef.current = prereqs;
  const queue = useRef<string[]>([]);
  const workers = useRef(0);
  const savePrereqs = (next: Record<string, PrereqEntry>) => {
    try {
      const keep = Object.fromEntries(Object.entries(next).filter(([, v]) => !v.loading && !v.error));
      window.localStorage.setItem(PKEY, JSON.stringify({ at: Date.now(), data: keep }));
    } catch { /* storage full */ }
  };
  // One course per request so Vercel's CDN can cache each course for every visitor; a few requests at a time.
  const pump = useCallback(() => {
    while (workers.current < 5 && queue.current.length) {
      const c = queue.current.shift()!;
      workers.current++;
      fetch(`/api/prereqs?v=2&codes=${encodeURIComponent(c)}`)
        .then((r) => r.json())
        .then((d: Record<string, PrereqEntry>) => {
          const ok = d[c] && !d[c].error;
          setPrereqs((m) => {
            const next = { ...m, [c]: ok ? { ...d[c], loading: false } : { text: null, groups: [], other: [], error: "Could not reach the UT catalog" } };
            if (ok) savePrereqs(next);
            return next;
          });
        })
        .catch(() => setPrereqs((m) => ({ ...m, [c]: { text: null, groups: [], other: [], error: "Could not reach the UT catalog" } })))
        .finally(() => { inflight.current.delete(c); workers.current--; pump(); });
    }
  }, []);
  const ensurePrereqs = useCallback((codes: string[]) => {
    const cur = prereqsRef.current;
    const missing = Array.from(new Set(codes.map(norm))).filter((c) => /^[A-Z][A-Z ]{0,4} \d{3}[A-Z]{0,2}$/.test(c) && !inflight.current.has(c) && (!cur[c] || cur[c].error));
    if (!missing.length) return;
    missing.forEach((c) => inflight.current.add(c));
    queue.current.push(...missing);
    setPrereqs((m) => ({ ...m, ...Object.fromEntries(missing.map((c) => [c, { text: null, groups: [], other: [], loading: true } as PrereqEntry])) }));
    pump();
  }, [pump]);

  useEffect(() => {
    setSaved(readSaved());
    setHydrated(true);
    fetch("/api/status").then((r) => r.json()).then((d) => setAi(Boolean(d.ai))).catch(() => setAi(false));
    fetch("/data/grades.json").then((r) => r.json()).then(setGrades).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage full or blocked */ }
  }, [saved, hydrated]);

  const slug = saved.profile.majorSlug;
  const ensureProgram = useCallback((sl: string) => {
    if (!sl || pilotFor(sl)) return;
    setRemote((r) => {
      if (r[sl] && !r[sl].error) return r;
      fetch(`/api/program?slug=${encodeURIComponent(sl)}`)
        .then(async (res) => {
          const d = await res.json();
          if (!res.ok) throw new Error(d.error ?? "Could not load this program");
          setRemote((m) => ({ ...m, [sl]: { loading: false, plan: d } }));
        })
        .catch((e) => setRemote((m) => ({ ...m, [sl]: { loading: false, error: (e as Error).message } })));
      return { ...r, [sl]: { loading: true } };
    });
  }, []);
  const programFor = useCallback((sl: string): ProgramState => {
    const pl = pilotFor(sl);
    return pl ? { plan: pl, loading: false } : remote[sl] ?? { loading: true };
  }, [remote]);
  useEffect(() => { if (slug) ensureProgram(slug); }, [slug, ensureProgram]);
  const pilot = pilotFor(slug);
  const program: ProgramState = pilot ? { plan: pilot, loading: false } : slug ? remote[slug] ?? { loading: true } : { loading: false };

  const profile = useMemo(() => ({ ...saved.profile, status: saved.status ?? saved.profile.status }), [saved.profile, saved.status]);
  const derived = useMemo(() => {
    const p = program.plan;
    if (!p) return { decisions: [] as ApDecision[], ap: apSummary([], {}), credits: [] as Credit[], ready: undefined, plan: undefined, issues: [] as Issue[] };
    const decisions = apDecisions(profile.apScores, p, profile.completed);
    const ap = apSummary(decisions, saved.apChoices);
    const credits: Credit[] = [
      ...profile.completed.map((c) => ({ code: norm(c), source: "completed" as const, kind: "ut" as const, note: "Completed at UT" })),
      ...ap.final.filter((d) => d.final === "claim").map((d) => ({ code: d.course, source: "ap" as const, kind: "ap" as const, note: `AP ${d.exam}: ${d.score}` })),
      ...transferCredits(profile.transfer),
      ...(profile.prior ?? []).map((c) => ({ code: norm(c.code), source: "transfer" as const, kind: c.credit, note: c.note ?? `${c.credit === "ib" ? "IB" : c.credit === "cbe" ? "Credit by exam" : c.credit === "dual" ? "Dual credit" : "College credit"}: ${norm(c.code)}` })),
    ];
    const ready = readiness(profile, p, grades);
    const creditedCodes = new Set(credits.map((c) => c.code));
    ready.gateways = ready.gateways.filter((g) => !creditedCodes.has(g.code));
    if (credits.some((c) => /^M 408[CKNR]$/.test(c.code))) ready.notes = ready.notes.filter((n) => !/start the math sequence/.test(n));
    const plan = buildPlan(p, profile, { credits, maxLoad: ready.maxLoad, firstLoad: ready.firstLoad, compact: true, moves: saved.moves });
    return { decisions, ap, credits, ready, plan, issues: validate(plan, p) };
  }, [program.plan, profile, saved.apChoices, saved.moves, grades]);

  const set = useCallback((patch: Partial<Saved>) => setSaved((s) => ({ ...s, ...patch })), []);
  const update = useCallback((fn: (s: Saved) => Saved) => setSaved(fn), []);
  const reset = useCallback(() => setSaved(EMPTY), []);
  const loadExample = useCallback((which: "freshman" | "current") => setSaved(EXAMPLES[which]), []);

  const active = saved.schedules.find((x) => x.id === saved.activeId) ?? saved.schedules[0];
  useEffect(() => { if (active) ensureProgram(active.programSlug); }, [active?.programSlug, ensureProgram]); // eslint-disable-line react-hooks/exhaustive-deps
  const activeProgram = active ? programFor(active.programSlug) : { loading: false };

  const catalog = useMemo<CatalogCourse[]>(() => {
    const map = new Map<string, CatalogCourse>();
    if (grades) for (const [code, v] of Object.entries(grades.courses)) {
      const num = Number(code.match(/ (\d)(\d\d)/)?.[2] ?? 0);
      if (num >= 80) continue; // 380-399 and similar are graduate courses
      map.set(code, { code, title: cleanTitle(v.t), gpa: v.gpa });
    }
    for (const p of PILOT_PLANS) for (const sl of p.semesters.flat()) if (sl.code) map.set(norm(sl.code), { code: norm(sl.code), title: sl.label, gpa: map.get(norm(sl.code))?.gpa });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [grades]);

  useEffect(() => {
    if (!active) return;
    ensurePrereqs(active.terms.flatMap((t) => t.items.map((i) => i.code).filter(Boolean)) as string[]);
  }, [active, ensurePrereqs]);
  const activeDerived = useMemo(() => {
    if (!active || !activeProgram.plan) return { activeIssues: [] as Issue[], activeAudit: undefined };
    const ready = Object.fromEntries(Object.entries(prereqs).filter(([, v]) => !v.loading && !v.error));
    return { activeIssues: validate(scheduleToPlan(active), activeProgram.plan, ready), activeAudit: audit(active, activeProgram.plan) };
  }, [active, activeProgram.plan, prereqs]);

  const editActive = useCallback((fn: (s: Schedule) => Schedule) => {
    setSaved((prev) => {
      const cur = prev.schedules.find((x) => x.id === prev.activeId) ?? prev.schedules[0];
      if (!cur) return prev;
      return { ...prev, schedules: prev.schedules.map((x) => (x.id === cur.id ? fn(x) : x)) };
    });
  }, []);

  const seedFromAnswers = useCallback((name?: string) => {
    if (!derived.plan || !program.plan) return undefined;
    const sch = seedSchedule(derived.plan, program.plan, profile, name ?? "AI starting plan");
    setSaved((prev) => ({ ...prev, schedules: [...prev.schedules, sch], activeId: sch.id, autoSeeded: true }));
    return sch.id;
  }, [derived.plan, program.plan, profile]);

  const setApChoice = useCallback((d: ApDecision, choice: "claim" | "skip") => {
    setSaved((prev) => {
      const next = { ...prev, apChoices: { ...prev.apChoices, [d.key]: choice } };
      const cur = prev.schedules.find((x) => x.id === prev.activeId) ?? prev.schedules[0];
      const prog = cur ? programFor(cur.programSlug).plan : undefined;
      if (!cur || !prog) return next;
      const terms = cur.terms.map((t) => ({ ...t, items: [...t.items] }));
      let prior = terms.find((t) => t.kind === "prior");
      if (!prior) { prior = { id: "prior", label: "Credit before UT", kind: "prior", items: [] }; terms.unshift(prior); }
      const code = norm(d.course);
      const existing = prior.items.findIndex((i) => i.credit === "ap" && (i.apKey === d.key || norm(i.code ?? "") === code));
      if (choice === "claim" && existing < 0) {
        let restore: Item["restore"];
        for (const t of terms) {
          if (t.kind === "prior") continue;
          const k = t.items.findIndex((i) => (i.code && [i.code, ...(i.alts ?? [])].map(norm).includes(code)) || (!i.code && i.core && i.core === coreOf(code)) || (!i.code && i.fill === "foreign-language" && isLanguage(code)));
          if (k >= 0) { restore = { item: t.items[k], termId: t.id }; t.items.splice(k, 1); break; }
        }
        prior.items.push({ id: uid(), code, title: restore?.item.title && restore.item.code ? restore.item.title : `AP ${d.exam}`, hours: hoursOf(code), category: restore?.item.category ?? "elective", core: restore?.item.core ?? coreOf(code), slotId: restore?.item.slotId, req: restore && !restore.item.code ? restore.item.title : undefined, status: "taken", credit: "ap", note: `AP ${d.exam}: ${d.score}`, apKey: d.key, restore });
      }
      if (choice === "skip" && existing >= 0) {
        const it = prior.items.splice(existing, 1)[0];
        let back = it.restore?.item;
        let termId = it.restore?.termId;
        if (!back && it.slotId) {
          const si = prog.semesters.findIndex((sem) => sem.some((sl) => sl.id === it.slotId));
          const sl = prog.semesters[si]?.find((x) => x.id === it.slotId);
          if (sl) {
            back = { id: uid(), code: sl.code, title: sl.label, hours: sl.hours, category: sl.category, core: sl.core, fill: sl.fill, alts: sl.alts, slotId: sl.id, status: "planned" };
            termId = terms.filter((t) => t.kind === "fall" || t.kind === "spring")[si]?.id;
          }
        }
        if (back) {
          const dest = (terms.find((t) => t.id === termId) ?? terms.find((t) => t.kind !== "prior"))!;
          const restored = { ...back, id: uid() };
          dest.items.push(restored);
          // Anything in that term that builds on the restored course moves one semester later.
          const sems = terms.filter((t) => t.kind === "fall" || t.kind === "spring");
          const next = sems[sems.indexOf(dest) + 1];
          const codes = [restored.code, ...(restored.alts ?? [])].filter(Boolean).map((c) => norm(c!));
          if (next && codes.length) {
            const dependents = dest.items.filter((i) => i !== restored && predecessorCodes({ id: i.id, code: i.code, alts: i.alts, label: i.title, hours: i.hours, category: i.category }).some((c) => codes.includes(c)));
            dest.items = dest.items.filter((i) => !dependents.includes(i));
            next.items.push(...dependents);
          }
        }
      }
      return { ...next, schedules: prev.schedules.map((x) => (x.id === cur.id ? { ...cur, terms } : x)) };
    });
  }, [programFor]);

  const value: Ctx = { ...saved, profile, hydrated, ai, grades, program, ...derived, active, activeProgram, ...activeDerived, catalog, prereqs, ensurePrereqs, programFor, ensureProgram, editActive, seedFromAnswers, setApChoice, set, update, reset, loadExample };
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore outside provider");
  return c;
}

export function termLabelsFor(profile: Profile, count: number, termLabels: (s: string, n: number) => string[]) {
  return termLabels(profile.startTerm || "Fall 2027", count);
}
