"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { PILOT_PLANS } from "@/lib/data/plans";
import { MiniCard } from "@/components/PlanBits";
import type { Status } from "@/lib/types";

export default function Home() {
  const router = useRouter();
  const s = useStore();
  const example = PILOT_PLANS[0];
  const terms = ["Fall, year 1", "Spring, year 1", "Fall, year 2", "Spring, year 2"];

  const start = (status: Status) => {
    if (s.status && s.status !== status) s.reset();
    s.update((prev) => ({ ...prev, status, profile: { ...prev.profile, status } }));
    router.push("/interview");
  };
  const openExample = (which: "freshman" | "current") => { s.loadExample(which); router.push("/plan"); };
  const resume = s.hydrated && s.profile.majorSlug;

  return (
    <div className="page">
      <h1>Plan your UT Austin degree</h1>
      <div className="crumbs" style={{ marginBottom: 12 }}><span className="tag blue"><Sparkles aria-hidden="true" /> AI advisor</span><span className="tag green">Rules from the official catalog</span><span className="tag gray">Every major</span></div>
      <p className="lead">
        A course planner for every UT Austin major. Pathway&rsquo;s AI advisor interviews you about the courses, credit, and goals you bring, then lays out a starting plan you can rearrange freely. Every requirement comes from the official UT catalog and is checked by rules, not guessed by the AI.
      </p>

      {resume && (
        <div className="callout blue" style={{ marginBottom: 16 }}>
          <div>
            <p>You have a plan in progress for <strong>{s.profile.majorName}</strong>.</p>
            <div className="btn-row"><button className="btn primary sm" onClick={() => router.push("/plan")}>Open my plan</button><button className="btn sm" onClick={() => router.push("/interview")}>Back to the interview</button></div>
          </div>
        </div>
      )}

      <h2 style={{ marginTop: 8, fontSize: 17 }}>Where are you starting?</h2>
      <div className="choices">
        <button className="choice" onClick={() => start("incoming")}>
          <strong>I&rsquo;m an incoming freshman <ArrowRight aria-hidden="true" /></strong>
          <span>Turn your high school courses, AP scores, and dual credit into a four-year plan.</span>
        </button>
        <button className="choice" onClick={() => start("current")}>
          <strong>I&rsquo;m a current UT student <ArrowRight aria-hidden="true" /></strong>
          <span>Re-plan the rest of your degree from what you have already finished.</span>
        </button>
      </div>
      <p className="small muted">
        Just looking? Open an example plan for an{" "}
        <button className="linkish" onClick={() => openExample("freshman")}>incoming engineering freshman</button> or a{" "}
        <button className="linkish" onClick={() => openExample("current")}>current economics student</button>.
      </p>

      <h2>What a plan looks like</h2>
      <div className="example-frame" aria-label="Example plan, first two years of Electrical and Computer Engineering">
        <div className="mini-board">
          {example.semesters.slice(0, 4).map((sem, i) => (
            <div key={i} className="term" style={{ minHeight: 0 }}>
              <div className="term-head"><strong>{terms[i]}</strong><span className="num">{sem.reduce((a, x) => a + x.hours, 0)} hr</span></div>
              {sem.slice(0, 4).map((slot) => <MiniCard key={slot.id} slot={slot} />)}
              {sem.length > 4 && <div className="term-empty">+{sem.length - 4} more</div>}
            </div>
          ))}
        </div>
        <p className="tiny" style={{ margin: "10px 2px 0" }}>Example: the first two years of UT&rsquo;s suggested plan for Electrical and Computer Engineering (2026–2028 catalog), before any AP credit is applied.</p>
      </div>

      <h2>What Pathway does for you</h2>
      <div className="facts">
        <p><strong>A starting plan, then it&rsquo;s yours</strong>The AI builds a full plan from your answers. Drag courses, add any of 2,500 UT courses, choose between options for each requirement, and keep several versions to compare branches.</p>
        <p><strong>Counts everything you bring</strong>AP, IB, dual credit, other colleges, and math beyond calculus all fill requirements. Pathway tells you which AP credit is worth the $10-per-hour claim fee.</p>
        <p><strong>An AI advisor you can check</strong>The AI reviews your whole plan: it picks courses for open requirements from each requirement&rsquo;s real options, proposes fixes for crowded terms, and flags what to check. Every change it proposes is tested against UT catalog prerequisites first.</p>
      </div>

      <hr className="divider" />
      <p className="tiny">Pathway is an unofficial student project for an AI and Communication class at UT Austin. It does not replace your academic advisor or UT&rsquo;s Interactive Degree Audit (IDA). Your answers stay in this browser.</p>
    </div>
  );
}
