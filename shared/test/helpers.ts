import type { TimestampLike } from '../src';

/** Un Timestamp de mentiras con la forma que exige el esquema. */
export function ts(iso = '2026-12-01T15:00:00Z'): TimestampLike {
  const date = new Date(iso);
  return { seconds: Math.floor(date.getTime() / 1000), nanoseconds: 0, toDate: () => date };
}
