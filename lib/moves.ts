import { validate, type CatalogPrereqs } from "./engine";
import { norm } from "./core";
import { scheduleToPlan, type Item, type Schedule, type Term } from "./schedule";
import type { ProgramPlan } from "./types";

export type MoveRequest = { code: string; term: number; summer: boolean };
export type MoveResult = { ok: boolean; text: string; next?: Schedule; itemId?: string; dest?: string };

/** Checks one proposed move with the rule engine. A move is allowed only if it adds no new error. */
export function tryMove(cur: Schedule, m: MoveRequest, program: ProgramPlan, catalog: CatalogPrereqs, summersAllowed: boolean): MoveResult {
  const semTerms = cur.terms.filter((t) => t.kind === "fall" || t.kind === "spring");
  const all = cur.terms.filter((t) => t.kind !== "prior").flatMap((t) => t.items.map((i) => ({ i, t })));
  const want = norm(String(m.code ?? ""));
  const hit = all.find(({ i }) => i.code && [i.code, ...(i.alts ?? [])].map(norm).includes(want)) ?? all.find(({ i }) => i.title.toLowerCase() === String(m.code).toLowerCase());
  const base = semTerms[Math.round(Number(m.term)) - 1];
  if (!hit || !base) return { ok: false, text: `Skipped "${m.code}": not on your plan or no such term.` };
  const name = hit.i.code ?? hit.i.title;
  let dest: Term | undefined = base;
  if (m.summer) {
    if (!summersAllowed) return { ok: false, text: `Skipped moving ${name} to a summer: you said you don't plan to take summer classes.` };
    const idx = cur.terms.findIndex((t) => t.id === base.id);
    dest = cur.terms.slice(idx).find((t) => t.kind === "summer");
  }
  if (!dest) return { ok: false, text: `Skipped "${m.code}": there is no summer after that term.` };
  if (dest.id === hit.t.id) return { ok: false, text: `${name} is already in ${dest.label}.` };
  const d = dest;
  const next: Schedule = { ...cur, terms: cur.terms.map((t) => ({ ...t, items: t.id === d.id ? [...t.items, hit.i] : t.items.filter((x: Item) => x.id !== hit.i.id) })) };
  const before = validate(scheduleToPlan(cur), program, catalog).filter((x) => x.level === "error").length;
  const after = validate(scheduleToPlan(next), program, catalog).filter((x) => x.level === "error");
  if (after.length > before) return { ok: false, text: `Rejected moving ${name} to ${d.label}: ${after.at(-1)!.message}`, itemId: hit.i.id, dest: d.label };
  return { ok: true, text: `Move ${name} to ${d.label}.`, next, itemId: hit.i.id, dest: d.label };
}
