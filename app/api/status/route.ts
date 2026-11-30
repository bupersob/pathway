import { aiAvailable } from "@/lib/server/gemini";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ai: aiAvailable() });
}
