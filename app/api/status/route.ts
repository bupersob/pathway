import { aiAvailable, lastModel, probeModels } from "@/lib/server/gemini";
import { POST as suggest } from "../suggest/route";
import { POST as review } from "../review/route";
import { POST as ask } from "../ask/route";
import { POST as interview } from "../interview/route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

let checked: { at: number; value: unknown } | undefined;

const call = async (fn: (r: Request) => Promise<Response>, body: unknown) => {
  const t0 = Date.now();
  const res = await fn(new Request("http://local/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: res.status, ms: Date.now() - t0, model: lastModel, body: await res.json() };
};

/** GET /api/status -> {ai}. GET /api/status?check=1 runs each AI feature once on sample data (cached 10 minutes). */
export async function GET(req: Request) {
  const check = new URL(req.url).searchParams.get("check");
  const model = new URL(req.url).searchParams.get("model") ?? undefined;
  if (check === "list" && aiAvailable()) return Response.json(await probeModels(undefined, true));
  if (check === "models" && aiAvailable()) return Response.json(await probeModels(model));
  if (!check || !aiAvailable()) return Response.json({ ai: aiAvailable() });
  const runs: Record<string, () => Promise<unknown>> = {
    suggest: () => call(suggest, { program: "Electrical and Computer Engineering", profile: "Goals: computer architecture. Experience: FRC robotics.", planned: ["ECE 306"], open: [{ id: "a", label: "Visual and Performing Arts", options: [{ code: "ARH 301", title: "Introduction to Visual Arts" }, { code: "MUS 307", title: "Music Literature" }] }] }),
    review: () => call(review, { terms: 8, context: "Program: Electrical and Computer Engineering.\nStudent: incoming freshman; summers maybe; goals: computer architecture.\nTerm 1 (Fall 2027, 20 h): ECE 302 [3h]; ECE 306 [3h]; M 408C [4h]; M 408D [4h]; RHE 306 [3h]; [choose a course] Visual and Performing Arts [3h]\nTerm 2 (Spring 2028, 11 h): ECE 319K [3h]; ECE 411 [4h]; PHY 303K [3h]; PHY 105M [1h]\nPrerequisites from the UT catalog: M 408D needs M 408C; ECE 319K needs ECE 306.\nRule check: warning: Fall 2027 has 20 hours.", open: [{ id: "v1", label: "Visual and Performing Arts", term: "Fall 2027", options: [{ code: "ARH 301", title: "Introduction to Visual Arts" }, { code: "MUS 307", title: "Music Literature" }] }] }),
    ask: () => call(ask, { question: "Which semester looks hardest, and why?", context: "Program: Electrical and Computer Engineering.\nTerm 1 (Fall 2027, 16 h): ECE 302 [3h]; ECE 306 [3h]; M 408C [4h]; RHE 306 [3h]; UGS 302 [3h]\nTerm 2 (Spring 2028, 18 h): ECE 319K [3h]; ECE 411 [4h]; M 408D [4h]; PHY 303K [3h]; PHY 105M [1h]; E 316L [3h]\nRule check: no problems." }),
    interview: () => call(interview, { status: "incoming", profile: { status: "incoming", apScores: [] }, remaining: ["major", "start", "gpa", "math", "ap", "transfer", "work", "summers", "experience"], messages: [{ role: "advisor", text: "What do you want to major in?" }, { role: "student", text: "Electrical and computer engineering starting fall 2027. I got a 5 on Calc BC and did FRC robotics for four years." }] }),
  };
  if (runs[check]) return Response.json({ [check]: await runs[check]() });
  if (checked && Date.now() - checked.at < 600_000) return Response.json(checked.value);
  const value: Record<string, unknown> = { ai: true };
  for (const [k, f] of Object.entries(runs)) value[k] = await f();
  checked = { at: Date.now(), value };
  return Response.json(value);
}
