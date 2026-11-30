import { geminiJson, AiError, aiAvailable } from "@/lib/server/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = { question: string; context: string };
type Out = { answer: string; moves: { code: string; term: number; summer: boolean }[] };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    answer: { type: "STRING" },
    moves: { type: "ARRAY", items: { type: "OBJECT", properties: { code: { type: "STRING" }, term: { type: "NUMBER" }, summer: { type: "BOOLEAN" } }, required: ["code", "term", "summer"] } },
  },
  required: ["answer", "moves"],
};

const SYSTEM = `You are Pathway's AI advisor for a UT Austin student looking at their degree plan.
Answer using ONLY the plan, rule-check results, grade statistics, and profile given in the context. If the context does not contain the answer, say so and point the student to their academic advisor or UT's Interactive Degree Audit (IDA). Never invent a requirement, prerequisite, course, professor, or policy.
Keep "answer" under 120 words, in plain sentences.
If, and only if, the student asks you to change the plan (move a course, lighten a term, use summers), propose the change in "moves": each move names a course code or placeholder label exactly as it appears in the plan, the 1-based term number to move it to, and summer=true to place it in the summer after that term. Pathway's rule engine will check each move and reject any that break a prerequisite, so do not claim a move is allowed; say you are suggesting it. Otherwise return an empty "moves" array.`;

export async function POST(req: Request) {
  if (!aiAvailable()) return Response.json({ error: "AI is not configured" }, { status: 503 });
  let body: Body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  const q = String(body.question ?? "").slice(0, 600).trim();
  if (!q) return Response.json({ error: "Ask a question first" }, { status: 400 });
  try {
    const out = await geminiJson<Out>(SYSTEM, [{ role: "user", text: `CONTEXT\n${String(body.context ?? "").slice(0, 14000)}\n\nQUESTION\n${q}` }], SCHEMA, 0.3);
    return Response.json({ answer: String(out.answer ?? "").slice(0, 1200), moves: Array.isArray(out.moves) ? out.moves.slice(0, 6) : [] });
  } catch (e) {
    const err = e as AiError;
    return Response.json({ error: err.message }, { status: err.status ?? 502 });
  }
}
