import { geminiJson, AiError, aiAvailable } from "@/lib/server/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Open = { id: string; label: string; term: string; options: { code: string; title: string; needs?: string }[] };
type Body = { context: string; open: Open[]; terms: number };
type Out = {
  summary: string;
  picks: { slot: string; code: string; reason: string }[];
  moves: { code: string; term: number; summer: boolean; reason: string }[];
  tips: { text: string }[];
};

const SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    picks: { type: "ARRAY", items: { type: "OBJECT", properties: { slot: { type: "STRING" }, code: { type: "STRING" }, reason: { type: "STRING" } }, required: ["slot", "code", "reason"] } },
    moves: { type: "ARRAY", items: { type: "OBJECT", properties: { code: { type: "STRING" }, term: { type: "NUMBER" }, summer: { type: "BOOLEAN" }, reason: { type: "STRING" } }, required: ["code", "term", "summer", "reason"] } },
    tips: { type: "ARRAY", items: { type: "OBJECT", properties: { text: { type: "STRING" } }, required: ["text"] } },
  },
  required: ["summary", "picks", "moves", "tips"],
};

const SYSTEM = `You are Pathway's AI advisor reviewing a UT Austin student's whole degree plan. Use ONLY the plan, profile, prerequisites, rule-check results, and grade data in the context. Never invent a course, requirement, prerequisite, professor, or policy.
Return:
- "summary": two or three plain sentences on how the plan fits this student (background, goals, workload). Mention the biggest problem first if the rule check shows errors.
- "picks": for open requirements ("choose a course" slots listed under OPEN SLOTS), pick ONE course per slot copied exactly from that slot's own options. Prefer courses that match the student's goals and whose prerequisites ("needs") are already earlier on the plan. Never pick the same course twice or a course already on the plan. At most 8 picks.
- "moves": schedule changes that fix a rule-check error or balance a term over 18 or under 12 hours. Name the course code exactly as on the plan, the 1-based fall/spring term number to move it into, and summer=true to place it in the summer after that term (only if the student is open to summers). The rule engine will test each move and reject any that break a prerequisite, so only propose moves that respect the listed prerequisites. At most 4 moves; none if the plan is balanced.
- "tips": at most 3 short, specific notes the student should act on, such as an AP credit decision, a heavy term, a course with a high D/F rate, or something to confirm with their academic advisor.
Every "reason" and tip is one sentence under 30 words, written to the student ("you").`;

export async function POST(req: Request) {
  if (!aiAvailable()) return Response.json({ error: "AI is not configured" }, { status: 503 });
  let body: Body;
  try { body = await req.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
  const open = (body.open ?? []).slice(0, 12).map((o) => ({ id: String(o.id), label: String(o.label).slice(0, 120), term: String(o.term ?? "").slice(0, 40), options: (o.options ?? []).slice(0, 40) }));
  const text = `CONTEXT\n${String(body.context ?? "").slice(0, 14000)}\n\nOPEN SLOTS\n${open.map((o) => `- id=${o.id} | ${o.label} (${o.term}) | options: ${o.options.map((c) => `${c.code} (${c.title}${c.needs ? `; needs ${c.needs}` : ""})`).join("; ")}`).join("\n") || "none"}`;
  try {
    const out = await geminiJson<Out>(SYSTEM, [{ role: "user", text }], SCHEMA, 0.3);
    const seen = new Set<string>();
    // Match the slot by id, then by label, then by the one slot whose options contain the course.
    const slotFor = (p: { slot: string; code: string }) => open.find((o) => o.id === p.slot) ?? open.find((o) => o.label === p.slot)
      ?? (open.filter((o) => o.options.some((c) => c.code === p.code)).length === 1 ? open.find((o) => o.options.some((c) => c.code === p.code)) : undefined);
    const picks = (out.picks ?? []).map((p) => ({ ...p, slot: slotFor(p)?.id ?? p.slot })).filter((p) => {
      const slot = open.find((o) => o.id === p.slot);
      if (!slot || seen.has(p.code) || !slot.options.some((c) => c.code === p.code)) return false;
      seen.add(p.code);
      return true;
    }).slice(0, 8);
    const terms = Math.max(1, Number(body.terms) || 8);
    const moves = (out.moves ?? []).filter((m) => typeof m.code === "string" && Number(m.term) >= 1 && Number(m.term) <= terms).slice(0, 4);
    const clip = (t: unknown, n = 260) => String(t ?? "").slice(0, n);
    return Response.json({
      summary: clip(out.summary, 700),
      picks: picks.map((p) => ({ ...p, reason: clip(p.reason) })),
      moves: moves.map((m) => ({ code: m.code, term: Number(m.term), summer: Boolean(m.summer), reason: clip(m.reason) })),
      tips: (out.tips ?? []).slice(0, 3).map((t) => ({ text: clip(t.text) })),
    });
  } catch (e) {
    const err = e as AiError;
    return Response.json({ error: err.message }, { status: err.status ?? 502 });
  }
}
