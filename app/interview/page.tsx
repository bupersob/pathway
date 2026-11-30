"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Check, Circle, LayoutGrid, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { mergeProfile, type ProfileUpdates } from "@/lib/profileUpdates";
import { nextTopic, parseAnswer, questionFor, topicDone, TOPICS, TOPIC_LABEL, type Topic } from "@/lib/scripted";
import { QuickInput } from "@/components/QuickInput";
import type { ChatMessage, Profile, Status } from "@/lib/types";

function describe(t: Topic, p: Profile, asked: Set<Topic>): string | undefined {
  switch (t) {
    case "major": return p.majorName;
    case "start": return p.startTerm;
    case "gpa": return p.gpa != null ? `${p.gpaScale === 100 ? p.gpa : p.gpa.toFixed(2)}${p.gpaScale ? ` on a ${p.gpaScale === 100 ? "100-point" : `${p.gpaScale.toFixed(1)}`} scale` : ""}` : asked.has("gpa") ? "Skipped" : undefined;
    case "math": return [p.highestMath, p.mathConfidence && `${p.mathConfidence} confidence`].filter(Boolean).join(", ") || undefined;
    case "ap": return p.apScores.length ? p.apScores.map((s) => `${s.exam} ${s.score}`).join(", ") : asked.has("ap") ? "None" : undefined;
    case "transfer": {
      const all = [...p.transfer, ...(p.prior ?? []).map((x) => `${x.code} (${x.credit === "ib" ? "IB" : x.credit === "cbe" ? "credit by exam" : x.credit === "dual" ? "dual credit" : "transfer"})`)];
      return all.length ? all.join(", ") : asked.has("transfer") ? "None" : undefined;
    }
    case "completed": return p.semestersDone != null ? `${p.semestersDone} semester${p.semestersDone === 1 ? "" : "s"}${p.completed.length ? `; ${p.completed.join(", ")}` : ""}` : undefined;
    case "work": return p.workHours != null ? `${p.workHours} hours a week` : undefined;
    case "summers": return p.summers == null ? undefined : p.summers ? "Open to summer classes" : "No summer classes";
    case "experience": return p.experience ?? (asked.has("experience") ? "Skipped" : undefined);
  }
}

export default function Interview() {
  const s = useStore();
  const router = useRouter();
  const status = s.status;
  const asked = useMemo(() => new Set(s.asked), [s.asked]);
  const [aiTopic, setAiTopic] = useState<Topic | "done" | undefined>();
  const [override, setOverride] = useState<Topic>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiFailed, setAiFailed] = useState<string>();
  const endRef = useRef<HTMLDivElement>(null);
  const useAi = s.ai === true && !aiFailed;

  const scriptedNext = status ? nextTopic(status, s.profile, asked) : undefined;
  const topic: Topic | undefined = override ?? (useAi && aiTopic && aiTopic !== "done" && !topicDone(aiTopic, s.profile, asked) ? aiTopic : scriptedNext);
  const finished = status && !scriptedNext && !override;

  useEffect(() => {
    if (!s.hydrated || !status || s.messages.length > 0) return;
    const first = nextTopic(status, s.profile, asked);
    const hello = status === "incoming"
      ? "Hi! I'm Pathway's advisor. I'll ask a few quick questions about your background, then build your four-year plan. Type answers in your own words or use the buttons."
      : "Hi! I'm Pathway's advisor. I'll ask what you have finished so far, then rebuild the rest of your plan. Type answers in your own words or use the buttons.";
    s.set({ messages: [{ role: "advisor", text: `${hello}\n\n${first ? questionFor(first, status, s.profile) : ""}`.trim() }] });
  }, [s.hydrated, status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [s.messages.length, busy]);

  if (!s.hydrated) return <div className="page"><div className="loading-line" /></div>;

  if (!status) {
    const pick = (st: Status) => s.update((prev) => ({ ...prev, status: st, profile: { ...prev.profile, status: st } }));
    return (
      <div className="page">
        <h1>AI interview</h1>
        <p className="lead">First, which describes you?</p>
        <div className="choices">
          <button className="choice" onClick={() => pick("incoming")}><strong>Incoming freshman</strong><span>Starting at UT next semester or next year.</span></button>
          <button className="choice" onClick={() => pick("current")}><strong>Current UT student</strong><span>Already taking classes at UT.</span></button>
        </div>
      </div>
    );
  }

  async function send(raw: string, direct?: ProfileUpdates) {
    const msg = raw.trim();
    if (!msg || busy || !status) return;
    const current = topic;
    setText("");
    setOverride(undefined);
    const studentMsg: ChatMessage = { role: "student", text: msg };
    const messages = [...s.messages, studentMsg];
    let profile = s.profile;
    let askedNow = new Set(asked);

    if (direct) {
      // Structured inputs send the full list, so lists replace instead of merging.
      const { apScores, transfer, completed, prior, ...rest } = direct;
      profile = mergeProfile({ ...profile, apScores: apScores ?? profile.apScores, transfer: transfer ?? profile.transfer, completed: completed ?? profile.completed, prior: prior ?? profile.prior }, rest);
      if (current) askedNow.add(current);
    } else if (!useAi && current) {
      const { updates, understood } = parseAnswer(current, msg);
      if (!understood) {
        const retry = current === "major"
          ? "I couldn't match that to a UT degree program. Try the name as it appears in the catalog, or pick from the list."
          : `Sorry, I didn't catch that. ${questionFor(current, status, profile)}`;
        s.set({ messages: [...messages, { role: "advisor", text: retry }] });
        return;
      }
      profile = mergeProfile(profile, updates);
      askedNow.add(current);
    }

    s.set({ messages, profile, asked: Array.from(askedNow) });

    if (useAi) {
      setBusy(true);
      try {
        const remaining = TOPICS[status].filter((t) => !askedNow.has(t) && !(t === "major" && profile.majorSlug));
        const res = await fetch("/api/interview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status, profile, messages, remaining }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "The AI advisor is unavailable.");
        let merged = mergeProfile(profile, data.updates ?? {});
        // Safety net: if the AI extracted nothing for the topic it asked about, try Pathway's own parser.
        if (current && !direct && !topicDone(current, merged, new Set())) {
          const local = parseAnswer(current, msg);
          if (local.understood) merged = mergeProfile(merged, local.updates);
        }
        const nextT = data.topic as Topic | "done";
        if (current && !direct && (nextT !== current || topicDone(current, merged, askedNow))) askedNow.add(current);
        setAiTopic(nextT);
        // If the AI asks about something the student just answered, add the real next question.
        const realNext = nextTopic(status, merged, askedNow);
        const stale = nextT !== "done" && topicDone(nextT, merged, askedNow) && realNext !== nextT;
        const closing = !realNext && nextT === "done" ? "" : "";
        const reply = stale && realNext && !/\?\s*$/.test(String(data.reply).trim()) ? `${data.reply}\n\n${questionFor(realNext, status, merged)}` : stale && realNext ? `${String(data.reply).replace(/[^.!\n]*\?\s*$/, "").trim()}\n\n${questionFor(realNext, status, merged)}`.trim() : !realNext ? `${data.reply}${closing}\n\nThat's everything I need. Open your plan with the button above; you can change any answer here later.` : data.reply;
        if (stale) setAiTopic(realNext);
        s.set({ profile: merged, asked: Array.from(askedNow), messages: [...messages, { role: "advisor", text: reply }] });
      } catch (e) {
        setAiFailed((e as Error).message);
        const fallbackNext = nextTopic(status, profile, askedNow);
        s.set({ messages: [...messages, { role: "advisor", text: `My AI connection dropped, so I'll continue with guided questions.${fallbackNext ? `\n\n${questionFor(fallbackNext, status, profile)}` : ""}` }] });
      } finally {
        setBusy(false);
      }
      return;
    }

    const n = nextTopic(status, profile, askedNow);
    const reply = n ? questionFor(n, status, profile) : "That's everything I need. Your plan is ready. Open it with the button below, and you can come back here any time to change an answer.";
    s.set({ messages: [...messages, { role: "advisor", text: reply }] });
  }

  const doneCount = TOPICS[status].filter((t) => describe(t, s.profile, asked) !== undefined).length;

  return (
    <div className="page wide" style={{ maxWidth: 1240 }}>
      <div className="page-head">
        <div>
          <h1>AI interview</h1>
          <div className="crumbs">
            <span>{status === "incoming" ? "Incoming freshman" : "Current UT student"}</span>
            <span aria-hidden="true">·</span>
            <span>{useAi ? <><Sparkles size={14} style={{ verticalAlign: -2 }} aria-hidden="true" /> Gemini is reading your answers</> : "Guided questions (rule-based)"}</span>
          </div>
        </div>
        <button className="btn primary" disabled={!s.profile.majorSlug} onClick={() => { s.set({ interviewDone: true }); router.push("/plan"); }}>
          <LayoutGrid aria-hidden="true" /> {finished ? "Open my plan" : "Build my plan now"}
        </button>
      </div>
      {aiFailed && <div className="callout warn" style={{ marginBottom: 12 }}><p>The AI advisor could not be reached ({aiFailed}). Pathway switched to guided questions, which work the same way.</p></div>}

      <div className="interview">
        <section aria-label="Conversation">
          <div className="chat" aria-live="polite">
            {s.messages.map((m, i) => (
              <div key={i} className="msg">
                <div className={`avatar ${m.role}`} aria-hidden="true">{m.role === "advisor" ? <Sparkles /> : (s.profile.name?.[0] ?? "Y")}</div>
                <div><div className="who">{m.role === "advisor" ? "Pathway advisor" : "You"}</div><div className="body">{m.text}</div></div>
              </div>
            ))}
            {busy && <div className="msg"><div className="avatar advisor" aria-hidden="true"><Sparkles /></div><div><div className="who">Pathway advisor</div><div className="typing" aria-label="Advisor is typing"><span /><span /><span /></div></div></div>}
            <div ref={endRef} />
          </div>

          <div className="composer">
            {topic && !finished && <QuickInput topic={topic} status={status} onSubmit={send} disabled={busy} />}
            {finished && (
              <div className="callout blue" style={{ marginBottom: 10 }}>
                <p>Interview complete. <button className="linkish" onClick={() => { s.set({ interviewDone: true }); router.push("/plan"); }}>Open your plan</button>, or keep typing to add details.</p>
              </div>
            )}
            <form className="compose-row" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <label className="visually-hidden" htmlFor="answer">Your answer</label>
              <textarea
                id="answer"
                className="textarea"
                rows={1}
                placeholder={topic ? `Answer in your own words${useAi ? "" : ", or use the buttons above"}` : "Add anything else"}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
                disabled={busy}
              />
              <button className="btn primary" type="submit" disabled={busy || !text.trim()} aria-label="Send answer"><ArrowUp aria-hidden="true" /></button>
            </form>
          </div>
        </section>

        <aside className="knows" aria-label="What Pathway knows">
          <h2>What Pathway knows <span className="tiny num">({doneCount}/{TOPICS[status].length})</span></h2>
          <dl>
            {TOPICS[status].map((t) => {
              const v = describe(t, s.profile, asked);
              return (
                <div key={t} className="row">
                  {v !== undefined ? <Check className="check" aria-label="Answered" /> : <Circle className="pending" aria-label="Not answered yet" />}
                  <div>
                    <dt>{TOPIC_LABEL[t]}</dt>
                    <dd>{v ?? <span className="tiny">Not asked yet</span>}</dd>
                    {v !== undefined && t !== topic && <button className="linkish tiny" onClick={() => setOverride(t)}>Change</button>}
                  </div>
                </div>
              );
            })}
          </dl>
        </aside>
      </div>
    </div>
  );
}
