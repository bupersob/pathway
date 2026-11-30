import type { Issue, PlacedSlot, Plan, Profile, ProgramPlan, Slot } from "./types";
import { coreOf, hoursOf, isLanguage, norm } from "./core";
import { LAB_OF, PREREQS, SEQUENCES } from "./data/prereqs";
import { TCCN } from "./data/tccn";

export type Credit = { code: string; source: "ap" | "transfer" | "completed"; note: string };
export type Location = { kind: "semester" | "summer"; index: number };

export function slotCodes(s: Slot): string[] {
  return [s.code, ...(s.alts ?? [])].filter(Boolean).map((c) => norm(c!));
}

/** Find the open slot a credited course fills: exact course first, then core area, then language. */
export function matchSlot(code: string, slots: Slot[], taken: Set<string>): Slot | undefined {
  const c = norm(code);
  const open = slots.filter((s) => !taken.has(s.id));
  const exact = open.find((s) => slotCodes(s).includes(c));
  if (exact) return exact;
  const area = coreOf(c);
  if (area) {
    const ph = open.find((s) => !s.code && s.core === area);
    if (ph) return ph;
  }
  if (isLanguage(c)) return open.find((s) => s.fill === "foreign-language");
  return undefined;
}

export function termLabels(start: string, count: number): string[] {
  const m = start.match(/(Fall|Spring)\s+(\d{4})/i);
  let season = m ? (m[1].toLowerCase() === "fall" ? "Fall" : "Spring") : "Fall";
  let year = m ? Number(m[2]) : 2027;
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(`${season} ${year}`);
    if (season === "Fall") { season = "Spring"; year += 1; } else { season = "Fall"; }
  }
  return out;
}

/** Summer between semester i (a spring) and i+1. Labels follow the term list. */
export function summerLabel(terms: string[], afterIndex: number): string {
  const t = terms[afterIndex] ?? "";
  const y = Number(t.split(" ")[1]);
  return t.startsWith("Spring") ? `Summer ${y}` : `Summer ${y + 1}`;
}

export function transferCredits(tccnCodes: string[]): Credit[] {
  const out: Credit[] = [];
  for (const raw of tccnCodes) {
    const rule = TCCN.find((r) => r.tccn === raw.toUpperCase().replace(/\s+/g, " ").trim());
    if (!rule) continue;
    const first = rule.ut.split(" or ")[0];
    for (const part of first.split(" + ")) {
      if (/\d/.test(part) && !/lab hour/i.test(part)) out.push({ code: norm(part), source: "transfer", note: `${rule.tccn} transfers as ${rule.ut}` });
    }
  }
  return out;
}

export type BuildOptions = { credits: Credit[]; maxLoad: number; firstLoad: number; compact: boolean; moves: Record<string, Location> };

export function buildPlan(program: ProgramPlan, profile: Profile, opts: BuildOptions): Plan {
  const all: Slot[] = program.semesters.flat();
  const taken = new Set<string>();
  const credited: PlacedSlot[] = [];
  const unused: Credit[] = [];
  for (const cr of opts.credits) {
    const slot = matchSlot(cr.code, all, taken);
    if (!slot) { unused.push(cr); continue; }
    taken.add(slot.id);
    credited.push({ ...slot, status: "credited", creditSource: cr.source, creditNote: cr.note });
  }

  let sems: PlacedSlot[][] = program.semesters.map((sem) =>
    sem.filter((s) => !taken.has(s.id)).map((s) => ({ ...s, status: "planned" as const })),
  );

  // Current students: drop finished semesters, carrying anything not yet completed forward.
  const done = profile.status === "current" ? Math.min(profile.semestersDone ?? 0, sems.length - 1) : 0;
  if (done > 0) {
    const carried = sems.slice(0, done).flat();
    sems = sems.slice(done);
    sems[0] = [...carried, ...sems[0]];
  }

  const catalogLoads = program.semesters.map((sem) => sem.reduce((a, s) => a + s.hours, 0)).slice(done);
  if (opts.compact) sems = compact(sems, credited, sems.map((_, i) => Math.min(catalogLoads[i] ?? 15, opts.maxLoad)));

  // A lighter first term (from the readiness estimate) moves core placeholders to the next term.
  if (done === 0 && sems.length > 1) {
    let guard = 0;
    while (load(sems[0]) > opts.firstLoad && guard++ < 6) {
      const k = sems[0].findIndex((s) => !s.code && s.category === "core" && s.core !== "090");
      if (k < 0) break;
      sems[1].push(sems[0].splice(k, 1)[0]);
    }
  }

  const plan: Plan = { programSlug: program.slug, credited, unused, semesters: sems, summers: sems.map(() => []), firstTermLabel: profile.startTerm || "Fall 2027" };
  return applyMoves(plan, opts.moves);
}

function placedBefore(code: string, sems: PlacedSlot[][], index: number, credited: PlacedSlot[]): boolean {
  const c = norm(code);
  if (credited.some((s) => slotCodes(s).includes(c))) return true;
  for (let i = 0; i < index; i++) if (sems[i].some((s) => slotCodes(s).includes(c))) return true;
  return false;
}
function inPlan(code: string, sems: PlacedSlot[][]): boolean {
  const c = norm(code);
  return sems.some((sem) => sem.some((s) => slotCodes(s).includes(c)));
}

/** Requirements a slot must have ahead of it: verified prerequisites plus earlier links in UT's suggested sequences. */
function mustPrecede(slot: Slot): string[][] {
  const codes = slotCodes(slot);
  const groups: string[][] = [];
  for (const p of PREREQS) if (codes.includes(p.course)) groups.push(...p.groups);
  for (const seq of SEQUENCES) {
    const i = seq.findIndex((c) => codes.includes(c));
    if (i > 0) groups.push([seq[i - 1]]);
  }
  return groups;
}

function canSit(slot: Slot, sems: PlacedSlot[][], index: number, credited: PlacedSlot[]): boolean {
  const isCredited = (c: string) => credited.some((s) => slotCodes(s).includes(norm(c)));
  return mustPrecede(slot).every(
    (group) =>
      group.some((c) => isCredited(c) || placedBefore(c, sems, index, credited)) ||
      group.every((c) => !isCredited(c) && !inPlan(c, sems)),
  );
}

const load = (sem: PlacedSlot[]) => sem.reduce((a, s) => a + s.hours, 0);

/** Pull later courses forward into semesters that credit opened up, without breaking order. */
function compact(sems: PlacedSlot[][], credited: PlacedSlot[], targets: number[]): PlacedSlot[][] {
  const out = sems.map((s) => [...s]);
  for (let i = 0; i < out.length; i++) {
    let guard = 0;
    const target = targets[i] ?? 15;
    while (load(out[i]) < target && guard++ < 20) {
      let moved = false;
      for (let j = i + 1; j < out.length && !moved; j++) {
        for (let k = 0; k < out[j].length; k++) {
          const cand = out[j][k];
          const candCode = cand.code ? norm(cand.code) : "";
          // Labs travel with their lecture, never alone.
          if (LAB_OF[candCode]?.some((lec) => inPlan(lec, out))) continue;
          const labIdx = out[j].findIndex((x) => x !== cand && x.code && LAB_OF[norm(x.code)]?.includes(candCode));
          const lab = labIdx >= 0 ? out[j][labIdx] : undefined;
          if (load(out[i]) + cand.hours + (lab?.hours ?? 0) > target + (lab ? 1 : 0)) continue;
          if (!canSit(cand, out, i, credited)) continue;
          if (lab) { out[i].push(lab); out[j].splice(labIdx, 1); if (labIdx < k) k--; }
          // Do not pull a course ahead of something that depends on it being taken first in the same term.
          out[i].push(cand);
          out[j].splice(k, 1);
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
  }
  return out.filter((s) => s.length > 0);
}

export function applyMoves(plan: Plan, moves: Record<string, Location>): Plan {
  const next: Plan = { ...plan, semesters: plan.semesters.map((s) => [...s]), summers: plan.summers.map((s) => [...s]) };
  for (const [id, loc] of Object.entries(moves)) {
    let found: PlacedSlot | undefined;
    for (const list of [...next.semesters, ...next.summers]) {
      const k = list.findIndex((s) => s.id === id);
      if (k >= 0) { found = list.splice(k, 1)[0]; break; }
    }
    if (!found) continue;
    while (next.semesters.length <= loc.index) { next.semesters.push([]); next.summers.push([]); }
    const dest = loc.kind === "semester" ? next.semesters[loc.index] : next.summers[loc.index];
    dest.push({ ...found, status: loc.kind === "summer" ? "summer" : "planned" });
  }
  while (next.semesters.length > 1 && next.semesters[next.semesters.length - 1].length === 0 && next.summers[next.summers.length - 1].length === 0) {
    next.semesters.pop(); next.summers.pop();
  }
  return next;
}

/** Linear order of terms: semester 0, summer 0, semester 1, summer 1, ... */
function position(plan: Plan, slotId: string): number | undefined {
  for (let i = 0; i < plan.semesters.length; i++) {
    if (plan.semesters[i].some((s) => s.id === slotId)) return i * 2;
    if (plan.summers[i]?.some((s) => s.id === slotId)) return i * 2 + 1;
  }
  return undefined;
}
function positionOfCode(plan: Plan, code: string): number | "credited" | undefined {
  const c = norm(code);
  if (plan.credited.some((s) => slotCodes(s).includes(c))) return "credited";
  for (let i = 0; i < plan.semesters.length; i++) {
    if (plan.semesters[i].some((s) => slotCodes(s).includes(c))) return i * 2;
    if (plan.summers[i]?.some((s) => slotCodes(s).includes(c))) return i * 2 + 1;
  }
  return undefined;
}

export function validate(plan: Plan, program: ProgramPlan): Issue[] {
  const issues: Issue[] = [];
  const everything = [...plan.semesters.flat(), ...plan.summers.flat()];
  for (const slot of everything) {
    const here = position(plan, slot.id)!;
    const codes = slotCodes(slot);
    for (const p of PREREQS) {
      if (!codes.includes(p.course)) continue;
      for (const group of p.groups) {
        const pos = group.map((c) => positionOfCode(plan, c)).filter((x) => x !== undefined);
        if (pos.length === 0) continue; // prerequisite not part of this degree plan
        const ok = pos.some((x) => x === "credited" || (x as number) < here);
        if (!ok) issues.push({ level: "error", slotId: slot.id, message: `${slot.code} needs ${group.join(" or ")}${p.grade ? ` (grade of ${p.grade} or better)` : ""} in an earlier term.` });
      }
    }
    for (const seq of SEQUENCES) {
      const i = seq.findIndex((c) => codes.includes(c));
      if (i <= 0) continue;
      const before = positionOfCode(plan, seq[i - 1]);
      if (before === undefined || before === "credited") continue;
      if (before === here) issues.push({ level: "warning", slotId: slot.id, message: `${slot.code} is in the same term as ${seq[i - 1]}. UT's plan puts ${seq[i - 1]} first.` });
      else if (before > here) issues.push({ level: "warning", slotId: slot.id, message: `${slot.code} comes before ${seq[i - 1]}. UT's plan puts ${seq[i - 1]} first.` });
    }
  }
  for (const slot of everything) {
    const lectures = slot.code ? LAB_OF[norm(slot.code)] : undefined;
    if (!lectures) continue;
    const here = position(plan, slot.id);
    const lec = lectures.map((c) => positionOfCode(plan, c)).find((x) => x !== undefined);
    if (lec === undefined || lec === "credited" || lec === here) continue;
    issues.push({ level: "warning", slotId: slot.id, message: `${slot.code} is a lab that UT's plan pairs with ${lectures.join(" or ")} in the same term.` });
  }
  plan.semesters.forEach((sem, i) => {
    const h = load(sem);
    if (h > 18) issues.push({ level: "warning", message: `Term ${i + 1} has ${h} hours. Most students take 15–17; more than 18 is a heavy load.` });
    if (h > 0 && h < 12) issues.push({ level: "info", message: `Term ${i + 1} has ${h} hours. Under 12 hours is part-time, which can affect financial aid and housing.` });
  });
  plan.summers.forEach((sum, i) => {
    const h = load(sum);
    if (h > 14) issues.push({ level: "warning", message: `Summer after term ${i + 1} has ${h} hours, which is more than two full summer sessions usually allow.` });
  });
  const planned = everything.reduce((a, s) => a + s.hours, 0);
  const credit = plan.credited.reduce((a, s) => a + s.hours, 0);
  if (planned + credit < program.totalHours) {
    issues.push({ level: "info", message: `Planned and credited hours add up to ${planned + credit} of ${program.totalHours}. Some credit (for example AP hours above a slot's size) is not counted here; check IDA.` });
  }
  return issues;
}

export function planHours(plan: Plan) {
  const planned = plan.semesters.flat().reduce((a, s) => a + s.hours, 0);
  const summer = plan.summers.flat().reduce((a, s) => a + s.hours, 0);
  const credited = plan.credited.reduce((a, s) => a + s.hours, 0);
  return { planned, summer, credited, total: planned + summer + credited };
}

export function semesterLoad(sem: PlacedSlot[]) { return load(sem); }

export { hoursOf };
