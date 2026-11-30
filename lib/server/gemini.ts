import "server-only";

const ENDPOINT = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/models";

export function aiAvailable(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

// Tested on this key on 2026-11-30: 3.5 Flash answers in about 1.5 s and 3.5 Flash-Lite in about 0.5 s on the free tier,
// while newer Flash models were overloaded (503) or slow, and 2.5 models are closed to new keys.
const PREFERRED = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const FALLBACK = [...PREFERRED, "gemini-3.6-flash", "gemini-3.7-flash", "gemini-flash-latest", "gemini-flash-lite-latest"];
const benched = new Map<string, number>(); // model -> time it failed, so later requests skip it for a while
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
  const found = await discover(key);
  const preferred = PREFERRED.filter((m) => !found.length || found.includes(m));
  const list = Array.from(new Set([process.env.GEMINI_MODEL, ...preferred, ...found, ...FALLBACK].filter(Boolean) as string[]));
  const fresh = list.filter((m) => Date.now() - (benched.get(m) ?? 0) > 10 * 60_000);
  return (fresh.length ? fresh : list).slice(0, 6);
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
    generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature, maxOutputTokens: 8192 },
  };
  let lastError = "";
  let limited = false;
  const deadline = Date.now() + 40_000;
  const candidates = await models(key);
  for (const [i, model] of candidates.entries()) {
    const left = deadline - Date.now();
    if (left < 3000) break;
    const res = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      // A model that has not answered in 12 s is usually stuck; the next one (often Flash-Lite) answers in about a second.
      signal: AbortSignal.timeout(Math.min(i < candidates.length - 1 ? 12_000 : 20_000, left)),
    }).catch((e) => { lastError = `${model}: ${String(e).slice(0, 80)}`; benched.set(model, Date.now()); return undefined; });
    if (!res) continue;
    if (res.status === 404) { lastError = `model ${model} not found`; benched.set(model, Date.now()); continue; }
    if (res.status === 429) { limited = true; lastError = `model ${model} is rate-limited`; benched.set(model, Date.now()); continue; }
    if (res.status === 503) { lastError = `model ${model} is overloaded`; benched.set(model, Date.now()); continue; } // each model has its own free-tier quota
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
