"use client";

import { useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { PROGRAMS } from "@/lib/data/programs";
import { PILOT_ALIASES } from "@/lib/data/plans";
import { AP_EXAMS } from "@/lib/ap";
import { TCCN } from "@/lib/data/tccn";
import type { ProfileUpdates } from "@/lib/profileUpdates";
import type { ApScore, Status } from "@/lib/types";
import type { Topic } from "@/lib/scripted";
import { norm } from "@/lib/core";

type Props = { topic: Topic; status: Status; disabled?: boolean; onSubmit: (text: string, updates?: ProfileUpdates) => void };

const TERMS_IN = ["Fall 2027", "Spring 2028", "Fall 2028"];
const TERMS_CUR = ["Fall 2024", "Spring 2025", "Fall 2025", "Spring 2026", "Fall 2026"];

function MajorPicker({ onSubmit, disabled }: Pick<Props, "onSubmit" | "disabled">) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useMemo(() => {
    const t = q.toLowerCase().trim();
    const verified = PROGRAMS.filter((p) => PILOT_ALIASES[p.slug]);
    if (!t) return verified;
    return PROGRAMS.filter((p) => p.name.toLowerCase().includes(t)).slice(0, 40);
  }, [q]);
  const choose = (name: string) => { onSubmit(name, { majorName: name }); setQ(""); };
  return (
    <div className="combo">
      <label className="quick-title" htmlFor="major-q">Search UT degree programs</label>
      <input
        id="major-q" className="input" role="combobox" aria-expanded="true" aria-controls="major-list" autoComplete="off"
        placeholder="Start typing a major, like nursing or finance" value={q} disabled={disabled}
        onChange={(e) => { setQ(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && list[active]) { e.preventDefault(); choose(list[active].name); }
        }}
      />
      <div id="major-list" role="listbox" style={{ marginTop: 6, maxHeight: 220, overflowY: "auto", display: "grid", gap: 2 }}>
        {!q && <div className="tiny" style={{ padding: "2px 2px 4px" }}>Hand-checked majors. Type to search all {PROGRAMS.length} programs.</div>}
        {list.map((p, i) => (
          <button key={p.slug} role="option" aria-selected={i === active} className="chip" style={{ textAlign: "left", borderRadius: 6, display: "flex", justifyContent: "space-between", background: i === active ? "var(--hover)" : undefined }} onClick={() => choose(p.name)} disabled={disabled}>
            <span>{p.name}</span>
            {PILOT_ALIASES[p.slug] ? <span className="tag green">Verified</span> : <span className="tag gray">From catalog</span>}
          </button>
        ))}
        {q && list.length === 0 && <div className="tiny">No program matches. Try a shorter word.</div>}
      </div>
    </div>
  );
}

function ApPicker({ onSubmit, disabled }: Pick<Props, "onSubmit" | "disabled">) {
  const s = useStore();
  const [items, setItems] = useState<ApScore[]>(s.profile.apScores);
  const [exam, setExam] = useState("");
  const [score, setScore] = useState(0);
  const add = () => {
    if (!exam || !score) return;
    setItems((xs) => [...xs.filter((x) => x.exam !== exam), { exam, score }]);
    setExam(""); setScore(0);
  };
  const text = items.length ? `My AP scores: ${items.map((i) => `${i.exam} ${i.score}`).join(", ")}.` : "I haven't taken any AP exams.";
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="quick-title">Add each AP exam and score</div>
      <div className="btn-row">
        <label className="visually-hidden" htmlFor="ap-exam">AP exam</label>
        <select id="ap-exam" className="select" style={{ maxWidth: 320 }} value={exam} onChange={(e) => setExam(e.target.value)} disabled={disabled}>
          <option value="">Choose an exam</option>
          {AP_EXAMS.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
        <div className="chips" role="group" aria-label="Score">
          {[1, 2, 3, 4, 5].map((n) => <button key={n} className="chip" aria-pressed={score === n} onClick={() => setScore(n)} disabled={disabled}>{n}</button>)}
        </div>
        <button className="btn sm" onClick={add} disabled={disabled || !exam || !score}><Plus aria-hidden="true" /> Add</button>
      </div>
      {items.length > 0 && (
        <div className="ap-list">
          {items.map((i) => (
            <span key={i.exam} className="tag blue" style={{ fontSize: 13.5, lineHeight: "24px" }}>
              {i.exam}: {i.score}
              <button className="card-btn" aria-label={`Remove ${i.exam}`} onClick={() => setItems((xs) => xs.filter((x) => x.exam !== i.exam))}><X size={13} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="btn-row">
        <button className="btn primary sm" onClick={() => onSubmit(text, { apScores: items })} disabled={disabled || (!items.length && !s.profile.apScores.length && false)}>{items.length ? "Save these scores" : "I have no AP scores"}</button>
      </div>
    </div>
  );
}

type Prior = NonNullable<ProfileUpdates["prior"]>[number];
const CREDIT_KINDS: { id: Prior["credit"]; label: string }[] = [
  { id: "dual", label: "Dual credit" }, { id: "transfer", label: "Other college" }, { id: "ib", label: "IB" }, { id: "cbe", label: "Credit by exam" }, { id: "other", label: "Other" },
];

function TransferPicker({ onSubmit, disabled }: Pick<Props, "onSubmit" | "disabled">) {
  const s = useStore();
  const [items, setItems] = useState<string[]>(s.profile.transfer);
  const [prior, setPrior] = useState<Prior[]>(s.profile.prior ?? []);
  const [q, setQ] = useState("");
  const [ut, setUt] = useState("");
  const [kind, setKind] = useState<Prior["credit"]>("dual");
  const tccnCode = q.toUpperCase().replace(/([A-Z]{4})\s*(\d{4})/, "$1 $2").trim();
  const valid = TCCN.some((r) => r.tccn === tccnCode);
  const add = () => { if (valid) { setItems((xs) => Array.from(new Set([...xs, tccnCode]))); setQ(""); } };
  const utCode = norm(ut);
  const utValid = /^[A-Z][A-Z ]{0,5} \d{3}[A-Z]{0,2}$/.test(utCode);
  const known = s.catalog.find((c) => c.code === utCode);
  const addUt = () => { if (utValid) { setPrior((xs) => [...xs.filter((x) => x.code !== utCode), { code: utCode, credit: kind }]); setUt(""); } };
  const summary = [...items, ...prior.map((p) => `${p.code} (${CREDIT_KINDS.find((k) => k.id === p.credit)?.label})`)];
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <label className="quick-title" htmlFor="tccn">Texas college course number (dual credit or community college)</label>
        <div className="btn-row">
          <input id="tccn" className="input" style={{ maxWidth: 200 }} list="tccn-list" placeholder="e.g. HIST 1301" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} disabled={disabled} />
          <datalist id="tccn-list">{TCCN.map((r) => <option key={r.tccn} value={r.tccn}>{`UT ${r.ut}`}</option>)}</datalist>
          <button className="btn sm" onClick={add} disabled={disabled || !valid}><Plus aria-hidden="true" /> Add</button>
          {q && !valid && <span className="tiny">Not in Pathway&rsquo;s table. Enter it below as the UT course it counts as.</span>}
        </div>
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        <label className="quick-title" htmlFor="utc">Any other credit, entered as the UT course it counts as</label>
        <div className="btn-row">
          <input id="utc" className="input" style={{ maxWidth: 160 }} list="ut-list" placeholder="e.g. M 408M" value={ut} onChange={(e) => setUt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addUt(); } }} disabled={disabled} />
          <datalist id="ut-list">{s.catalog.slice(0, 3000).map((c) => <option key={c.code} value={c.code}>{c.title}</option>)}</datalist>
          <select className="select" style={{ width: "auto" }} value={kind} onChange={(e) => setKind(e.target.value as Prior["credit"])} aria-label="Type of credit" disabled={disabled}>
            {CREDIT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <button className="btn sm" onClick={addUt} disabled={disabled || !utValid}><Plus aria-hidden="true" /> Add</button>
          {ut && utValid && <span className="tiny">{known ? known.title : "Not in Pathway's course list; it will be added as entered."}</span>}
        </div>
        <span className="tiny">Use UT&rsquo;s transfer tool (ATE) or your college&rsquo;s transfer guide to find the UT equivalent. Higher math like multivariable calculus or linear algebra counts here too.</span>
      </div>
      {summary.length > 0 && (
        <div className="ap-list">
          {items.map((c) => <span key={c} className="tag green" style={{ fontSize: 13.5, lineHeight: "24px" }}>{c} → {TCCN.find((r) => r.tccn === c)?.ut}<button className="card-btn" aria-label={`Remove ${c}`} onClick={() => setItems((xs) => xs.filter((x) => x !== c))}><X size={13} /></button></span>)}
          {prior.map((p) => <span key={p.code} className="tag green" style={{ fontSize: 13.5, lineHeight: "24px" }}>{p.code} · {CREDIT_KINDS.find((k) => k.id === p.credit)?.label}<button className="card-btn" aria-label={`Remove ${p.code}`} onClick={() => setPrior((xs) => xs.filter((x) => x.code !== p.code))}><X size={13} /></button></span>)}
        </div>
      )}
      <div className="btn-row"><button className="btn primary sm" onClick={() => onSubmit(summary.length ? `My other college credit: ${summary.join(", ")}.` : "No other college credit.", { transfer: items, prior })} disabled={disabled}>{summary.length ? "Save this credit" : "None"}</button></div>
    </div>
  );
}

function CompletedPicker({ onSubmit, disabled }: Pick<Props, "onSubmit" | "disabled">) {
  const s = useStore();
  const [sems, setSems] = useState<number>(s.profile.semestersDone ?? 0);
  const [done, setDone] = useState<string[]>(s.profile.completed);
  const [extra, setExtra] = useState("");
  const plan = s.program.plan;
  const codes = plan ? plan.semesters.slice(0, Math.max(sems + 1, 2)).flat().filter((x) => x.code) : [];
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="quick-title">Semesters finished at UT</div>
      <div className="chips">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} className="chip" aria-pressed={sems === n} onClick={() => setSems(n)} disabled={disabled}>{n}</button>)}</div>
      {plan && sems > 0 && (
        <>
          <div className="quick-title">Courses from your plan that you have passed</div>
          <div className="chips">
            {codes.map((c) => {
              const on = done.includes(c.code!);
              return <button key={c.id} className="chip" aria-pressed={on} onClick={() => setDone((d) => (on ? d.filter((x) => x !== c.code) : [...d, c.code!]))} disabled={disabled}>{c.code}</button>;
            })}
          </div>
        </>
      )}
      {!plan && <div className="tiny">Loading your major&rsquo;s plan…</div>}
      {sems > 0 && (
        <div className="field">
          <label className="quick-title" htmlFor="extra-done">Other UT courses you passed (codes, separated by commas)</label>
          <input id="extra-done" className="input" placeholder="e.g. PSY 301, SDS 302F" value={extra} onChange={(e) => setExtra(e.target.value)} disabled={disabled} />
        </div>
      )}
      <div className="btn-row"><button className="btn primary sm" disabled={disabled || !sems} onClick={() => {
        const more = (extra.toUpperCase().match(/\b(?:[A-Z]{1,3} [A-Z]|[A-Z]{1,3})\s?\d{3}[A-Z]{0,2}\b/g) ?? []).map(norm);
        const all = Array.from(new Set([...done, ...more]));
        onSubmit(`I've finished ${sems} semester${sems === 1 ? "" : "s"}${all.length ? ` and passed ${all.join(", ")}` : ""}.`, { semestersDone: sems, completed: all });
      }}>Save</button></div>
    </div>
  );
}

export function QuickInput({ topic, status, onSubmit, disabled }: Props) {
  const s = useStore();
  const [gpa, setGpa] = useState("");
  const [scale, setScale] = useState(4);
  const [conf, setConf] = useState<"low" | "medium" | "high" | "">("");
  const [math, setMath] = useState("");
  const [exp, setExp] = useState("");

  let body: React.ReactNode = null;
  switch (topic) {
    case "major": body = <MajorPicker onSubmit={onSubmit} disabled={disabled} />; break;
    case "start":
      body = (<><div className="quick-title">First semester at UT</div><div className="chips">{(status === "incoming" ? TERMS_IN : TERMS_CUR).map((t) => <button key={t} className="chip" onClick={() => onSubmit(status === "incoming" ? `I start in ${t}.` : `I started in ${t}.`, { startTerm: t })} disabled={disabled}>{t}</button>)}</div></>);
      break;
    case "gpa":
      body = (
        <>
          <div className="quick-title">{status === "incoming" ? "High school GPA" : "UT GPA"}</div>
          <div className="btn-row">
            <label className="visually-hidden" htmlFor="gpa">GPA</label>
            <input id="gpa" className="input num" style={{ width: 110 }} inputMode="decimal" placeholder="3.8" value={gpa} onChange={(e) => setGpa(e.target.value)} disabled={disabled} />
            {status === "incoming" && <div className="seg" role="group" aria-label="GPA scale">{[4, 5, 100].map((n) => <button key={n} aria-pressed={scale === n} onClick={() => setScale(n)}>{n === 100 ? "100-point" : `${n}.0 scale`}</button>)}</div>}
            <button className="btn primary sm" disabled={disabled || !(Number(gpa) > 0)} onClick={() => onSubmit(`My GPA is ${gpa}${status === "incoming" ? ` on a ${scale === 100 ? "100-point" : `${scale}.0`} scale` : ""}.`, { gpa: Number(gpa), gpaScale: status === "incoming" ? scale : 4 })}>Save</button>
            <button className="btn ghost sm" disabled={disabled} onClick={() => onSubmit("I'd rather skip GPA.", {})}>Skip</button>
          </div>
        </>
      );
      break;
    case "math":
      body = (
        <>
          <div className="quick-title">Highest math finished</div>
          <div className="chips">{["Beyond calculus (multivariable, linear algebra)", "Calculus BC", "Calculus AB", "Precalculus", "Algebra II"].map((m) => <button key={m} className="chip" aria-pressed={math === m} onClick={() => setMath(m)} disabled={disabled}>{m}</button>)}</div>
          <div className="quick-title">How comfortable are you with math?</div>
          <div className="chips">{(["low", "medium", "high"] as const).map((c) => <button key={c} className="chip" aria-pressed={conf === c} onClick={() => setConf(c)} disabled={disabled}>{c === "low" ? "Not very" : c === "medium" ? "Somewhat" : "Very"}</button>)}</div>
          <div className="btn-row"><button className="btn primary sm" disabled={disabled || !math || !conf} onClick={() => onSubmit(`I've finished ${math}, and I'm ${conf === "low" ? "not very" : conf === "medium" ? "somewhat" : "very"} comfortable with math.`, { highestMath: math, mathConfidence: conf as "low" })}>Save</button></div>
        </>
      );
      break;
    case "ap": body = <ApPicker onSubmit={onSubmit} disabled={disabled} />; break;
    case "transfer": body = <TransferPicker onSubmit={onSubmit} disabled={disabled} />; break;
    case "completed": body = <CompletedPicker onSubmit={onSubmit} disabled={disabled} />; break;
    case "work":
      body = (<><div className="quick-title">Hours of paid work per week during the semester</div><div className="chips">{[0, 5, 10, 15, 20, 30].map((h) => <button key={h} className="chip" onClick={() => onSubmit(h === 0 ? "I won't be working." : `About ${h} hours a week.`, { workHours: h })} disabled={disabled}>{h === 0 ? "None" : h === 30 ? "30+" : `${h}`}</button>)}</div></>);
      break;
    case "summers":
      body = (<><div className="quick-title">Open to summer classes?</div><div className="chips"><button className="chip" onClick={() => onSubmit("Yes, I'm open to summer classes.", { summers: true })} disabled={disabled}>Yes</button><button className="chip" onClick={() => onSubmit("No summer classes for me.", { summers: false })} disabled={disabled}>No</button></div></>);
      break;
    case "experience":
      body = s.ai ? <div className="tiny">Type your answer below. The AI may ask one follow-up question.</div> : (
        <>
          <label className="quick-title" htmlFor="exp">Clubs, projects, jobs, research, and goals</label>
          <textarea id="exp" className="textarea" rows={2} value={exp} onChange={(e) => setExp(e.target.value)} disabled={disabled} placeholder="e.g. Robotics club for three years; I want to work on medical devices." />
          <div className="btn-row"><button className="btn primary sm" disabled={disabled || !exp.trim()} onClick={() => onSubmit(exp, { experience: exp })}>Save</button><button className="btn ghost sm" disabled={disabled} onClick={() => onSubmit("Nothing to add.", {})}>Skip</button></div>
        </>
      );
      break;
  }
  return <div className="quick">{body}</div>;
}
