import "server-only";
import * as cheerio from "cheerio";
import type { CoreArea, ProgramPlan, Slot } from "../types";
import { coreOf, norm } from "../core";

const CODE_RE = /^(?:or\s+)?([A-Z][A-Z]{0,3}(?:\s[A-Z]{1,2})?)\s+([X\d]\d{2}[A-Z]{0,2})\b/;

function clean(s: string) {
  return s.replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

function fixX(code: string, hours: number): string {
  return code.replace(/ X(\d\d)/, (_, rest) => ` ${Math.max(1, Math.min(9, hours))}${rest}`);
}

function placeholder(label: string, hours: number, i: number): Slot {
  const areaM = label.match(/\((0[1-9]0|093)\)/);
  const area = areaM?.[1] as CoreArea | undefined;
  const base = { id: `r-ph-${i}`, label: label.replace(/^Hours chosen from:\s*/i, ""), hours };
  if (area) return { ...base, category: "core", core: area };
  if (/free elective/i.test(label)) return { ...base, category: "elective", fill: "free-elective" };
  if (/foreign language|language other than english/i.test(label)) return { ...base, category: "language", fill: "foreign-language" };
  if (/upper-division/i.test(label)) return { ...base, category: "major", fill: "upper-division" };
  return { ...base, category: "major", fill: "choice" };
}

/** Parses the "Plan of Study" grid on a catalog.utexas.edu program page into semesters. */
export function parsePlanOfStudy(html: string, slug: string, url: string): ProgramPlan | undefined {
  const $ = cheerio.load(html);
  const name = clean($("h1").first().text()) || slug;
  const tables = $("table").toArray().filter((t) => /semester|first term|plan of study/i.test($(t).text()) && /hours/i.test($(t).text()));
  const grid = $("table.sc_plangrid").first().length ? $("table.sc_plangrid").first() : tables.length ? $(tables[0]) : undefined;
  if (!grid) return undefined;

  const semesters: Slot[][] = [];
  let current: Slot[] | undefined;
  let skipping = false;
  let i = 0;
  grid.find("tr").each((_, tr) => {
    const row = $(tr);
    const cells = row.find("td,th").toArray().map((c) => clean($(c).text()));
    const text = clean(row.text());
    if (!text) return;
    const cls = row.attr("class") ?? "";
    if (/plangridyear|plangridsum|plangridtotal/.test(cls)) return;
    if (/plangridterm/.test(cls)) {
      skipping = /summer/i.test(text);
      if (!skipping) { current = []; semesters.push(current); }
      return;
    }
    if (/^summer/i.test(text) && cells.length <= 2) { skipping = true; return; }
    if (/^(semester\s*\d|first term|second term|fall|spring)\b/i.test(text) && !/hours\s*\d/i.test(text) && !CODE_RE.test(text)) {
      skipping = false;
      current = [];
      semesters.push(current);
      return;
    }
    if (/^(year\s*\d|first year|second year|third year|fourth year|fifth year)\b/i.test(text)) return;
    if (/^hours\s*\d*$/i.test(text) || /^(semester (hours|total)|total( hours)?|term total)\b/i.test(text)) return;
    if (skipping || !current) return;

    const hoursCell = [...cells].reverse().find((c) => /^\d{1,2}(-\d{1,2})?$/.test(c));
    const hours = hoursCell ? Number(hoursCell.split("-")[0]) : 0;
    const first = cells[0] ?? "";
    const codeM = first.match(CODE_RE);
    if (codeM && /^or\s/i.test(first) && current.length) {
      const prev = current[current.length - 1];
      prev.alts = [...(prev.alts ?? []), norm(fixX(`${codeM[1]} ${codeM[2]}`, prev.hours))];
      return;
    }
    if (codeM) {
      const parts = first.split("&").map((p) => clean(p)).filter(Boolean);
      const title = cells[1] && !CODE_RE.test(cells[1]) ? cells[1] : "";
      if (parts.length > 1) {
        parts.forEach((p, k) => {
          const m = p.match(CODE_RE);
          if (!m) return;
          const h = k === 0 ? Math.max(1, hours - (parts.length - 1)) : 1;
          const code = norm(fixX(`${m[1]} ${m[2]}`, h));
          current!.push({ id: `r-${i++}`, code, label: k === 0 ? title.split(" and ")[0] || code : `Laboratory`, hours: h, category: coreOf(code) && !/^(PHY|CH|BIO|M) /.test(code) ? "core" : "major", core: coreOf(code) });
        });
        return;
      }
      const code = norm(fixX(`${codeM[1]} ${codeM[2]}`, hours || 3));
      const area = coreOf(code);
      current.push({ id: `r-${i++}`, code, label: title || code, hours: hours || 3, category: area && /^(RHE|GOV|HIS|E) /.test(code) ? "core" : "major", core: area });
      return;
    }
    if (hours > 0) current.push(placeholder(first || text, hours, i++));
  });

  const filled = semesters.filter((s) => s.length > 0);
  if (filled.length < 4) return undefined;
  const totalM = clean($("body").text()).match(/Total Hours(?: Required)?:?\s*(\d{3})/i);
  const total = totalM ? Number(totalM[1]) : filled.flat().reduce((a, s) => a + s.hours, 0);
  return {
    slug,
    name,
    college: "",
    totalHours: total,
    catalogUrl: url,
    verified: false,
    semesters: filled,
    notes: ["Read automatically from this program's Plan of Study in the official catalog. Pathway has not hand-checked it, so confirm it with your advisor and IDA."],
  };
}

export async function fetchProgram(slug: string): Promise<ProgramPlan> {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Unknown program");
  const url = `https://catalog.utexas.edu/undergraduate/programs/${slug}/`;
  const res = await fetch(url, { headers: { "user-agent": "Pathway student project (degree planner)" }, signal: AbortSignal.timeout(15000), next: { revalidate: 86400 } })
    .catch(() => { throw new Error("Pathway could not reach the UT catalog just now. Try again in a minute."); });
  if (!res.ok) throw new Error(`The catalog returned ${res.status} for this program.`);
  const html = await res.text();
  const plan = parsePlanOfStudy(html, slug, url);
  if (!plan) throw new Error("This program's catalog page has no Plan of Study grid Pathway can read yet.");
  return plan;
}
