import { z } from 'zod';
import { cop, docId, timestamp } from './common';

// ---------------------------------------------------------------------------
// Membresía comunitaria (Módulo A): pago único por un periodo que define el cliente.
// Fuera de alcance (cláusula 2.3 g): cobro recurrente, descuentos automáticos y carnés.
// ---------------------------------------------------------------------------

/** `membershipPlans/{planId}` */
export const membershipPlan = z.object({
  name: z.string().trim().min(1).max(80),
  /** Beneficios tal como los redacta el cliente; se muestran como lista. */
  benefits: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  price: cop,
  durationDays: z.number().int().min(1).max(366),
  active: z.boolean(),
  order: z.number().int(),
});
export type MembershipPlan = z.infer<typeof membershipPlan>;

/** `memberships/{membershipId}`: se crea cuando el webhook aprueba el pago. */
export const membership = z.object({
  uid: z.string(),
  planId: docId,
  planName: z.string(),
  startsAt: timestamp,
  endsAt: timestamp,
  paymentId: docId,
  createdAt: timestamp,
});
export type Membership = z.infer<typeof membership>;

const DAY_MS = 86_400_000;

/**
 * Vigencia de una membresía nueva. Si el usuario aún tiene una activa, la nueva empieza
 * cuando termina la actual, para que comprar antes de tiempo no le haga perder días.
 */
export function membershipPeriod(
  durationDays: number,
  now: Date,
  currentEndsAt?: Date,
): { startsAt: Date; endsAt: Date } {
  const startsAt = currentEndsAt && currentEndsAt > now ? currentEndsAt : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + durationDays * DAY_MS) };
}

export function isMembershipActive(m: { startsAt: Date; endsAt: Date }, now: Date): boolean {
  return m.startsAt <= now && now < m.endsAt;
}
