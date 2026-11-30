import { AP_RULES } from "./data/ap";
import { coreOf, hoursOf, isLanguage, norm, CORE_NAMES } from "./core";
import { matchSlot } from "./engine";
import type { ApScore, ProgramPlan, Slot } from "./types";

export const AP_FEE_PER_HOUR = 10;

export type ApDecision = {
  key: string;
  exam: string;
  score: number;
  course: string;
  hours: number;
  verdict: "claim" | "skip" | "later";
  reason: string;
  caution?: string;
  slotLabel?: string;
};

export const AP_EXAMS = Array.from(new Set(AP_RULES.map((r) => r.exam)));

export function rulesFor(s: ApScore) {
  return AP_RULES.filter((r) => r.exam === s.exam && s.score >= r.min && s.score <= r.max);
}

/** Split "ARH 302 or ARH 303" into options. */
function options(entry: string): string[] {
  return entry.split(/\s+or\s+/).map((x) => norm(x));
}

export function apDecisions(scores: ApScore[], program: ProgramPlan, completed: string[] = []): ApDecision[] {
  const slots: Slot[] = program.semesters.flat();
  const taken = new Set<string>();
  const hasFreeElective = slots.some((s) => s.fill === "free-elective");
  const out: ApDecision[] = [];
  for (const s of scores) {
    for (const rule of rulesFor(s)) {
      for (const entry of rule.courses) {
        const opts = options(entry);
        let chosen = opts[0];
        let slot: Slot | undefined;
        for (const o of opts) {
          const m = matchSlot(o, slots, taken);
          if (m) { chosen = o; slot = m; break; }
        }
        const hours = hoursOf(chosen);
        const key = `${s.exam}|${chosen}`;
        const base = { key, exam: s.exam, score: s.score, course: chosen, hours };
        // A rule-level note only applies to the course it names (or to all, when it names none).
        const named = rule.notes?.match(/[A-Z]{1,3}(?: [A-Z])? \d{3}[A-Z]?/g);
        const caution = !rule.notes || !named || named.map(norm).includes(chosen) ? rule.notes : undefined;
        if (completed.map(norm).includes(chosen)) {
          out.push({ ...base, verdict: "skip", reason: `You already completed ${chosen} at UT, so this credit would duplicate it.` });
          continue;
        }
        if (slot) {
          taken.add(slot.id);
          const area = coreOf(chosen);
          const what = slot.code ? `fills ${slot.code} in your degree plan` : area ? `fills a ${CORE_NAMES[area]} core requirement` : isLanguage(chosen) ? "counts toward your foreign language requirement" : `fills "${slot.label}"`;
          const advisedAgainst = /advised not/i.test(caution ?? "");
          out.push({
            ...base,
            verdict: advisedAgainst ? "later" : "claim",
            reason: advisedAgainst ? `It ${what}, but UT advises some students against using AP credit for this course.` : `It ${what}, so you skip a ${hours}-hour course.`,
            caution,
            slotLabel: slot.code ?? slot.label,
          });
        } else if (hasFreeElective) {
          out.push({ ...base, verdict: "later", reason: `${chosen} is not required by this degree. It might count as a free elective, but degrees limit which courses can. Claim it only if an advisor confirms it fits.`, caution });
        } else {
          out.push({ ...base, verdict: "skip", reason: `${chosen} does not count toward this degree. Claiming it would cost $${hours * AP_FEE_PER_HOUR} and add hours you do not need.`, caution });
        }
      }
    }
  }
  return out;
}

export function apSummary(decisions: ApDecision[], choices: Record<string, "claim" | "skip">) {
  const final = decisions.map((d) => ({ ...d, final: choices[d.key] ?? (d.verdict === "claim" ? "claim" : "skip") }));
  const claimHours = final.filter((d) => d.final === "claim").reduce((a, d) => a + d.hours, 0);
  const allHours = decisions.reduce((a, d) => a + d.hours, 0);
  return {
    final,
    claimHours,
    claimCost: claimHours * AP_FEE_PER_HOUR,
    savedVsAll: (allHours - claimHours) * AP_FEE_PER_HOUR,
  };
}
