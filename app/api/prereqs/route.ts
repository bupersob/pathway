import { catalogPrereq, type PrereqResult } from "@/lib/server/prereq";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CODE = /^[A-Z][A-Z ]{0,4} \d{3}[A-Z]{0,2}$/;

/** GET /api/prereqs?codes=ECE 319K,M 427J -> prerequisites read from the UT catalog for each course. */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("codes") ?? "";
  const codes = Array.from(new Set(raw.split(",").map((c) => c.trim().toUpperCase().replace(/\s+/g, " ")).filter((c) => CODE.test(c)))).slice(0, 25);
  if (!codes.length) return Response.json({ error: "Give course codes like ?codes=ECE 319K,M 427J" }, { status: 400 });
  const out: Record<string, PrereqResult | { error: string }> = {};
  let next = 0;
  async function worker() {
    while (next < codes.length) {
      const c = codes[next++];
      try { out[c] = await catalogPrereq(c); } catch (e) { out[c] = { error: (e as Error).message }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, codes.length) }, worker));
  return Response.json(out, { headers: { "cache-control": "public, s-maxage=604800, stale-while-revalidate=86400" } });
}
