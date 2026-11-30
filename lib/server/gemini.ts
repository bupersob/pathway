import "server-only";

const ENDPOINT = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/models";

export function aiAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

function models(): string[] {
  const list = [process.env.GEMINI_MODEL, "gemini-flash-latest", "gemini-2.5-flash"].filter(Boolean) as string[];
  return Array.from(new Set(list));
}

export type GeminiTurn = { role: "user" | "model"; text: string };

export class AiError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

/** Calls Gemini and returns parsed JSON that follows `schema`. Tries fallback models on 404. */
export async function geminiJson<T>(system: string, turns: GeminiTurn[], schema: object, temperature = 0.4): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("No AI key configured", 503);
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature, maxOutputTokens: 2048 },
  };
  let lastError = "";
  for (const model of models()) {
    const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    }).catch((e) => { lastError = String(e); return undefined; });
    if (!res) continue;
    if (res.status === 404) { lastError = `model ${model} not found`; continue; }
    if (res.status === 429) throw new AiError("The AI service is rate-limited right now. Wait a minute and try again.", 429);
    if (!res.ok) { lastError = `${res.status} ${(await res.text()).slice(0, 200)}`; continue; }
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
    if (!text) { lastError = "empty response"; continue; }
    try {
      return JSON.parse(text) as T;
    } catch {
      const m = text.match(/\{[\s\S]*\}/);
      if (m) return JSON.parse(m[0]) as T;
      lastError = "unparseable response";
    }
  }
  throw new AiError(`AI request failed: ${lastError}`);
}
