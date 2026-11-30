// Pilot degree plans, transcribed from the 2026–2028 UT Austin Undergraduate Catalog
// "Plan of Study" / "Suggested Arrangement of Courses" pages (checked November 2026).
import type { CoreArea, ProgramPlan, Slot } from "../types";

let n = 0;
const id = (p: string) => `${p}-${++n}`;

function c(code: string, label: string, hours: number, category: Slot["category"] = "major", extra: Partial<Slot> = {}): Slot {
  return { id: id(code.replace(/\s+/g, "")), code, label, hours, category, ...extra };
}
function core(area: CoreArea, label: string, hours = 3): Slot {
  return { id: id("core" + area), label, hours, category: "core", core: area };
}
function ph(label: string, hours: number, category: Slot["category"], fill: Slot["fill"]): Slot {
  return { id: id("ph"), label, hours, category, fill };
}

const sig = () => core("090", "First-Year Signature Course (UGS 302 or 303)");
const rhe = () => c("RHE 306", "Rhetoric and Writing", 3, "core", { core: "010" });
const ush = () => core("060", "U.S. History");
const gov = () => core("070", "American and Texas Government");
const vapa = () => core("050", "Visual and Performing Arts");
const sbs = () => core("080", "Social and Behavioral Sciences");
const hum = () => core("040", "Humanities");
const nst1 = () => core("030", "Natural Science and Technology, Part I");
const fe = (h = 3) => ph("Free elective", h, "elective", "free-elective");

const ece: ProgramPlan = {
  slug: "electrical-computer-engineering",
  name: "Electrical and Computer Engineering (BSECE)",
  college: "Cockrell School of Engineering",
  totalHours: 125,
  catalogUrl: "https://catalog.utexas.edu/undergraduate/engineering/degrees-and-programs/bs-electrical-engineering/suggested-arrangement-of-courses-electrical-engineering/",
  verified: true,
  notes: [
    "ECE 333T, 160, 260, 360, 460, and 379K require a grade of at least C- in ECE 312 or 313.",
    "Free electives must include one advanced math or basic science course and no more than 3 hours of lower-division coursework.",
    "No more than 25 hours of ECE coursework may be transferred.",
  ],
  semesters: [
    [c("ECE 302", "Introduction to Electrical Engineering", 3, "major", { alts: ["ECE 302H"], core: "093" }), c("ECE 306", "Introduction to Computing", 3), rhe(), c("M 408C", "Differential and Integral Calculus", 4, "major", { core: "020", alts: ["M 408K"] }), sig()],
    [c("ECE 319K", "Introduction to Embedded Systems", 3, "major", { alts: ["ECE 319H"] }), c("M 408D", "Sequences, Series, and Multivariable Calculus", 4, "major", { alts: ["M 408L", "M 408M"] }), c("PHY 303K", "Engineering Physics I", 3, "major", { core: "030" }), c("PHY 105M", "Laboratory for Physics 303K", 1), sbs()],
    [c("ECE 411", "Circuit Theory", 4), c("M 427J", "Differential Equations with Linear Algebra", 4), c("PHY 303L", "Engineering Physics II", 3, "major", { core: "030" }), c("PHY 105N", "Laboratory for Physics 303L", 1), vapa()],
    [c("ECE 312", "Software Design and Implementation I", 3, "major", { alts: ["ECE 312H"] }), c("ECE 313", "Linear Systems and Signals", 3), c("M 340L", "Matrices and Matrix Calculations", 3), c("E 316L", "Masterworks of Literature", 3, "core", { core: "040", alts: ["E 316M", "E 316N", "E 316P"] }), c("GOV 310L", "American and Texas Government", 3, "core", { core: "070", alts: ["GOV 305C", "GOV 306C"] })],
    [c("ECE 333T", "Engineering Communication", 3), c("ECE 351K", "Probability and Random Processes", 3), ph("Advanced technical component: math", 4, "major", "choice"), ph("Advanced technical component: lab", 4, "major", "choice"), ph("Advanced technical component: core course", 3, "major", "choice")],
    [ph("Advanced technical elective (upper-division ECE or ECE 316)", 3, "major", "choice"), ph("Free elective: math or basic science", 4, "elective", "free-elective"), fe(4), ph("Advanced technical component: core course", 3, "major", "choice"), ph("Advanced technical component elective", 3, "major", "choice")],
    [c("ECE 364D", "Introduction to Engineering Design", 3, "major", { alts: ["ECE 364E"] }), ush(), fe(3), ph("Advanced technical component electives", 6, "major", "choice")],
    [ph("Senior Design Project (ECE 464C/G/H/K/R/S)", 4, "major", "choice"), c("GOV 312L", "Issues and Policies in American Government", 3, "core", { core: "070", alts: ["GOV 305C", "GOV 306C"] }), ush(), ph("Advanced technical component elective", 3, "major", "choice"), fe(3)],
  ],
};

const cs: ProgramPlan = {
  slug: "computer-science-computer-science-option-bscompsci",
  name: "Computer Science (BSCompSci)",
  college: "College of Natural Sciences",
  totalHours: 120,
  catalogUrl: "https://catalog.utexas.edu/undergraduate/programs/computer-science-computer-science-option-bscompsci/",
  verified: true,
  notes: [
    "C S 429 requires C S 311 and C S 314 with a grade of at least C-.",
    "Includes a 6-hour foreign language and culture requirement.",
  ],
  semesters: [
    [c("C S 312", "Introduction to Programming", 3, "major", { core: "093" }), c("M 408C", "Differential and Integral Calculus", 4, "major", { alts: ["M 408N"], core: "020" }), ush(), sbs(), sig()],
    [c("C S 311", "Discrete Mathematics for Computer Science", 3, "major", { alts: ["C S 311H"] }), c("C S 314", "Data Structures", 3, "major", { alts: ["C S 314H"] }), c("M 408D", "Sequences, Series, and Multivariable Calculus", 4, "major", { alts: ["M 408S", "M 408M"] }), ush(), rhe()],
    [c("C S 429", "Computer Organization and Architecture", 4, "major", { alts: ["C S 429H"] }), c("SDS 321", "Introduction to Probability and Statistics", 3, "major", { alts: ["M 362K"] }), c("GOV 310L", "American and Texas Government", 3, "core", { core: "070", alts: ["GOV 305C", "GOV 306C"] }), vapa(), c("C S 103F", "Ethical Foundations of Computer Science", 1)],
    [c("C S 439", "Principles of Computer Systems", 4, "major", { alts: ["C S 439H"] }), ph("Upper-division C S", 3, "major", "upper-division"), c("M 340L", "Matrices and Matrix Calculations", 3, "major", { alts: ["M 341"] }), c("GOV 312L", "Issues and Policies in American Government", 3, "core", { core: "070", alts: ["GOV 305C", "GOV 306C"] }), fe(3)],
    [c("C S 331", "Algorithms and Complexity", 3, "major", { alts: ["C S 331H"] }), ph("Upper-division C S", 3, "major", "upper-division"), nst1(), ph("Foreign language and culture", 3, "language", "foreign-language"), fe(2)],
    [ph("Upper-division C S", 3, "major", "upper-division"), ph("Upper-division C S", 3, "major", "upper-division"), nst1(), ph("Foreign language and culture", 3, "language", "foreign-language"), fe(3)],
    [ph("Upper-division C S", 3, "major", "upper-division"), ph("Upper-division C S", 3, "major", "upper-division"), ph("Math or science course", 3, "major", "choice"), fe(3), hum()],
    [ph("Upper-division C S", 3, "major", "upper-division"), ph("Upper-division C S", 3, "major", "upper-division"), fe(8)],
  ],
};

const me: ProgramPlan = {
  slug: "mechanical-engineering-bsme",
  name: "Mechanical Engineering (BSME)",
  college: "Cockrell School of Engineering",
  totalHours: 126,
  catalogUrl: "https://catalog.utexas.edu/undergraduate/programs/mechanical-engineering-bsme/",
  verified: true,
  notes: ["E M 319 requires E M 306 and M 408D (or 408M) with a grade of at least C- in each."],
  semesters: [
    [c("CH 301", "Principles of Chemistry I", 3), c("M 408C", "Differential and Integral Calculus", 4, "major", { core: "020", alts: ["M 408K"] }), c("M E 302", "Introduction to Engineering Design and Graphics", 3), rhe(), sig()],
    [c("M 408D", "Sequences, Series, and Multivariable Calculus", 4, "major", { alts: ["M 408L", "M 408M"] }), c("PHY 303K", "Engineering Physics I", 3), c("PHY 105M", "Laboratory for Physics 303K", 1), sbs(), vapa(), ush()],
    [c("E M 306", "Statics", 3), c("M 427J", "Differential Equations with Linear Algebra", 4), c("M E 316T", "Thermodynamics", 3), c("PHY 303L", "Engineering Physics II", 3), c("PHY 105N", "Laboratory for Physics 303L", 1), gov()],
    [c("E M 319", "Mechanics of Solids", 3), c("M 427L", "Advanced Calculus for Applications II", 4), c("M E 318M", "Programming and Engineering Computational Methods", 3), c("M E 314D", "Dynamics", 3), c("E S 333T", "Engineering Communication", 3)],
    [c("M E 330", "Fluid Mechanics", 3), c("M E 130L", "Experimental Fluid Mechanics", 1), c("M E 334", "Materials Engineering", 3), c("M E 134L", "Materials Engineering Laboratory", 1), c("M E 335", "Engineering Statistics", 3), ph("Career Gateway Elective", 3, "major", "choice")],
    [c("M E 338", "Machine Elements", 3), c("M E 339", "Heat Transfer", 3), c("M E 139L", "Experimental Heat Transfer", 1), c("M E 340", "Mechatronics", 3), c("M E 140L", "Mechatronics Laboratory", 1), ph("Career Gateway Elective", 3, "major", "choice")],
    [c("M E 344", "Dynamic Systems and Controls", 3), c("M E 144L", "Dynamic Systems and Controls Laboratory", 1), c("M E 353", "Engineering Finance", 3), c("M E 366J", "Mechanical Engineering Design Methodology", 3), ph("Career Gateway Elective", 3, "major", "choice"), gov()],
    [c("M E 466E", "Mechanical Engineering Capstone Design", 4), ph("Career Gateway Elective", 3, "major", "choice"), ph("Approved math or natural science elective", 3, "major", "choice"), hum(), ush()],
  ],
};

const bio: ProgramPlan = {
  slug: "biology-human-biology-bsbio",
  name: "Biology, Human Biology (BSBio)",
  college: "College of Natural Sciences",
  totalHours: 120,
  catalogUrl: "https://catalog.utexas.edu/undergraduate/programs/biology-human-biology-bsbio/",
  verified: true,
  notes: [
    "CH 320M requires CH 302 with a grade of at least C-.",
    "UT strongly advises pre-health and biology majors not to use AP credit for BIO 311C.",
  ],
  semesters: [
    [c("M 408C", "Differential and Integral Calculus", 4, "major", { core: "020", alts: ["M 408N", "M 408R"] }), c("CH 301", "Principles of Chemistry I", 3), c("BIO 311C", "Introductory Biology I", 3), rhe(), sig()],
    [c("M 408S", "Integral Calculus for Science", 4), c("CH 302", "Principles of Chemistry II", 3), c("BIO 311D", "Introductory Biology II", 3), c("BIO 206L", "Introductory Laboratory Experiments in Biology", 2), vapa()],
    [c("CH 320M", "Organic Chemistry I", 3), c("BIO 325", "Genetics", 3), c("CH 204", "Introduction to Chemical Practice", 2), c("SDS 320E", "Elements of Statistics", 3), gov()],
    [c("CH 320N", "Organic Chemistry II", 3), c("CH 220C", "Organic Chemistry Laboratory", 2), c("INB 370", "Evolution", 3), gov(), fe()],
    [c("PHY 302K", "General Physics I", 3), c("PHY 105M", "Laboratory for Physics 302K", 1), c("INB 346", "Human Biology", 3), c("BCH 369", "Fundamentals of Biochemistry", 3), fe(), fe()],
    [c("PHY 302L", "General Physics II", 3), c("PHY 105N", "Laboratory for Physics 302L", 1), hum(), sbs(), ph("Upper-division INB", 4, "major", "upper-division")],
    [ush(), ph("Upper-division BCH/MBS", 3, "major", "upper-division"), ph("Upper-division BCH/MBS", 3, "major", "upper-division"), fe(), fe()],
    [ush(), ph("Upper-division BIO/INB/NTR", 3, "major", "upper-division"), ph("Upper-division BCH/INB/MBS", 3, "major", "upper-division"), ph("Upper-division lab (BCH/INB/MBS/MNS)", 1, "major", "upper-division"), fe(), fe()],
  ],
};

const eco: ProgramPlan = {
  slug: "economics-ba",
  name: "Economics (BA)",
  college: "College of Liberal Arts",
  totalHours: 120,
  catalogUrl: "https://catalog.utexas.edu/undergraduate/programs/economics-ba/",
  verified: true,
  notes: [
    "Every course counted toward the major needs a grade of at least C-.",
    "ECO 420K, 320L, and 329 must be taken in residence at UT.",
    "No more than 11 hours of economics in one semester without an advisor's approval.",
  ],
  semesters: [
    [c("ECO 304K", "Introduction to Microeconomics", 3, "major", { core: "080" }), c("M 408K", "Differential Calculus", 4, "major", { core: "020", alts: ["M 408N", "M 408C"] }), rhe(), vapa(), sig()],
    [c("ECO 304L", "Introduction to Macroeconomics", 3), c("M 408L", "Integral Calculus", 4, "major", { alts: ["M 408S", "M 408D"] }), nst1(), ush(), hum()],
    [c("ECO 329", "Economic Statistics", 3), nst1(), ush(), ph("Foreign language: beginning proficiency", 6, "language", "foreign-language")],
    [c("ECO 420K", "Microeconomic Theory", 4), core("093", "Natural Science and Technology, Part II"), ph("Foreign language: intermediate proficiency", 6, "language", "foreign-language"), c("ECO 101S", "Professional Development and Career Planning", 1)],
    [c("ECO 441K", "Introduction to Econometrics", 4), ph("Minor or certificate course", 3, "elective", "choice"), ph("Cultural Expression, Human Experience, and Thought", 3, "elective", "choice"), ph("Foreign language: intermediate proficiency", 6, "language", "foreign-language")],
    [c("ECO 320L", "Macroeconomic Theory", 3), ph("Minor or certificate course", 3, "elective", "choice"), ph("Minor or certificate course", 3, "elective", "choice"), fe(4)],
    [ph("Upper-division ECO", 3, "major", "upper-division"), ph("Upper-division ECO", 3, "major", "upper-division"), ph("Upper-division ECO (ECO 420K prerequisite)", 3, "major", "upper-division"), ph("Upper-division minor or certificate course", 3, "elective", "choice"), gov()],
    [ph("Upper-division ECO (ECO 420K prerequisite)", 3, "major", "upper-division"), ph("Upper-division minor or certificate course", 3, "elective", "choice"), ph("Upper-division minor or certificate course", 3, "elective", "choice"), gov(), fe()],
  ],
};

export const PILOT_PLANS: ProgramPlan[] = [ece, cs, me, bio, eco];

/** Catalog slugs (from the programs index) that map onto a verified pilot plan. */
export const PILOT_ALIASES: Record<string, string> = {
  "electrical-computer-engineering-communications-signal-processing-networks-systems-bsece": ece.slug,
  [ece.slug]: ece.slug,
  [cs.slug]: cs.slug,
  [me.slug]: me.slug,
  [bio.slug]: bio.slug,
  [eco.slug]: eco.slug,
};

export function pilotFor(slug?: string): ProgramPlan | undefined {
  if (!slug) return undefined;
  const target = PILOT_ALIASES[slug];
  return PILOT_PLANS.find((p) => p.slug === target);
}
