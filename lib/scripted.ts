import { matchExam, matchProgram, type ProfileUpdates } from "./profileUpdates";
import { TCCN } from "./data/tccn";
import { norm } from "./core";
import type { Profile, Status } from "./types";

export type Topic = "major" | "start" | "gpa" | "math" | "ap" | "transfer" | "completed" | "work" | "summers" | "experience";

export const TOPICS: Record<Status, Topic[]> = {
  incoming: ["major", "start", "gpa", "math", "ap", "transfer", "work", "summers", "experience"],
  current: ["major", "start", "completed", "gpa", "ap", "transfer", "work", "summers", "experience"],
};

export const TOPIC_LABEL: Record<Topic, string> = {
  major: "Intended major",
  start: "First semester at UT",
  gpa: "GPA",
  math: "Math background",
  ap: "AP scores",
  transfer: "Dual credit, IB, and other college credit",
  completed: "UT courses completed",
  work: "Work hours",
  summers: "Summer classes",
  experience: "Experience and goals",
};

export function topicDone(t: Topic, p: Profile, asked: Set<Topic>): boolean {
  switch (t) {
    case "major": return Boolean(p.majorSlug);
    case "start": return Boolean(p.startTerm);
    case "gpa": return p.gpa != null || asked.has("gpa");
    case "math": return Boolean(p.highestMath || p.mathConfidence);
    case "ap": return p.apScores.length > 0 || asked.has("ap");
    case "transfer": return p.transfer.length > 0 || (p.prior?.length ?? 0) > 0 || asked.has("transfer");
    case "completed": return p.semestersDone != null;
    case "work": return p.workHours != null;
    case "summers": return p.summers != null;
    case "experience": return Boolean(p.experience) || asked.has("experience");
  }
}

export function nextTopic(status: Status, p: Profile, asked: Set<Topic>): Topic | undefined {
  return TOPICS[status].find((t) => !topicDone(t, p, asked));
}

export function questionFor(t: Topic, status: Status, p: Profile): string {
  switch (t) {
    case "major": return status === "incoming" ? "What do you plan to major in? You can pick from the list or just type it." : "What is your major, or the one you are thinking of switching to?";
    case "start": return status === "incoming" ? "Which semester do you start at UT?" : "Which semester was your first one at UT?";
    case "gpa": return status === "incoming" ? "What is your high school GPA, and on what scale (4.0, 5.0, or 100)? You can skip this." : "What is your UT GPA so far? You can skip this.";
    case "math": return "What is the highest math class you have finished, and how comfortable do you feel with math?";
    case "ap": return "Which AP exams have you taken, and what did you score? For example: Calculus BC 5, Physics C: Mechanics 4. Say \"none\" if you have not taken any.";
    case "transfer": return "Have you earned any other college credit: dual credit, community college, IB, or courses at another university? List them with their course numbers (like MATH 2305 or HIST 1301), or the UT course they count as. Say \"none\" if not.";
    case "completed": return `How many semesters have you finished at UT? Then tick the courses from your ${p.majorName ?? "degree"} plan that you have already passed.`;
    case "work": return "About how many hours a week will you work during the semester? Zero is a fine answer.";
    case "summers": return "Are you open to taking classes over the summer, at UT or a community college?";
    case "experience": return "Last one. Tell me about anything you have done outside class that relates to your major, like clubs, projects, jobs, or research, and what you hope to do after college.";
  }
}

const num = (s: string) => { const m = s.match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : undefined; };
const none = (s: string) => /^(no|none|nope|n\/a|skip|not yet|nothing|0)\b/i.test(s.trim());

export function parseApText(s: string): ProfileUpdates["apScores"] {
  const out: { exam: string; score: number }[] = [];
  for (const part of s.split(/[,;\n]|\band\b/i)) {
    const m = part.match(/(.+?)[\s:=-]+([1-5])\s*$/);
    if (!m) continue;
    const exam = matchExam(m[1]);
    if (exam) out.push({ exam, score: Number(m[2]) });
  }
  return out;
}

export function parseTransferText(s: string): string[] {
  const found = s.toUpperCase().match(/\b[A-Z]{4}\s?\d{4}\b/g) ?? [];
  return found.map((c) => c.replace(/([A-Z]{4})\s?(\d{4})/, "$1 $2")).filter((c) => TCCN.some((r) => r.tccn === c));
}

/** Rule-based reading of a typed answer, used when no AI key is configured. */
export function parseAnswer(t: Topic, text: string): { updates: ProfileUpdates; understood: boolean } {
  const s = text.trim();
  switch (t) {
    case "major": {
      const m = matchProgram(s);
      return { updates: m ? { majorName: m.name } : {}, understood: Boolean(m) };
    }
    case "start": {
      const m = s.match(/(fall|spring|summer)\s*'?(\d{2,4})/i);
      if (!m) return { updates: {}, understood: false };
      const y = m[2].length === 2 ? `20${m[2]}` : m[2];
      return { updates: { startTerm: `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${y}` }, understood: true };
    }
    case "gpa": {
      if (none(s)) return { updates: {}, understood: true };
      const g = num(s);
      if (g == null) return { updates: {}, understood: false };
      const scaleM = s.match(/(?:out of|\/|on a)\s*(\d+(?:\.0)?)/i);
      const scale = scaleM ? Number(scaleM[1]) : g > 5 ? 100 : g > 4 ? 5 : 4;
      return { updates: { gpa: g, gpaScale: [4, 5, 100].includes(scale) ? scale : undefined }, understood: true };
    }
    case "math": {
      const conf = /not (very )?comfortable|struggle|weak|hate|bad at|low/i.test(s) ? "low" : /very|love|strong|confident|great|good|high/i.test(s) ? "high" : "medium";
      return { updates: { highestMath: s.slice(0, 60), mathConfidence: conf }, understood: s.length > 1 };
    }
    case "ap": {
      if (none(s)) return { updates: {}, understood: true };
      const ap = parseApText(s) ?? [];
      return { updates: { apScores: ap }, understood: ap.length > 0 };
    }
    case "transfer": {
      if (none(s)) return { updates: {}, understood: true };
      const tr = parseTransferText(s);
      const rest = s.toUpperCase().replace(/\b[A-Z]{4}\s?\d{4}\b/g, " ");
      const ut = (rest.match(/\b(?:[A-Z]{1,3} [A-Z]|[A-Z]{1,3})\s?\d{3}[A-Z]{0,2}\b/g) ?? []).map(norm);
      const credit = /\bib\b/i.test(s) ? "ib" : /dual/i.test(s) ? "dual" : "transfer";
      return { updates: { transfer: tr, prior: ut.map((code) => ({ code, credit })) as ProfileUpdates["prior"] }, understood: tr.length + ut.length > 0 };
    }
    case "completed": {
      const n = num(s);
      const codes = (s.toUpperCase().match(/\b[A-Z]{1,3}(?: [A-Z])?\s?\d{3}[A-Z]?\b/g) ?? []).map(norm);
      return { updates: { semestersDone: n != null && n <= 10 ? n : undefined, completed: codes }, understood: n != null };
    }
    case "work": {
      if (none(s)) return { updates: { workHours: 0 }, understood: true };
      const n = num(s);
      return { updates: n != null ? { workHours: n } : {}, understood: n != null };
    }
    case "summers": {
      const yes = /\b(yes|yeah|yep|sure|open|ok|okay|maybe|probably)\b/i.test(s);
      const no = /\b(no|nope|not|never)\b/i.test(s);
      if (!yes && !no) return { updates: {}, understood: false };
      return { updates: { summers: yes && !/^no/i.test(s.trim()) }, understood: true };
    }
    case "experience":
      return { updates: none(s) ? {} : { experience: s.slice(0, 600) }, understood: true };
  }
}
