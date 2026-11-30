import fs from "node:fs";
import { parsePlanOfStudy } from "../lib/server/catalog";
const html = fs.readFileSync("tests/fixture-plangrid.html", "utf8");
const p = parsePlanOfStudy(html, "nursing-bsn", "x");
if (!p) { console.error("PARSE FAILED"); process.exit(1); }
console.log(p.name, p.totalHours, p.semesters.length);
p.semesters.forEach((s, i) => console.log(i + 1, s.map((x) => `${x.code ?? x.label}${x.alts ? "/" + x.alts : ""}:${x.hours}:${x.category}${x.core ? ":" + x.core : ""}${x.fill ? ":" + x.fill : ""}`).join(" | ")));
