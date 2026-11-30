import type { CoreArea } from "./types";

export const CORE_NAMES: Record<CoreArea, string> = {
  "010": "Communication",
  "020": "Mathematics",
  "030": "Natural Science and Technology, Part I",
  "040": "Humanities",
  "050": "Visual and Performing Arts",
  "060": "U.S. History",
  "070": "American and Texas Government",
  "080": "Social and Behavioral Sciences",
  "090": "First-Year Signature Course",
  "093": "Natural Science and Technology, Part II",
};

/**
 * Common UT courses and the core area they count toward. Deliberately conservative:
 * only widely used core courses are listed, and the UI tells students to confirm in IDA.
 */
const CORE_OF: Record<string, CoreArea> = {
  "RHE 306": "010",
  "M 408C": "020", "M 408K": "020", "M 408N": "020", "M 408R": "020",
  "CH 301": "030", "CH 302": "030", "PHY 302K": "030", "PHY 302L": "030", "PHY 303K": "030", "PHY 303L": "030",
  "BIO 311C": "030", "BIO 311D": "030",
  "E 316L": "040", "E 316M": "040", "E 316N": "040", "E 316P": "040",
  "ARH 301": "050", "ARH 302": "050", "ARH 303": "050",
  "HIS 315K": "060", "HIS 315L": "060",
  "GOV 310L": "070", "GOV 312L": "070", "GOV 305C": "070", "GOV 306C": "070",
  "PSY 301": "080", "ECO 304K": "080", "ECO 304L": "080", "SOC 302": "080",
};

export function coreOf(code: string): CoreArea | undefined {
  return CORE_OF[norm(code)];
}

const LANGUAGE_PREFIXES = ["SPN", "FR", "GER", "ITL", "JPN", "CHI", "LAT", "ASL", "KOR", "ARA", "POR", "RUS"];
export function isLanguage(code: string): boolean {
  return LANGUAGE_PREFIXES.includes(norm(code).split(" ").slice(0, -1).join(" "));
}

/** "m408c" / "M  408C" -> "M 408C". Keeps multi-word prefixes like "C S" and "M E". */
export function norm(code: string): string {
  const s = code.toUpperCase().replace(/\s+/g, " ").trim();
  const m = s.match(/^([A-Z][A-Z ]*?)\s*([X\d]\d{2}[A-Z]{0,2})$/);
  return m ? `${m[1].trim()} ${m[2]}` : s;
}

/** UT course numbers encode credit hours in their first digit (408C = 4 hours). */
export function hoursOf(code: string): number {
  const m = norm(code).match(/ (\d)\d{2}[A-Z]*$/);
  return m ? Number(m[1]) : 3;
}

/** UT numbering: the last two digits 20-79 are upper division; 80-99 are graduate courses. */
export function upperDivision(code: string): boolean {
  const m = norm(code).match(/ \d(\d\d)[A-Z]*$/);
  if (!m) return false;
  const n = Number(m[1]);
  return n >= 20 && n <= 79;
}
