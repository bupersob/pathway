"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ExternalLink, Sun } from "lucide-react";
import { useStore } from "@/lib/store";
import { summerOptions, SUMMER_RULES } from "@/lib/summer";
import { scheduleToPlan } from "@/lib/schedule";

export default function Summer() {
  const s = useStore();
  const sch = s.active;
  const plan = useMemo(() => (sch ? scheduleToPlan(sch) : undefined), [sch]);
  const options = useMemo(() => (plan ? summerOptions(plan).map((o) => ({ ...o, rules: o.rules.filter((r, i, a) => a.findIndex((x) => x.tccn === r.tccn) === i) })) : []), [plan]);
  if (!s.hydrated) return <div className="page"><div className="loading-line" /></div>;
  const labels = plan?.labels ?? [];
  const summerTerms = sch?.terms.filter((t) => t.kind === "summer") ?? [];
  const planned = summerTerms.flatMap((t) => t.items.map((slot) => ({ slot, label: t.label })));

  const toSummer = (id: string, term: number) => {
    if (!sch) return;
    // The summer right before the term the course was planned for, so it frees that term.
    const semIds = sch.terms.filter((t) => t.kind === "fall" || t.kind === "spring").map((t) => t.id);
    const targetIdx = sch.terms.findIndex((t) => t.id === semIds[term]);
    const before = sch.terms.slice(0, Math.max(targetIdx, 0)).filter((t) => t.kind === "summer").pop() ?? summerTerms[0];
    if (!before) return;
    s.editActive((sc) => {
      const it = sc.terms.flatMap((t) => t.items).find((i) => i.id === id);
      if (!it) return sc;
      return { ...sc, terms: sc.terms.map((t) => ({ ...t, items: t.id === before.id ? [...t.items, it] : t.items.filter((i) => i.id !== id) })) };
    });
  };

  return (
    <div className="page" style={{ maxWidth: 1040 }}>
      <h1>Summer courses</h1>
      <p className="lead">Optional. Texas community colleges number their courses with the Texas Common Course Numbering System, and UT publishes how each one transfers. Pathway matches those courses to the open requirements in your plan.</p>

      {s.profile.summers === false && <div className="callout" style={{ marginBottom: 16 }}><Sun aria-hidden="true" /><p>You said you don&rsquo;t plan to take summer classes. These options are here in case that changes.</p></div>}

      {!plan ? (
        <div className="empty"><h2>No plan yet</h2><p>Build a plan first; summer options come from the requirements still open on it.</p><Link className="btn primary" href="/interview">Go to the interview</Link></div>
      ) : (
        <>
          {planned.length > 0 && (
            <>
              <h2>On your summer plan</h2>
              <ul className="prose">{planned.map(({ slot, label }) => <li key={slot.id}><span className="code">{slot.code ?? slot.title}</span> in {label}</li>)}</ul>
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
                      <td>{summerTerms.length > 0 && <button className="btn sm" onClick={() => toSummer(o.slot.id, o.term)}><Sun aria-hidden="true" /> Plan for summer</button>}</td>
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
