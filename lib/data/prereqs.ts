// Prerequisites Pathway enforces as errors. Each one was read from the UT Austin catalog
// (2026–2028 course search or program page) in November 2026. Any listed code satisfies a group.
export type Prereq = { course: string; groups: string[][]; grade?: string; source: string };

export const PREREQS: Prereq[] = [
  { course: "ECE 319K", groups: [["ECE 306", "ECE 306H", "BME 306"]], grade: "C-", source: "UT catalog course search, ECE 319K" },
  { course: "ECE 319H", groups: [["ECE 306", "ECE 306H", "BME 306"]], grade: "C-", source: "UT catalog course search, ECE 319K" },
  { course: "C S 429", groups: [["C S 311", "C S 311H"], ["C S 314", "C S 314H"]], grade: "C-", source: "UT catalog course search, C S 429" },
  { course: "CH 320M", groups: [["CH 302", "CH 302H"]], grade: "C-", source: "UT catalog course search, CH 320M" },
  { course: "E M 319", groups: [["E M 306"], ["M 408D", "M 408M"]], grade: "C-", source: "UT catalog course search, E M 319" },
  { course: "BIO 325", groups: [["BIO 311C", "BIO 311H"], ["BIO 311D"]], grade: "C-", source: "UT catalog course search, BIO 325" },
  { course: "ECE 333T", groups: [["ECE 312", "ECE 312H", "ECE 313"]], grade: "C-", source: "UT catalog, BSECE curriculum" },
];

// Sequences where the later course builds on the earlier one. Pathway warns (not errors)
// when the order is reversed, because these come from UT's suggested order rather than
// a prerequisite statement Pathway has verified.
export const SEQUENCES: string[][] = [
  ["M 408C", "M 408D", "M 427J", "M 427L"],
  ["M 408K", "M 408L"],
  ["M 408N", "M 408S"],
  ["PHY 303K", "PHY 303L"],
  ["PHY 302K", "PHY 302L"],
  ["CH 301", "CH 302", "CH 320M", "CH 320N"],
  ["BIO 311C", "BIO 311D", "BIO 325"],
  ["C S 312", "C S 314", "C S 439"],
  ["C S 311", "C S 331"],
  ["ECE 302", "ECE 411"],
  ["ECE 306", "ECE 312"],
  ["ECO 304K", "ECO 420K"],
  ["ECO 329", "ECO 420K", "ECO 441K"],
  ["ECO 304L", "ECO 320L"],
  ["E M 306", "M E 314D"],
];

// Lab courses that UT's plans place in the same term as their lecture.
export const LAB_OF: Record<string, string[]> = {
  "PHY 105M": ["PHY 303K", "PHY 302K"],
  "PHY 105N": ["PHY 303L", "PHY 302L"],
  "M E 130L": ["M E 330"],
  "M E 134L": ["M E 334"],
  "M E 139L": ["M E 339"],
  "M E 140L": ["M E 340"],
  "M E 144L": ["M E 344"],
};
