"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, BadgeCheck, ExternalLink, Info, MessageSquare, Printer, RotateCcw, Send, Sparkles, TrendingUp } from "lucide-react";
import { useStore } from "@/lib/store";
import { Board } from "@/components/Board";
import { buildPlan, planHours, semesterLoad, termLabels, validate, slotCodes, type Location } from "@/lib/engine";
import { summerOptions } from "@/lib/summer";
import { norm } from "@/lib/core";
import type { Plan } from "@/lib/types";

type AskEntry = { q: string; a?: string; error?: string; moves?: { text: string; ok: boolean }[] };

export default function PlanPage() {
  const s = useStore();
  const [flashId, setFlashId] = useState<string>();
  const [q, setQ] = useState("");
  const [log, setLog] = useState<AskEntry[]>([]);
  const [asking, setAsking] = useState(false);

  const program = s.program.plan;
  const plan = s.plan;
  const done = s.profile.status === "current" ? s.profile.semestersDone ?? 0 : 0;
  const labels = useMemo(() => termLabels(s.profile.startTerm || "Fall 2027", done + (plan?.semesters.length ?? 8) + 2).slice(done), [s.profile.startTerm, done, plan?.semesters.length]);
  const summerIds = useMemo(() => new Set(plan ? summerOptions(plan).map((o) => o.slot.id) : []), [plan]);

  if (!s.hydrated) return <div className="page wide"><div className="loading-line" /></div>;
  if (!s.profile.majorSlug) {
    return (
      <div className="page">
        <div className="empty">
          <h2>No plan yet</h2>
          <p>Tell the AI advisor your major and a little about yourself, and Pathway builds the plan here.</p>
          <div className="btn-row" style={{ justifyContent: "center" }}>
            <Link className="btn primary" href="/interview">Start the interview</Link>
            <button className="btn" onClick={() => s.loadExample("freshman")}>Show an example plan</button>
          </div>
        </div>
      </div>
    );
  }
  if (s.program.loading || (!program && !s.program.error)) {
    return <div className="page wide"><h1 style={{ fontSize: 28 }}>{s.profile.majorName}</h1><p className="muted">Reading this program&rsquo;s Plan of Study from the UT catalog…</p><div className="loading-line" /></div>;
  }
  if (!program || !plan) {
    return (
      <div className="page">
        <h1 style={{ fontSize: 28 }}>{s.profile.majorName}</h1>
        <div className="callout error"><AlertCircle aria-hidden="true" /><div><p><strong>Pathway could not build this plan.</strong> {s.program.error}</p><p>You can read the requirements on the <a href={`https://catalog.utexas.edu/undergraduate/programs/${s.profile.majorSlug}/`} target="_blank" rel="noreferrer">official catalog page</a>, or <Link href="/interview">choose another major</Link>. The five hand-checked majors always work.</p></div></div>
      </div>
    );
  }

  const errors = s.issues.filter((i) => i.level === "error");
  const others = s.issues.filter((i) => i.level !== "error" && !i.slotId);
  const warnings = s.issues.filter((i) => i.level === "warning" && i.slotId);
  const hours = planHours(plan);
  const lastIndex = plan.semesters.reduce((a, sem, i) => (sem.length ? i : a), 0);
  const credit = { ap: plan.credited.filter((c) => c.creditSource === "ap"), transfer: plan.credited.filter((c) => c.creditSource === "transfer"), done: plan.credited.filter((c) => c.creditSource === "completed") };

  const move = (id: string, loc: Location) => {
    s.update((prev) => ({ ...prev, moves: { ...prev.moves, [id]: loc } }));
    setFlashId(id);
    setTimeout(() => setFlashId(undefined), 1300);
  };

  function context(p: Plan): string {
    const lines: string[] = [];
    lines.push(`Program: ${program!.name} (${program!.totalHours} hours required). Data ${program!.verified ? "hand-checked" : "read automatically"} from the 2026-2028 UT catalog.`);
    program!.notes.forEach((n) => lines.push(`Program rule: ${n}`));
    lines.push(`Student: ${s.status === "current" ? "current UT student" : "incoming freshman"}; AP: ${s.profile.apScores.map((a) => `${a.exam} ${a.score}`).join(", ") || "none"}; transfer: ${s.profile.transfer.join(", ") || "none"}; work ${s.profile.workHours ?? "?"} h/week; summers ${s.profile.summers ? "yes" : "no"}; experience: ${s.profile.experience ?? "n/a"}; goals: ${s.profile.goals ?? "n/a"}.`);
    lines.push(`Credit already earned: ${p.credited.map((c) => `${c.code ?? c.label} (${c.creditNote})`).join("; ") || "none"}.`);
    p.semesters.forEach((sem, i) => {
      lines.push(`Term ${i + 1} (${labels[i]}, ${semesterLoad(sem)} h): ${sem.map((x) => `${x.code ? `${x.code} ${x.label}` : x.label} [${x.hours}h]`).join("; ")}`);
      if (p.summers[i]?.length) lines.push(`Summer after term ${i + 1}: ${p.summers[i].map((x) => x.code ?? x.label).join("; ")}`);
    });
    const iss = validate(p, program!);
    lines.push(`Rule check: ${iss.map((i) => `${i.level}: ${i.message}`).join(" | ") || "no problems"}.`);
    if (s.ready?.gateways.length) lines.push(`Grade data (Fall 2023-Fall 2025): ${s.ready.gateways.map((g) => `${g.code} avg GPA ${g.stat.gpa}, ${Math.round(g.stat.df * 100)}% D/F`).join("; ")}.`);
    if (s.ready?.notes.length) lines.push(`Readiness notes: ${s.ready.notes.join(" ")}`);
    return lines.join("\n");
  }

  async function ask(question: string) {
    const qq = question.trim();
    if (!qq || asking) return;
    setQ("");
    setAsking(true);
    const entry: AskEntry = { q: qq };
    setLog((l) => [...l, entry]);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: qq, context: context(plan!) }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The AI advisor is unavailable.");
      entry.a = data.answer;
      const results: { text: string; ok: boolean }[] = [];
      let moves = { ...s.moves };
      for (const m of (data.moves ?? []) as { code: string; term: number; summer: boolean }[]) {
        const all = [...plan!.semesters.flat(), ...plan!.summers.flat()];
        const target = all.find((x) => x.code && slotCodes(x).includes(norm(m.code))) ?? all.find((x) => x.label.toLowerCase() === String(m.code).toLowerCase());
        const idx = Math.round(Number(m.term)) - 1;
        if (!target || !(idx >= 0 && idx <= plan!.semesters.length)) { results.push({ text: `Skipped "${m.code}": it is not on your plan.`, ok: false }); continue; }
        const loc: Location = { kind: m.summer ? "summer" : "semester", index: idx };
        const trial = { ...moves, [target.id]: loc };
        const before = validate(buildPlan(program!, s.profile, { credits: s.credits, maxLoad: s.ready?.maxLoad ?? 17, firstLoad: s.ready?.firstLoad ?? 17, compact: true, moves }), program!).filter((i) => i.level === "error").length;
        const trialIssues = validate(buildPlan(program!, s.profile, { credits: s.credits, maxLoad: s.ready?.maxLoad ?? 17, firstLoad: s.ready?.firstLoad ?? 17, compact: true, moves: trial }), program!);
        const after = trialIssues.filter((i) => i.level === "error");
        const where = m.summer ? `the summer after term ${idx + 1}` : labels[idx] ?? `term ${idx + 1}`;
        if (after.length > before) {
          results.push({ text: `Rejected moving ${target.code ?? target.label} to ${where}: ${after[after.length - 1].message}`, ok: false });
        } else {
          moves = trial;
          results.push({ text: `Moved ${target.code ?? target.label} to ${where}. Pathway's rules found no new problems.`, ok: true });
        }
      }
      if (results.some((r) => r.ok)) s.set({ moves });
      entry.moves = results;
    } catch (e) {
      entry.error = (e as Error).message;
    } finally {
      setLog((l) => [...l.slice(0, -1), { ...entry }]);
      setAsking(false);
    }
  }

  const suggestions = [
    "Which semester looks hardest, and why?",
    s.profile.summers ? "Move one core class to a summer to lighten my heaviest term." : "Lighten my heaviest term.",
    s.profile.goals || s.profile.experience ? "How does my background fit this plan?" : "What should I do first semester?",
  ];

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h1>{program.name}</h1>
          <div className="crumbs">
            {program.verified ? <span className="tag green"><BadgeCheck aria-hidden="true" /> Hand-checked against the catalog</span> : <span className="tag yellow"><Info aria-hidden="true" /> Read automatically, not yet verified</span>}
            <a href={program.catalogUrl} target="_blank" rel="noreferrer" className="small">Official catalog page <ExternalLink size={13} style={{ verticalAlign: -2 }} /></a>
            <span>{s.profile.status === "current" ? `Remaining plan from ${labels[0]}` : `Starting ${labels[0]}`}</span>
          </div>
        </div>
        <div className="btn-row no-print">
          <Link className="btn" href="/interview"><MessageSquare aria-hidden="true" /> Edit answers</Link>
          {Object.keys(s.moves).length > 0 && <button className="btn" onClick={() => s.set({ moves: {} })}><RotateCcw aria-hidden="true" /> Undo my moves</button>}
          <button className="btn" onClick={() => window.print()}><Printer aria-hidden="true" /> Print or save PDF</button>
        </div>
      </div>

      <dl className="summary">
        <div><dt>Hours on this plan</dt><dd>{hours.total} <small>of {program.totalHours}</small></dd></div>
        <div><dt>Credit you already have</dt><dd>{hours.credited} <small>hours</small></dd></div>
        <div><dt>AP credit to claim</dt><dd>${s.ap.claimCost} <small>{s.ap.savedVsAll > 0 ? `saves $${s.ap.savedVsAll}` : "fee"}</small></dd></div>
        <div><dt>Last term</dt><dd>{labels[lastIndex]} <small>{plan.semesters.length} terms</small></dd></div>
        <div><dt>Rule check</dt><dd style={{ color: errors.length ? "var(--error)" : "var(--ok)" }}>{errors.length ? `${errors.length} to fix` : "Passes"}</dd></div>
      </dl>

      {!program.verified && <div className="callout warn" style={{ marginBottom: 14 }}><AlertTriangle aria-hidden="true" /><p>Pathway read this plan straight from the catalog&rsquo;s Plan of Study and has not hand-checked it. Prerequisite checks cover only the courses Pathway has verified. Confirm everything with your advisor and IDA.</p></div>}

      <div className="plan-layout">
        <div>
          {(plan.credited.length > 0 || plan.unused.length > 0) && (
            <section className="credit-row" aria-label="Credit you already have">
              <h3>Credit you already have <span className="tiny num">{hours.credited} hours, removed from the terms below</span></h3>
              <div className="credit-list">
                {[...credit.ap, ...credit.transfer, ...credit.done].map((c) => (
                  <span key={c.id} className="credit-chip" title={c.creditNote}>
                    <span className="code">{c.code ?? c.label}</span>{!c.code && null}
                    <span className={`tag ${c.creditSource === "ap" ? "yellow" : "green"}`}>{c.creditSource === "ap" ? "AP" : c.creditSource === "transfer" ? "Transfer" : "Done"}</span>
                    <span className="tiny">{c.creditNote}</span>
                  </span>
                ))}
              </div>
              {plan.unused.length > 0 && (
                <p className="tiny" style={{ margin: "8px 0 0" }}>
                  Not used by this degree: {plan.unused.map((u) => `${u.code} (${u.note})`).join("; ")}. It still appears on your transcript and may count if you change majors or add a minor.
                </p>
              )}
            </section>
          )}
          <Board plan={plan} labels={labels} issues={s.issues} grades={s.grades} flashId={flashId} summerSlotIds={summerIds} onMove={move} />
          <p className="tiny" style={{ marginTop: 12 }}>Drag a course to another term, or use its <strong>…</strong> menu. Red outlines are broken prerequisites Pathway verified in the catalog; yellow outlines break UT&rsquo;s suggested order.</p>
        </div>

        <div className="side no-print">
          <section className="panel" aria-label="Rule check">
            <h2>{errors.length ? <AlertCircle style={{ color: "var(--error)" }} aria-hidden="true" /> : <BadgeCheck style={{ color: "var(--ok)" }} aria-hidden="true" />} Rule check</h2>
            {s.issues.length === 0 && <p className="small muted">No problems. Every verified prerequisite comes before the course that needs it.</p>}
            <ul className="issue-list">
              {[...errors, ...warnings].slice(0, 8).map((i, k) => (
                <li key={k} className={i.level}>
                  {i.level === "error" ? <AlertCircle aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
                  <button className="linkish" style={{ color: "var(--ink)" }} onClick={() => { document.getElementById(`slot-${i.slotId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); setFlashId(i.slotId); setTimeout(() => setFlashId(undefined), 1300); }}>{i.message}</button>
                </li>
              ))}
              {others.map((i, k) => <li key={`o${k}`} className={i.level}>{i.level === "warning" ? <AlertTriangle aria-hidden="true" /> : <Info aria-hidden="true" />}<span>{i.message}</span></li>)}
            </ul>
          </section>

          <section className="panel" aria-label="Ask about your plan">
            <h2><Sparkles aria-hidden="true" /> Ask about your plan</h2>
            {s.ai === false ? (
              <p className="small muted">Plan questions need the Gemini AI key, which is not set on this copy of the site. Everything else works without it.</p>
            ) : (
              <>
                {log.length === 0 && <p className="small muted">The AI answers from your plan and Pathway&rsquo;s data only. If it suggests a change, the rule engine checks it before anything moves.</p>}
                <div className="ask-log" aria-live="polite">
                  {log.map((e, i) => (
                    <div key={i}>
                      <div className="ask-q">{e.q}</div>
                      {e.a && <div className="ask-a">{e.a}</div>}
                      {e.error && <div className="callout warn small"><p>{e.error}</p></div>}
                      {e.moves?.map((m, k) => <div key={k} className={`move-result ${m.ok ? "ok" : "rejected"}`}>{m.ok ? <BadgeCheck aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}<span>{m.text}</span></div>)}
                      {!e.a && !e.error && <div className="typing" aria-label="Thinking"><span /><span /><span /></div>}
                    </div>
                  ))}
                </div>
                {log.length === 0 && <div className="chips" style={{ marginBottom: 8 }}>{suggestions.map((t) => <button key={t} className="chip" style={{ textAlign: "left" }} onClick={() => ask(t)} disabled={asking}>{t}</button>)}</div>}
                <form className="compose-row" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
                  <label className="visually-hidden" htmlFor="ask">Question about your plan</label>
                  <input id="ask" className="input" placeholder="Ask a question or request a change" value={q} onChange={(e) => setQ(e.target.value)} disabled={asking} />
                  <button className="btn primary" aria-label="Ask" disabled={asking || !q.trim()}><Send aria-hidden="true" /></button>
                </form>
              </>
            )}
          </section>

          {(s.ready?.notes.length || s.ready?.gateways.length) ? (
            <section className="panel" aria-label="Readiness">
              <h2><TrendingUp aria-hidden="true" /> Getting ready</h2>
              {s.ready.notes.map((n, i) => <p key={i} className="small">{n}</p>)}
              {s.ready.gateways.length > 0 && (
                <>
                  <p className="small" style={{ marginBottom: 6 }}>Early courses where students historically earn lower grades. Plan extra study time:</p>
                  <ul className="issue-list">
                    {s.ready.gateways.slice(0, 5).map((g) => (
                      <li key={g.code} className="info"><Info aria-hidden="true" /><span><span className="code">{g.code}</span>: average {g.stat.gpa.toFixed(2)}, {Math.round(g.stat.df * 100)}% D or F</span></li>
                    ))}
                  </ul>
                  <p className="tiny" style={{ marginTop: 8 }}>UT grade distributions, Fall 2023 to Fall 2025.</p>
                </>
              )}
            </section>
          ) : null}

          {program.notes.length > 0 && (
            <section className="panel" aria-label="Program rules">
              <h2><Info aria-hidden="true" /> Program rules</h2>
              <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{program.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
