import { z } from 'zod';

/** Id de un documento de Firestore: autogenerado o legible, nunca con `/`. */
export const docId = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[^/]+$/, 'Un id no puede contener "/"');

/**
 * Pesos colombianos en enteros. Top Deck no maneja centavos, y guardar enteros
 * evita los errores de redondeo de los decimales en coma flotante.
 */
export const cop = z
  .number()
  .int('Los valores en pesos van sin decimales')
  .nonnegative()
  .max(100_000_000);

/** Unidades de un ítem en un pedido. */
export const quantity = z.number().int().positive().max(999);

/** Celular colombiano: 10 dígitos que empiezan por 3. */
export const phoneCo = z.string().regex(/^3\d{9}$/, 'Celular de 10 dígitos que empiece por 3');

/** Lo que comparten el `Timestamp` del SDK web y el del Admin SDK. */
export interface TimestampLike {
  seconds: number;
  nanoseconds: number;
  toDate(): Date;
}

export const timestamp = z.custom<TimestampLike>(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    typeof (value as TimestampLike).seconds === 'number' &&
    typeof (value as TimestampLike).toDate === 'function',
  { message: 'Se esperaba un Timestamp de Firestore' },
);

/** El negocio opera en hora de Colombia: el "día" de la caja y de las estadísticas sale de aquí. */
export const BUSINESS_TIMEZONE = 'America/Bogota';

/** Día de operación, `YYYY-MM-DD`. */
export const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha en formato AAAA-MM-DD');

/** Convierte un instante al día de operación en Colombia (no al día en UTC). */
export function toBusinessDate(instant: Date): string {
  // en-CA formatea como AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** Texto en minúsculas, sin tildes y sin signos: la forma en que se compara al buscar. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}
