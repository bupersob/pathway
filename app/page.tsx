"use client";

import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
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
      <p className="lead">
        Pathway&rsquo;s AI advisor asks about your courses, grades, AP scores, and goals, then builds a semester-by-semester plan for your major. Every requirement on the plan comes from the official UT catalog and is checked by rules, not guessed by the AI.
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
          <span>Plan your first year from your high school courses, GPA, and AP scores.</span>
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
        <p><strong>Builds the whole plan</strong>Five majors are hand-checked against the catalog. The other 170-plus degree programs are read live from each program&rsquo;s official Plan of Study.</p>
        <p><strong>Tells you which AP credit to claim</strong>UT charges $10 per credit hour to claim AP credit. Pathway shows which credits fill a requirement and which would cost money for nothing.</p>
        <p><strong>Finds summer courses that transfer</strong>Matches open requirements to Texas community college courses using UT&rsquo;s common course numbering table.</p>
      </div>

      <hr className="divider" />
      <p className="tiny">Pathway is an unofficial student project for an AI and Communication class at UT Austin. It does not replace your academic advisor or UT&rsquo;s Interactive Degree Audit (IDA). Your answers stay in this browser.</p>
    </div>
  );
}
