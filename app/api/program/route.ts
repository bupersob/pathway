import { fetchProgram } from "@/lib/server/catalog";
import { pilotFor } from "@/lib/data/plans";
import { PROGRAMS } from "@/lib/data/programs";
import type { ProgramPlan } from "@/lib/types";

export const dynamic = "force-dynamic";

const cache = new Map<string, ProgramPlan>();

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? "";
  const pilot = pilotFor(slug);
  if (pilot) return Response.json(pilot);
  if (!PROGRAMS.some((p) => p.slug === slug)) return Response.json({ error: "Unknown program" }, { status: 404 });
  const hit = cache.get(slug);
  if (hit) return Response.json(hit);
  try {
    const plan = await fetchProgram(slug);
    const name = PROGRAMS.find((p) => p.slug === slug)?.name;
    if (name) plan.name = name;
    cache.set(slug, plan);
    return Response.json(plan, { headers: { "cache-control": "public, s-maxage=86400" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
