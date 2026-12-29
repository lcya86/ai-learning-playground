import { readWorld } from "./world.ts";
import type { World } from "./world.ts";

export type MatchCard = { label: string; trait: string };
export type Activity =
  | { kind: "sequence"; title: string; steps: string[]; dependencies: { before: number; after: number }[] }
  | { kind: "match"; title: string; items: MatchCard[]; targets: MatchCard[] }
  | World;

export function readActivity(kind: unknown, value: unknown, text: (value: unknown, max: number) => value is string): Activity | null {
  if (kind === "world") return readWorld(value, text);
  if (!value || typeof value !== "object") return null;
  const input = value as Partial<Activity>;
  if (!text(input.title, 24)) return null;
  if (kind === "sequence" && "steps" in input && "dependencies" in input) {
    if (!Array.isArray(input.steps) || !Array.isArray(input.dependencies)) return null;
    const { steps, dependencies } = input;
    if (steps.length < 3 || steps.length > 5 || new Set(steps).size !== steps.length || !steps.every(step => text(step, 12))) return null;
    if (dependencies.length < 1 || dependencies.length > 8) return null;
    const edges: { before: number; after: number }[] = [];
    for (const edge of dependencies) {
      if (!edge || !Number.isInteger(edge.before) || !Number.isInteger(edge.after) ||
        edge.before < 0 || edge.before >= steps.length || edge.after < 0 || edge.after >= steps.length ||
        edge.before === edge.after || edges.some(existing => existing.before === edge.before && existing.after === edge.after)) return null;
      edges.push({ before: edge.before, after: edge.after });
    }
    const activity = { kind, title: input.title, steps: steps.slice(), dependencies: edges } as const;
    return findOrder(activity) ? activity : null;
  }
  if (kind === "match" && "items" in input && "targets" in input) {
    if (!Array.isArray(input.items) || !Array.isArray(input.targets)) return null;
    const { items, targets } = input;
    if (items.length < 2 || items.length > 4 || items.length !== targets.length) return null;
    const valid = (cards: MatchCard[]) => cards.every(card => card && text(card.label, 12) && text(card.trait, 8)) &&
      new Set(cards.map(card => card.label)).size === cards.length;
    if (!valid(items) || !valid(targets)) return null;
    const count = (cards: MatchCard[]) => cards.map(card => card.trait).sort().join("|");
    if (new Set(items.map(card => card.trait)).size < 2 || count(items) !== count(targets)) return null;
    const copy = (cards: MatchCard[]) => cards.map(({ label, trait }) => ({ label, trait }));
    return { kind, title: input.title, items: copy(items), targets: copy(targets) };
  }
  return null;
}

export function missingPrerequisites(activity: Extract<Activity, { kind: "sequence" }>, completed: readonly number[], step: number) {
  return activity.dependencies.filter(edge => edge.after === step && !completed.includes(edge.before)).map(edge => edge.before);
}

export function findOrder(activity: Extract<Activity, { kind: "sequence" }>) {
  const order: number[] = [];
  while (order.length < activity.steps.length) {
    const next = activity.steps.findIndex((_, index) => !order.includes(index) && !missingPrerequisites(activity, order, index).length);
    if (next < 0) return null;
    order.push(next);
  }
  return order;
}
