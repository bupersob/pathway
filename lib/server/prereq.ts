import "server-only";
import * as cheerio from "cheerio";
import { parsePrereq, searchForm, type CatalogPrereq } from "../prereqParse";

export type PrereqResult = CatalogPrereq & { found: boolean };

const cache = new Map<string, { at: number; value: PrereqResult }>();
const DAY = 86_400_000;

/** Pulls the prerequisite sentence(s) for one course out of a catalog course-search page. */
export function extractPrereqText(html: string, code: string): { found: boolean; text: string | null } {
  const $ = cheerio.load(html);
  const want = [code, searchForm(code)].map((c) => c.replace(/\s+/g, " "));
  const blocks = $(".courseblock, .searchresult, .search-courseresult").toArray().map((b) => $(b).text().replace(/ /g, " ").replace(/\s+/g, " "));
  const block = blocks.find((t) => want.some((w) => t.includes(w))) ?? (blocks.length === 1 ? blocks[0] : undefined);
  const pageText = $("body").text().replace(/ /g, " ").replace(/\s+/g, " ");
  const scope = block ?? (want.some((w) => pageText.includes(w)) ? pageText : "");
  if (!scope) return { found: false, text: null };
  const hits = Array.from(scope.matchAll(/(Pre\/Corequisites?|Prerequisites?|Corequisites?)\s*:\s*(.+?\.)(?=\s+[A-Z][a-z]|\s*$)/g)).map((m) => `${m[1]}: ${m[2]}`);
  return { found: true, text: hits.length ? Array.from(new Set(hits)).join(" ") : null };
}

export async function catalogPrereq(code: string): Promise<PrereqResult> {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  const url = `${process.env.CATALOG_BASE_URL ?? "https://catalog.utexas.edu"}/search/?P=${encodeURIComponent(searchForm(code))}`;
  const res = await fetch(url, { headers: { "user-agent": "Pathway student project (degree planner)" }, signal: AbortSignal.timeout(12000), next: { revalidate: 604800 } });
  if (!res.ok) throw new Error(`catalog ${res.status}`);
  const { found, text } = extractPrereqText(await res.text(), code);
  const value: PrereqResult = { ...parsePrereq(text), found };
  cache.set(code, { at: Date.now(), value });
  return value;
}
