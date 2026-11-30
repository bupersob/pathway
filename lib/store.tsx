"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ChatMessage, Issue, Plan, Profile, ProgramPlan, Status } from "./types";
import { pilotFor } from "./data/plans";
import { apDecisions, apSummary, type ApDecision } from "./ap";
import { buildPlan, transferCredits, validate, type Credit, type Location } from "./engine";
import { readiness, type GradeData, type Readiness } from "./readiness";
import type { Topic } from "./scripted";
import { norm } from "./core";

type Saved = {
  status?: Status;
  profile: Profile;
  messages: ChatMessage[];
  asked: Topic[];
  apChoices: Record<string, "claim" | "skip">;
  moves: Record<string, Location>;
  interviewDone: boolean;
};

const EMPTY_PROFILE: Profile = { apScores: [], transfer: [], completed: [] };
const EMPTY: Saved = { profile: EMPTY_PROFILE, messages: [], asked: [], apChoices: {}, moves: {}, interviewDone: false };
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
    return { ...EMPTY, ...v, profile: { ...EMPTY_PROFILE, ...v.profile } };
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
  const pilot = pilotFor(slug);
  useEffect(() => {
    if (!slug || pilot || remote[slug]) return;
    setRemote((r) => ({ ...r, [slug]: { loading: true } }));
    fetch(`/api/program?slug=${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load this program");
        setRemote((m) => ({ ...m, [slug]: { loading: false, plan: d } }));
      })
      .catch((e) => setRemote((m) => ({ ...m, [slug]: { loading: false, error: (e as Error).message } })));
  }, [slug, pilot, remote]);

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
    ];
    const ready = readiness(profile, p, grades);
    const plan = buildPlan(p, profile, { credits, maxLoad: ready.maxLoad, firstLoad: ready.firstLoad, compact: true, moves: saved.moves });
    return { decisions, ap, credits, ready, plan, issues: validate(plan, p) };
  }, [program.plan, profile, saved.apChoices, saved.moves, grades]);

  const set = useCallback((patch: Partial<Saved>) => setSaved((s) => ({ ...s, ...patch })), []);
  const update = useCallback((fn: (s: Saved) => Saved) => setSaved(fn), []);
  const reset = useCallback(() => setSaved(EMPTY), []);
  const loadExample = useCallback((which: "freshman" | "current") => setSaved(EXAMPLES[which]), []);

  const value: Ctx = { ...saved, profile, hydrated, ai, grades, program, ...derived, set, update, reset, loadExample };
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
