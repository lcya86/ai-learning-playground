type TextGuard = (value: unknown, max: number) => value is string;
type Relation = "eq" | "le" | "ge";
type Term = { fact: number; weight: number };
type Bound = { terms: Term[]; op: Relation; value: number };
type Check = { fact: number; op: Relation | "known"; value?: number };
type Effect = { fact: number; delta: number };
type Fact = { label: string; start: number; max: number; hidden?: boolean };
type Action = { label: string; when: Check[]; effects: Effect[]; reveal: number[] };

export type World = { kind: "world"; title: string; facts: Fact[]; actions: Action[]; invariants: Bound[]; goals: Bound[][] };
export type WorldState = { values: number[]; seen: boolean[] };

const int = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const list = <Item>(value: unknown, min: number, max: number): value is Item[] =>
  Array.isArray(value) && value.length >= min && value.length <= max;
const relation = (value: unknown): value is Relation => value === "eq" || value === "le" || value === "ge";
const unique = (values: readonly unknown[]) => new Set(values).size === values.length;

function compare(left: number, op: Relation, right: number) {
  return op === "eq" ? left === right : op === "le" ? left <= right : left >= right;
}

export function initialWorld(world: World): WorldState {
  return { values: world.facts.map(fact => fact.start), seen: world.facts.map(fact => !fact.hidden) };
}

function holds(bound: Bound, state: WorldState) {
  return compare(bound.terms.reduce((sum, term) => sum + term.weight * state.values[term.fact], 0), bound.op, bound.value);
}

export function worldDone(world: World, state: WorldState) {
  return world.goals.some(option => option.every(bound => bound.terms.every(term => state.seen[term.fact]) && holds(bound, state)));
}

export function advanceWorld(world: World, state: WorldState, index: number): { state: WorldState } | { error: "evidence" | "condition" | "capacity" | "invariant" | "unchanged" } {
  const action = world.actions[index];
  if (!action) return { error: "condition" };
  for (const check of action.when) {
    if (!state.seen[check.fact]) return { error: "evidence" };
    if (check.op !== "known" && !compare(state.values[check.fact], check.op, check.value!)) return { error: "condition" };
  }
  const next = { values: state.values.slice(), seen: state.seen.slice() };
  for (const { fact, delta } of action.effects) {
    next.values[fact] += delta;
    if (next.values[fact] < 0 || next.values[fact] > world.facts[fact].max) return { error: "capacity" };
  }
  for (const fact of action.reveal) next.seen[fact] = true;
  if (!world.invariants.every(bound => holds(bound, next))) return { error: "invariant" };
  if (!action.effects.length && action.reveal.every(fact => state.seen[fact])) return { error: "unchanged" };
  return { state: next };
}

export function solveWorld(world: World, first = initialWorld(world), maxStates = 1800) {
  const pending = [{ state: first, path: [] as number[] }];
  const identity = (state: WorldState) => `${state.values.join(",")}/${state.seen.map(Number).join("")}`;
  const seen = new Set([identity(first)]);
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const { state, path } = pending[cursor];
    if (worldDone(world, state)) return path;
    for (let index = 0; index < world.actions.length; index++) {
      const next = advanceWorld(world, state, index);
      if (!("state" in next)) continue;
      const key = identity(next.state);
      if (seen.has(key)) continue;
      if (pending.length >= maxStates) return null;
      seen.add(key);
      pending.push({ state: next.state, path: [...path, index] });
    }
  }
  return null;
}

export function readWorld(value: unknown, text: TextGuard): World | null {
  if (!value || typeof value !== "object") return null;
  const { title, facts, actions, invariants, goals } = value as Partial<World>;
  if (!text(title, 24) || !list<Fact>(facts, 2, 8) || !list<Action>(actions, 2, 10) ||
    !list<Bound>(invariants, 0, 6) || !list<Bound[]>(goals, 1, 3)) return null;
  if (!facts.every(fact => fact && text(fact.label, 12) && int(fact.max, 1, 20) &&
    int(fact.start, 0, fact.max) && (fact.hidden === undefined || typeof fact.hidden === "boolean")) ||
    !unique(facts.map(fact => fact.label))) return null;
  const isFact = (index: unknown): index is number => int(index, 0, facts.length - 1);
  const boundOK = (bound: Bound) => bound && relation(bound.op) && int(bound.value, -80, 80) &&
    list<Term>(bound.terms, 1, 5) && bound.terms.every(term => term && isFact(term.fact) && int(term.weight, -4, 4) && term.weight !== 0) &&
    unique(bound.terms.map(term => term.fact));
  const publicBound = (bound: Bound) => boundOK(bound) && bound.terms.every(term => !facts[term.fact].hidden);
  if (!invariants.every(publicBound) || !goals.every(group => list<Bound>(group, 1, 4) && group.every(publicBound))) return null;
  if (!actions.every(action => action && text(action.label, 12) &&
    list<Check>(action.when, 0, 5) && action.when.every(check => check && isFact(check.fact) &&
      (check.op === "known" || (relation(check.op) && int(check.value, 0, facts[check.fact].max)))) &&
    list<Effect>(action.effects, 0, 5) && action.effects.every(effect => effect && isFact(effect.fact) &&
      !facts[effect.fact].hidden && int(effect.delta, -20, 20) && effect.delta !== 0) &&
    unique(action.effects.map(effect => effect.fact)) && list<number>(action.reveal, 0, 3) &&
    action.reveal.every(index => isFact(index) && facts[index].hidden) && unique(action.reveal) &&
    Boolean(action.effects.length || action.reveal.length)) ||
    !unique(actions.map(action => action.label))) return null;
  const copyBound = (bound: Bound): Bound => ({
    op: bound.op, value: bound.value, terms: bound.terms.map(({ fact, weight }) => ({ fact, weight })),
  });
  const world: World = {
    kind: "world", title,
    facts: facts.map(({ label, start, max, hidden }) => ({ label, start, max, hidden: hidden === true })),
    actions: actions.map(({ label, when, effects, reveal }) => ({
      label, when: when.map(({ fact, op, value }) => ({ fact, op, value })),
      effects: effects.map(({ fact, delta }) => ({ fact, delta })), reveal: reveal.slice(),
    })),
    invariants: invariants.map(copyBound), goals: goals.map(group => group.map(copyBound)),
  };
  const initial = initialWorld(world);
  if (!world.invariants.every(bound => holds(bound, initial)) || worldDone(world, initial) || !solveWorld(world, initial)) return null;
  return world;
}

export function worldView(world: World, state: WorldState) {
  const describe = ({ terms, op, value }: Bound) => {
    if (terms.some(term => !state.seen[term.fact])) return "还有要靠观察确认的规则。";
    return `${terms.map(term => `${world.facts[term.fact].label}${term.weight === 1 ? "" : ` × ${term.weight}`}`).join(" + ")} ${op === "eq" ? "=" : op === "le" ? "≤" : "≥"} ${value}`;
  };
  return {
    facts: world.facts.map((fact, index) => ({ label: fact.label, value: state.seen[index] ? state.values[index] : null, max: state.seen[index] ? fact.max : null })),
    actions: world.actions.map(action => ({
      label: action.label,
      effects: action.effects.map(({ fact, delta }) => `${world.facts[fact].label} ${delta > 0 ? "+" : ""}${delta}`),
      observes: action.reveal.map(fact => world.facts[fact].label),
    })),
    invariants: world.invariants.map(describe),
    goals: world.goals.map(group => group.map(describe).join(" 且 ")),
  };
}
