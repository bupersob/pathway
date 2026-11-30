import { parsePrereq } from "../lib/prereqParse";
const cases = [
  "Pre/Corequisites: Mathematics 408D, 408L, or 408S with a grade of at least C-.",
  "Pre/Corequisites: Computer Science 429, or 429H with a grade of at least C-.",
  "Prerequisite: Electrical and Computer Engineering 306, 312 or 312H, and 319K or 319H with a grade of at least C- in each.",
  "Pre/Corequisites: Credit or registration for Physics 303K.",
  "Prerequisite: Chemistry 302 with a grade of at least C-; and upper-division standing.",
  "Prerequisite: Biology 311C and 311D with a grade of at least C- in each; and credit or registration for Statistics and Data Sciences 320E.",
  "Prerequisite: Consent of instructor.",
  "Pre/Corequisites: Mechanical Engineering 318M, and Mathematics 427J or 427K, with a grade of at least C- in each.",
  "Prerequisite: Biology 311C and 311D, or Biology 315H.",
  "Prerequisite: Chemistry 302 or consent of instructor.",
  "Prerequisite: Computer Science 312 or 312H, or Electrical and Computer Engineering 312.",
  "Prerequisite: Physics 303K and credit or registration for Physics 105M.",
  "Prerequisite: Electrical and Computer Engineering 306 with a grade of at least C-; and credit or registration for Mathematics 408D or 408M.",
];
for (const c of cases) console.log(JSON.stringify(parsePrereq(c).groups), JSON.stringify(parsePrereq(c).other));
