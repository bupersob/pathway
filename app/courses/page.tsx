"use client";

import { useEffect, useMemo, useState } from "react";
import { prereqShort } from "@/lib/prereqText";
import { ArrowDown, ArrowUp, ExternalLink } from "lucide-react";
import { useStore } from "@/lib/store";
import { slotCodes } from "@/lib/engine";

type SortKey = "code" | "gpa" | "a" | "df" | "n";

export default function Courses() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [onlyPlan, setOnlyPlan] = useState(Boolean(s.plan));
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "code", dir: 1 });

  const planCodes = useMemo(() => new Set(s.plan ? [...s.plan.semesters.flat(), ...s.plan.summers.flat()].flatMap(slotCodes) : []), [s.plan]);
  const rows = useMemo(() => {
    if (!s.grades) return [];
    const t = q.toLowerCase().trim();
    // Graduate courses (last two digits 80-99) are left out, as everywhere else in Pathway.
    let list = Object.entries(s.grades.courses).filter(([code]) => Number(code.match(/\d(\d\d)[A-Z]*$/)?.[1] ?? 0) < 80).map(([code, v]) => ({ code, ...v }));
    if (onlyPlan && planCodes.size) list = list.filter((r) => planCodes.has(r.code));
    if (t) list = list.filter((r) => r.code.toLowerCase().includes(t) || r.t.toLowerCase().includes(t));
    list.sort((a, b) => {
      const k = sort.key;
      const av = k === "code" ? a.code : a[k];
      const bv = k === "code" ? b.code : b[k];
      return (av < bv ? -1 : av > bv ? 1 : 0) * sort.dir;
    });
    return list.slice(0, 200);
  }, [s.grades, q, onlyPlan, planCodes, sort]);

  const head = (key: SortKey, label: string, num = true) => (
    <th className={num ? "num" : undefined} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort((x) => ({ key, dir: x.key === key ? (x.dir === 1 ? -1 : 1) : key === "code" ? 1 : -1 }))}>
        {label}{sort.key === key && (sort.dir === 1 ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />)}
      </button>
    </th>
  );

  const { ensurePrereqs } = s;
  const rowKey = rows.map((r) => r.code).join(",");
  useEffect(() => {
    const t = setTimeout(() => ensurePrereqs(rowKey ? rowKey.split(",").slice(0, 80) : []), 500);
    return () => clearTimeout(t);
  }, [rowKey, ensurePrereqs]);
  const preCell = (code: string) => {
    const e = s.prereqs[code];
    if (!e || e.loading) return <span className="muted">…</span>;
    if (e.error) return <span className="muted">Not loaded</span>;
    const short = prereqShort(e);
    const extra = e.other.length ? `${short ? "; " : ""}${e.other.join("; ")}` : "";
    return short || extra ? <span title={e.text ?? undefined}>{short}{extra}</span> : <span className="muted">None listed</span>;
  };
  return (
    <div className="page" style={{ maxWidth: 1040 }}>
      <h1>Course data</h1>
      <p className="lead">Recent grade distributions for {s.grades ? Object.keys(s.grades.courses).filter((c) => Number(c.match(/\d(\d\d)[A-Z]*$/)?.[1] ?? 0) < 80).length.toLocaleString() : "UT"} undergraduate courses, combined across every section from {s.grades?.terms[0] ?? "Fall 2023"} to {s.grades?.terms.at(-1) ?? "Fall 2025"}. Pathway uses these numbers to flag tough early courses on your plan.</p>

      <div className="btn-row" style={{ marginBottom: 12 }}>
        <label className="visually-hidden" htmlFor="course-q">Search courses</label>
        <input id="course-q" className="input" style={{ maxWidth: 360 }} placeholder="Search by code or title, like C S 314 or chemistry" value={q} onChange={(e) => setQ(e.target.value)} />
        {planCodes.size > 0 && (
          <div className="seg" role="group" aria-label="Which courses">
            <button aria-pressed={onlyPlan} onClick={() => setOnlyPlan(true)}>On my plan</button>
            <button aria-pressed={!onlyPlan} onClick={() => setOnlyPlan(false)}>All courses</button>
          </div>
        )}
      </div>

      {!s.grades ? <div className="loading-line" /> : rows.length === 0 ? (
        <div className="empty"><p>No courses match &ldquo;{q}&rdquo;.</p></div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr>{head("code", "Course", false)}<th>Title</th><th>Prerequisites</th>{head("gpa", "Avg. grade")}{head("a", "A or A-")}{head("df", "D or F")}{head("n", "Grades")}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code}>
                  <td className="code">{r.code}</td>
                  <td className="small">{r.t}</td>
                  <td className="tiny" style={{ maxWidth: 220 }}>{preCell(r.code)}</td>
                  <td className="num" style={{ color: r.gpa < 3 ? "var(--warn)" : undefined, fontWeight: r.gpa < 3 ? 600 : undefined }}>{r.gpa.toFixed(2)}</td>
                  <td className="num">{Math.round(r.a * 100)}%</td>
                  <td className="num" style={{ color: r.df >= 0.08 ? "var(--warn)" : undefined, fontWeight: r.df >= 0.08 ? 600 : undefined }}>{Math.round(r.df * 100)}%</td>
                  <td className="num">{r.n.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="tiny" style={{ marginTop: 8 }}>Showing up to 200 rows. Prerequisites come from the UT catalog and load for the first 80 rows; search for a course to see its own. Courses with fewer than 40 letter grades in this period are left out. Average grade uses UT&rsquo;s grade points (A = 4.0, A- = 3.67, and so on).</p>

      <h2>Instructors</h2>
      <p className="prose">Pathway does not rate instructors, and it never invents a rating. UT publishes overall course and instructor ratings from its course evaluations, and anyone with a UT EID can see the full results. Look up a course&rsquo;s recent instructors there:</p>
      <ul className="prose">
        <li><a href="https://testingservices.utexas.edu/cis/results" target="_blank" rel="noreferrer">UT course evaluation results <ExternalLink size={12} /></a></li>
        <li><a href="https://reports.utexas.edu/spotlight-data/ut-course-grade-distributions" target="_blank" rel="noreferrer">UT course grade distributions dashboard <ExternalLink size={12} /></a></li>
      </ul>
      <p className="small">Data: grade counts from UT&rsquo;s public grade distribution reports, as compiled in the open <a href="https://github.com/DereC4/ut-grade-data" target="_blank" rel="noreferrer">ut-grade-data</a> repository, aggregated by Pathway.</p>
    </div>
  );
}
