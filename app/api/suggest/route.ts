import { geminiJson, AiError, aiAvailable } from "@/lib/server/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Open = { id: string; label: string; options: { code: string; title: string }[] };
type Body = { program: string; profile: string; planned: string[]; open: Open[] };
type Out = { suggestions: { id: string; code: string; reason: string }[] };

const SCHEMA = {
  type: "OBJECT",
  properties: {
    suggestions: { type: "ARRAY", items: { type: "OBJECT", properties: { id: { type: "STRING" }, code: { type: "STRING" }, reason: { type: "STRING" } }, required: ["id", "code", "reason"] } },
  },
  required: ["suggestions"],
};

const SYSTEM = `You are Pathway's AI advisor for a UT Austin student. The student's degree plan has open requirements ("choose a course" slots). For each open slot, pick ONE course from that slot's own option list that best fits the student's goals and background, and avoid courses already on the plan.
Rules:
- "code" must be copied exactly from that slot's options. Never invent a course or pick from another slot's list.
- "reason" is one plain sentence (under 25 words) tying the course to the student's stated goals, interests, or balance of the plan. Do not claim the course meets any requirement beyond the slot it fills, and do not mention professors.
- Never suggest the same course for two slots.
- Skip a slot (leave it out) if its options list is empty or nothing fits.`;

export async function POST(req: Request) {
  if (!aiAvailable()) return Response.json({ error: "AI is not configured" }, { status: 503 });
  let body: Body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  const open = (body.open ?? []).slice(0, 12).map((o) => ({ id: String(o.id), label: String(o.label).slice(0, 120), options: (o.options ?? []).slice(0, 60) }));
  if (!open.length) return Response.json({ suggestions: [] });
  const text = `PROGRAM: ${String(body.program).slice(0, 200)}\nSTUDENT: ${String(body.profile).slice(0, 1500)}\nALREADY PLANNED: ${(body.planned ?? []).slice(0, 120).join(", ")}\nOPEN SLOTS:\n${open.map((o) => `- id=${o.id} | ${o.label} | options: ${o.options.map((c) => `${c.code} (${c.title})`).join("; ")}`).join("\n")}`;
  try {
    const out = await geminiJson<Out>(SYSTEM, [{ role: "user", text }], SCHEMA, 0.4);
    const seen = new Set<string>();
    const fix = (sg: { id: string; code: string }) => open.find((o) => o.id === sg.id)?.id ?? open.find((o) => o.label === sg.id)?.id
      ?? (open.filter((o) => o.options.some((c) => c.code === sg.code)).length === 1 ? open.find((o) => o.options.some((c) => c.code === sg.code))!.id : sg.id);
    const valid = (out.suggestions ?? []).map((sg) => ({ ...sg, id: fix(sg) })).filter((sg) => {
      if (seen.has(sg.code) || !open.find((o) => o.id === sg.id)?.options.some((c) => c.code === sg.code)) return false;
      seen.add(sg.code);
      return true;
    });
    return Response.json({ suggestions: valid.map((v) => ({ ...v, reason: String(v.reason).slice(0, 240) })) });
  } catch (e) {
    const err = e as AiError;
    return Response.json({ error: err.message }, { status: err.status ?? 502 });
  }
}
