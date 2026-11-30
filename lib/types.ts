export type CoreArea = "010" | "020" | "030" | "040" | "050" | "060" | "070" | "080" | "090" | "093";

export type Category = "core" | "major" | "elective" | "language";

/** One block in a degree plan: either a specific course or a requirement placeholder. */
export type Slot = {
  id: string;
  /** Specific course code, e.g. "M 408C". Undefined for placeholders like "U.S. History (060)". */
  code?: string;
  /** Other course codes that satisfy this slot, e.g. M 408N for M 408C. */
  alts?: string[];
  label: string;
  hours: number;
  category: Category;
  core?: CoreArea;
  /** Placeholder kind used for matching credit to open requirements. */
  fill?: "free-elective" | "foreign-language" | "upper-division" | "choice";
};

export type ProgramPlan = {
  slug: string;
  name: string;
  college: string;
  totalHours: number;
  catalogUrl: string;
  verified: boolean;
  semesters: Slot[][];
  notes: string[];
};

export type ApRule = { exam: string; courses: string[]; min: number; max: number; notes?: string };
export type TccnRule = { tccn: string; ut: string; note?: string };

export type Status = "incoming" | "current";

export type ApScore = { exam: string; score: number };

export type Profile = {
  status?: Status;
  name?: string;
  majorSlug?: string;
  majorName?: string;
  startTerm?: string;
  gpa?: number;
  gpaScale?: number;
  highestMath?: string;
  apScores: ApScore[];
  /** TCCN codes for dual credit / community college courses already passed with C- or better. */
  transfer: string[];
  /** Any other prior credit, entered as the UT course it counts as (IB, other colleges, credit by exam, dual credit without a TCCN match). */
  prior?: { code: string; credit: "ib" | "dual" | "transfer" | "cbe" | "other"; note?: string }[];
  /** UT course codes already completed (current students). */
  completed: string[];
  semestersDone?: number;
  workHours?: number;
  summers?: boolean;
  experience?: string;
  goals?: string;
  mathConfidence?: "low" | "medium" | "high";
};

export type CreditSource = "ap" | "transfer" | "completed";

export type PlacedSlot = Slot & {
  status: "planned" | "credited" | "summer";
  /** Already taken (marked by the student), so prerequisites no longer matter. */
  done?: boolean;
  creditSource?: CreditSource;
  /** The specific course that earned the credit (for placeholders filled by AP or transfer). */
  creditCode?: string;
  creditKind?: "ap" | "ib" | "dual" | "transfer" | "cbe" | "ut" | "other";
  creditNote?: string;
};

export type Plan = {
  programSlug: string;
  /** Index 0 = credit already earned before/at UT. Remaining entries are semesters. */
  credited: PlacedSlot[];
  /** Credit the student has that this degree does not use. */
  unused: { code: string; source: "ap" | "transfer" | "completed"; note: string; kind?: "ap" | "ib" | "dual" | "transfer" | "cbe" | "ut" | "other" }[];
  semesters: PlacedSlot[][];
  summers: PlacedSlot[][];
  firstTermLabel: string;
  /** Names of the semesters (e.g. "Fall 2027"), used in rule-check messages. */
  labels?: string[];
};

export type Issue = {
  level: "error" | "warning" | "info";
  slotId?: string;
  message: string;
};

export type ChatMessage = { role: "advisor" | "student"; text: string };
