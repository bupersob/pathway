import { TCCN } from "./data/tccn";
import { coreOf, norm } from "./core";
import { slotCodes } from "./engine";
import type { PlacedSlot, Plan, TccnRule } from "./types";

export type SummerOption = { slot: PlacedSlot; term: number; rules: TccnRule[]; via: "course" | "core" };

function utParts(rule: TccnRule): string[] {
  return rule.ut.split(/\s+or\s+|\s+\+\s+/).map((p) => norm(p)).filter((p) => /\d/.test(p));
}

/** Community college courses (Texas Common Course Numbering) that could cover open slots in the plan. */
export function summerOptions(plan: Plan): SummerOption[] {
  const out: SummerOption[] = [];
  plan.semesters.forEach((sem, term) => {
    for (const slot of sem) {
      const codes = slotCodes(slot);
      if (codes.length) {
        const rules = TCCN.filter((r) => utParts(r).some((p) => codes.includes(p)));
        if (rules.length) out.push({ slot, term, rules, via: "course" });
      } else if (slot.core && slot.core !== "090") {
        const rules = TCCN.filter((r) => utParts(r).some((p) => coreOf(p) === slot.core) && !r.ut.includes("+"));
        if (rules.length) out.push({ slot, term, rules, via: "core" });
      }
    }
  });
  return out;
}

export const SUMMER_RULES = [
  "Courses with a grade below C- do not transfer to UT.",
  "Check each course in UT's Automated Transfer Equivalency (ATE) system before you enroll; ATE shows the exact credit UT will post.",
  "Send an official transcript to the UT Office of Admissions after the course ends.",
  "Some degrees require certain courses in residence at UT (for example ECO 420K, 320L, and 329 for economics majors). Pathway never suggests those for transfer.",
];
