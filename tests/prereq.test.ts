// Run: npx tsx tests/prereq.test.ts. Phrasings follow the UT catalog; expected results were checked by hand.
import assert from "node:assert/strict";
import { parsePrereq } from "../lib/prereqParse";
const CASES: { c: string; groups: { any: string[]; same: boolean }[]; other: string[] }[] = [
 {
  "c": "Pre/Corequisites: Mathematics 408D, 408L, or 408S with a grade of at least C-.",
  "groups": [
   {
    "any": [
     "M 408D",
     "M 408L",
     "M 408S"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Pre/Corequisites: Computer Science 429, or 429H with a grade of at least C-.",
  "groups": [
   {
    "any": [
     "C S 429",
     "C S 429H"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Electrical and Computer Engineering 306, 312 or 312H, and 319K or 319H with a grade of at least C- in each.",
  "groups": [
   {
    "any": [
     "ECE 306"
    ],
    "same": false
   },
   {
    "any": [
     "ECE 312",
     "ECE 312H"
    ],
    "same": false
   },
   {
    "any": [
     "ECE 319K",
     "ECE 319H"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Pre/Corequisites: Credit or registration for Physics 303K.",
  "groups": [
   {
    "any": [
     "PHY 303K"
    ],
    "same": true
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Chemistry 302 with a grade of at least C-; and upper-division standing.",
  "groups": [
   {
    "any": [
     "CH 302"
    ],
    "same": false
   }
  ],
  "other": [
   "upper-division standing"
  ]
 },
 {
  "c": "Prerequisite: Biology 311C and 311D with a grade of at least C- in each; and credit or registration for Statistics and Data Sciences 320E.",
  "groups": [
   {
    "any": [
     "BIO 311C"
    ],
    "same": false
   },
   {
    "any": [
     "BIO 311D"
    ],
    "same": false
   },
   {
    "any": [
     "SDS 320E"
    ],
    "same": true
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Consent of instructor.",
  "groups": [],
  "other": [
   "Consent of instructor"
  ]
 },
 {
  "c": "Pre/Corequisites: Mechanical Engineering 318M, and Mathematics 427J or 427K, with a grade of at least C- in each.",
  "groups": [
   {
    "any": [
     "M E 318M"
    ],
    "same": false
   },
   {
    "any": [
     "M 427J",
     "M 427K"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Biology 311C and 311D, or Biology 315H.",
  "groups": [
   {
    "any": [
     "BIO 311C",
     "BIO 315H"
    ],
    "same": false
   },
   {
    "any": [
     "BIO 311D",
     "BIO 315H"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Chemistry 302 or consent of instructor.",
  "groups": [],
  "other": [
   "CH 302 or consent of instructor"
  ]
 },
 {
  "c": "Prerequisite: Computer Science 312 or 312H, or Electrical and Computer Engineering 312.",
  "groups": [
   {
    "any": [
     "C S 312",
     "C S 312H",
     "ECE 312"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Physics 303K and credit or registration for Physics 105M.",
  "groups": [
   {
    "any": [
     "PHY 303K"
    ],
    "same": false
   },
   {
    "any": [
     "PHY 105M"
    ],
    "same": true
   }
  ],
  "other": []
 },
 {
  "c": "Prerequisite: Electrical and Computer Engineering 306 with a grade of at least C-; and credit or registration for Mathematics 408D or 408M.",
  "groups": [
   {
    "any": [
     "ECE 306"
    ],
    "same": false
   },
   {
    "any": [
     "M 408D",
     "M 408M"
    ],
    "same": true
   }
  ],
  "other": []
 },
 {
  "c": "Pre/Corequisites: Physics 303K and 103M or 105M with a grade of at least C- in each; credit with a grade of at least C- or registration for Mathematics 408D or 408M, and Physics 103N or 105N.",
  "groups": [
   {
    "any": [
     "PHY 303K"
    ],
    "same": false
   },
   {
    "any": [
     "PHY 103M",
     "PHY 105M"
    ],
    "same": false
   },
   {
    "any": [
     "M 408D",
     "M 408M"
    ],
    "same": true
   },
   {
    "any": [
     "PHY 103N",
     "PHY 105N"
    ],
    "same": true
   }
  ],
  "other": []
 },
 {
  "c": "Pre/Corequisites: Computer Science 312 or 312H, and 429 or 429H with a grade of at least C- in each; or Electrical and Computer Engineering 306 (or Electrical Engineering 306) or 306H, 312 (or Electrical Engineering 312) or 312H, and 319K (or Electrical Engineering 319K) or 319H with a grade of at least C- in each.",
  "groups": [
   {
    "any": [
     "C S 312",
     "C S 312H",
     "ECE 306",
     "ECE 306H"
    ],
    "same": false
   },
   {
    "any": [
     "C S 312",
     "C S 312H",
     "ECE 312",
     "ECE 312H"
    ],
    "same": false
   },
   {
    "any": [
     "C S 312",
     "C S 312H",
     "ECE 319K",
     "ECE 319H"
    ],
    "same": false
   },
   {
    "any": [
     "C S 429",
     "C S 429H",
     "ECE 306",
     "ECE 306H"
    ],
    "same": false
   },
   {
    "any": [
     "C S 429",
     "C S 429H",
     "ECE 312",
     "ECE 312H"
    ],
    "same": false
   },
   {
    "any": [
     "C S 429",
     "C S 429H",
     "ECE 319K",
     "ECE 319H"
    ],
    "same": false
   }
  ],
  "other": []
 },
 {
  "c": "Pre/Corequisites: Biomedical Engineering 306, Electrical and Computer Engineering 306 (or Electrical Engineering 306), or 306H, or Mechanical Engineering 340 and 140L, with a grade of at least C-.",
  "groups": [
   {
    "any": [
     "BME 306",
     "ECE 306",
     "ECE 306H",
     "M E 340"
    ],
    "same": false
   },
   {
    "any": [
     "BME 306",
     "ECE 306",
     "ECE 306H",
     "M E 140L"
    ],
    "same": false
   }
  ],
  "other": []
 }
];
for (const k of CASES) { const r = parsePrereq(k.c); assert.deepEqual(r.groups, k.groups, k.c); assert.deepEqual(r.other, k.other, k.c); }
for (const [c, groups] of [
  ["Prerequisite: Biology 311C and 311D with a grade of at least C- in each and credit or registration for Statistics and Data Sciences 320E, 321, or 302F.",
    [{ any: ["BIO 311C"], same: false }, { any: ["BIO 311D"], same: false }, { any: ["SDS 320E", "SDS 321", "SDS 302F"], same: true }]],
] as const) assert.deepEqual(parsePrereq(c).groups, groups, c);
console.log(`prereq parser: ${CASES.length} cases pass`);
