import type { Profile, ProgramPlan } from "./types";
import { norm } from "./core";

export type GradeStat = { t: string; gpa: number; a: number; df: number; n: number };
export type GradeData = { terms: string[]; courses: Record<string, GradeStat> };

export type Readiness = {
  firstLoad: number;
  maxLoad: number;
  notes: string[];
  gateways: { code: string; stat: GradeStat; term: number }[];
};

/** A 4.0-scale GPA from whatever scale the student gave (4.0, 5.0, or 100-point). */
export function gpa4(p: Profile): number | undefined {
  if (p.gpa == null) return undefined;
  const scale = p.gpaScale ?? (p.gpa > 5 ? 100 : p.gpa > 4 ? 5 : 4);
  if (scale === 100) return Math.max(0, Math.min(4, (p.gpa - 60) / 10));
  return Math.min(4, (p.gpa / scale) * 4);
}

const CALC_EXAMS = ["Calculus AB", "Calculus BC"];

export function readiness(p: Profile, program: ProgramPlan, grades?: GradeData): Readiness {
  const notes: string[] = [];
  let firstLoad = 17;
  const work = p.workHours ?? 0;
  if (work >= 20) { firstLoad -= 3; notes.push(`You plan to work about ${work} hours a week, so Pathway keeps your first term lighter.`); }
  else if (work >= 10) { firstLoad -= 1; notes.push(`You plan to work about ${work} hours a week; your first term stays at a moderate load.`); }

  const g = gpa4(p);
  if (g != null && g < 3.0) { firstLoad -= 2; notes.push("Your GPA suggests easing into college coursework, so your first term is lighter. This is a starting suggestion; you can move courses back."); }

  const hasCalc = p.apScores.some((s) => CALC_EXAMS.includes(s.exam) && s.score >= 3);
  const calcHeavy = program.semesters[0]?.some((s) => /^M 408/.test(s.code ?? ""));
  if (calcHeavy && !hasCalc && (p.mathConfidence === "low" || (/pre|algebra|geometry/i.test(p.highestMath ?? "") && !/beyond|linear|multivariable|calculus/i.test(p.highestMath ?? "")))) {
    notes.push("Your plan starts with calculus and you have not taken it yet. Ask your advisor about math placement, and keep your first term light enough that calculus gets your full attention.");
  }
  if (p.mathConfidence === "high" && hasCalc) notes.push("Your calculus background means you can start the math sequence with confidence.");

  const gateways: Readiness["gateways"] = [];
  if (grades) {
    program.semesters.slice(0, 4).forEach((sem, term) => {
      for (const s of sem) {
        if (!s.code) continue;
        const stat = grades.courses[norm(s.code)];
        if (stat && (stat.gpa < 3.0 || stat.df >= 0.08)) gateways.push({ code: norm(s.code), stat, term });
      }
    });
  }
  return { firstLoad: Math.max(12, firstLoad), maxLoad: 17, notes, gateways };
}
