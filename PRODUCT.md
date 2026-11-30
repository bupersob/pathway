# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router, TypeScript) deployed on Vercel from the GitHub repo `bupersob/pathway`. Delegated: the user chose Vercel hosting and the GitHub-import route; Next.js was chosen because Vercel runs its API routes as serverless functions, which the AI and catalog-lookup features need. AI provider: Google Gemini (free tier), key supplied as `GEMINI_API_KEY` in Vercel. The site must still work end to end with no key (scripted interview).

## Users

Two equal primary users, split by the first question:
- **Incoming freshmen**: admitted high school seniors planning their first year at UT Austin. They know their high school courses, GPA, and AP scores, but not UT's course codes, core curriculum, or credit rules.
- **Current UT students**: already enrolled, re-planning a degree or weighing a major change. They know some UT vocabulary and have completed UT courses.

Secondary audience: the course professor and classmates evaluating the project (Archit Garg's Project III for an AI and Communication class at UT Austin).

## Product Purpose

Pathway plans a full UT Austin undergraduate degree for any major. An AI advisor interviews the student, then Pathway builds a semester-by-semester plan, tells them which AP credits are worth claiming, suggests community college summer courses that transfer, and points them to instructor information. Success: a student leaves with a plan they trust enough to bring to an advising appointment, and an evaluator can see the AI working without a guided tour.

## Positioning

UT's own tools each answer one narrow question (IDA audits, ATE transfer lookups, course evaluations). Pathway joins them into one conversation, and every AI suggestion is checked by deterministic rules built from the official catalog, so the AI explains and personalizes but never invents a requirement.

## Operating Context

- Live demo on a projector during the final class presentation, driven by Archit from a laptop.
- The professor tries it later, unguided, on a laptop. The first screen must explain itself.
- Phones are not a primary target but must not break.
- Unofficial student project; not affiliated with UT Austin.

## Capabilities and Constraints

- Verified pilot majors (data hand-checked against the 2026–2028 catalog Plan of Study pages): Electrical and Computer Engineering (BSECE), Computer Science (BSCompSci), Mechanical Engineering (BSME), Biology – Human Biology (BSBio), Economics (BA).
- All other degree programs (~180): plan pulled live from the official catalog page and parsed; labeled as unverified.
- AP credit table from UT Student Testing Services; $10 per credit hour petition fee; credit can be claimed any time while at UT.
- TCCN transfer table from the UT catalog appendix; courses below C- do not transfer.
- Instructor ratings: Pathway shows no invented ratings. It links to UT's public course-evaluation results and grade-distribution dashboard per course.
- Student data stays in the browser (localStorage); no accounts, no server storage of grades.
- Prerequisite checks: verified catalog prerequisites for a set of key courses; UT's suggested order for the rest.

## Brand Commitments

- Name: Pathway.
- Must not imply official UT endorsement (no UT logo or wordmark; the "not affiliated" note is required).
- Standing visual preference (user's choice, Nov 2026): the category-standard planner app played straight, at Notion's level of polish. Calm white workspace, sidebar navigation, simple blocks, soft tag colors. No themed world or costume.

## Evidence on Hand

- Proposal document (ArchitGarg_Project3_Proposal.docx) with sourced statistics: 77.7% four-year graduation rate (UT IRRIS, fall 2026), 30-hour excess-hours rule (Tex. Educ. Code § 54.014), NACADA median advisor caseload of 296.
- No testimonials, user counts, or study results exist yet. Do not fabricate any.

## Product Principles

1. The AI talks; the rules decide. Every requirement claim traces to catalog data.
2. Say where every fact comes from, and say plainly when something is unverified.
3. Advice, never gatekeeping: grades shape suggestions but never hide a major or course.
4. Save the student money and time: unneeded AP claims, excess hours, and non-transferring courses get flagged.
5. Works with zero setup for an evaluator who clicks a link cold.

## Accessibility & Inclusion

WCAG 2.2 AA target. Must stay readable on a projector (large type, high contrast, no meaning carried by color alone). Full keyboard operation for the plan board, including moving courses without drag-and-drop.
