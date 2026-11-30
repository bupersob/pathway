import { AP_EXAMS } from "./ap";
import { PROGRAMS } from "./data/programs";
import { TCCN } from "./data/tccn";
import { norm } from "./core";
import type { ApScore, Profile } from "./types";

export type ProfileUpdates = Partial<{
  majorName: string;
  startTerm: string;
  gpa: number;
  gpaScale: number;
  highestMath: string;
  apScores: ApScore[];
  transfer: string[];
  prior: { code: string; credit: "ib" | "dual" | "transfer" | "cbe" | "other"; note?: string }[];
  completed: string[];
  semestersDone: number;
  workHours: number;
  summers: boolean;
  mathConfidence: "low" | "medium" | "high";
  experience: string;
  goals: string;
  name: string;
}>;

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1);

/** Best catalog program for a free-text major name, or undefined when nothing is close. */
export function matchProgram(text: string): { name: string; slug: string } | undefined {
  const q = text.toLowerCase().trim();
  if (!q) return undefined;
  const alias: Record<string, string> = {
    ece: "Electrical and Computer Engineering (BSECE)", "electrical engineering": "Electrical and Computer Engineering (BSECE)",
    "computer engineering": "Electrical and Computer Engineering (BSECE)", cs: "Computer Science (BSCompSci)",
    "computer science": "Computer Science (BSCompSci)", "mechanical engineering": "Mechanical Engineering (BSME)", me: "Mechanical Engineering (BSME)",
    biology: "Biology, Human Biology (BSBio)", "pre med": "Biology, Human Biology (BSBio)", premed: "Biology, Human Biology (BSBio)",
    economics: "Economics (BA)", econ: "Economics (BA)", finance: "Finance (BBA)",
    psych: "Psychology (BA)", psychology: "Psychology (BA)", nursing: "Nursing (BSN)", math: "Mathematics (BSMath)",
  };
  if (alias[q]) return PROGRAMS.find((p) => p.name === alias[q]);
  const exact = PROGRAMS.find((p) => p.name.toLowerCase() === q);
  if (exact) return exact;
  const qw = words(q);
  let best: { p: (typeof PROGRAMS)[number]; score: number } | undefined;
  for (const p of PROGRAMS) {
    const pw = words(p.name);
    const hits = qw.filter((w) => pw.some((x) => x.startsWith(w) || w.startsWith(x))).length;
    const score = hits / Math.max(qw.length, 1) - pw.length * 0.01;
    if (hits > 0 && (!best || score > best.score)) best = { p, score };
  }
  return best && best.score >= 0.5 ? best.p : undefined;
}

export function cleanUpdates(u: ProfileUpdates): ProfileUpdates {
  const out: ProfileUpdates = {};
  if (u.majorName) out.majorName = String(u.majorName).slice(0, 120);
  if (u.startTerm && /^(fall|spring|summer)\s+20\d\d$/i.test(u.startTerm.trim())) {
    const [s, y] = u.startTerm.trim().split(/\s+/);
    out.startTerm = `${s[0].toUpperCase()}${s.slice(1).toLowerCase()} ${y}`;
  }
  if (typeof u.gpa === "number" && u.gpa > 0 && u.gpa <= 110) out.gpa = Math.round(u.gpa * 100) / 100;
  if (typeof u.gpaScale === "number" && [4, 5, 100].includes(u.gpaScale)) out.gpaScale = u.gpaScale;
  if (u.highestMath) out.highestMath = String(u.highestMath).slice(0, 60);
  if (Array.isArray(u.apScores)) {
    out.apScores = u.apScores
      .map((s) => ({ exam: matchExam(String(s.exam)) ?? "", score: Math.round(Number(s.score)) }))
      .filter((s) => s.exam && s.score >= 1 && s.score <= 5);
  }
  if (Array.isArray(u.transfer)) {
    out.transfer = u.transfer.map((c) => String(c).toUpperCase().replace(/\s+/g, " ").trim()).filter((c) => TCCN.some((r) => r.tccn === c));
  }
  if (Array.isArray(u.prior)) {
    out.prior = u.prior
      .map((x) => ({ code: norm(String(x.code ?? "")), credit: (["ib", "dual", "transfer", "cbe", "other"].includes(x.credit) ? x.credit : "other") as "other", note: x.note ? String(x.note).slice(0, 120) : undefined }))
      .filter((x) => /^[A-Z][A-Z ]{0,5} \d{3}[A-Z]{0,2}$/.test(x.code))
      .slice(0, 40);
  }
  if (Array.isArray(u.completed)) out.completed = u.completed.map((c) => norm(String(c))).filter((c) => /\d{3}/.test(c)).slice(0, 80);
  if (typeof u.semestersDone === "number" && u.semestersDone >= 0 && u.semestersDone <= 10) out.semestersDone = Math.round(u.semestersDone);
  if (typeof u.workHours === "number" && u.workHours >= 0 && u.workHours <= 60) out.workHours = Math.round(u.workHours);
  if (typeof u.summers === "boolean") out.summers = u.summers;
  if (u.mathConfidence && ["low", "medium", "high"].includes(u.mathConfidence)) out.mathConfidence = u.mathConfidence;
  if (u.experience) out.experience = String(u.experience).slice(0, 600);
  if (u.goals) out.goals = String(u.goals).slice(0, 400);
  if (u.name) out.name = String(u.name).slice(0, 60);
  return out;
}

export function matchExam(text: string): string | undefined {
  const t = text.toLowerCase().trim().replace(/^ap\s+/, "").replace(/&/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const alias: Record<string, string> = {
    "calc bc": "Calculus BC", "calculus bc": "Calculus BC", bc: "Calculus BC", "calc ab": "Calculus AB", "calculus ab": "Calculus AB", ab: "Calculus AB",
    "physics c mechanics": "Physics C: Mechanics", "physics c mech": "Physics C: Mechanics", "physics c": "Physics C: Mechanics", "physics c e m": "Physics C: Electricity and Magnetism", "physics c em": "Physics C: Electricity and Magnetism", "e m": "Physics C: Electricity and Magnetism", "physics c mechanics ": "Physics C: Mechanics", "spanish language and culture": "Spanish Language",
    "physics c electricity and magnetism": "Physics C: Electricity and Magnetism", "physics 1": "Physics 1", "physics 2": "Physics 2",
    "lang": "English Language and Composition", "english language": "English Language and Composition", "english lang": "English Language and Composition",
    "lit": "English Literature and Composition", "english literature": "English Literature and Composition", "english lit": "English Literature and Composition",
    apush: "United States History", "us history": "United States History", "u s history": "United States History", "world history": "World History (Modern)", world: "World History (Modern)",
    euro: "European History", "european history": "European History", gov: "U.S. Government and Politics", "us government": "U.S. Government and Politics", "u s government": "U.S. Government and Politics", "us gov": "U.S. Government and Politics",
    macro: "Macroeconomics", macroeconomics: "Macroeconomics", micro: "Microeconomics", microeconomics: "Microeconomics", stats: "Statistics", statistics: "Statistics",
    csa: "Computer Science A", "cs a": "Computer Science A", "computer science a": "Computer Science A", csp: "Computer Science Principles", "computer science principles": "Computer Science Principles",
    chem: "Chemistry", chemistry: "Chemistry", bio: "Biology", biology: "Biology", psych: "Psychology", psychology: "Psychology", apes: "Environmental Science", "environmental science": "Environmental Science",
    "human geography": "Human Geography", "human geo": "Human Geography", spanish: "Spanish Language", "spanish language": "Spanish Language", "spanish lit": "Spanish Literature", precalc: "Precalculus", precalculus: "Precalculus",
    "art history": "Art History", "music theory": "Music Theory", french: "French Language", german: "German Language", latin: "Latin", chinese: "Chinese Language and Culture", japanese: "Japanese Language and Culture", italian: "Italian Language",
  };
  if (alias[t]) return alias[t];
  const flat = (e: string) => e.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  return AP_EXAMS.find((e) => flat(e) === t) ?? AP_EXAMS.find((e) => flat(e).includes(t) && t.length > 3);
}

export function mergeProfile(p: Profile, u: ProfileUpdates): Profile {
  const next: Profile = { ...p };
  if (u.majorName) {
    const m = matchProgram(u.majorName);
    if (m) { next.majorName = m.name; next.majorSlug = m.slug; }
  }
  if (u.startTerm) next.startTerm = u.startTerm;
  if (u.gpa != null) next.gpa = u.gpa;
  if (u.gpaScale != null) next.gpaScale = u.gpaScale;
  if (u.highestMath) next.highestMath = u.highestMath;
  if (u.apScores?.length) {
    const map = new Map(p.apScores.map((s) => [s.exam, s.score]));
    for (const s of u.apScores) map.set(s.exam, s.score);
    next.apScores = Array.from(map, ([exam, score]) => ({ exam, score }));
  }
  if (u.transfer?.length) next.transfer = Array.from(new Set([...p.transfer, ...u.transfer]));
  if (u.prior?.length) {
    const map = new Map((p.prior ?? []).map((x) => [x.code, x]));
    for (const x of u.prior) map.set(x.code, x);
    next.prior = Array.from(map.values());
  }
  if (u.completed?.length) next.completed = Array.from(new Set([...p.completed, ...u.completed]));
  if (u.semestersDone != null) next.semestersDone = u.semestersDone;
  if (u.workHours != null) next.workHours = u.workHours;
  if (u.summers != null) next.summers = u.summers;
  if (u.mathConfidence) next.mathConfidence = u.mathConfidence;
  if (u.experience) next.experience = [p.experience, u.experience].filter(Boolean).join(" ").slice(0, 800);
  if (u.goals) next.goals = u.goals;
  if (u.name) next.name = u.name;
  return next;
}
