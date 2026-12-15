import type { Declaration, Registry } from "../axopen";
import { practiceLessons, sourceLessons } from "./lessons";

export interface Passage {
  path: string;
  first: number;
  last: number;
  code: string;
  note: string;
}
export interface Readings {
  commit: string;
  chapters: Record<string, (Passage & { title: string })[]>;
  references: Record<string, Passage>;
  anchors: Record<string, Record<string, number>>;
}
export const levels = {
  interactive: "Interactive lessons",
  source: "Source walkthroughs",
  reference: "Reference only",
  gap: "Not yet covered",
} as const;
export type Level = keyof typeof levels;

const simulations = new Set<string>(practiceLessons.map((l) => l.component));
const guides = new Set(sourceLessons.map((l) => l.component));
export function coverage(item: Declaration): Level {
  if (simulations.has(item.id)) return "interactive";
  if (guides.has(item.id)) return "source";
  if (
    item.library === "template.axolibrary" ||
    (item.kind === "CLASS" &&
      !item.methods.length &&
      !item.fields.length &&
      !item.extends.length)
  )
    return "gap";
  return "reference";
}

export interface Review {
  base: string;
  target: string;
  changed: string[];
  unmapped: string[];
  affected: { component: string; lesson?: string; reasons: string[] }[];
}

// User-selected JSON supplies only text. It cannot change the active revision,
// lesson bindings, source URLs, storage or the actual coverage of a component.
export function readReview(text: string, registry: Registry): Review {
  const r: Review = JSON.parse(text);
  const list = (a: unknown): a is string[] =>
    Array.isArray(a) && a.every((s) => typeof s === "string");
  const known = new Set(registry.components.map((c) => c.id));
  if (
    r?.base !== registry.upstream.commit ||
    typeof r.target !== "string" ||
    !/^[0-9a-f]{40}$/.test(r.target) ||
    !list(r.changed) ||
    !list(r.unmapped) ||
    !Array.isArray(r.affected) ||
    !r.affected.every(
      (a) =>
        a && known.delete(a.component) && list(a.reasons) && a.reasons.length,
    )
  )
    throw new Error("Invalid review or different pin");
  return r;
}
