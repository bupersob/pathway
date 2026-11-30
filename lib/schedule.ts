import type { CoreArea, Plan, PlacedSlot, Profile, ProgramPlan, Slot } from "./types";
import { coreOf, hoursOf, isLanguage, norm, upperDivision } from "./core";
import { slotCodes, termLabels, startTermOf } from "./engine";

export type ItemStatus = "planned" | "progress" | "taken";
export type CreditKind = "ap" | "ib" | "dual" | "transfer" | "cbe" | "ut" | "other";

export type Item = {
  id: string;
  code?: string;
  title: string;
  hours: number;
  category: Slot["category"];
  core?: CoreArea;
  fill?: Slot["fill"];
  alts?: string[];
  /** The degree-plan requirement this item satisfies (slot id from the program plan). */
  slotId?: string;
  /** Label of that requirement, shown once a placeholder is replaced by a specific course. */
  req?: string;
  status: ItemStatus;
  credit?: CreditKind;
  note?: string;
  /** For AP items: the slot they replaced and the term it came from, so un-claiming restores it. */
  restore?: { item: Item; termId: string };
  apKey?: string;
};

export type Term = { id: string; label: string; kind: "prior" | "fall" | "spring" | "summer"; items: Item[] };

export type Schedule = {
  id: string;
  name: string;
  programSlug: string;
  programName: string;
  terms: Term[];
  createdAt: number;
  origin: "ai" | "blank" | "branch" | "copy" | "import";
};

export const uid = () => Math.random().toString(36).slice(2, 10);

export const CREDIT_LABEL: Record<CreditKind, string> = {
  ap: "AP", ib: "IB", dual: "Dual credit", transfer: "Transfer", cbe: "Credit by exam", ut: "Taken at UT", other: "Other credit",
};

function itemFromSlot(s: PlacedSlot | Slot, status: ItemStatus = "planned"): Item {
  const p = s as PlacedSlot;
  const credit: CreditKind | undefined = p.status === "credited" ? (p.creditKind ?? (p.creditSource === "ap" ? "ap" : p.creditSource === "transfer" ? "transfer" : "ut")) : undefined;
  const filledBy = credit && p.creditCode && (!s.code || norm(p.creditCode) !== norm(s.code)) ? p.creditCode : undefined;
  return {
    id: uid(), code: filledBy ?? s.code, title: filledBy ? p.creditNote ?? s.label : s.label, hours: s.hours, category: s.category, core: s.core, fill: s.fill, alts: s.alts,
    slotId: s.id, req: filledBy ? s.label : undefined, status: credit ? "taken" : status, credit, note: p.creditNote,
  };
}

/** Term rows for a schedule: credit before UT, then fall, spring, and summer for each year. */
export function makeTerms(start: string, semesters: number): Term[] {
  const labels = termLabels(start, semesters);
  const terms: Term[] = [{ id: "prior", label: "Credit before UT", kind: "prior", items: [] }];
  labels.forEach((l) => {
    terms.push({ id: uid(), label: l, kind: l.startsWith("Fall") ? "fall" : "spring", items: [] });
    if (l.startsWith("Spring")) terms.push({ id: uid(), label: `Summer ${l.split(" ")[1]}`, kind: "summer", items: [] });
  });
  return terms;
}

/** Turns the rule engine's plan into an editable schedule: the AI starting place. */
export function seedSchedule(plan: Plan, program: ProgramPlan, profile: Profile, name: string, origin: Schedule["origin"] = "ai"): Schedule {
  const done = profile.status === "current" ? profile.semestersDone ?? 0 : 0;
  const allLabels = termLabels(startTermOf(profile), done + plan.semesters.length);
  const labels = allLabels.slice(done);
  const terms: Term[] = [{ id: "prior", label: "Credit before UT", kind: "prior", items: [] }];
  for (const c of plan.credited) terms[0].items.push(itemFromSlot(c));
  for (const u of plan.unused) {
    terms[0].items.push({ id: uid(), code: u.code, title: u.note.split(". ")[0], hours: hoursOf(u.code), category: "elective", status: "taken", credit: (u as { kind?: CreditKind }).kind ?? (u.source === "ap" ? "ap" : u.source === "transfer" ? "transfer" : "ut"), note: `${u.note}. Pathway found no requirement in this degree that it fills, and no free elective room left. Ask your advisor whether it can count.` });
  }
  labels.forEach((l, i) => {
    terms.push({ id: uid(), label: l, kind: l.startsWith("Fall") ? "fall" : "spring", items: plan.semesters[i].map((s) => itemFromSlot(s)) });
    if (l.startsWith("Spring")) terms.push({ id: uid(), label: `Summer ${l.split(" ")[1]}`, kind: "summer", items: (plan.summers[i] ?? []).map((s) => itemFromSlot(s)) });
  });
  return { id: uid(), name, programSlug: program.slug, programName: program.name, terms, createdAt: Date.now(), origin };
}

export function blankSchedule(program: ProgramPlan, profile: Profile, name: string): Schedule {
  return { id: uid(), name, programSlug: program.slug, programName: program.name, terms: makeTerms(startTermOf(profile), 8), createdAt: Date.now(), origin: "blank" };
}

export function termHours(t: Term) { return t.items.reduce((a, i) => a + i.hours, 0); }

export function itemCodes(i: Item): string[] {
  return [i.code, ...(i.alts ?? [])].filter(Boolean).map((c) => norm(c!));
}

/** Adapter so the rule engine's validate() can check an edited schedule. */
export function scheduleToPlan(s: Schedule): Plan {
  const credited: PlacedSlot[] = [];
  const semesters: PlacedSlot[][] = [];
  const summers: PlacedSlot[][] = [];
  const labels: string[] = [];
  const toSlot = (i: Item, status: PlacedSlot["status"]): PlacedSlot => ({
    id: i.id, code: i.code, alts: i.alts, label: i.title, hours: i.hours, category: i.category, core: i.core, fill: i.fill, status, done: i.status === "taken",
  });
  for (const t of s.terms) {
    if (t.kind === "prior") { t.items.forEach((i) => credited.push(toSlot(i, "credited"))); continue; }
    if (t.kind === "summer") {
      if (semesters.length === 0) { t.items.forEach((i) => credited.push(toSlot(i, "credited"))); continue; }
      summers[semesters.length - 1] = t.items.map((i) => toSlot(i, "summer"));
      continue;
    }
    semesters.push(t.items.map((i) => toSlot(i, "planned")));
    labels.push(t.label);
    summers[semesters.length - 1] = summers[semesters.length - 1] ?? [];
  }
  return { programSlug: s.programSlug, credited, unused: [], semesters, summers, firstTermLabel: s.terms.find((t) => t.kind !== "prior")?.label ?? "", labels };
}

export type ReqStatus = "done" | "planned" | "choose" | "missing";
export type ReqRow = { slot: Slot; status: ReqStatus; item?: Item; term?: string };

/** Degree audit: which of the program's requirements this schedule covers. */
export function audit(s: Schedule, program: ProgramPlan): { rows: ReqRow[]; hours: { total: number; done: number; planned: number; required: number } } {
  const located: { item: Item; term: Term }[] = s.terms.flatMap((t) => t.items.map((item) => ({ item, term: t })));
  const used = new Set<string>();
  const rows: ReqRow[] = [];
  const slots = program.semesters.flat();
  const statusOf = (x: { item: Item; term: Term }): ReqStatus =>
    x.term.kind === "prior" || x.item.status === "taken" ? "done" : !x.item.code ? "choose" : "planned";
  // Pass 1: items that carry the slot id.
  const bySlot = new Map<string, { item: Item; term: Term }>();
  for (const x of located) if (x.item.slotId && !bySlot.has(x.item.slotId)) { bySlot.set(x.item.slotId, x); used.add(x.item.id); }
  for (const slot of slots) {
    let hit = bySlot.get(slot.id);
    if (!hit) {
      const codes = slotCodes(slot);
      hit = located.find((x) => !used.has(x.item.id) && (
        (codes.length && itemCodes(x.item).some((c) => codes.includes(c))) ||
        (!slot.code && slot.core && x.item.code && coreOf(x.item.code) === slot.core) ||
        (!slot.code && slot.fill === "foreign-language" && x.item.code && isLanguage(x.item.code))
      ));
      if (hit) used.add(hit.item.id);
    }
    rows.push(hit ? { slot, status: statusOf(hit), item: hit.item, term: hit.term.label } : { slot, status: "missing" });
  }
  const total = located.reduce((a, x) => a + x.item.hours, 0);
  const done = located.filter((x) => x.term.kind === "prior" || x.item.status === "taken").reduce((a, x) => a + x.item.hours, 0);
  return { rows, hours: { total, done, planned: total - done, required: program.totalHours } };
}

export type CatalogCourse = { code: string; title: string; gpa?: number };

/** Courses that could fill a requirement placeholder, from the course catalog. */
export function optionsFor(item: Item | Slot, catalog: CatalogCourse[]): { hint: string; list: CatalogCourse[] } {
  const label = "title" in item ? (item as Item).req ?? (item as Item).title : (item as Slot).label;
  const alts = [((item as Item).code), ...(item.alts ?? [])].filter(Boolean).map((c) => norm(c!));
  if (alts.length > 1) return { hint: "Any of these courses satisfies this requirement.", list: alts.map((c) => catalog.find((x) => x.code === c) ?? { code: c, title: "" }) };
  const core = item.core;
  if (core === "090") return { hint: "Every first-year student takes one Signature Course. Topics change each semester; pick one in the course schedule.", list: ["UGS 302", "UGS 303"].map((c) => catalog.find((x) => x.code === c) ?? { code: c, title: "First-Year Signature Course" }) };
  if (core && !item.code) {
    const list = catalog.filter((c) => coreOf(c.code) === core);
    return { hint: "Common courses for this core area. UT's core list has many more; search the catalog or ask the AI.", list };
  }
  const m = label.match(/Upper-division ([A-Z]{1,4}(?: [A-Z])?(?:\/[A-Z]{1,4})*)(?![a-z])/);
  if (m) {
    const prefixes = m[1].split("/").map((p) => p.trim());
    const list = catalog.filter((c) => prefixes.some((p) => c.code.startsWith(p + " ")) && upperDivision(c.code));
    return { hint: `Upper-division ${prefixes.join(", ")} courses taught recently at UT.`, list };
  }
  if (item.fill === "foreign-language" || /language/i.test(label)) {
    return { hint: "Lower-division language courses. Placement and AP scores decide where you start.", list: catalog.filter((c) => isLanguage(c.code) && !upperDivision(c.code)) };
  }
  if (/component: math|advanced math/i.test(label)) {
    return { hint: "Advanced math options. Your technical area decides which one counts; check the ECE technical component packet.", list: catalog.filter((c) => (c.code.startsWith("M ") && upperDivision(c.code) && hoursOf(c.code) >= 3) || c.code === "M 427L") };
  }
  if (/advanced technical|technical component|senior design/i.test(label)) {
    return { hint: "Upper-division ECE courses. Your technical area decides which ones count; check the ECE technical component packet.", list: catalog.filter((c) => c.code.startsWith("ECE ") && upperDivision(c.code) && hoursOf(c.code) >= 3) };
  }
  if (/career gateway/i.test(label)) return { hint: "Upper-division engineering courses. M E keeps the approved list.", list: catalog.filter((c) => /^(M E|E M|ECE|ASE|BME) /.test(c.code) && upperDivision(c.code)) };
  if (/math or (natural )?science|basic science/i.test(label)) return { hint: "Math and science courses.", list: catalog.filter((c) => /^(M|PHY|CH|BIO|SDS|GEO|AST) /.test(c.code)) };
  return { hint: "Any course can go here. Search the catalog.", list: [] };
}
