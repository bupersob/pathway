"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ExternalLink, Sun } from "lucide-react";
import { useStore } from "@/lib/store";
import { summerOptions, SUMMER_RULES } from "@/lib/summer";
import { startTermOf, termLabels } from "@/lib/engine";

export default function Summer() {
  const s = useStore();
  const plan = s.plan;
  const options = useMemo(() => (plan ? summerOptions(plan) : []), [plan]);
  if (!s.hydrated) return <div className="page"><div className="loading-line" /></div>;
  const done = s.profile.status === "current" ? s.profile.semestersDone ?? 0 : 0;
  const labels = termLabels(startTermOf(s.profile), done + (plan?.semesters.length ?? 8) + 1).slice(done);
  const springs = labels.map((l, i) => ({ l, i })).filter((x) => x.l.startsWith("Spring") && x.i < (plan?.semesters.length ?? 0));
  const planned = plan ? plan.summers.flatMap((sum, i) => sum.map((slot) => ({ slot, i }))) : [];

  const toSummer = (id: string, term: number) => {
    // The summer right before the term the course was planned for, so it frees that term.
    const spring = springs.filter((x) => x.i < term).pop() ?? springs[0];
    if (!spring) return;
    s.update((p) => ({ ...p, moves: { ...p.moves, [id]: { kind: "summer", index: spring.i } } }));
  };

  return (
    <div className="page" style={{ maxWidth: 1040 }}>
      <h1>Summer courses</h1>
      <p className="lead">Texas community colleges number their courses with the Texas Common Course Numbering System, and UT publishes how each one transfers. Pathway matches those courses to the open requirements in your plan.</p>

      {s.profile.summers === false && <div className="callout" style={{ marginBottom: 16 }}><Sun aria-hidden="true" /><p>You said you don&rsquo;t plan to take summer classes. These options are here in case that changes.</p></div>}

      {!plan ? (
        <div className="empty"><h2>No plan yet</h2><p>Pick a major in the interview first.</p><Link className="btn primary" href="/interview">Go to the interview</Link></div>
      ) : (
        <>
          {planned.length > 0 && (
            <>
              <h2>On your summer plan</h2>
              <ul className="prose">{planned.map(({ slot, i }) => <li key={slot.id}><span className="code">{slot.code ?? slot.label}</span> in Summer {labels[i]?.split(" ")[1]}</li>)}</ul>
            </>
          )}
          <h2>Requirements you could take at a community college</h2>
          {options.length === 0 ? <p className="muted">None of the courses left on your plan have a common course number match.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>On your plan</th><th>Planned for</th><th>Community college course</th><th>Transfers as</th><th /></tr></thead>
                <tbody>
                  {options.map((o) => (
                    <tr key={o.slot.id}>
                      <td><span className="code">{o.slot.code ?? o.slot.label}</span>{o.slot.code && <div className="tiny">{o.slot.label}</div>}</td>
                      <td className="small">{labels[o.term]}</td>
                      <td>
                        {o.rules.slice(0, 4).map((r) => <div key={r.tccn} className="code" style={{ fontWeight: 500 }}>{r.tccn}</div>)}
                        {o.rules.length > 4 && <div className="tiny">and {o.rules.length - 4} more</div>}
                      </td>
                      <td className="small">
                        {o.rules.slice(0, 4).map((r) => <div key={r.tccn}>{r.ut}</div>)}
                        {Array.from(new Set(o.rules.map((r) => r.note).filter(Boolean))).map((n) => <div key={n} className="tiny" style={{ marginTop: 4 }}>{n}</div>)}
                      </td>
                      <td>{springs.length > 0 && <button className="btn sm" onClick={() => toSummer(o.slot.id, o.term)}><Sun aria-hidden="true" /> Plan for summer</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <h2>Before you enroll</h2>
      <ul className="prose">{SUMMER_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
      <p className="small">Sources: <a href="https://catalog.utexas.edu/general-information/appendices/texas-common-course-numbering-system/" target="_blank" rel="noreferrer">UT catalog, Texas Common Course Numbering System <ExternalLink size={12} /></a>; <a href="https://admissions.utexas.edu/apply/transfer/" target="_blank" rel="noreferrer">UT Office of Admissions, transfer credit resources <ExternalLink size={12} /></a>.</p>
    </div>
  );
}
