import { SUBJECTS } from "./data/subjects";

export type CatalogPrereq = {
  /** The catalog's own sentence, shown to the student verbatim. */
  text: string | null;
  /** Course groups: every group must be satisfied by any one code in `any`. `same` means the same term is allowed. */
  groups: { any: string[]; same: boolean }[];
  /** Conditions Pathway cannot check, such as "upper-division standing" or "consent of instructor". */
  other: string[];
};

const NUM = /^[\dX]\d{2}[A-Z]{0,2}$/;

/** Rewrites "Mathematics 408D, 408L" as "M 408D, M 408L" so course codes are explicit. */
function expandSubjects(text: string): string {
  let out = text.replace(/ /g, " ");
  for (const [name, code] of SUBJECTS) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${esc}(?= [\\dX]\\d{2})`, "g"), `@@${code.replace(/ /g, "_")}`);
  }
  // Carry the last subject forward to bare numbers: "@@M 408D, 408L, or 408S".
  const tokens = out.split(/(\s+|,|;)/);
  let subj: string | undefined;
  const rebuilt: string[] = [];
  for (const t of tokens) {
    if (t.startsWith("@@")) { subj = t.slice(2).replace(/_/g, " "); continue; }
    const clean = t.replace(/[().]+$/g, "").replace(/^\(/, "");
    if (subj && NUM.test(clean)) { rebuilt.push(t.replace(clean, `${subj}#${clean}`)); continue; }
    rebuilt.push(t);
  }
  return rebuilt.join("").replace(/\s+/g, " ");
}

const codeRe = /([A-Z][A-Z ]{0,4}?)#([\dX]\d{2}[A-Z]{0,2})/g;
const codesIn = (s: string) => Array.from(s.matchAll(codeRe), (m) => `${m[1].trim()} ${m[2]}`);

/** Turns one catalog prerequisite sentence into course groups Pathway can check. */
export function parsePrereq(raw: string | null | undefined): CatalogPrereq {
  if (!raw) return { text: null, groups: [], other: [] };
  const text = raw.replace(/\s+/g, " ").trim();
  const body = text.replace(/^(Pre\/Corequisites?|Prerequisites?|Corequisites?)\s*:\s*/i, "");
  const allCo = /^Corequisites?:/i.test(text);
  const expanded = expandSubjects(body);
  const groups: { any: string[]; same: boolean }[] = [];
  const other: string[] = [];
  const readable = (t: string) => t.replace(/~/g, "credit or registration for ").replace(/([A-Z][A-Z ]{0,4}?)#/g, "$1 ").replace(/^and\s+/i, "").trim();
  const isCondition = (t: string) => /[a-z]{4}/i.test(t) && !/^(with )?a grade of at least|^in each/i.test(t.trim());
  for (const clause of expanded.split(/;\s*/)) {
    let c = clause.trim().replace(/\.$/, "").replace(/\s*with a grade of at least [A-F][+-]?( in each)?/gi, "").replace(/^(and|or)\s+/i, "");
    if (!c) continue;
    // Mark the courses that may be taken in the same term, then drop the phrase so its "or" is not read as a choice.
    c = c.replace(/\b(credit (or|and) registration|registration|concurrent enrollment) (for|in)\s+/gi, "~").replace(/\bcredit (for|in)\s+/gi, "");
    const same = allCo || c.includes("~");
    const sameIn = (t: string) => allCo || t.includes("~");
    if (!codesIn(c).length) { if (isCondition(c)) other.push(readable(c)); continue; }
    const andList = /,\s+and\s+/.test(c) || !/\bor\b/.test(c);
    if (andList) {
      // "A, B or C, and D": every comma item is required; "or" inside an item gives alternatives.
      for (const item of c.split(/,\s*(?:and\s+)?|\s+and\s+/)) {
        const codes = codesIn(item);
        if (codes.length) groups.push({ any: codes, same: sameIn(item) });
        else if (isCondition(item)) other.push(readable(item));
      }
      continue;
    }
    // "A and B, or C": alternatives, each possibly needing several courses. Rewrite as required groups.
    const alts = c.split(/,\s*(?:or\s+)?|\s+or\s+/).map((a) => codesIn(a));
    if (alts.some((a) => a.length === 0)) { other.push(readable(c)); continue; } // "or consent of instructor" makes it unenforceable
    let cnf: string[][] = [[]];
    for (const alt of alts) cnf = cnf.flatMap((g) => alt.map((code) => [...g, code]));
    if (cnf.length > 16) { other.push(readable(c)); continue; }
    for (const g of cnf) groups.push({ any: Array.from(new Set(g)), same });
  }
  return { text, groups: dedupe(groups), other: other.filter(Boolean) };
}

function dedupe(groups: { any: string[]; same: boolean }[]) {
  const seen = new Set<string>();
  return groups.filter((g) => { const k = g.any.join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** "ECE 319K" -> "ECE X19K", the form the catalog's course search uses. */
export function searchForm(code: string): string {
  return code.replace(/ (\d)(\d\d[A-Z]{0,2})$/, " X$2");
}
