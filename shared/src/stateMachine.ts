import type { Role } from './roles';

/** Quién puede mover un estado: un rol, o `sistema` (una Function, un webhook, un job programado). */
export type Actor = Role | 'sistema';

/** Para cada estado, a qué estados puede pasar y quién puede hacerlo. Un estado sin salidas es final. */
export type Transitions<S extends string> = {
  readonly [From in S]: Readonly<Partial<Record<S, readonly Actor[]>>>;
};

export function canTransition<S extends string>(
  transitions: Transitions<S>,
  from: S,
  to: S,
  actor: Actor,
): boolean {
  return transitions[from][to]?.includes(actor) ?? false;
}

/** Los estados a los que `actor` puede mover desde `from`: lo que el front muestra como botones. */
export function nextStatuses<S extends string>(transitions: Transitions<S>, from: S, actor: Actor): S[] {
  const exits = transitions[from];
  return (Object.keys(exits) as S[]).filter((to) => exits[to]?.includes(actor));
}

export function isFinal<S extends string>(transitions: Transitions<S>, status: S): boolean {
  return Object.keys(transitions[status]).length === 0;
}
