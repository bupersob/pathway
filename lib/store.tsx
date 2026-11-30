"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ChatMessage, Issue, Plan, Profile, ProgramPlan, Status } from "./types";
import { pilotFor } from "./data/plans";
import { apDecisions, apSummary, type ApDecision } from "./ap";
import { buildPlan, transferCredits, validate, type Credit, type Location } from "./engine";
import { readiness, type GradeData, type Readiness } from "./readiness";
import type { Topic } from "./scripted";
import { coreOf, hoursOf, isLanguage, norm } from "./core";
import { audit, scheduleToPlan, seedSchedule, uid, type CatalogCourse, type Item, type Schedule } from "./schedule";
import { PILOT_PLANS } from "./data/plans";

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

const StoreCtx = createContext<Ctx | null>(null);

function readSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw) as Saved;
    if (!v || typeof v !== "object") return EMPTY;
    return { ...EMPTY, ...v, profile: { ...EMPTY_PROFILE, ...(v.profile ?? {}) }, schedules: Array.isArray(v.schedules) ? v.schedules : [], asked: Array.isArray(v.asked) ? v.asked : [], messages: Array.isArray(v.messages) ? v.messages : [] };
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
      if (r[sl]) return r;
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
      ...profile.completed.map((c) => ({ code: norm(c), source: "completed" as const, note: "Completed at UT" })),
      ...ap.final.filter((d) => d.final === "claim").map((d) => ({ code: d.course, source: "ap" as const, note: `AP ${d.exam}: ${d.score}` })),
      ...transferCredits(profile.transfer),
      ...(profile.prior ?? []).map((c) => ({ code: norm(c.code), source: "transfer" as const, note: c.note ?? `${c.credit === "ib" ? "IB" : c.credit === "cbe" ? "Credit by exam" : c.credit === "dual" ? "Dual credit" : "College credit"}: ${norm(c.code)}` })),
    ];
    const ready = readiness(profile, p, grades);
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
    if (grades) for (const [code, v] of Object.entries(grades.courses)) map.set(code, { code, title: v.t, gpa: v.gpa });
    for (const p of PILOT_PLANS) for (const sl of p.semesters.flat()) if (sl.code) map.set(norm(sl.code), { code: norm(sl.code), title: sl.label, gpa: map.get(norm(sl.code))?.gpa });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [grades]);

  const activeDerived = useMemo(() => {
    if (!active || !activeProgram.plan) return { activeIssues: [] as Issue[], activeAudit: undefined };
    return { activeIssues: validate(scheduleToPlan(active), activeProgram.plan), activeAudit: audit(active, activeProgram.plan) };
  }, [active, activeProgram.plan]);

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
    setSaved((prev) => ({ ...prev, schedules: [...prev.schedules, sch], activeId: sch.id }));
    return sch.id;
  }, [derived.plan, program.plan, profile]);

  const setApChoice = useCallback((d: ApDecision, choice: "claim" | "skip") => {
    setSaved((prev) => {
      const next = { ...prev, apChoices: { ...prev.apChoices, [d.key]: choice } };
      const cur = prev.schedules.find((x) => x.id === prev.activeId) ?? prev.schedules[0];
      const prog = cur ? programFor(cur.programSlug).plan : undefined;
      if (!cur || !prog) return next;
      const terms = cur.terms.map((t) => ({ ...t, items: [...t.items] }));
      const prior = terms.find((t) => t.kind === "prior")!;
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
        if (back) (terms.find((t) => t.id === termId) ?? terms.find((t) => t.kind !== "prior"))!.items.push({ ...back, id: uid() });
      }
      return { ...next, schedules: prev.schedules.map((x) => (x.id === cur.id ? { ...cur, terms } : x)) };
    });
  }, [programFor]);

  const value: Ctx = { ...saved, profile, hydrated, ai, grades, program, ...derived, active, activeProgram, ...activeDerived, catalog, programFor, ensureProgram, editActive, seedFromAnswers, setApChoice, set, update, reset, loadExample };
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
