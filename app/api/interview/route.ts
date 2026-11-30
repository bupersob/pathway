import { geminiJson, AiError, aiAvailable } from "@/lib/server/gemini";
import { cleanUpdates, type ProfileUpdates } from "@/lib/profileUpdates";
import { AP_EXAMS } from "@/lib/ap";
import { PROGRAMS } from "@/lib/data/programs";
import { TOPICS, TOPIC_LABEL, type Topic } from "@/lib/scripted";
import type { ChatMessage, Profile, Status } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = { status: Status; profile: Profile; messages: ChatMessage[]; remaining: Topic[] };
type Out = { reply: string; topic: string; updates: ProfileUpdates };

const nullableStr = { type: "STRING", nullable: true };
const nullableNum = { type: "NUMBER", nullable: true };
const SCHEMA = {
  type: "OBJECT",
  properties: {
    reply: { type: "STRING" },
    topic: { type: "STRING", enum: [...Object.keys(TOPIC_LABEL), "done"] },
    updates: {
      type: "OBJECT",
      properties: {
        name: nullableStr, majorName: nullableStr, startTerm: nullableStr, gpa: nullableNum, gpaScale: nullableNum,
        highestMath: nullableStr, mathConfidence: { type: "STRING", enum: ["low", "medium", "high"], nullable: true },
        apScores: { type: "ARRAY", nullable: true, items: { type: "OBJECT", properties: { exam: { type: "STRING" }, score: { type: "NUMBER" } }, required: ["exam", "score"] } },
        transfer: { type: "ARRAY", nullable: true, items: { type: "STRING" } },
        completed: { type: "ARRAY", nullable: true, items: { type: "STRING" } },
        prior: { type: "ARRAY", nullable: true, items: { type: "OBJECT", properties: { code: { type: "STRING" }, credit: { type: "STRING", enum: ["ib", "dual", "transfer", "cbe", "other"] }, note: { type: "STRING", nullable: true } }, required: ["code", "credit"] } },
        semestersDone: nullableNum, workHours: nullableNum, summers: { type: "BOOLEAN", nullable: true },
        experience: nullableStr, goals: nullableStr,
      },
    },
  },
  required: ["reply", "topic", "updates"],
};

function system(b: Body) {
  const who = b.status === "incoming" ? "an admitted high school senior about to start at UT Austin" : "a current UT Austin student re-planning their degree";
  return `You are Pathway's AI advisor, a friendly and concise academic planning assistant for UT Austin. You are interviewing ${who}.
Your job in this conversation is ONLY to learn facts about the student so Pathway's rule engine can build a degree plan. You never state degree requirements, prerequisites, or credit rules yourself; Pathway's verified catalog data handles those. If the student asks about requirements, say Pathway will show them on the plan.

Topics still needed, in order: ${b.remaining.map((t) => `${t} (${TOPIC_LABEL[t]})`).join(", ") || "none"}.
All topics for this student: ${TOPICS[b.status].join(", ")}.

Rules:
- Skip any topic the student's latest message already answered. Ask about one topic at a time, in the order above. Set "topic" to the topic your reply asks about, or "done" when every topic is covered.
- Keep "reply" under 70 words, warm and plain. Briefly acknowledge what the student just said, then ask the next question.
- Extract every fact from the student's latest message into "updates". Leave fields null when the student did not give them. Do not repeat facts already in the profile.
- majorName must be one of the catalog program names listed below, the closest match to what the student said.
- AP exam names must be exactly one of: ${AP_EXAMS.join("; ")}. Scores are 1-5.
- transfer = Texas Common Course Numbering codes like "MATH 2305" or "HIST 1301" for dual credit or community college courses the student passed.
- completed = UT course codes like "M 408C" the student already passed at UT (current students only).
- prior = any other college-level credit given as the UT course it counts as, e.g. {"code": "M 408M", "credit": "dual", "note": "Multivariable calculus at ACC"}. Use this for IB (credit "ib"), credit by exam ("cbe"), courses at other colleges ("transfer"), or dual credit the student describes by UT equivalent. If the student only names a course (like "linear algebra at a community college") without a code, ask once for the course number, or for its UT equivalent.
- startTerm looks like "Fall 2027".
- For the experience topic: ask one short follow-up question if their answer is vague, then summarize what they shared in "experience" and any career goal in "goals". Mention one concrete way it could shape their plan (for example a relevant elective area), without stating any requirement.
- If the student says they have none for a topic (no AP exams, no dual credit), accept it and move on.
- Never invent facts about the student.

Current profile JSON: ${JSON.stringify(b.profile)}

Catalog program names: ${PROGRAMS.map((p) => p.name).join(" | ")}`;
}

export async function POST(req: Request) {
  if (!aiAvailable()) return Response.json({ error: "AI is not configured" }, { status: 503 });
  let body: Body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  const msgs = (body.messages ?? []).slice(-24).map((m) => ({ role: m.role === "advisor" ? "model" as const : "user" as const, text: String(m.text).slice(0, 1500) }));
  if (!msgs.length || msgs[0].role !== "user") msgs.unshift({ role: "user", text: "(The student opened the interview.)" });
  try {
    const out = await geminiJson<Out>(system(body), msgs, SCHEMA);
    return Response.json({ reply: String(out.reply ?? "").slice(0, 800), topic: out.topic, updates: cleanUpdates(out.updates ?? {}) });
  } catch (e) {
    const err = e as AiError;
    return Response.json({ error: err.message }, { status: err.status ?? 502 });
  }
}
