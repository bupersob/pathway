import "server-only";

const ENDPOINT = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/models";

export function aiAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

const FALLBACK = ["gemini-flash-latest", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.7-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"];
let discovered: { at: number; list: string[] } | undefined;

/** Asks the API which text models this key can use, newest Flash first, so a retired model name never breaks the site. */
async function discover(key: string): Promise<string[]> {
  if (discovered && Date.now() - discovered.at < 6 * 3600_000) return discovered.list;
  try {
    const res = await fetch(`${ENDPOINT}?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    const version = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? 0);
    const list = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      .filter((n) => /^gemini-.*flash/.test(n) && !/tts|live|image|audio|transcribe|embedding|robotics|thinking|exp/.test(n))
      .sort((a, b) => Number(/preview/.test(a)) - Number(/preview/.test(b)) || Number(/lite/.test(a)) - Number(/lite/.test(b)) || version(b) - version(a));
    discovered = { at: Date.now(), list };
    return list;
  } catch { return []; }
}

/** Tries a tiny request on each candidate model, in parallel, for the status check. */
export async function probeModels(only?: string, listOnly = false): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: "no key" };
  const all = await models(key);
  if (listOnly) return { discovered: discovered?.list ?? [], tryOrder: all };
  const list = only ? [only] : all;
  const discoveredList = discovered?.list ?? [];
  const results = await Promise.all(list.map(async (model) => {
    const t0 = Date.now();
    try {
      const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: 'Reply with the JSON {"ok": true}.' }] }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 256 } }),
        signal: AbortSignal.timeout(Number(process.env.PROBE_MS ?? 7000)),
      });
      const text = await res.text();
      let detail = text.slice(0, 160);
      try { const j = JSON.parse(text); detail = j.error?.message?.slice(0, 160) ?? JSON.stringify({ finish: j.candidates?.[0]?.finishReason, text: j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text).join("").slice(0, 60), usage: j.usageMetadata }); } catch { /* keep raw */ }
      return { model, status: res.status, ms: Date.now() - t0, detail };
    } catch (e) { return { model, status: 0, ms: Date.now() - t0, detail: String(e).slice(0, 120) }; }
  }));
  return { discovered: discoveredList, results };
}

async function models(key: string): Promise<string[]> {
  const list = [process.env.GEMINI_MODEL, ...(await discover(key)), ...FALLBACK].filter(Boolean) as string[];
  return Array.from(new Set(list)).slice(0, 8);
}

/** The model that answered most recently, for the status check. */
export let lastModel: string | undefined;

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
  let limited = false;
  for (const model of await models(key)) {
    const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    }).catch((e) => { lastError = String(e); return undefined; });
    if (!res) continue;
    if (res.status === 404) { lastError = `model ${model} not found`; continue; }
    if (res.status === 429) { limited = true; lastError = `model ${model} is rate-limited`; continue; } // each model has its own free-tier quota
    if (!res.ok) { lastError = `${res.status} ${(await res.text()).slice(0, 200)}`; continue; }
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
    if (!text) { lastError = "empty response"; continue; }
    lastModel = model;
    try {
      return JSON.parse(text) as T;
    } catch {
      const m = text.match(/\{[\s\S]*\}/);
      if (m) return JSON.parse(m[0]) as T;
      lastError = "unparseable response";
    }
  }
  if (limited) throw new AiError("The AI service is rate-limited right now. Wait a minute and try again.", 429);
  throw new AiError(`AI request failed: ${lastError}`);
}
