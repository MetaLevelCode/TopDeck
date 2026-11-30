import { z } from 'zod';
import { cop, docId, timestamp } from './common';
import type { Transitions } from './stateMachine';

// ---------------------------------------------------------------------------
// Capa de pagos común (B0): la usan la tienda, la cocina y la membresía.
// La pasarela concreta se enchufa detrás de `PaymentProvider`; mientras llegan las
// credenciales del cliente se usa el proveedor `falso`.
// ---------------------------------------------------------------------------

export const PAYMENT_PROVIDERS = ['falso', 'wompi', 'mercadopago', 'stripe'] as const;
export const paymentProviderId = z.enum(PAYMENT_PROVIDERS);
export type PaymentProviderId = z.infer<typeof paymentProviderId>;

export const PAYMENT_PURPOSES = ['pedido_tienda', 'pedido_cocina', 'membresia'] as const;
export const paymentPurpose = z.enum(PAYMENT_PURPOSES);
export type PaymentPurpose = z.infer<typeof paymentPurpose>;

export const PAYMENT_STATUSES = ['pendiente', 'aprobado', 'rechazado', 'anulado', 'error'] as const;
export const paymentStatus = z.enum(PAYMENT_STATUSES);
export type PaymentStatus = z.infer<typeof paymentStatus>;

/** Solo el sistema (el webhook de la pasarela) mueve el estado de un pago. */
export const PAYMENT_TRANSITIONS: Transitions<PaymentStatus> = {
  pendiente: { aprobado: ['sistema'], rechazado: ['sistema'], anulado: ['sistema'], error: ['sistema'] },
  aprobado: { anulado: ['sistema'] },
  rechazado: {},
  anulado: {},
  error: {},
};

/** `payments/{paymentId}`. El id del pago es la referencia que se le manda a la pasarela. */
export const payment = z.object({
  provider: paymentProviderId,
  /** Id de la transacción en la pasarela; llega con el primer evento del webhook. */
  providerRef: z.string().nullable(),
  purpose: paymentPurpose,
  /** Pedido de tienda, pedido de cocina o membresía al que pertenece. */
  targetId: docId,
  amount: cop,
  currency: z.literal('COP'),
  status: paymentStatus,
  payerUid: z.string(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type Payment = z.infer<typeof payment>;

/**
 * `paymentEvents/{provider}_{eventId}`: un evento del webhook ya procesado.
 * Las pasarelas reintentan; si el documento existe, el evento se ignora (idempotencia).
 */
export const paymentEvent = z.object({
  provider: paymentProviderId,
  paymentId: docId,
  status: paymentStatus,
  receivedAt: timestamp,
});
export type PaymentEvent = z.infer<typeof paymentEvent>;

/** Lo que el front recibe para cobrar: o redirige, o abre el widget de la pasarela. */
export const checkoutSession = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('redirect'), paymentId: docId, url: z.url() }),
  z.object({ kind: z.literal('widget'), paymentId: docId, params: z.record(z.string(), z.string()) }),
]);
export type CheckoutSession = z.infer<typeof checkoutSession>;

/** Un evento ya verificado (firma válida) y traducido a nuestro vocabulario. */
export interface WebhookEvent {
  eventId: string;
  providerRef: string;
  /** Nuestro `paymentId`, que viaja como referencia. */
  paymentId: string;
  status: Exclude<PaymentStatus, 'pendiente'>;
  amount: number;
}

/** Contrato que implementa cada pasarela en `functions/`. */
export interface PaymentProvider {
  readonly id: PaymentProviderId;
  createCheckout(input: {
    paymentId: string;
    amount: number;
    description: string;
    customerEmail?: string;
    returnUrl: string;
  }): Promise<CheckoutSession>;
  /** Verifica la firma y traduce el evento. `null` si la firma no es válida. */
  parseWebhook(rawBody: string, headers: Readonly<Record<string, string | undefined>>): Promise<WebhookEvent | null>;
}

/** Ruta HTTP del webhook (una sola para todas las pasarelas). */
export const PAYMENT_WEBHOOK_PATH = '/webhooks/pagos';
