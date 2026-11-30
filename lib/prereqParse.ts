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
type Group = { any: string[]; same: boolean };
type Block = { groups: Group[]; other: string[]; open: boolean };

const readable = (t: string) => t.replace(/~/g, "credit or registration for ").replace(/([A-Z][A-Z ]{0,4}?)#/g, "$1 ").replace(/^(and|or)\s+/i, "").trim();
const isCondition = (t: string) => /[a-z]{4}/i.test(t) && !/^(with )?a grade of at least|^in each/i.test(t.trim());
const uniq = (a: string[]) => Array.from(new Set(a));

/** One semicolon-separated clause -> required groups. `open` means a non-course alternative (like consent) makes it uncheckable. */
function parseClause(raw: string, allCo: boolean): Block {
  let c = raw.trim().replace(/\.$/, "").replace(/\s*with a grade of at least (a )?[A-F][+-]?( in each)?/gi, "").replace(/^(and|or)\s+/i, "").replace(/[\s,]+$/, "");
  // Mark where same-term courses start, then drop the phrase so its "or" is not read as a choice.
  c = c.replace(/\b(credit (or|and) registration|registration|concurrent enrollment) (for|in)\s+/gi, "~").replace(/\bcredit (for|in)\s+/gi, "");
  // "A and B and credit or registration for C, D, or E": the corequisite part is its own required piece.
  const pieces = c.split(/,?\s+and\s+(?=~)/);
  if (pieces.length > 1) {
    const parts = pieces.map((x) => parseCore(x, allCo));
    return { groups: parts.flatMap((x) => x.groups), other: parts.flatMap((x) => x.other), open: false };
  }
  return parseCore(c, allCo);
}

function parseCore(c: string, allCo: boolean): Block {
  const groups: Group[] = [];
  const other: string[] = [];
  if (!codesIn(c).length) return { groups, other: isCondition(c) ? [readable(c)] : [], open: false };
  const andList = /,\s+and\s+/.test(c) || !/\bor\b/.test(c) || !/,/.test(c);
  if (andList) {
    // "A, B or C, and D" or "A and B or C": each item is required; "or" inside an item gives alternatives.
    let reg = allCo;
    for (const item of c.split(/,\s*(?:and\s+)?|\s+and\s+/)) {
      if (item.includes("~")) reg = true; // "credit or registration for X, and Y" covers Y too
      const alts = item.split(/\s+or\s+/);
      const codes = codesIn(item);
      if (codes.length && alts.some((a) => !codesIn(a).length && isCondition(a))) other.push(readable(item));
      else if (codes.length) groups.push({ any: uniq(codes), same: reg });
      else if (isCondition(item)) other.push(readable(item));
    }
    return { groups, other, open: false };
  }
  // "A and B, or C": alternatives, each possibly needing several courses.
  const same = allCo || c.includes("~");
  const alts = c.split(/,\s*(?:or\s+)?|\s+or\s+/).map((a) => codesIn(a));
  if (alts.some((a) => a.length === 0)) return { groups: [], other: [readable(c)], open: true };
  return { groups: toCnf(alts).map((g) => ({ any: g, same })), other, open: false };
}

/** (a1 and a2) or (b1) ... -> list of "any of" groups that must all hold. */
function toCnf(alts: string[][]): string[][] {
  let cnf: string[][] = [[]];
  for (const alt of alts) cnf = cnf.flatMap((g) => alt.map((code) => [...g, code]));
  return cnf.map(uniq);
}

/** Turns one catalog prerequisite sentence into course groups Pathway can check. */
export function parsePrereq(raw: string | null | undefined): CatalogPrereq {
  if (!raw) return { text: null, groups: [], other: [] };
  const text = raw.replace(/\s+/g, " ").trim();
  const body = text.replace(/^(Pre\/Corequisites?|Prerequisites?|Corequisites?)\s*:\s*/i, "")
    .replace(/\s*\((?:or|formerly)[^)]*\)/gi, ""); // "(or Electrical Engineering 306)" names an old course number
  const allCo = /^Corequisites?:/i.test(text);
  const blocks: Block[] = [];
  const rawClauses = expandSubjects(body).split(/;\s*/).filter((x) => x.trim());
  for (const clause of rawClauses) {
    const b = parseClause(clause, allCo);
    const prev = blocks.at(-1);
    if (/^or\s+/i.test(clause.trim()) && prev) {
      // "...; or ...": either whole clause satisfies it. Distribute so each result is still an "all of these groups" list.
      if (prev.open || b.open || prev.other.length || b.other.length || !prev.groups.length || !b.groups.length) {
        blocks[blocks.length - 1] = { groups: [], other: [readable(`${rawClauses.slice(0, blocks.length).join("; ")}; ${clause}`)], open: true };
        continue;
      }
      const merged = prev.groups.flatMap((g) => b.groups.map((h) => ({ any: uniq([...g.any, ...h.any]), same: g.same && h.same })));
      blocks[blocks.length - 1] = merged.length > 24 ? { groups: [], other: [readable(clause)], open: true } : { groups: merged, other: [], open: false };
      continue;
    }
    blocks.push(b);
  }
  return { text, groups: dedupe(blocks.flatMap((b) => b.groups)), other: blocks.flatMap((b) => b.other).filter(Boolean) };
}

function dedupe(groups: Group[]) {
  const seen = new Set<string>();
  return groups.filter((g) => { const k = g.any.join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** "ECE 319K" -> "ECE X19K", the form the catalog's course search uses. */
export function searchForm(code: string): string {
  return code.replace(/ (\d)(\d\d[A-Z]{0,2})$/, " X$2");
}
