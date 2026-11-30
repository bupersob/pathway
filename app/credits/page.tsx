"use client";

import Link from "next/link";
import { CheckCircle2, Clock, ExternalLink, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { AP_FEE_PER_HOUR } from "@/lib/ap";

const VERDICT = {
  claim: { label: "Claim", icon: CheckCircle2, color: "var(--ok)" },
  later: { label: "Decide later", icon: Clock, color: "var(--warn)" },
  skip: { label: "Don't claim", icon: XCircle, color: "var(--ink-3)" },
} as const;

export default function Credits() {
  const s = useStore();
  if (!s.hydrated) return <div className="page"><div className="loading-line" /></div>;
  const program = s.program.plan;
  const prior = s.active?.terms.find((t) => t.kind === "prior")?.items ?? [];
  const claimedInPlan = (course: string) => prior.some((i) => i.credit === "ap" && i.code === course);
  const rows = s.ap.final.map((d) => ({ ...d, choice: (s.active ? (claimedInPlan(d.course) ? "claim" : "skip") : (s.apChoices[d.key] ?? (d.verdict === "claim" ? "claim" : "skip"))) as "claim" | "skip" }));
  const claimHours = rows.filter((r) => r.choice === "claim").reduce((a, r) => a + r.hours, 0);
  const allHours = rows.reduce((a, r) => a + r.hours, 0);
  const recommended = rows.filter((r) => r.verdict === "claim").reduce((a, r) => a + r.hours, 0);

  return (
    <div className="page" style={{ maxWidth: 1040 }}>
      <h1>AP credit</h1>
      <p className="lead">UT does not add AP credit to your record on its own. You claim each course through Student Testing Services and pay ${AP_FEE_PER_HOUR} per credit hour. Claim only what moves your degree forward.</p>

      {!s.profile.apScores.length ? (
        <div className="empty">
          <h2>No AP scores yet</h2>
          <p>Add your scores in the interview, and Pathway will check each one against your degree.</p>
          <Link className="btn primary" href="/interview">Add AP scores</Link>
        </div>
      ) : !program ? (
        <div className="empty"><h2>Choose a major first</h2><p>Pathway needs your degree plan to decide which credit counts.</p><Link className="btn primary" href="/interview">Go to the interview</Link></div>
      ) : (
        <>
          <dl className="summary">
            <div><dt>Pathway recommends claiming</dt><dd>{recommended} <small>hours</small></dd></div>
            <div><dt>You&rsquo;re claiming{s.active ? ` in "${s.active.name}"` : ""}</dt><dd>{claimHours} <small>hours, ${claimHours * AP_FEE_PER_HOUR}</small></dd></div>
            <div><dt>Saved vs. claiming everything</dt><dd>${(allHours - claimHours) * AP_FEE_PER_HOUR}</dd></div>
          </dl>

          <div className="table-wrap">
            <table>
              <thead><tr><th>AP exam</th><th>UT course</th><th className="num">Hours</th><th>Pathway says</th><th>Why</th><th>Your choice</th></tr></thead>
              <tbody>
                {rows.map((d) => {
                  const v = VERDICT[d.verdict];
                  const Icon = v.icon;
                  const choice = d.choice;
                  return (
                    <tr key={d.key}>
                      <td>{d.exam}<div className="tiny">Score {d.score}</div></td>
                      <td className="code">{d.course}</td>
                      <td className="num">{d.hours}</td>
                      <td><span className="verdict" style={{ color: v.color }}><Icon aria-hidden="true" />{v.label}</span></td>
                      <td className="small" style={{ maxWidth: 340 }}>{d.reason}{d.caution && <div className="tiny" style={{ marginTop: 4 }}>UT note: {d.caution}</div>}</td>
                      <td>
                        <div className="seg" role="group" aria-label={`Claim ${d.course}?`}>
                          <button aria-pressed={choice === "claim"} onClick={() => s.setApChoice(d, "claim")}>Claim</button>
                          <button aria-pressed={choice === "skip"} onClick={() => s.setApChoice(d, "skip")}>Skip</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="tiny" style={{ marginTop: 8 }}>Your choices apply to the plan you have open{s.active ? ` ("${s.active.name}")` : ""}, and update it right away: claimed courses move to &ldquo;Credit before UT&rdquo; and the course they replace leaves your semesters.</p>
        </>
      )}

      <h2>The rules behind this page</h2>
      <ul className="prose">
        <li>Claiming costs ${AP_FEE_PER_HOUR} per credit hour, due within 14 days of the petition.</li>
        <li>You can claim eligible scores at any time while you are at UT, so &ldquo;decide later&rdquo; is a real option. Nothing has to be claimed before your first semester.</li>
        <li>UT advises against claiming everything just to reach a higher class standing: extra credit gives no registration advantage and can affect tuition rebates some students qualify for after graduation.</li>
        <li>AP U.S. Government credit (GOV 310L) also requires passing UT&rsquo;s Texas Government test.</li>
        <li>When UT lists several course options for one exam (Calculus BC, Physics C, Statistics), Pathway picks the one your degree uses. Confirm with your advisor before you claim.</li>
      </ul>
      <p className="small">Source: <a href="https://testingservices.utexas.edu/information-incoming-students" target="_blank" rel="noreferrer">UT Student Testing Services, information for incoming students <ExternalLink size={12} /></a> and the <a href="https://testingservices.utexas.edu/search-undergraduate-exams" target="_blank" rel="noreferrer">AP credit table <ExternalLink size={12} /></a>.</p>
    </div>
  );
}
